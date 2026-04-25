#!/usr/bin/env tsx
/**
 * Phoenix V3.0 — Load Test
 * Tests API throughput and pipeline latency under load.
 */

const API_URL = process.env.API_URL ?? "https://api.elton.uz";
const CONCURRENT = 10;
const ITERATIONS = 50;

interface Result {
  endpoint: string;
  total: number;
  success: number;
  failed: number;
  avgMs: number;
  p95Ms: number;
  maxMs: number;
}

async function bench(name: string, fn: () => Promise<boolean>, concurrency: number, iterations: number): Promise<Result> {
  const latencies: number[] = [];
  let success = 0;
  let failed = 0;

  const batches = Math.ceil(iterations / concurrency);
  for (let b = 0; b < batches; b++) {
    const batchSize = Math.min(concurrency, iterations - b * concurrency);
    const promises = Array.from({ length: batchSize }, async () => {
      const start = Date.now();
      try {
        const ok = await fn();
        if (ok) success++; else failed++;
      } catch { failed++; }
      latencies.push(Date.now() - start);
    });
    await Promise.all(promises);
  }

  latencies.sort((a, b) => a - b);
  const avg = latencies.reduce((s, v) => s + v, 0) / latencies.length;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const max = latencies[latencies.length - 1] ?? 0;

  return { endpoint: name, total: iterations, success, failed, avgMs: Math.round(avg), p95Ms: p95, maxMs: max };
}

async function main() {
  console.log("=== Phoenix V3.0 — Load Test ===");
  console.log(`Target: ${API_URL}`);
  console.log(`Concurrency: ${CONCURRENT}, Iterations: ${ITERATIONS}`);
  console.log("");

  const results: Result[] = [];

  // Test 1: Health endpoint
  console.log("--- Health Endpoint ---");
  results.push(await bench("GET /health", async () => {
    const r = await fetch(`${API_URL}/health`, { signal: AbortSignal.timeout(5000) });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Test 2: Conversations list
  console.log("--- Conversations List ---");
  results.push(await bench("GET /api/conversations", async () => {
    const r = await fetch(`${API_URL}/api/conversations`, {
      headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
      signal: AbortSignal.timeout(10000),
    });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Test 3: Metrics endpoint
  console.log("--- Metrics ---");
  results.push(await bench("GET /api/metrics", async () => {
    const r = await fetch(`${API_URL}/api/metrics`, {
      headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
      signal: AbortSignal.timeout(10000),
    });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Test 4: Brands list
  console.log("--- Brands ---");
  results.push(await bench("GET /api/brands", async () => {
    const r = await fetch(`${API_URL}/api/brands`, {
      headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Test 5: Brand profile
  console.log("--- Brand Profile ---");
  results.push(await bench("GET /api/brands/wolteruz/profile", async () => {
    const r = await fetch(`${API_URL}/api/brands/wolteruz/profile`, {
      headers: { "X-Internal-Key": process.env.SESSION_SECRET ?? "internal" },
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Test 6: Webhook endpoint
  console.log("--- Webhook Verify ---");
  results.push(await bench("GET /api/webhooks/instagram (verify)", async () => {
    const r = await fetch(`${API_URL}/api/webhooks/instagram?hub.mode=subscribe&hub.verify_token=phoenix-v3-verify-2026&hub.challenge=test`, {
      signal: AbortSignal.timeout(5000),
    });
    return r.ok;
  }, CONCURRENT, ITERATIONS));

  // Print results
  console.log("");
  console.log("=== Results ===");
  console.log("| Endpoint | Total | OK | Fail | Avg(ms) | P95(ms) | Max(ms) |");
  console.log("|----------|-------|----|------|---------|---------|---------|");
  for (const r of results) {
    const status = r.failed === 0 ? "OK" : r.failed < r.total * 0.1 ? "WARN" : "FAIL";
    console.log(`| [${status}] ${r.endpoint} | ${r.total} | ${r.success} | ${r.failed} | ${r.avgMs} | ${r.p95Ms} | ${r.maxMs} |`);
  }

  const totalFailed = results.reduce((s, r) => s + r.failed, 0);
  const maxP95 = Math.max(...results.map(r => r.p95Ms));
  console.log("");
  if (totalFailed === 0 && maxP95 < 5000) {
    console.log("STATUS: LOAD TEST PASSED");
  } else if (totalFailed < ITERATIONS * 0.1) {
    console.log("STATUS: MOSTLY OK (some failures or high latency)");
  } else {
    console.log("STATUS: LOAD TEST FAILED");
    process.exit(1);
  }
}

main().catch(console.error);
