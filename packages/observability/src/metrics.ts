import { metrics } from "@opentelemetry/api";
const METER_NAME = "phoenix";
function getMeter() { return metrics.getMeter(METER_NAME); }
export function createCounter(name: string, description: string) { return getMeter().createCounter(name, { description }); }
export function createHistogram(name: string, description: string) { return getMeter().createHistogram(name, { description }); }
export function createGauge(name: string, description: string) { return getMeter().createUpDownCounter(name, { description }); }
export const phoenixMetrics = {
  requestsTotal: () => createCounter("phoenix_requests_total", "Total requests processed"),
  requestDuration: () => createHistogram("phoenix_request_duration_seconds", "Request duration in seconds"),
  costPerResponse: () => createHistogram("phoenix_cost_per_response", "Cost per response in USD"),
  guardBlocks: () => createCounter("phoenix_guard_blocks_total", "Total guard blocks"),
  qualityScore: () => createHistogram("phoenix_quality_score", "Quality score distribution"),
  // Pipeline metrics
  pipelineJobsCompleted: () => createCounter("phoenix_pipeline_jobs_completed_total", "Total pipeline jobs completed successfully"),
  pipelineJobsFailed: () => createCounter("phoenix_pipeline_jobs_failed_total", "Total pipeline jobs that failed"),
  pipelinePersistenceErrors: () => createCounter("phoenix_pipeline_persistence_errors_total", "Conversation persistence failures in pipeline worker"),
};
