import { CircuitBreaker } from "@phoenix/runtime";
import { createSpan, endSpan } from "@phoenix/observability";
import type { BrandSlug } from "@phoenix/contracts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const breaker = new CircuitBreaker({ failureThreshold: 3, cooldownMs: 30_000, timeout: 12_000 });

// Load prompt from file, fallback to hardcoded
let _cachedPrompt: string | null = null;
function loadSystemPrompt(): string {
  if (_cachedPrompt) return _cachedPrompt;
  // Try multiple paths — Docker compiled output vs local dev
  const paths = [
    join(import.meta.dirname, "../../../../prompts/v1/cm-system.txt"),  // local dev
    join(import.meta.dirname, "../../../prompts/v1/cm-system.txt"),     // Docker dist/steps/
    "/app/prompts/v1/cm-system.txt",                                     // Docker absolute
    join(process.cwd(), "prompts/v1/cm-system.txt"),                    // cwd fallback
  ];
  for (const p of paths) {
    try {
      const raw = readFileSync(p, "utf-8");
      // Strip frontmatter (lines between --- markers)
      const content = raw.replace(/^#\s*---[\s\S]*?#\s*---\s*\n/, "").trim();
      if (content) {
        _cachedPrompt = content;
        return content;
      }
    } catch {
      continue;
    }
  }
  return FALLBACK_PROMPT;
}

export interface ComposeInput {
  commentId: string;
  brandId: BrandSlug;
  userId: string;
  text: string;
  mediaId: string;
  intent: string;
  isCommercial: boolean;
  conversationId?: string; // If provided, fetch history for multi-turn context
}

export interface ComposeOutput {
  replyText: string;
  confidence: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  costUsd?: number;
}

const templates: Record<string, string> = {
  price_inquiry: "Narxlar haqida batafsil DM da yozaman! 📩",
  product_inquiry: "Batafsil ma'lumot uchun DM ga yozing! 📩",
  positive_feedback: "Rahmat! Sizning fikringiz biz uchun muhim 🙏",
  complaint: "Noqulaylik uchun uzr so'rayman. DM da yordam beraman.",
  general_question: "Yaxshi savol! Javob yozaman.",
  humor: "😄",
  default: "Rahmat! Savolingizga javob beraman.",
};

const FALLBACK_PROMPT = `Siz Uzbekiston Instagram brendlari uchun AI yordamchisiz.
Qoidalar:
- Javoblar qisqa va tabiiy o'zbek tilida bo'lsin (1-2 jumla)
- Narxlarni taxmin qilmang yoki o'zingizdan ko'rsatmang
- Do'stona va professional ohangda yozing
- Faqat Instagram sharhiga javob bering
- Agar savol murakkab bo'lsa, DM ga taklif qiling`;

function templateFallback(intent: string): ComposeOutput {
  const replyText = templates[intent] ?? templates.default;
  return { replyText, confidence: 0.3 };
}

/**
 * Compose step — calls OpenClaw Gateway (/v1/chat/completions) for AI reply.
 * Falls back to templates with confidence 0.3 when OpenClaw is unavailable.
 */
export async function stepCompose(
  input: ComposeInput,
  baseUrl?: string,
): Promise<ComposeOutput> {
  const span = createSpan("compose.reply", { brandId: input.brandId, intent: input.intent });

  if (!baseUrl) {
    const fallback = templateFallback(input.intent);
    endSpan(span, { replyLength: fallback.replyText.length, source: "template_no_url" });
    return fallback;
  }

  // Fetch relevant products from RAG
  let productContext = "";
  try {
    const ragUrl = process.env.RAG_URL ?? "http://amt-rag:8087";
    const ragRes = await fetch(
      `${ragUrl}/search?q=${encodeURIComponent(input.text)}&brandId=${encodeURIComponent(String(input.brandId))}&topK=3`,
      { signal: AbortSignal.timeout(3000) },
    );
    if (ragRes.ok) {
      const ragData = (await ragRes.json()) as {
        products: Array<{
          name: string;
          price: number;
          currency: string;
          description: string;
          inStock: boolean;
        }>;
      };
      if (ragData.products.length > 0) {
        productContext =
          "\n\nMavjud mahsulotlar:\n" +
          ragData.products
            .map(
              (p) =>
                `- ${p.name}: ${p.price.toLocaleString()} ${p.currency} ${p.inStock ? "(mavjud)" : "(tugagan)"} — ${p.description}`,
            )
            .join("\n");
      }
    }
  } catch {
    // RAG unavailable — proceed without product context
  }

  // Fetch conversation history for multi-turn context
  let historyMessages: Array<{ role: string; content: string }> = [];
  if (input.conversationId) {
    try {
      const apiUrl = process.env.API_URL ?? "http://phoenix-api:8080";
      const historyRes = await fetch(
        `${apiUrl}/api/conversations/${input.conversationId}/messages`,
        { signal: AbortSignal.timeout(3000) },
      );
      if (historyRes.ok) {
        const data = (await historyRes.json()) as {
          messages: Array<{ sender_type: string; content: string }>;
        };
        // Convert to OpenAI chat format, keep last 10 messages for context window
        historyMessages = data.messages
          .slice(-10)
          .map((m) => ({
            role: m.sender_type === "ai" ? "assistant" : "user",
            content: m.content,
          }))
          .filter((m) => m.content && m.content.length > 0);
      }
    } catch {
      // History unavailable — proceed with single-turn
    }
  }

  try {
    const result = await breaker.call(async () => {
      const url = baseUrl!.endsWith('/v1') ? `${baseUrl}/chat/completions` : `${baseUrl}/v1/chat/completions`;

      const chatMessages = [
        { role: "system", content: loadSystemPrompt() },
        ...(historyMessages.length > 0
          ? [...historyMessages, { role: "user", content: input.text }]
          : [{ role: "user", content: `Instagram sharhi: "${input.text}"\nNiyat: ${input.intent}\nTijoriy: ${input.isCommercial}${productContext}` }]
        ),
      ];

      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY ?? ""}`,
        },
        body: JSON.stringify({
          model: "anthropic/claude-sonnet-4",
          messages: chatMessages,
          max_tokens: historyMessages.length > 0 ? 300 : 150,
          temperature: 0.7,
        }),
        signal: AbortSignal.timeout(12_000),
      });

      if (!res.ok) throw new Error(`OpenClaw responded ${res.status}`);

      const data = (await res.json()) as {
        choices: Array<{ message: { content: string } }>;
        model?: string;
        usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number; cost?: number; cost_details?: { upstream_inference_cost?: number } };
      };

      const replyText = data.choices?.[0]?.message?.content?.trim();
      if (!replyText) throw new Error("OpenClaw returned empty reply");

      const usage = data.usage;
      return {
        replyText,
        confidence: 0.85,
        model: data.model ?? "anthropic/claude-sonnet-4",
        inputTokens: usage?.prompt_tokens ?? 0,
        outputTokens: usage?.completion_tokens ?? 0,
        costUsd: usage?.cost_details?.upstream_inference_cost ?? usage?.cost ?? 0,
      };
    });

    endSpan(span, { replyLength: result.replyText.length, source: "openclaw" });
    return result;
  } catch (error) {
    endSpan(span, { error: String(error), source: "template_fallback" });
    return templateFallback(input.intent);
  }
}
