import { Worker, type Job } from "bullmq";
import type { Redis } from "ioredis";
import { createLogger } from "@phoenix/observability";
import { commentReplyPipeline, type PipelineInput } from "../pipelines/comment-reply.js";

const logger = createLogger("comment-worker");

export function createCommentWorker(connection: Redis): Worker<PipelineInput> {
  const worker = new Worker<PipelineInput>(
    "comment-reply",
    async (job: Job<PipelineInput>) => {
      logger.info({ jobId: job.id, commentId: job.data.commentId }, "Processing comment");
      const result = await commentReplyPipeline(job.data);
      logger.info({ jobId: job.id, status: result.status }, "Pipeline completed");
      return result;
    },
    { connection, concurrency: 5 },
  );

  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, error: error.message }, "Job failed — moving to DLQ");
  });

  worker.on("completed", (job) => {
    logger.info({ jobId: job.id }, "Job completed");
  });

  return worker;
}
