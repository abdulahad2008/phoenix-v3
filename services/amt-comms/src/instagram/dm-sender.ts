const IG_GRAPH_BASE = "https://graph.instagram.com/v25.0";

export interface DmSendInput {
  recipientId: string;
  text: string;
  accessToken: string;
}

export interface DmSendOutput {
  sent: boolean;
  messageId?: string;
}

export async function sendDm(input: DmSendInput): Promise<DmSendOutput> {
  try {
    const res = await fetch(`${IG_GRAPH_BASE}/me/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.accessToken}`,
      },
      body: JSON.stringify({
        recipient: { id: input.recipientId },
        message: { text: input.text },
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error(`[dm-sender] IG API error ${res.status}: ${body}`);
      return { sent: false };
    }

    const data = (await res.json()) as { message_id: string };
    return { sent: true, messageId: data.message_id };
  } catch (error) {
    console.error(`[dm-sender] Error: ${error}`);
    return { sent: false };
  }
}
