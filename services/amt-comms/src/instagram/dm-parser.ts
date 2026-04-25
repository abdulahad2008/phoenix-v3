import { normalizeText } from "./comment-parser.js";

export interface ParsedDm {
  messageId: string;
  userId: string;
  recipientId: string;
  text: string;
  timestamp: string;
}

export function parseDm(webhookPayload: any): ParsedDm | null {
  try {
    const messaging = webhookPayload?.entry?.[0]?.messaging;
    if (!Array.isArray(messaging) || messaging.length === 0) return null;

    const event = messaging[0];
    const message = event?.message;
    if (!message || !message.text) return null;

    return {
      messageId: String(message.mid ?? ""),
      userId: String(event.sender?.id ?? ""),
      recipientId: String(event.recipient?.id ?? ""),
      text: normalizeText(message.text),
      timestamp: String(event.timestamp ?? ""),
    };
  } catch {
    return null;
  }
}
