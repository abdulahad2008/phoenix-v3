export interface IdempotencyBackend {
  has(key: string): Promise<boolean>;
  set(key: string, ttlMs: number): Promise<void>;
}

class InMemoryBackend implements IdempotencyBackend {
  private store = new Map<string, number>();

  async has(key: string): Promise<boolean> {
    const expiry = this.store.get(key);
    if (expiry === undefined) return false;
    if (Date.now() > expiry) {
      this.store.delete(key);
      return false;
    }
    return true;
  }

  async set(key: string, ttlMs: number): Promise<void> {
    this.store.set(key, Date.now() + ttlMs);
  }
}

export class IdempotencyStore {
  private backend: IdempotencyBackend;
  private ttlMs: number;

  constructor(backend?: IdempotencyBackend, ttlMs = 86_400_000) {
    this.backend = backend ?? new InMemoryBackend();
    this.ttlMs = ttlMs;
  }

  async isDuplicate(key: string): Promise<boolean> {
    const exists = await this.backend.has(key);
    if (exists) return true;
    await this.backend.set(key, this.ttlMs);
    return false;
  }
}
