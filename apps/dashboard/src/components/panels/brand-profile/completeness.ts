interface FieldCheck {
  section: string
  field: string
  weight: number
  check: (profile: Record<string, unknown>) => boolean
}

const CHECKS: FieldCheck[] = [
  { section: 'identity', field: 'name', weight: 8, check: (p) => !!(p.identity as any)?.name },
  { section: 'identity', field: 'category', weight: 5, check: (p) => !!(p.identity as any)?.category },
  { section: 'identity', field: 'one_liner', weight: 7, check: (p) => !!(p.identity as any)?.one_liner },
  { section: 'identity', field: 'logo_url', weight: 3, check: (p) => !!(p.identity as any)?.logo_url },
  { section: 'identity', field: 'primary_language', weight: 2, check: (p) => !!(p.identity as any)?.primary_language },
  { section: 'voice', field: 'personality', weight: 8, check: (p) => ((p.voice as any)?.personality?.length ?? 0) >= 2 },
  { section: 'voice', field: 'formality', weight: 4, check: (p) => !!(p.voice as any)?.formality },
  { section: 'voice', field: 'greeting', weight: 3, check: (p) => !!(p.voice as any)?.signature_greeting },
  { section: 'products', field: 'has_products', weight: 15, check: (p) => ((p.products as any[])?.length ?? 0) >= 1 },
  { section: 'products', field: 'has_3_products', weight: 5, check: (p) => ((p.products as any[])?.length ?? 0) >= 3 },
  { section: 'contact', field: 'instagram', weight: 3, check: (p) => !!(p.contact as any)?.instagram_handle },
  { section: 'contact', field: 'phone', weight: 2, check: (p) => !!(p.contact as any)?.phone },
  { section: 'payment', field: 'methods', weight: 10, check: (p) => ((p.payment as any)?.methods?.length ?? 0) >= 1 },
  { section: 'delivery', field: 'zones', weight: 10, check: (p) => ((p.delivery as any)?.zones?.length ?? 0) >= 1 },
  { section: 'faq', field: 'has_faq', weight: 5, check: (p) => ((p.faq as any[])?.length ?? 0) >= 1 },
  { section: 'hours', field: 'schedule', weight: 5, check: (p) => !!(p.hours as any)?.schedule },
  { section: 'guardrails', field: 'topics', weight: 5, check: (p) => ((p.guardrails as any)?.forbidden_topics?.length ?? 0) >= 1 },
]

export interface CompletenessResult {
  score: number
  maxScore: number
  percentage: number
  sections: Record<string, { earned: number; max: number; percentage: number }>
  missing: { section: string; field: string; weight: number }[]
}

export function calculateCompleteness(profile: Record<string, unknown>): CompletenessResult {
  const maxScore = CHECKS.reduce((s, c) => s + c.weight, 0)
  let earned = 0
  const missing: CompletenessResult['missing'] = []
  const sections: Record<string, { earned: number; max: number }> = {}

  for (const check of CHECKS) {
    if (!sections[check.section]) sections[check.section] = { earned: 0, max: 0 }
    sections[check.section].max += check.weight

    if (check.check(profile)) {
      earned += check.weight
      sections[check.section].earned += check.weight
    } else {
      missing.push({ section: check.section, field: check.field, weight: check.weight })
    }
  }

  const sectionResults: CompletenessResult['sections'] = {}
  for (const [key, val] of Object.entries(sections)) {
    sectionResults[key] = { ...val, percentage: val.max > 0 ? Math.round((val.earned / val.max) * 100) : 0 }
  }

  return { score: earned, maxScore, percentage: Math.round((earned / maxScore) * 100), sections: sectionResults, missing }
}
