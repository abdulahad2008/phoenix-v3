export interface ParsedComment {
  commentId: string;
  userId: string;
  username: string;
  text: string;
  mediaId: string;
  timestamp: string;
}

export function parseComment(webhookPayload: any): ParsedComment | null {
  // Extract from Meta webhook structure:
  // entry[0].changes[0].value.{id, from.id, text, media.id, created_time}
  try {
    const change = webhookPayload?.entry?.[0]?.changes?.[0]?.value;
    if (!change) return null;
    return {
      commentId: String(change.id ?? ""),
      userId: String(change.from?.id ?? ""),
      username: String(change.from?.username ?? ""),
      text: normalizeText(change.text ?? ""),
      mediaId: String(change.media?.id ?? ""),
      timestamp: change.created_time ?? new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function normalizeText(text: string): string {
  return text.trim().normalize("NFC").replace(/\s+/g, " ");
}
