import type { Conversation, ConversationStatus } from "./state-machine.js";

const conversations = new Map<string, Conversation>();

export function save(conv: Conversation): void {
  conversations.set(conv.id, conv);
}

export function get(id: string): Conversation | undefined {
  return conversations.get(id);
}

export function listByBrand(brandId: string): Conversation[] {
  return Array.from(conversations.values()).filter(
    (c) => c.brandId === brandId
  );
}

export function listByStatus(status: string): Conversation[] {
  return Array.from(conversations.values()).filter(
    (c) => c.status === status
  );
}

export function list(filters?: { brandId?: string; status?: string }): Conversation[] {
  let all = Array.from(conversations.values());
  if (filters?.brandId) {
    all = all.filter((c) => c.brandId === filters.brandId);
  }
  if (filters?.status) {
    all = all.filter((c) => c.status === filters.status);
  }
  return all;
}

export function reset(): void {
  conversations.clear();
}
