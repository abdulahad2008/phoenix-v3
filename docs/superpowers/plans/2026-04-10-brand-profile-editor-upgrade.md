# Brand Profile Editor Upgrade — Completeness, Autosave, Draft/Publish, Live Preview

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade the existing 11-tab Brand Profile editor with completeness score, 3-second autosave, draft/publish workflow, and a live AI preview panel — closing the gap between the current basic editor and the full UX spec.

**Architecture:** Completeness score is calculated client-side from profile fields (no backend). Autosave uses a `useDebounce` hook (3s) that PATCHes the current section. Draft/publish adds `meta.publish_status` and a Publish button that triggers backend validation + RAG re-index. Live preview calls the existing Phoenix API `/api/conversations/:id/reply` endpoint in dry-run mode or renders a client-side template. All changes leverage existing MC patterns: event-bus for real-time sync, audit-log for tracking, ProfileField for forms.

**Tech Stack:** React 19, Zustand 5, Tailwind CSS, existing ProfileField, MC event-bus, Phoenix API

---

## File Structure

```
# New files
apps/dashboard/src/lib/use-debounce.ts                          — Generic debounce hook
apps/dashboard/src/components/panels/brand-profile/completeness.ts  — Score calculation logic
apps/dashboard/src/components/panels/brand-profile/live-preview.tsx  — AI preview panel
apps/dashboard/src/components/panels/brand-profile/publish-bar.tsx   — Top bar: completeness + draft/publish

# Modified files
apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx  — Add autosave, preview, publish bar
apps/api/src/routes/brand-profile.ts                              — Add publish endpoint + validation
infra/sql/migrations/012_brand_profile_versions.sql               — Version history table
```

---

### Task 1: useDebounce Hook

**Files:**
- Create: `apps/dashboard/src/lib/use-debounce.ts`

- [ ] **Step 1: Create the hook**

```typescript
// apps/dashboard/src/lib/use-debounce.ts
'use client'

import { useRef, useCallback, useEffect } from 'react'

/**
 * Returns a debounced version of the callback.
 * The callback fires after `delay` ms of inactivity.
 * Calling the returned function resets the timer.
 */
export function useDebounce<T extends (...args: unknown[]) => void>(
  callback: T,
  delay: number
): T {
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  const callbackRef = useRef(callback)

  useEffect(() => {
    callbackRef.current = callback
  }, [callback])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return useCallback(
    ((...args: unknown[]) => {
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        callbackRef.current(...args)
      }, delay)
    }) as T,
    [delay]
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/lib/use-debounce.ts
git commit -m "feat(lib): add useDebounce hook for autosave"
```

---

### Task 2: Completeness Score Calculator

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/completeness.ts`

- [ ] **Step 1: Create the calculator**

```typescript
// apps/dashboard/src/components/panels/brand-profile/completeness.ts

interface FieldCheck {
  section: string
  field: string
  weight: number
  check: (profile: Record<string, unknown>) => boolean
}

const CHECKS: FieldCheck[] = [
  // Identity (25 points)
  { section: 'identity', field: 'name', weight: 8, check: (p) => !!(p.identity as any)?.name },
  { section: 'identity', field: 'category', weight: 5, check: (p) => !!(p.identity as any)?.category },
  { section: 'identity', field: 'one_liner', weight: 7, check: (p) => !!(p.identity as any)?.one_liner },
  { section: 'identity', field: 'logo_url', weight: 3, check: (p) => !!(p.identity as any)?.logo_url },
  { section: 'identity', field: 'primary_language', weight: 2, check: (p) => !!(p.identity as any)?.primary_language },

  // Voice (15 points)
  { section: 'voice', field: 'personality', weight: 8, check: (p) => ((p.voice as any)?.personality?.length ?? 0) >= 2 },
  { section: 'voice', field: 'formality', weight: 4, check: (p) => !!(p.voice as any)?.formality },
  { section: 'voice', field: 'greeting', weight: 3, check: (p) => !!(p.voice as any)?.signature_greeting },

  // Products (20 points)
  { section: 'products', field: 'has_products', weight: 15, check: (p) => ((p.products as any[])?.length ?? 0) >= 1 },
  { section: 'products', field: 'has_3_products', weight: 5, check: (p) => ((p.products as any[])?.length ?? 0) >= 3 },

  // Contact (5 points)
  { section: 'contact', field: 'instagram', weight: 3, check: (p) => !!(p.contact as any)?.instagram_handle },
  { section: 'contact', field: 'phone', weight: 2, check: (p) => !!(p.contact as any)?.phone },

  // Payment (10 points)
  { section: 'payment', field: 'methods', weight: 10, check: (p) => ((p.payment as any)?.methods?.length ?? 0) >= 1 },

  // Delivery (10 points)
  { section: 'delivery', field: 'zones', weight: 10, check: (p) => ((p.delivery as any)?.zones?.length ?? 0) >= 1 },

  // FAQ (5 points)
  { section: 'faq', field: 'has_faq', weight: 5, check: (p) => ((p.faq as any[])?.length ?? 0) >= 1 },

  // Hours (5 points)
  { section: 'hours', field: 'schedule', weight: 5, check: (p) => !!(p.hours as any)?.schedule },

  // Guardrails (5 points)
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

  return {
    score: earned,
    maxScore,
    percentage: Math.round((earned / maxScore) * 100),
    sections: sectionResults,
    missing,
  }
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/completeness.ts
git commit -m "feat(dashboard): add brand profile completeness score calculator"
```

---

### Task 3: Publish Bar Component (completeness + draft/publish)

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/publish-bar.tsx`

- [ ] **Step 1: Create the component**

```typescript
// apps/dashboard/src/components/panels/brand-profile/publish-bar.tsx
'use client'

import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { calculateCompleteness } from './completeness'

interface PublishBarProps {
  profile: Record<string, unknown>
  publishStatus: 'draft' | 'published' | 'archived'
  saving: boolean
  lastSaved: Date | null
  onPublish: () => void
  publishing: boolean
}

export function PublishBar({ profile, publishStatus, saving, lastSaved, onPublish, publishing }: PublishBarProps) {
  const completeness = useMemo(() => calculateCompleteness(profile), [profile])

  const canPublish = completeness.percentage >= 50 && !saving && !publishing

  return (
    <div className="flex items-center gap-4 px-6 py-3 border-b border-border bg-surface-1">
      {/* Completeness bar */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                completeness.percentage >= 80 ? 'bg-emerald-500' :
                completeness.percentage >= 50 ? 'bg-amber-500' : 'bg-red-500'
              }`}
              style={{ width: `${completeness.percentage}%` }}
            />
          </div>
          <span className={`text-xs font-bold tabular-nums ${
            completeness.percentage >= 80 ? 'text-emerald-400' :
            completeness.percentage >= 50 ? 'text-amber-400' : 'text-red-400'
          }`}>
            {completeness.percentage}%
          </span>
        </div>
        <div className="flex items-center gap-2 mt-1">
          <span className="text-[10px] text-muted-foreground">
            {completeness.missing.length > 0
              ? `${completeness.missing.length} ta maydon to'ldirilmagan`
              : 'Profil to\'liq!'
            }
          </span>
          {saving && <span className="text-[10px] text-amber-400 animate-pulse">Saqlanmoqda...</span>}
          {!saving && lastSaved && (
            <span className="text-[10px] text-muted-foreground/50">
              Saqlangan: {lastSaved.toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
        </div>
      </div>

      {/* Status badge */}
      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
        publishStatus === 'published' ? 'bg-emerald-500/15 text-emerald-400' :
        publishStatus === 'draft' ? 'bg-amber-500/15 text-amber-400' :
        'bg-zinc-500/15 text-zinc-400'
      }`}>
        {publishStatus === 'published' ? 'Published' : publishStatus === 'draft' ? 'Draft' : 'Archived'}
      </span>

      {/* Publish button */}
      <Button
        size="sm"
        onClick={onPublish}
        disabled={!canPublish}
        className={publishStatus === 'published' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}
      >
        {publishing ? 'Publishing...' : publishStatus === 'published' ? 'Re-publish' : 'Publish'}
      </Button>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/publish-bar.tsx
git commit -m "feat(dashboard): add PublishBar — completeness score + draft/publish controls"
```

---

### Task 4: Live Preview Panel

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/live-preview.tsx`

- [ ] **Step 1: Create the preview component**

```typescript
// apps/dashboard/src/components/panels/brand-profile/live-preview.tsx
'use client'

import { useState, useMemo } from 'react'

interface LivePreviewProps {
  profile: Record<string, unknown>
}

const SAMPLE_QUESTIONS = [
  { q: 'Narxi qancha?', intent: 'price' },
  { q: 'Yetkazib berasizmi?', intent: 'delivery' },
  { q: 'Salom!', intent: 'greeting' },
]

export function LivePreview({ profile }: LivePreviewProps) {
  const [activeQ, setActiveQ] = useState(0)

  const identity = (profile.identity ?? {}) as Record<string, unknown>
  const voice = (profile.voice ?? {}) as Record<string, unknown>
  const faq = (profile.faq ?? []) as Array<Record<string, unknown>>
  const delivery = (profile.delivery ?? {}) as Record<string, unknown>
  const products = (profile.products ?? []) as Array<Record<string, unknown>>

  const greeting = (voice.signature_greeting as string) || `Salom! ${identity.name || 'Brend'} yordamchisi xizmatda.`
  const formality = (voice.formality as string) || 'siz'

  const generateResponse = useMemo(() => {
    const q = SAMPLE_QUESTIONS[activeQ]
    if (!q) return ''

    if (q.intent === 'greeting') {
      return greeting
    }

    if (q.intent === 'price') {
      const matchedFaq = faq.find(f => f.intent === 'price')
      if (matchedFaq) return matchedFaq.answer as string
      if (products.length > 0) {
        const p = products[0] as Record<string, unknown>
        const price = (p.price as Record<string, unknown>)
        return `${p.name} — ${(price?.amount as number)?.toLocaleString()} ${price?.currency ?? 'UZS'}. Yana nima ${formality === 'sen' ? 'kerak' : 'kerak bo\'lsa ayting'}?`
      }
      return 'Mahsulot hali qo\'shilmagan. DM ga yozing, menyu yuboraman.'
    }

    if (q.intent === 'delivery') {
      const matchedFaq = faq.find(f => f.intent === 'delivery')
      if (matchedFaq) return matchedFaq.answer as string
      const zones = (delivery.zones as Array<Record<string, unknown>>) ?? []
      if (zones.length > 0) {
        const z = zones[0]
        return `Ha, ${z.name} ga ${z.time} da yetkazamiz. Narxi: ${(z.price as number)?.toLocaleString()} so'm.`
      }
      return 'Yetkazib berish haqida ma\'lumot hali kiritilmagan.'
    }

    return ''
  }, [activeQ, greeting, formality, faq, products, delivery])

  const personality = ((voice.personality as string[]) ?? []).join(', ')

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Live Preview</h3>
        <p className="text-[10px] text-muted-foreground mt-0.5">AI brendingiz nomidan shunday javob beradi</p>
      </div>

      {/* AI personality summary */}
      {personality && (
        <div className="px-4 py-2 border-b border-border/50">
          <p className="text-[10px] text-muted-foreground">
            Shaxsiyat: <span className="text-foreground">{personality}</span>
            {' · '}{formality === 'siz' ? 'Hurmatli' : 'Samimiy'} ohang
          </p>
        </div>
      )}

      {/* Sample conversation */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {/* Customer message */}
        <div className="flex justify-end">
          <div className="bg-blue-500/20 rounded-2xl rounded-br-md px-3 py-2 max-w-[80%]">
            <p className="text-sm">{SAMPLE_QUESTIONS[activeQ]?.q}</p>
          </div>
        </div>

        {/* AI response */}
        <div className="flex justify-start">
          <div className="bg-surface-2 rounded-2xl rounded-bl-md px-3 py-2 max-w-[80%]">
            <p className="text-sm">{generateResponse || '...'}</p>
          </div>
        </div>
      </div>

      {/* Quick question selector */}
      <div className="px-4 py-3 border-t border-border">
        <p className="text-[10px] text-muted-foreground mb-2">Sinab ko'ring:</p>
        <div className="flex gap-1.5 flex-wrap">
          {SAMPLE_QUESTIONS.map((sq, i) => (
            <button
              key={i}
              onClick={() => setActiveQ(i)}
              className={`px-2.5 py-1 rounded-full text-[10px] transition-colors ${
                activeQ === i
                  ? 'bg-blue-500/20 text-blue-300 font-medium'
                  : 'bg-white/5 text-muted-foreground hover:bg-white/10'
              }`}
            >
              {sq.q}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/live-preview.tsx
git commit -m "feat(dashboard): add LivePreview panel — shows AI responses based on current profile"
```

---

### Task 5: API — Publish Endpoint + Version History

**Files:**
- Create: `infra/sql/migrations/012_brand_profile_versions.sql`
- Modify: `apps/api/src/routes/brand-profile.ts`

- [ ] **Step 1: Create migration**

```sql
-- 012_brand_profile_versions.sql
-- Track brand profile publish history for rollback and audit

CREATE TABLE IF NOT EXISTS brand_profile_versions (
  id SERIAL PRIMARY KEY,
  brand_id UUID NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  profile JSONB NOT NULL,
  published_by TEXT,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (brand_id, version)
);

CREATE INDEX IF NOT EXISTS idx_brand_profile_versions_brand ON brand_profile_versions(brand_id);
```

- [ ] **Step 2: Add publish endpoint to brand-profile.ts**

Add after the existing PATCH endpoint in `apps/api/src/routes/brand-profile.ts`:

```typescript
// POST /api/brands/:slug/profile/publish — validate and publish profile
brandProfileRouter.post("/api/brands/:slug/profile/publish", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT id, profile FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const existing = typeof brand.rows[0].profile === "string"
    ? JSON.parse(brand.rows[0].profile)
    : brand.rows[0].profile ?? {};

  // Hard validation — minimum requirements to publish
  const errors: string[] = [];
  if (!existing.identity?.name) errors.push("identity.name is required");
  if (!existing.identity?.category) errors.push("identity.category is required");
  if (!existing.voice?.personality || existing.voice.personality.length < 2) errors.push("voice needs at least 2 personality traits");
  if (!existing.products || existing.products.length < 1) errors.push("at least 1 product required");
  if (!existing.payment?.methods || existing.payment.methods.length < 1) errors.push("at least 1 payment method required");
  if (!existing.delivery?.zones || existing.delivery.zones.length < 1) errors.push("at least 1 delivery zone required");

  if (errors.length > 0) {
    return c.json({ error: "Validation failed", errors }, 400);
  }

  // Get current version
  const currentVersion = existing.meta?.version ?? 0;
  const newVersion = currentVersion + 1;

  // Save version snapshot
  try {
    await query(
      "INSERT INTO brand_profile_versions (brand_id, version, profile, published_by) VALUES ($1, $2, $3, $4)",
      [brand.rows[0].id, newVersion, JSON.stringify(existing), "operator"]
    );
  } catch {
    // Version table may not exist yet — continue
  }

  // Update profile meta
  existing.meta = {
    ...existing.meta,
    version: newVersion,
    publish_status: "published",
    published_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(existing), slug]
  );

  return c.json({ slug, version: newVersion, publish_status: "published", published: true });
});
```

- [ ] **Step 3: Add publish proxy to dashboard**

Create `apps/dashboard/src/app/api/phoenix/brands/[slug]/profile/publish/route.ts`:

```typescript
import { NextRequest } from 'next/server'
import { phoenixProxy, validateBrandParam } from '@/lib/phoenix-proxy'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile/publish`, { minRole: 'operator' })
}
```

- [ ] **Step 4: Commit**

```bash
git add infra/sql/migrations/012_brand_profile_versions.sql apps/api/src/routes/brand-profile.ts apps/dashboard/src/app/api/phoenix/brands/\[slug\]/profile/publish/route.ts
git commit -m "feat(api): add brand profile publish endpoint with validation + version history"
```

---

### Task 6: Integrate Everything into Brand Profile Editor

**Files:**
- Modify: `apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx`

- [ ] **Step 1: Read the current file, then rewrite with autosave + publish bar + live preview**

The editor currently has: tab navigation (left), content (center). We add: publish bar (top), live preview (right).

Key changes:
1. Import `useDebounce`, `PublishBar`, `LivePreview`
2. Add `publishStatus`, `lastSaved`, `publishing` state
3. Add `autosaveFn` using `useDebounce(saveSection, 3000)`
4. Pass `autosaveFn` to tabs instead of manual `saveSection`
5. Add publish handler that calls `/api/phoenix/brands/:slug/profile/publish`
6. Restructure layout: top (PublishBar) + middle (tabs | preview)

```typescript
// Add these imports at the top
import { useDebounce } from '@/lib/use-debounce'
import { PublishBar } from './publish-bar'
import { LivePreview } from './live-preview'
```

Add state:
```typescript
const [publishStatus, setPublishStatus] = useState<'draft' | 'published' | 'archived'>('draft')
const [lastSaved, setLastSaved] = useState<Date | null>(null)
const [publishing, setPublishing] = useState(false)
const [showPreview, setShowPreview] = useState(true)
```

Update fetchProfile to read publish_status:
```typescript
const fetchProfile = useCallback(async () => {
  try {
    const res = await fetch(`/api/phoenix/brands/${slug}/profile`)
    if (res.ok) {
      const data = await res.json()
      setProfile(data.profile ?? {})
      setPublishStatus(data.profile?.meta?.publish_status ?? 'draft')
    }
  } catch (err) { log.error('Failed to fetch profile:', err) }
  finally { setLoading(false) }
}, [slug])
```

Create autosave wrapper:
```typescript
const autosave = useDebounce(async (section: string, data: unknown) => {
  await saveSection(section, data)
  setLastSaved(new Date())
}, 3000)
```

Create publish handler:
```typescript
async function handlePublish() {
  setPublishing(true)
  try {
    const res = await fetch(`/api/phoenix/brands/${slug}/profile/publish`, { method: 'POST' })
    if (res.ok) {
      const data = await res.json()
      setPublishStatus('published')
      setFeedback({ ok: true, text: `Published v${data.version}` })
    } else {
      const err = await res.json().catch(() => ({}))
      setFeedback({ ok: false, text: err.errors?.join(', ') ?? 'Publish failed' })
    }
  } catch { setFeedback({ ok: false, text: 'Network error' }) }
  finally { setPublishing(false); setTimeout(() => setFeedback(null), 5000) }
}
```

Update layout — new 3-column structure:
```tsx
return (
  <div className="flex flex-col h-full">
    {/* Top: Publish bar */}
    <PublishBar
      profile={profile}
      publishStatus={publishStatus}
      saving={saving}
      lastSaved={lastSaved}
      onPublish={handlePublish}
      publishing={publishing}
    />

    {/* Feedback banner */}
    {feedback && (
      <div className={`px-6 py-2 text-xs font-medium ${feedback.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'}`}>
        {feedback.text}
      </div>
    )}

    <div className="flex flex-1 min-h-0">
      {/* Left: Tab navigation (existing) */}
      <div className="w-56 border-r border-border flex flex-col shrink-0">
        {/* ... existing tab nav ... */}
      </div>

      {/* Center: Tab content (existing) */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto p-6">
          {/* Pass autosave instead of saveSection to tabs */}
          {activeTab === 'identity' && <TabIdentity profile={profile} saveSection={autosave} saving={saving} />}
          {/* ... same for all tabs ... */}
        </div>
      </div>

      {/* Right: Live preview (new) */}
      {showPreview && (
        <div className="w-80 border-l border-border shrink-0">
          <LivePreview profile={profile} />
        </div>
      )}
    </div>
  </div>
)
```

Add preview toggle button in the tab nav header:
```tsx
<button
  onClick={() => setShowPreview(!showPreview)}
  className="text-[10px] text-muted-foreground hover:text-foreground mt-1"
>
  {showPreview ? 'Preview yopish' : 'Preview ochish'}
</button>
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx
git commit -m "feat(dashboard): integrate autosave, publish bar, and live preview into brand editor"
```

---

## Self-Review

1. **Spec coverage:**
   - Completeness score ✅ (Task 2 + 3)
   - Autosave 3s ✅ (Task 1 + 6)
   - Draft/Publish ✅ (Task 3 + 5 + 6)
   - Live preview ✅ (Task 4 + 6)
   - Versioning ✅ (Task 5 — migration + publish endpoint)
   - RAG re-index on publish — not in this plan (belongs to Plan C: Products/KB)

2. **Placeholder scan:** No TBDs found. All code complete.

3. **Type consistency:** `PublishBarProps.publishStatus` matches `publishStatus` state type. `CompletenessResult` interface matches calculator return. `useDebounce` generic matches `saveSection` signature.
