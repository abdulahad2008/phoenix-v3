export interface BotCommand {
  command: string;
  handler: (brandId: string, args: string[]) => Promise<string>;
}

// Mock handlers — will connect to real APIs in production
export const commands: BotCommand[] = [
  {
    command: "/stats",
    handler: async (brandId) => {
      return `📊 *${brandId} — Kunlik Statistika*\nComments: 45\nDM: 12\nSales: 3\nQuality: 76\nCost: $12.30`;
    },
  },
  {
    command: "/approve",
    handler: async (brandId, args) => {
      const id = args[0];
      if (!id) return "❌ ID kerak: /approve <id>";
      return `✅ #${id} tasdiqlandi`;
    },
  },
  {
    command: "/reject",
    handler: async (brandId, args) => {
      const id = args[0];
      if (!id) return "❌ ID kerak: /reject <id>";
      return `❌ #${id} rad etildi`;
    },
  },
  {
    command: "/queue",
    handler: async (brandId) => {
      return `📋 Kutayotgan javoblar: 3\n1. "Narxi qancha?" — 2 min ago\n2. "Bormi?" — 5 min ago\n3. "Yetkazib berasizmi?" — 8 min ago`;
    },
  },
  {
    command: "/cost",
    handler: async (brandId) => {
      return `💰 *${brandId} — Oy xarajatlari*\nBugun: $12.30\nBu hafta: $67.80\nBu oy: $187.50\nBudget: $150/oy — ⚠️ 125% ishlatilgan`;
    },
  },
  {
    command: "/help",
    handler: async () => {
      return `🤖 *Phoenix Bot Buyruqlari*\n/stats — Kunlik KPI\n/approve [id] — Javobni tasdiqlash\n/reject [id] — Rad etish\n/queue — Kutayotgan javoblar\n/cost — Xarajatlar\n/help — Yordam`;
    },
  },
];

export function parseCommand(text: string): { command: string; args: string[] } | null {
  if (!text.startsWith("/")) return null;
  const parts = text.trim().split(/\s+/);
  return { command: parts[0], args: parts.slice(1) };
}

export async function handleBotMessage(text: string, brandId: string): Promise<string> {
  const parsed = parseCommand(text);
  if (!parsed) return "Buyruqni / bilan boshlang. /help yozing.";
  const cmd = commands.find(c => c.command === parsed.command);
  if (!cmd) return `Noma'lum buyruq: ${parsed.command}. /help yozing.`;
  return cmd.handler(brandId, parsed.args);
}
