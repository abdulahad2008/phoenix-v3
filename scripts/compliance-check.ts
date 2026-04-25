#!/usr/bin/env tsx
/**
 * Phoenix V2.0 — Compliance Verification
 * Checks AI disclosure, privacy, data retention config.
 */

import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

let pass = 0, fail = 0;

function check(name: string, condition: boolean) {
  if (condition) { console.log(`  ✅ ${name}`); pass++; }
  else { console.log(`  ❌ ${name}`); fail++; }
}

console.log("=== Phoenix V2.0 — Compliance Check ===\n");

// AI Disclosure
console.log("--- AI Disclosure ---");
const brandDirs = ["brands/wolteruz", "brands/rent-market"];
for (const dir of brandDirs) {
  const configPath = join(import.meta.dirname, `../${dir}/config.json`);
  if (existsSync(configPath)) {
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    check(`${dir}: ai_disclosure_enabled`, config.disclosure?.ai_disclosure_enabled === true);
    check(`${dir}: dm_first_message set`, !!config.disclosure?.dm_first_message);
    check(`${dir}: opt_out_keyword set`, !!config.disclosure?.opt_out_keyword);
    check(`${dir}: trust_level = 1 (new brand)`, config.trust?.current_level === 1);
  }
}

// Privacy
console.log("--- Privacy & Data Retention ---");
check("Privacy policy template exists", existsSync(join(import.meta.dirname, "../docs/compliance/privacy-policy.md")));
check("AI disclosure guide exists", existsSync(join(import.meta.dirname, "../docs/compliance/ai-disclosure.md")));

// Guard
console.log("--- Safety ---");
check("Guard service exists", existsSync(join(import.meta.dirname, "../services/amt-guard/src/policy.ts")));
check("PII filter exists", existsSync(join(import.meta.dirname, "../services/amt-guard/src/pii-filter.ts")));
check("Prompts versioned", existsSync(join(import.meta.dirname, "../prompts/v1/guard-check.txt")));

// Summary
console.log(`\n=== Results: ${pass} passed, ${fail} failed ===`);
if (fail > 0) { console.log("STATUS: ❌ COMPLIANCE ISSUES"); process.exit(1); }
else console.log("STATUS: ✅ COMPLIANCE PASSED");
