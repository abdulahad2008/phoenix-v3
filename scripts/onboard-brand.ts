#!/usr/bin/env tsx
/**
 * Phoenix V2.0 — Brand Onboarding Script
 * Creates brand workspace from template and registers with system.
 * Usage: tsx scripts/onboard-brand.ts <brand-slug> <brand-name>
 */

import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const TEMPLATE_DIR = join(import.meta.dirname, "../brands/_template");
const BRANDS_DIR = join(import.meta.dirname, "../brands");

interface BrandConfig {
  brand_id: string;
  brand_name: string;
  openclaw_port: number;
  channels: {
    instagram_comments: { enabled: boolean };
    instagram_dm: { enabled: boolean };
    telegram: { enabled: boolean };
  };
  llm: { max_cost_per_response: number; daily_budget: number };
  trust: { current_level: number; approved_count: number; auto_publish_min_quality: number };
  disclosure: { ai_disclosure_enabled: boolean; dm_first_message: string; opt_out_keyword: string };
  sales: { max_dm_messages: number; escalation_triggers: string[]; buyer_types: string[] };
}

function getNextPort(): number {
  // Start from 9001, increment for each existing brand
  const existingBrands = readdirSync(BRANDS_DIR)
    .filter((d: string) => d !== "_template" && !d.startsWith("."));
  return 9001 + existingBrands.length;
}

function createBrandWorkspace(slug: string, name: string): void {
  const brandDir = join(BRANDS_DIR, slug);

  if (existsSync(brandDir)) {
    console.error(`Brand directory already exists: ${brandDir}`);
    process.exit(1);
  }

  mkdirSync(brandDir, { recursive: true });

  // Copy and fill templates
  const templates = ["SOUL.md.template", "AGENTS.md.template", "TOOLS.md.template"];
  for (const tmpl of templates) {
    const templatePath = join(TEMPLATE_DIR, tmpl);
    if (!existsSync(templatePath)) {
      console.warn(`Template not found: ${tmpl}`);
      continue;
    }
    let content = readFileSync(templatePath, "utf8");
    content = content.replace(/\{\{BRAND_NAME\}\}/g, name);
    content = content.replace(/\{\{BRAND_ID\}\}/g, slug);
    content = content.replace(/\{\{BRAND_DESCRIPTION\}\}/g, `${name} brendining AI yordamchisi`);

    const outFile = tmpl.replace(".template", "");
    writeFileSync(join(brandDir, outFile), content);
  }

  // Create config.json
  const config: BrandConfig = {
    brand_id: slug,
    brand_name: name,
    openclaw_port: getNextPort(),
    channels: {
      instagram_comments: { enabled: true },
      instagram_dm: { enabled: true },
      telegram: { enabled: false },
    },
    llm: { max_cost_per_response: 0.03, daily_budget: 5.0 },
    trust: { current_level: 1, approved_count: 0, auto_publish_min_quality: 70 },
    disclosure: {
      ai_disclosure_enabled: true,
      dm_first_message: `Salom! Men ${name} AI yordamchisiman. Sizga qanday yordam beray?`,
      opt_out_keyword: "STOP",
    },
    sales: {
      max_dm_messages: 15,
      escalation_triggers: ["STOP", "operator", "menejer"],
      buyer_types: ["price_sensitive", "quality_focused", "urgent", "browser", "returning", "wholesale"],
    },
  };
  writeFileSync(join(brandDir, "config.json"), JSON.stringify(config, null, 2));

  // Create IDENTITY.md
  writeFileSync(join(brandDir, "IDENTITY.md"), `# ${name}\n\nBrand slug: ${slug}\nPlatform: Phoenix V2.0\nCreated: ${new Date().toISOString().slice(0, 10)}\n`);

  // Create USER.md
  writeFileSync(join(brandDir, "USER.md"), `# ${name} Target Audience\n\nO'zbekiston Instagram foydalanuvchilari.\nTil: O'zbek (lotin).\n`);
}

function main() {
  const slug = process.argv[2];
  const name = process.argv[3];

  if (!slug || !name) {
    console.log("Usage: tsx scripts/onboard-brand.ts <brand-slug> <brand-name>");
    console.log("Example: tsx scripts/onboard-brand.ts rent-market 'Rent Market'");
    process.exit(1);
  }

  // FIX(review): Validate slug format to prevent path traversal and invalid directory names.
  if (!/^[a-z0-9-]+$/.test(slug)) {
    console.error("Invalid slug: only lowercase letters, numbers, and hyphens allowed");
    process.exit(1);
  }

  console.log(`=== Phoenix V2.0 — Brand Onboarding ===`);
  console.log(`Slug: ${slug}`);
  console.log(`Name: ${name}`);
  console.log("");

  createBrandWorkspace(slug, name);

  console.log(`Brand workspace created: brands/${slug}/`);
  console.log(`   ├── SOUL.md`);
  console.log(`   ├── AGENTS.md`);
  console.log(`   ├── TOOLS.md`);
  console.log(`   ├── IDENTITY.md`);
  console.log(`   ├── USER.md`);
  console.log(`   └── config.json`);
  console.log("");
  console.log("Next steps:");
  console.log(`  1. Review and customize brands/${slug}/SOUL.md`);
  console.log(`  2. Add products to KB: POST /api/kb/${slug}/products`);
  console.log(`  3. Configure channels: POST /api/brands/${slug}/channels`);
  console.log(`  4. Spawn agent: POST /api/agents { brandId: "${slug}" }`);
  console.log("");
  console.log("=== Done ===");
}

main();
