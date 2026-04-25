import { randomUUID } from "crypto";

export interface TranscriptMessage {
  id: string;
  conversationId: string;
  senderType: "ai" | "human" | "system";
  content: string;
  timestamp: string;
}

class TranscriptStore {
  private messages = new Map<string, TranscriptMessage[]>();

  addMessage(
    conversationId: string,
    senderType: "ai" | "human" | "system",
    content: string
  ): TranscriptMessage {
    const message: TranscriptMessage = {
      id: randomUUID(),
      conversationId,
      senderType,
      content,
      timestamp: new Date().toISOString(),
    };

    const existing = this.messages.get(conversationId) ?? [];
    existing.push(message);
    this.messages.set(conversationId, existing);

    return message;
  }

  getMessages(conversationId: string): TranscriptMessage[] {
    return this.messages.get(conversationId) ?? [];
  }

  getRecentMessages(conversationId: string, count: number): TranscriptMessage[] {
    const all = this.messages.get(conversationId) ?? [];
    return all.slice(-count);
  }

  reset(): void {
    this.messages.clear();
  }
}

export const transcriptStore = new TranscriptStore();
