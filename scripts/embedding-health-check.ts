#!/usr/bin/env tsx
/**
 * Embedding health check — validates RAG accuracy.
 * Run: tsx scripts/embedding-health-check.ts
 */

import { searchProducts } from "../services/amt-rag/src/retriever.js";

interface TestQuery {
  query: string;
  brandId: string;
  expectedProductId: string;
}

const testQueries: TestQuery[] = [
  { query: "kvartira Chilonzor", brandId: "rent-market", expectedProductId: "rm-1" },
  { query: "3 xonali kvartira", brandId: "rent-market", expectedProductId: "rm-2" },
  { query: "ofis", brandId: "rent-market", expectedProductId: "rm-3" },
  { query: "yuz kremi", brandId: "cosmo-beauty", expectedProductId: "cb-1" },
  { query: "lab bo'yoq", brandId: "cosmo-beauty", expectedProductId: "cb-2" },
  { query: "soch maskasi keratin", brandId: "cosmo-beauty", expectedProductId: "cb-3" },
  { query: "parfyum atir", brandId: "cosmo-beauty", expectedProductId: "cb-4" },
  { query: "ko'z krem", brandId: "cosmo-beauty", expectedProductId: "cb-5" },
];

function main() {
  console.log("=== Phoenix V2.0 — Embedding Health Check ===\n");

  let correct = 0;
  for (const tq of testQueries) {
    const results = searchProducts(tq.query, tq.brandId, 3);
    const found = results.some(r => r.id === tq.expectedProductId);
    if (found) {
      correct++;
      console.log(`✅ "${tq.query}" → found ${tq.expectedProductId}`);
    } else {
      console.log(`❌ "${tq.query}" → expected ${tq.expectedProductId}, got [${results.map(r => r.id).join(", ")}]`);
    }
  }

  const accuracy = (correct / testQueries.length) * 100;
  console.log(`\nRAG retrieval accuracy: ${accuracy.toFixed(1)}% (${correct}/${testQueries.length})`);

  if (accuracy < 70) console.log("🔴 ALERT: RAG accuracy < 70% — reindex recommended!");
  if (accuracy < 65) console.log("🔴 CRITICAL: RAG accuracy < 65% — immediate reindex!");

  console.log("\n=== Done ===");
}

main();
