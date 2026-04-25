import { Queue, Worker, type Processor } from "bullmq";
import type { Redis } from "ioredis";

export interface QueueConfig {
  name: string;
  connection: Redis;
}

export function createQueue(config: QueueConfig): Queue {
  return new Queue(config.name, { connection: config.connection });
}

export function createWorker<T>(
  config: QueueConfig,
  processor: Processor<T>,
  concurrency = 1
): Worker<T> {
  return new Worker<T>(config.name, processor, {
    connection: config.connection,
    concurrency,
  });
}
