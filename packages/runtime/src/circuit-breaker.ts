export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  failureThreshold: number;
  cooldownMs: number;
  timeout: number;
}

export class CircuitBreaker {
  private _state: CircuitState = "CLOSED";
  private failureCount = 0;
  private lastFailureTime: number | null = null;
  private readonly options: CircuitBreakerOptions;

  constructor(options: CircuitBreakerOptions) {
    this.options = options;
  }

  get state(): CircuitState {
    if (
      this._state === "OPEN" &&
      this.lastFailureTime !== null &&
      Date.now() - this.lastFailureTime >= this.options.cooldownMs
    ) {
      this._state = "HALF_OPEN";
    }
    return this._state;
  }

  // FIX(review): implement timeout option via Promise.race — timeout triggers failure count
  async call<T>(fn: () => Promise<T>): Promise<T> {
    const currentState = this.state;

    if (currentState === "OPEN") {
      throw new Error("Circuit breaker is OPEN");
    }

    try {
      const resultPromise = fn();
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Circuit breaker timeout")), this.options.timeout);
      });
      const result = await Promise.race([resultPromise, timeoutPromise]);
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }

  private onSuccess(): void {
    this.failureCount = 0;
    this.lastFailureTime = null;
    this._state = "CLOSED";
  }

  private onFailure(): void {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    if (this._state === "HALF_OPEN" || this.failureCount >= this.options.failureThreshold) {
      this._state = "OPEN";
    }
  }
}
