import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export interface BrandConfig {
  brand_name: string;
  disclosure: {
    ai_disclosure_enabled: boolean;
    dm_first_message: string;
    opt_out_keyword: string;
  };
  sales: {
    max_dm_messages: number;
    escalation_triggers: string[];
  };
  llm: {
    max_cost_per_response: number;
    daily_budget: number;
  };
}

const cache = new Map<string, BrandConfig>();

export function loadBrandConfig(brandSlug: string): BrandConfig | null {
  if (cache.has(brandSlug)) return cache.get(brandSlug)!;

  const paths = [
    join(process.cwd(), `brands/${brandSlug}/config.json`),
    `/app/brands/${brandSlug}/config.json`,
    join(import.meta.dirname ?? "", `../../../../brands/${brandSlug}/config.json`),
  ];

  for (const p of paths) {
    try {
      if (existsSync(p)) {
        const config = JSON.parse(readFileSync(p, "utf-8")) as BrandConfig;
        cache.set(brandSlug, config);
        return config;
      }
    } catch {
      continue;
    }
  }
  return null;
}
