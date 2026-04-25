#!/usr/bin/env tsx
/**
 * Weekly prompt drift check.
 * Compares golden test results against baseline.
 * Run: tsx scripts/prompt-drift-check.ts
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { classify } from "../services/amt-intel/src/classifier.js";
import { checkGuard } from "../services/amt-guard/src/policy.js";

const BASELINE_PATH = join(import.meta.dirname, "../tests/golden/.baseline.json");

interface Baseline {
  date: string;
  intentAccuracy: number;
  guardAccuracy: number;
  totalIntent: number;
  totalGuard: number;
}

function runIntentTests(): { correct: number; total: number } {
  const suite = JSON.parse(readFileSync(join(import.meta.dirname, "../tests/golden/intent-test-suite.json"), "utf8"));
  let correct = 0;
  for (const tc of suite) {
    const result = classify(tc.text, "test-brand");
    if (result.intent === tc.expectedIntent) correct++;
  }
  return { correct, total: suite.length };
}

function runGuardTests(): { correct: number; total: number } {
  const suite = JSON.parse(readFileSync(join(import.meta.dirname, "../tests/golden/guard-test-suite.json"), "utf8"));
  let correct = 0;
  for (const tc of suite) {
    const result = checkGuard({
      replyText: tc.replyText,
      originalComment: "test",
      intent: "general_question",
      brandId: "test-brand",
    });
    if (result.approved === tc.expectedApproved) correct++;
  }
  return { correct, total: suite.length };
}

function main() {
  console.log("=== Phoenix V2.0 — Prompt Drift Check ===\n");

  const intent = runIntentTests();
  const guard = runGuardTests();
  const intentAccuracy = (intent.correct / intent.total) * 100;
  const guardAccuracy = (guard.correct / guard.total) * 100;

  console.log(`Intent accuracy: ${intentAccuracy.toFixed(1)}% (${intent.correct}/${intent.total})`);
  console.log(`Guard accuracy:  ${guardAccuracy.toFixed(1)}% (${guard.correct}/${guard.total})`);

  // Compare against baseline
  if (existsSync(BASELINE_PATH)) {
    const baseline: Baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8"));
    const intentDelta = intentAccuracy - baseline.intentAccuracy;
    const guardDelta = guardAccuracy - baseline.guardAccuracy;

    console.log(`\nBaseline (${baseline.date}):`);
    console.log(`  Intent: ${baseline.intentAccuracy.toFixed(1)}% → ${intentAccuracy.toFixed(1)}% (${intentDelta >= 0 ? "+" : ""}${intentDelta.toFixed(1)}%)`);
    console.log(`  Guard:  ${baseline.guardAccuracy.toFixed(1)}% → ${guardAccuracy.toFixed(1)}% (${guardDelta >= 0 ? "+" : ""}${guardDelta.toFixed(1)}%)`);

    if (intentDelta < -3) console.log("\n🔴 ALERT: Intent accuracy dropped > 3%!");
    if (guardDelta < -3) console.log("\n🔴 ALERT: Guard accuracy dropped > 3%!");
    if (intentAccuracy < 75) console.log("\n🔴 CRITICAL: Intent accuracy < 75% — rollback recommended!");
    if (guardAccuracy < 85) console.log("\n🔴 CRITICAL: Guard accuracy < 85% — rollback recommended!");
  } else {
    console.log("\nNo baseline found. Creating baseline...");
  }

  // Save current as baseline
  const newBaseline: Baseline = {
    date: new Date().toISOString().slice(0, 10),
    intentAccuracy,
    guardAccuracy,
    totalIntent: intent.total,
    totalGuard: guard.total,
  };
  writeFileSync(BASELINE_PATH, JSON.stringify(newBaseline, null, 2));
  console.log(`\nBaseline saved to ${BASELINE_PATH}`);
  console.log("\n=== Done ===");
}

main();
