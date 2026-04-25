# Secret Rotation + Brand Profile Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix critical security issue (hardcoded secrets in deploy.sh) and build the SP4 Brand Profile editor — the biggest feature gap in Phoenix V3.

**Architecture:** Brand profiles are stored as JSONB in a new `profile` column on the existing `brands` table (separate from operational `config`). The API gets profile CRUD endpoints. The dashboard gets a tabbed editor component with 11 tabs matching the brand-profile-schema.json spec. Each tab is a self-contained form that PATCHes its section independently.

**Tech Stack:** Hono (API), Next.js 16 + React 19 (dashboard), PostgreSQL (JSONB), Zod (validation), Tailwind CSS, Zustand 5

---

## File Structure

```
# New files
infra/sql/migrations/010_add_brand_profile.sql          — DB migration
apps/api/src/routes/brand-profile.ts                     — Profile CRUD API
apps/dashboard/src/app/api/phoenix/brands/[slug]/profile/route.ts  — Dashboard proxy
apps/dashboard/src/components/panels/brand-profile/      — Editor UI
  brand-profile-editor.tsx                               — Shell with tabs
  tab-identity.tsx                                       — Identity tab
  tab-contact.tsx                                        — Contact tab
  tab-voice.tsx                                          — Voice tab
  tab-hours.tsx                                          — Hours tab
  tab-products.tsx                                       — Products tab
  tab-promotions.tsx                                     — Promotions tab
  tab-payment.tsx                                        — Payment tab
  tab-delivery.tsx                                       — Delivery & Returns tab
  tab-faq.tsx                                            — FAQ & Objections tab
  tab-guardrails.tsx                                     — Guardrails tab
  tab-escalation.tsx                                     — Escalation tab
  profile-field.tsx                                      — Reusable form field component

# Modified files
scripts/deploy.sh:38-54                                  — Remove hardcoded secrets
apps/api/src/index.ts                                    — Mount profile router
apps/dashboard/src/components/panels/phoenix-brands-panel.tsx  — Add "Edit Profile" button
apps/dashboard/src/app/[[...panel]]/page.tsx:44,590      — Import + route for profile editor
```

---

## Task 1: Secret Rotation — Remove Hardcoded Secrets from deploy.sh

**Files:**
- Modify: `scripts/deploy.sh:38-54`
- Create: `scripts/.env.production.example`

- [ ] **Step 1: Create production env example file**

```bash
# scripts/.env.production.example
# Copy to scripts/.env.production and fill in real values
# NEVER commit the actual .env.production file
POSTGRES_PASSWORD=change-me-in-production
SESSION_SECRET=generate-with-openssl-rand-hex-32
JWT_SECRET=generate-with-openssl-rand-hex-32
GATEWAY_TOKEN=generate-with-openssl-rand-hex-16
MC_API_KEY=generate-with-openssl-rand-hex-32
```

- [ ] **Step 2: Update deploy.sh to read from local env file instead of hardcoding**

Replace lines 38-54 in `scripts/deploy.sh`:

```bash
# 2. Sync .env to server (secrets loaded from local file, never hardcoded)
echo "--- Syncing .env ---"
ENV_FILE="${SCRIPT_DIR}/.env.production"
if [ ! -f "$ENV_FILE" ]; then
  echo "ERROR: $ENV_FILE not found. Copy scripts/.env.production.example and fill in values."
  exit 1
fi
ssh $SERVER "
cd $COMPOSE_DIR
cp .env .env.backup.\$(date +%s) 2>/dev/null || true
"
# Upload base secrets
scp "$ENV_FILE" $SERVER:$COMPOSE_DIR/.env
# Append runtime secrets from running containers
ssh $SERVER "
cd $COMPOSE_DIR
for var in OPENROUTER_API_KEY META_VERIFY_TOKEN META_APP_SECRET META_ACCESS_TOKEN INSTAGRAM_BUSINESS_ACCOUNT_ID GOOGLE_SHEETS_SERVICE_ACCOUNT; do
  val=\$(docker exec ${PROJ}-amt-comms-1 printenv \$var 2>/dev/null || docker exec ${PROJ}-phoenix-pipeline-1 printenv \$var 2>/dev/null)
  [ -n \"\$val\" ] && echo \"\$var=\$val\" >> .env
done
MC_S=\$(grep MC_SECRET /etc/dokploy/compose/compose-parse-mobile-application-xsucl2/code/.env 2>/dev/null | cut -d= -f2)
echo \"MC_SECRET=\$MC_S\" >> .env
"
```

Also add `SCRIPT_DIR` near the top of the file (after line 9):

```bash
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
```

- [ ] **Step 3: Add .env.production to .gitignore**

Append to `.gitignore`:

```
scripts/.env.production
```

- [ ] **Step 4: Verify no secrets remain in tracked files**

Run: `grep -rn 'SESSION_SECRET\|JWT_SECRET\|GATEWAY_TOKEN\|MC_API_KEY\|POSTGRES_PASSWORD' scripts/deploy.sh`
Expected: No matches with actual secret values (only variable references like `$ENV_FILE`)

- [ ] **Step 5: Commit**

```bash
git add scripts/deploy.sh scripts/.env.production.example .gitignore
git commit -m "security: remove hardcoded secrets from deploy.sh

Secrets are now read from scripts/.env.production (gitignored).
Added scripts/.env.production.example as template.
IMPORTANT: Rotate all production secrets after this change."
```

---

## Task 2: DB Migration — Add Profile Column to Brands

**Files:**
- Create: `infra/sql/migrations/010_add_brand_profile.sql`

- [ ] **Step 1: Write the migration**

```sql
-- 010_add_brand_profile.sql
-- Add JSONB profile column to brands table for full brand profile data
-- Separate from operational 'config' column which stores channels/llm/trust settings

ALTER TABLE brands ADD COLUMN IF NOT EXISTS profile JSONB DEFAULT '{}';

-- Index for querying profile fields (e.g. filtering by category)
CREATE INDEX IF NOT EXISTS idx_brands_profile_gin ON brands USING gin (profile);

COMMENT ON COLUMN brands.profile IS 'Full brand profile (identity, contact, voice, products, etc.) per brand-profile-schema.json v1.0.0';
```

- [ ] **Step 2: Verify migration syntax**

Run: `cat infra/sql/migrations/010_add_brand_profile.sql`
Expected: Valid SQL with ALTER TABLE, CREATE INDEX, COMMENT

- [ ] **Step 3: Commit**

```bash
git add infra/sql/migrations/010_add_brand_profile.sql
git commit -m "feat(db): add profile JSONB column to brands table (migration 010)"
```

---

## Task 3: API — Brand Profile CRUD Endpoints

**Files:**
- Create: `apps/api/src/routes/brand-profile.ts`
- Modify: `apps/api/src/index.ts`

- [ ] **Step 1: Create the brand profile router**

```typescript
// apps/api/src/routes/brand-profile.ts
import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

export const brandProfileRouter = new Hono();

// GET /api/brands/:slug/profile — fetch full profile
brandProfileRouter.get("/api/brands/:slug/profile", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const result = await query(
    "SELECT id, slug, name, profile FROM brands WHERE slug = $1",
    [slug]
  );
  if (result.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const brand = result.rows[0];
  const profile = typeof brand.profile === "string"
    ? JSON.parse(brand.profile)
    : brand.profile ?? {};

  return c.json({ slug: brand.slug, name: brand.name, profile });
});

// PUT /api/brands/:slug/profile — replace entire profile
brandProfileRouter.put("/api/brands/:slug/profile", async (c) => {
  const slug = c.req.param("slug");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const brand = await query("SELECT id FROM brands WHERE slug = $1", [slug]);
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const body = await c.req.json();
  const profile = body.profile ?? body;

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(profile), slug]
  );

  return c.json({ slug, profile, updated: true });
});

// PATCH /api/brands/:slug/profile/:section — update one section
brandProfileRouter.patch("/api/brands/:slug/profile/:section", async (c) => {
  const slug = c.req.param("slug");
  const section = c.req.param("section");
  if (!isDbAvailable()) return c.json({ error: "Database required" }, 503);

  const VALID_SECTIONS = [
    "identity", "contact", "voice", "hours", "products", "collections",
    "promotions", "payment", "delivery", "return_policy", "faq",
    "objections", "differentiators", "guardrails", "escalation", "media_library",
  ];
  if (!VALID_SECTIONS.includes(section)) {
    return c.json({ error: `Invalid section: ${section}` }, 400);
  }

  const brand = await query(
    "SELECT id, profile FROM brands WHERE slug = $1",
    [slug]
  );
  if (brand.rows.length === 0) return c.json({ error: "Brand not found" }, 404);

  const existing = typeof brand.rows[0].profile === "string"
    ? JSON.parse(brand.rows[0].profile)
    : brand.rows[0].profile ?? {};

  const body = await c.req.json();
  existing[section] = body;

  // Update meta timestamp
  if (!existing.meta) existing.meta = {};
  existing.meta.updated_at = new Date().toISOString();

  await query(
    "UPDATE brands SET profile = $1, updated_at = NOW() WHERE slug = $2",
    [JSON.stringify(existing), slug]
  );

  return c.json({ slug, section, data: body, updated: true });
});
```

- [ ] **Step 2: Mount the router in index.ts**

Find the line where `brandsRouter` is mounted in `apps/api/src/index.ts` and add after it:

```typescript
import { brandProfileRouter } from "./routes/brand-profile.js";
// ... after brandsRouter mount:
app.route("/", brandProfileRouter);
```

- [ ] **Step 3: Test endpoints manually**

Run: `curl http://localhost:8080/api/brands/rent-market/profile`
Expected: `{"slug":"rent-market","name":"Rent Market","profile":{}}`

- [ ] **Step 4: Commit**

```bash
git add apps/api/src/routes/brand-profile.ts apps/api/src/index.ts
git commit -m "feat(api): add brand profile CRUD endpoints (GET/PUT/PATCH)"
```

---

## Task 4: Dashboard Proxy — Brand Profile Route

**Files:**
- Create: `apps/dashboard/src/app/api/phoenix/brands/[slug]/profile/route.ts`

- [ ] **Step 1: Create the proxy route**

```typescript
// apps/dashboard/src/app/api/phoenix/brands/[slug]/profile/route.ts
import { NextRequest } from 'next/server'
import { phoenixProxy, validateBrandParam } from '@/lib/phoenix-proxy'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile`)
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile`, { minRole: 'operator' })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid

  // Extract section from query param
  const { searchParams } = new URL(request.url)
  const section = searchParams.get('section')
  if (!section) {
    return phoenixProxy(request, `/api/brands/${slug}/profile`, { minRole: 'operator' })
  }
  return phoenixProxy(request, `/api/brands/${slug}/profile/${section}`, { minRole: 'operator' })
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/app/api/phoenix/brands/\[slug\]/profile/route.ts
git commit -m "feat(dashboard): add proxy route for brand profile API"
```

---

## Task 5: Reusable Form Field Component

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/profile-field.tsx`

- [ ] **Step 1: Create the field component**

This shared component handles text, textarea, select, number, toggle, and tag-list fields. Every tab reuses it.

```typescript
// apps/dashboard/src/components/panels/brand-profile/profile-field.tsx
'use client'

import { useState } from 'react'

interface BaseFieldProps {
  label: string
  hint?: string
  required?: boolean
  error?: string
}

interface TextFieldProps extends BaseFieldProps {
  type: 'text' | 'email' | 'url' | 'tel'
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  pattern?: string
}

interface TextareaFieldProps extends BaseFieldProps {
  type: 'textarea'
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  rows?: number
}

interface NumberFieldProps extends BaseFieldProps {
  type: 'number'
  value: number | undefined
  onChange: (v: number | undefined) => void
  min?: number
  max?: number
  step?: number
}

interface SelectFieldProps extends BaseFieldProps {
  type: 'select'
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}

interface ToggleFieldProps extends BaseFieldProps {
  type: 'toggle'
  value: boolean
  onChange: (v: boolean) => void
}

interface TagsFieldProps extends BaseFieldProps {
  type: 'tags'
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  maxItems?: number
}

export type ProfileFieldProps =
  | TextFieldProps
  | TextareaFieldProps
  | NumberFieldProps
  | SelectFieldProps
  | ToggleFieldProps
  | TagsFieldProps

export function ProfileField(props: ProfileFieldProps) {
  const { label, hint, required, error } = props

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {renderInput(props)}
      {hint && !error && <p className="text-[10px] text-muted-foreground">{hint}</p>}
      {error && <p className="text-[10px] text-red-400">{error}</p>}
    </div>
  )
}

function renderInput(props: ProfileFieldProps) {
  const base = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-accent"

  switch (props.type) {
    case 'text':
    case 'email':
    case 'url':
    case 'tel':
      return (
        <input
          type={props.type}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          pattern={props.pattern}
          className={base}
        />
      )

    case 'textarea':
      return (
        <textarea
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          rows={props.rows ?? 3}
          className={base + " resize-y"}
        />
      )

    case 'number':
      return (
        <input
          type="number"
          value={props.value ?? ''}
          onChange={(e) => props.onChange(e.target.value ? Number(e.target.value) : undefined)}
          min={props.min}
          max={props.max}
          step={props.step}
          className={base}
        />
      )

    case 'select':
      return (
        <select
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          className={base}
        >
          <option value="">—</option>
          {props.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )

    case 'toggle':
      return (
        <button
          type="button"
          role="switch"
          aria-checked={props.value}
          onClick={() => props.onChange(!props.value)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${props.value ? 'bg-emerald-500' : 'bg-zinc-600'}`}
        >
          <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${props.value ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      )

    case 'tags':
      return <TagsInput value={props.value} onChange={props.onChange} placeholder={props.placeholder} maxItems={props.maxItems} />
  }
}

function TagsInput({ value, onChange, placeholder, maxItems }: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  maxItems?: number
}) {
  const [input, setInput] = useState('')

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      const tag = input.trim()
      if (tag && !value.includes(tag) && (!maxItems || value.length < maxItems)) {
        onChange([...value, tag])
        setInput('')
      }
    }
    if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 min-h-[38px]">
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-0.5 text-xs text-accent">
          {tag}
          <button type="button" onClick={() => onChange(value.filter(t => t !== tag))} className="text-accent/50 hover:text-accent">&times;</button>
        </span>
      ))}
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={value.length === 0 ? placeholder : ''}
        className="flex-1 min-w-[80px] bg-transparent text-sm text-foreground outline-none"
      />
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/profile-field.tsx
git commit -m "feat(dashboard): add reusable ProfileField component for brand profile forms"
```

---

## Task 6: Brand Profile Editor Shell

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx`

- [ ] **Step 1: Create the tabbed editor shell**

```typescript
// apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx
'use client'

import { useState, useCallback, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'
import { TabIdentity } from './tab-identity'
import { TabContact } from './tab-contact'
import { TabVoice } from './tab-voice'
import { TabHours } from './tab-hours'
import { TabProducts } from './tab-products'
import { TabPromotions } from './tab-promotions'
import { TabPayment } from './tab-payment'
import { TabDelivery } from './tab-delivery'
import { TabFaq } from './tab-faq'
import { TabGuardrails } from './tab-guardrails'
import { TabEscalation } from './tab-escalation'

const log = createClientLogger('BrandProfileEditor')

const TABS = [
  { id: 'identity', label: 'Identity' },
  { id: 'contact', label: 'Contact' },
  { id: 'voice', label: 'Voice' },
  { id: 'hours', label: 'Hours' },
  { id: 'products', label: 'Products' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'payment', label: 'Payment' },
  { id: 'delivery', label: 'Delivery' },
  { id: 'faq', label: 'FAQ' },
  { id: 'guardrails', label: 'Guardrails' },
  { id: 'escalation', label: 'Escalation' },
] as const

type TabId = typeof TABS[number]['id']

interface BrandProfileEditorProps {
  slug: string
  brandName: string
  onBack: () => void
}

export function BrandProfileEditor({ slug, brandName, onBack }: BrandProfileEditorProps) {
  const [activeTab, setActiveTab] = useState<TabId>('identity')
  const [profile, setProfile] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch(`/api/phoenix/brands/${slug}/profile`)
      if (res.ok) {
        const data = await res.json()
        setProfile(data.profile ?? {})
      }
    } catch (err) {
      log.error('Failed to fetch profile:', err)
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => { fetchProfile() }, [fetchProfile])

  const saveSection = useCallback(async (section: string, data: unknown) => {
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/phoenix/brands/${slug}/profile?section=${section}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        setProfile((prev) => ({ ...prev, [section]: data }))
        setFeedback({ ok: true, text: 'Saved' })
      } else {
        const err = await res.json().catch(() => ({}))
        setFeedback({ ok: false, text: err.error ?? 'Save failed' })
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error' })
    } finally {
      setSaving(false)
      setTimeout(() => setFeedback(null), 3000)
    }
  }, [slug])

  if (loading) return <Loader variant="panel" />

  const tabProps = { profile, saveSection, saving }

  return (
    <div className="flex h-full">
      {/* Left sidebar — tab list */}
      <div className="w-56 border-r border-border flex flex-col">
        <div className="p-4 border-b border-border">
          <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
            &larr; Back to brands
          </button>
          <h2 className="text-sm font-bold mt-2">{brandName}</h2>
          <p className="text-[10px] text-muted-foreground">Brand Profile</p>
        </div>
        <div className="flex-1 overflow-y-auto py-1">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full text-left px-4 py-2 text-sm transition-all ${
                activeTab === tab.id
                  ? 'bg-accent/10 text-foreground font-medium border-l-2 border-l-accent'
                  : 'text-muted-foreground hover:text-foreground hover:bg-surface-1'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Right — active tab content */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-2xl mx-auto p-6">
          {/* Feedback banner */}
          {feedback && (
            <div className={`mb-4 px-3 py-2 rounded text-xs font-medium ${
              feedback.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
            }`}>
              {feedback.text}
            </div>
          )}

          {/* Tab content */}
          {activeTab === 'identity' && <TabIdentity {...tabProps} />}
          {activeTab === 'contact' && <TabContact {...tabProps} />}
          {activeTab === 'voice' && <TabVoice {...tabProps} />}
          {activeTab === 'hours' && <TabHours {...tabProps} />}
          {activeTab === 'products' && <TabProducts {...tabProps} />}
          {activeTab === 'promotions' && <TabPromotions {...tabProps} />}
          {activeTab === 'payment' && <TabPayment {...tabProps} />}
          {activeTab === 'delivery' && <TabDelivery {...tabProps} />}
          {activeTab === 'faq' && <TabFaq {...tabProps} />}
          {activeTab === 'guardrails' && <TabGuardrails {...tabProps} />}
          {activeTab === 'escalation' && <TabEscalation {...tabProps} />}
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/brand-profile-editor.tsx
git commit -m "feat(dashboard): add brand profile editor shell with 11-tab navigation"
```

---

## Task 7: Identity Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-identity.tsx`

- [ ] **Step 1: Create the Identity tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-identity.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const CATEGORIES = [
  { value: 'food', label: 'Oziq-ovqat' },
  { value: 'fashion', label: 'Moda' },
  { value: 'beauty', label: 'Go\'zallik' },
  { value: 'electronics', label: 'Elektronika' },
  { value: 'home', label: 'Uy-ro\'zg\'or' },
  { value: 'kids', label: 'Bolalar' },
  { value: 'service', label: 'Xizmat' },
  { value: 'education', label: 'Ta\'lim' },
  { value: 'health', label: 'Salomatlik' },
  { value: 'other', label: 'Boshqa' },
]

const LANGUAGES = [
  { value: 'uz-latin', label: 'O\'zbek (lotin)' },
  { value: 'uz-cyrillic', label: 'Ўзбек (кирилл)' },
  { value: 'ru', label: 'Русский' },
  { value: 'auto', label: 'Avtomatik' },
]

export function TabIdentity({ profile, saveSection, saving }: TabProps) {
  const identity = (profile.identity ?? {}) as Record<string, any>

  const [name, setName] = useState(identity.name ?? '')
  const [legalName, setLegalName] = useState(identity.legal_name ?? '')
  const [category, setCategory] = useState(identity.category ?? '')
  const [subcategory, setSubcategory] = useState(identity.subcategory ?? '')
  const [logoUrl, setLogoUrl] = useState(identity.logo_url ?? '')
  const [coverUrl, setCoverUrl] = useState(identity.cover_url ?? '')
  const [primaryColor, setPrimaryColor] = useState(identity.brand_colors?.primary ?? '#3B82F6')
  const [secondaryColor, setSecondaryColor] = useState(identity.brand_colors?.secondary ?? '#6366F1')
  const [oneLiner, setOneLiner] = useState(identity.one_liner ?? '')
  const [story, setStory] = useState(identity.story_short ?? '')
  const [foundedYear, setFoundedYear] = useState<number | undefined>(identity.founded_year)
  const [primaryLang, setPrimaryLang] = useState(identity.primary_language ?? 'uz-latin')
  const [supportedLangs, setSupportedLangs] = useState<string[]>(identity.supported_languages ?? ['uz-latin'])

  useEffect(() => {
    const i = (profile.identity ?? {}) as Record<string, any>
    setName(i.name ?? '')
    setLegalName(i.legal_name ?? '')
    setCategory(i.category ?? '')
    setSubcategory(i.subcategory ?? '')
    setLogoUrl(i.logo_url ?? '')
    setCoverUrl(i.cover_url ?? '')
    setPrimaryColor(i.brand_colors?.primary ?? '#3B82F6')
    setSecondaryColor(i.brand_colors?.secondary ?? '#6366F1')
    setOneLiner(i.one_liner ?? '')
    setStory(i.story_short ?? '')
    setFoundedYear(i.founded_year)
    setPrimaryLang(i.primary_language ?? 'uz-latin')
    setSupportedLangs(i.supported_languages ?? ['uz-latin'])
  }, [profile.identity])

  function handleSave() {
    saveSection('identity', {
      name,
      legal_name: legalName || undefined,
      category,
      subcategory: subcategory || undefined,
      logo_url: logoUrl || undefined,
      cover_url: coverUrl || undefined,
      brand_colors: { primary: primaryColor, secondary: secondaryColor },
      one_liner: oneLiner,
      story_short: story || undefined,
      founded_year: foundedYear,
      primary_language: primaryLang,
      supported_languages: supportedLangs,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Identity</h3>
        <p className="text-xs text-muted-foreground mt-1">Brand name, category, and visual identity</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Brand Name" value={name} onChange={setName} required placeholder="e.g. Rent Market" maxLength={60} />
        <ProfileField type="text" label="Legal Name" value={legalName} onChange={setLegalName} placeholder="e.g. Rent Market MCHJ" maxLength={120} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="select" label="Category" value={category} onChange={setCategory} required options={CATEGORIES} />
        <ProfileField type="text" label="Subcategory" value={subcategory} onChange={setSubcategory} placeholder="e.g. Ko'chmas mulk" maxLength={40} />
      </div>

      <ProfileField type="text" label="One-liner" value={oneLiner} onChange={setOneLiner} required placeholder="Bir qatorlik tavsif (10-160 belgi)" maxLength={160} hint="Instagram bio-da ko'rinadigan qisqa tavsif" />

      <ProfileField type="textarea" label="Brand Story" value={story} onChange={setStory} placeholder="Brend haqida qisqacha hikoya..." maxLength={600} rows={4} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="url" label="Logo URL" value={logoUrl} onChange={setLogoUrl} placeholder="https://..." />
        <ProfileField type="url" label="Cover URL" value={coverUrl} onChange={setCoverUrl} placeholder="https://..." />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">Primary Color</label>
          <div className="flex items-center gap-2">
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-8 w-8 rounded border border-border cursor-pointer" />
            <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-mono" />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">Secondary Color</label>
          <div className="flex items-center gap-2">
            <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-8 w-8 rounded border border-border cursor-pointer" />
            <input type="text" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-mono" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="select" label="Primary Language" value={primaryLang} onChange={setPrimaryLang} required options={LANGUAGES} />
        <ProfileField type="number" label="Founded Year" value={foundedYear} onChange={setFoundedYear} min={1900} max={2030} />
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || !name || !category || !oneLiner}>
          {saving ? 'Saving...' : 'Save Identity'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-identity.tsx
git commit -m "feat(dashboard): add Identity tab for brand profile editor"
```

---

## Task 8: Contact Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-contact.tsx`

- [ ] **Step 1: Create the Contact tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-contact.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Address {
  label: string
  city: string
  district: string
  street: string
  lat?: number
  lng?: number
  is_pickup_point: boolean
}

export function TabContact({ profile, saveSection, saving }: TabProps) {
  const contact = (profile.contact ?? {}) as Record<string, any>

  const [phone, setPhone] = useState(contact.phone ?? '')
  const [phoneSecondary, setPhoneSecondary] = useState(contact.phone_secondary ?? '')
  const [email, setEmail] = useState(contact.email ?? '')
  const [website, setWebsite] = useState(contact.website ?? '')
  const [instagram, setInstagram] = useState(contact.instagram_handle ?? '')
  const [telegram, setTelegram] = useState(contact.telegram_handle ?? '')
  const [telegramChannel, setTelegramChannel] = useState(contact.telegram_channel ?? '')
  const [addresses, setAddresses] = useState<Address[]>(contact.addresses ?? [])

  useEffect(() => {
    const c = (profile.contact ?? {}) as Record<string, any>
    setPhone(c.phone ?? '')
    setPhoneSecondary(c.phone_secondary ?? '')
    setEmail(c.email ?? '')
    setWebsite(c.website ?? '')
    setInstagram(c.instagram_handle ?? '')
    setTelegram(c.telegram_handle ?? '')
    setTelegramChannel(c.telegram_channel ?? '')
    setAddresses(c.addresses ?? [])
  }, [profile.contact])

  function addAddress() {
    setAddresses([...addresses, { label: '', city: 'Toshkent', district: '', street: '', is_pickup_point: false }])
  }

  function updateAddress(idx: number, field: keyof Address, value: unknown) {
    setAddresses(addresses.map((a, i) => i === idx ? { ...a, [field]: value } : a))
  }

  function removeAddress(idx: number) {
    setAddresses(addresses.filter((_, i) => i !== idx))
  }

  function handleSave() {
    saveSection('contact', {
      phone: phone || undefined,
      phone_secondary: phoneSecondary || undefined,
      email: email || undefined,
      website: website || undefined,
      instagram_handle: instagram || undefined,
      telegram_handle: telegram || undefined,
      telegram_channel: telegramChannel || undefined,
      addresses: addresses.length > 0 ? addresses : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Contact</h3>
        <p className="text-xs text-muted-foreground mt-1">Phone, email, social media, and addresses</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="tel" label="Phone" value={phone} onChange={setPhone} placeholder="+998901234567" hint="Format: +998XXXXXXXXX" />
        <ProfileField type="tel" label="Secondary Phone" value={phoneSecondary} onChange={setPhoneSecondary} placeholder="+998..." />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="email" label="Email" value={email} onChange={setEmail} placeholder="info@brand.uz" />
        <ProfileField type="url" label="Website" value={website} onChange={setWebsite} placeholder="https://brand.uz" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Instagram" value={instagram} onChange={setInstagram} placeholder="@brandname" />
        <ProfileField type="text" label="Telegram" value={telegram} onChange={setTelegram} placeholder="@brandname" />
      </div>

      <ProfileField type="text" label="Telegram Channel" value={telegramChannel} onChange={setTelegramChannel} placeholder="@brandchannel" />

      {/* Addresses */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Addresses</label>
          <button type="button" onClick={addAddress} className="text-xs text-accent hover:underline">+ Add address</button>
        </div>
        {addresses.map((addr, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Address {idx + 1}</span>
              <button type="button" onClick={() => removeAddress(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="Label" value={addr.label} onChange={(v) => updateAddress(idx, 'label', v)} placeholder="Asosiy ofis" />
              <ProfileField type="text" label="City" value={addr.city} onChange={(v) => updateAddress(idx, 'city', v)} placeholder="Toshkent" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="District" value={addr.district} onChange={(v) => updateAddress(idx, 'district', v)} placeholder="Chilonzor" />
              <ProfileField type="text" label="Street" value={addr.street} onChange={(v) => updateAddress(idx, 'street', v)} placeholder="Bunyodkor 1" />
            </div>
            <ProfileField type="toggle" label="Pickup Point" value={addr.is_pickup_point} onChange={(v) => updateAddress(idx, 'is_pickup_point', v)} />
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Contact'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-contact.tsx
git commit -m "feat(dashboard): add Contact tab for brand profile editor"
```

---

## Task 9: Voice Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-voice.tsx`

- [ ] **Step 1: Create the Voice tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-voice.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface ToneExample {
  scenario: string
  good: string
  bad: string
}

export function TabVoice({ profile, saveSection, saving }: TabProps) {
  const voice = (profile.voice ?? {}) as Record<string, any>

  const [personality, setPersonality] = useState<string[]>(voice.personality ?? [])
  const [formality, setFormality] = useState(voice.formality ?? 'siz')
  const [sentenceMax, setSentenceMax] = useState<number | undefined>(voice.sentence_max ?? 3)
  const [emojiPolicy, setEmojiPolicy] = useState(voice.emoji_policy ?? 'minimal')
  const [emojiWhitelist, setEmojiWhitelist] = useState<string[]>(voice.emoji_whitelist ?? [])
  const [lovedWords, setLovedWords] = useState<string[]>(voice.loved_words ?? [])
  const [forbiddenWords, setForbiddenWords] = useState<string[]>(voice.forbidden_words ?? [])
  const [greeting, setGreeting] = useState(voice.signature_greeting ?? '')
  const [closing, setClosing] = useState(voice.signature_closing ?? '')
  const [toneExamples, setToneExamples] = useState<ToneExample[]>(voice.tone_examples ?? [])

  useEffect(() => {
    const v = (profile.voice ?? {}) as Record<string, any>
    setPersonality(v.personality ?? [])
    setFormality(v.formality ?? 'siz')
    setSentenceMax(v.sentence_max ?? 3)
    setEmojiPolicy(v.emoji_policy ?? 'minimal')
    setEmojiWhitelist(v.emoji_whitelist ?? [])
    setLovedWords(v.loved_words ?? [])
    setForbiddenWords(v.forbidden_words ?? [])
    setGreeting(v.signature_greeting ?? '')
    setClosing(v.signature_closing ?? '')
    setToneExamples(v.tone_examples ?? [])
  }, [profile.voice])

  function addToneExample() {
    setToneExamples([...toneExamples, { scenario: '', good: '', bad: '' }])
  }

  function updateToneExample(idx: number, field: keyof ToneExample, value: string) {
    setToneExamples(toneExamples.map((t, i) => i === idx ? { ...t, [field]: value } : t))
  }

  function removeToneExample(idx: number) {
    setToneExamples(toneExamples.filter((_, i) => i !== idx))
  }

  function handleSave() {
    saveSection('voice', {
      personality,
      formality,
      sentence_max: sentenceMax,
      emoji_policy: emojiPolicy,
      emoji_whitelist: emojiWhitelist.length > 0 ? emojiWhitelist : undefined,
      loved_words: lovedWords.length > 0 ? lovedWords : undefined,
      forbidden_words: forbiddenWords.length > 0 ? forbiddenWords : undefined,
      signature_greeting: greeting || undefined,
      signature_closing: closing || undefined,
      tone_examples: toneExamples.length > 0 ? toneExamples : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Voice</h3>
        <p className="text-xs text-muted-foreground mt-1">AI ning gaplashish uslubi va shaxsiyati</p>
      </div>

      <ProfileField type="tags" label="Personality Traits" value={personality} onChange={setPersonality} required placeholder="samimiy, professional, yordam beruvchi..." maxItems={5} hint="2-5 ta xususiyat (masalan: samimiy, ishbilarmon, quvnoq)" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ProfileField type="select" label="Formality" value={formality} onChange={setFormality} required options={[
          { value: 'siz', label: 'Siz (hurmatli)' },
          { value: 'sen', label: 'Sen (samimiy)' },
        ]} />
        <ProfileField type="number" label="Max Sentences" value={sentenceMax} onChange={setSentenceMax} min={1} max={6} hint="Har bir javobdagi max gap soni" />
        <ProfileField type="select" label="Emoji Policy" value={emojiPolicy} onChange={setEmojiPolicy} options={[
          { value: 'none', label: 'Yo\'q' },
          { value: 'minimal', label: 'Minimal' },
          { value: 'moderate', label: 'O\'rtacha' },
          { value: 'heavy', label: 'Ko\'p' },
        ]} />
      </div>

      <ProfileField type="tags" label="Emoji Whitelist" value={emojiWhitelist} onChange={setEmojiWhitelist} placeholder="Ruxsat berilgan emojilar..." maxItems={10} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="tags" label="Loved Words" value={lovedWords} onChange={setLovedWords} placeholder="Yoqtiradigan so'zlar..." maxItems={20} hint="AI ko'p ishlatadigan so'zlar" />
        <ProfileField type="tags" label="Forbidden Words" value={forbiddenWords} onChange={setForbiddenWords} placeholder="Taqiqlangan so'zlar..." maxItems={30} hint="AI hech qachon ishlatmaydigan so'zlar" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Signature Greeting" value={greeting} onChange={setGreeting} placeholder="Salom! Sizga qanday yordam beray?" maxLength={200} />
        <ProfileField type="text" label="Signature Closing" value={closing} onChange={setClosing} placeholder="Yana savollaringiz bo'lsa, yozing!" maxLength={200} />
      </div>

      {/* Tone Examples */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Tone Examples</label>
          <button type="button" onClick={addToneExample} className="text-xs text-accent hover:underline">+ Add example</button>
        </div>
        {toneExamples.map((ex, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Example {idx + 1}</span>
              <button type="button" onClick={() => removeToneExample(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <ProfileField type="text" label="Scenario" value={ex.scenario} onChange={(v) => updateToneExample(idx, 'scenario', v)} placeholder="Mijoz narx so'raganda..." />
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="textarea" label="Good Response" value={ex.good} onChange={(v) => updateToneExample(idx, 'good', v)} placeholder="To'g'ri javob..." rows={2} />
              <ProfileField type="textarea" label="Bad Response" value={ex.bad} onChange={(v) => updateToneExample(idx, 'bad', v)} placeholder="Noto'g'ri javob..." rows={2} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || personality.length < 2}>
          {saving ? 'Saving...' : 'Save Voice'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-voice.tsx
git commit -m "feat(dashboard): add Voice tab for brand profile editor"
```

---

## Task 10: Hours Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-hours.tsx`

- [ ] **Step 1: Create the Hours tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-hours.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface DaySchedule {
  is_open: boolean
  open: string
  close: string
}

const DAYS = [
  { key: 'mon', label: 'Dushanba' },
  { key: 'tue', label: 'Seshanba' },
  { key: 'wed', label: 'Chorshanba' },
  { key: 'thu', label: 'Payshanba' },
  { key: 'fri', label: 'Juma' },
  { key: 'sat', label: 'Shanba' },
  { key: 'sun', label: 'Yakshanba' },
] as const

const DEFAULT_DAY: DaySchedule = { is_open: true, open: '09:00', close: '18:00' }

export function TabHours({ profile, saveSection, saving }: TabProps) {
  const hours = (profile.hours ?? {}) as Record<string, any>

  const [timezone, setTimezone] = useState(hours.timezone ?? 'Asia/Tashkent')
  const [ai247, setAi247] = useState(hours.ai_24_7 ?? true)
  const [outOfHoursMsg, setOutOfHoursMsg] = useState(hours.out_of_hours_message ?? '')
  const [schedule, setSchedule] = useState<Record<string, DaySchedule>>(() => {
    const s: Record<string, DaySchedule> = {}
    for (const d of DAYS) {
      s[d.key] = hours.schedule?.[d.key] ?? { ...DEFAULT_DAY }
    }
    return s
  })

  useEffect(() => {
    const h = (profile.hours ?? {}) as Record<string, any>
    setTimezone(h.timezone ?? 'Asia/Tashkent')
    setAi247(h.ai_24_7 ?? true)
    setOutOfHoursMsg(h.out_of_hours_message ?? '')
    const s: Record<string, DaySchedule> = {}
    for (const d of DAYS) {
      s[d.key] = h.schedule?.[d.key] ?? { ...DEFAULT_DAY }
    }
    setSchedule(s)
  }, [profile.hours])

  function updateDay(key: string, field: keyof DaySchedule, value: unknown) {
    setSchedule((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }))
  }

  function handleSave() {
    saveSection('hours', {
      timezone,
      schedule,
      ai_24_7: ai247,
      out_of_hours_message: outOfHoursMsg || undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Hours</h3>
        <p className="text-xs text-muted-foreground mt-1">Ish vaqti va AI rejimi</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="select" label="Timezone" value={timezone} onChange={setTimezone} options={[
          { value: 'Asia/Tashkent', label: 'Asia/Tashkent (UTC+5)' },
          { value: 'Asia/Samarkand', label: 'Asia/Samarkand (UTC+5)' },
          { value: 'Europe/Moscow', label: 'Europe/Moscow (UTC+3)' },
        ]} />
        <ProfileField type="toggle" label="AI 24/7" value={ai247} onChange={setAi247} hint="AI ish vaqtidan tashqarida ham javob bersinmi?" />
      </div>

      {!ai247 && (
        <ProfileField type="textarea" label="Out-of-hours Message" value={outOfHoursMsg} onChange={setOutOfHoursMsg} placeholder="Hozir ish vaqti emas. Ertaga 09:00 da javob beramiz." maxLength={300} rows={2} />
      )}

      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Weekly Schedule</label>
        <div className="rounded-lg border border-border overflow-hidden">
          {DAYS.map(({ key, label }) => (
            <div key={key} className={`flex items-center gap-3 px-3 py-2 ${key !== 'sun' ? 'border-b border-border/50' : ''}`}>
              <button
                type="button"
                onClick={() => updateDay(key, 'is_open', !schedule[key].is_open)}
                className={`w-4 h-4 rounded border ${schedule[key].is_open ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-500'}`}
              />
              <span className="text-sm w-24">{label}</span>
              {schedule[key].is_open ? (
                <div className="flex items-center gap-2 text-sm">
                  <input type="time" value={schedule[key].open} onChange={(e) => updateDay(key, 'open', e.target.value)} className="rounded border border-border bg-background px-2 py-1 text-sm" />
                  <span className="text-muted-foreground">—</span>
                  <input type="time" value={schedule[key].close} onChange={(e) => updateDay(key, 'close', e.target.value)} className="rounded border border-border bg-background px-2 py-1 text-sm" />
                </div>
              ) : (
                <span className="text-xs text-muted-foreground">Yopiq</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Hours'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-hours.tsx
git commit -m "feat(dashboard): add Hours tab for brand profile editor"
```

---

## Task 11: Products Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-products.tsx`

- [ ] **Step 1: Create the Products tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-products.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Product {
  id: string
  name: string
  short_desc: string
  price: { amount: number; currency: string; unit: string }
  is_active: boolean
  is_featured: boolean
  tags: string[]
}

const CURRENCIES = [
  { value: 'UZS', label: 'UZS (so\'m)' },
  { value: 'USD', label: 'USD' },
]

const UNITS = [
  { value: 'dona', label: 'Dona' },
  { value: 'kg', label: 'Kg' },
  { value: 'g', label: 'Gramm' },
  { value: 'litr', label: 'Litr' },
  { value: 'porsiya', label: 'Porsiya' },
  { value: 'oy', label: 'Oylik' },
  { value: 'soat', label: 'Soatlik' },
  { value: 'metr', label: 'Metr' },
  { value: 'set', label: 'To\'plam' },
]

function newProduct(): Product {
  return {
    id: crypto.randomUUID().slice(0, 8),
    name: '',
    short_desc: '',
    price: { amount: 0, currency: 'UZS', unit: 'dona' },
    is_active: true,
    is_featured: false,
    tags: [],
  }
}

export function TabProducts({ profile, saveSection, saving }: TabProps) {
  const [products, setProducts] = useState<Product[]>(() =>
    (profile.products as Product[] ?? []).length > 0 ? profile.products as Product[] : []
  )
  const [editIdx, setEditIdx] = useState<number | null>(null)

  useEffect(() => {
    setProducts((profile.products as Product[] ?? []).length > 0 ? profile.products as Product[] : [])
  }, [profile.products])

  function addProduct() {
    const p = newProduct()
    setProducts([...products, p])
    setEditIdx(products.length)
  }

  function updateProduct(idx: number, updates: Partial<Product>) {
    setProducts(products.map((p, i) => i === idx ? { ...p, ...updates } : p))
  }

  function removeProduct(idx: number) {
    setProducts(products.filter((_, i) => i !== idx))
    if (editIdx === idx) setEditIdx(null)
  }

  function handleSave() {
    saveSection('products', products.filter(p => p.name))
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">Products</h3>
          <p className="text-xs text-muted-foreground mt-1">{products.length} ta mahsulot</p>
        </div>
        <Button variant="outline" size="sm" onClick={addProduct}>+ Add Product</Button>
      </div>

      {products.length === 0 && (
        <div className="text-center py-12 text-muted-foreground/50">
          <p className="text-sm">Hali mahsulot qo'shilmagan</p>
          <button onClick={addProduct} className="text-xs text-accent hover:underline mt-2">Birinchi mahsulotni qo'shing</button>
        </div>
      )}

      <div className="space-y-2">
        {products.map((product, idx) => (
          <div key={product.id} className="rounded-lg border border-border overflow-hidden">
            {/* Header row — always visible */}
            <div
              className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-surface-1 transition-colors"
              onClick={() => setEditIdx(editIdx === idx ? null : idx)}
            >
              <span className={`w-2 h-2 rounded-full ${product.is_active ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
              <span className="flex-1 text-sm font-medium">{product.name || '(nomsiz)'}</span>
              <span className="text-xs text-muted-foreground">
                {product.price.amount > 0 ? `${product.price.amount.toLocaleString()} ${product.price.currency}` : '—'}
              </span>
              <span className="text-xs text-muted-foreground">{editIdx === idx ? '▲' : '▼'}</span>
            </div>

            {/* Expanded edit form */}
            {editIdx === idx && (
              <div className="px-4 pb-4 pt-2 border-t border-border/50 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ProfileField type="text" label="Name" value={product.name} onChange={(v) => updateProduct(idx, { name: v })} required placeholder="Mahsulot nomi" maxLength={120} />
                  <ProfileField type="text" label="Description" value={product.short_desc} onChange={(v) => updateProduct(idx, { short_desc: v })} placeholder="Qisqa tavsif" maxLength={200} />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <ProfileField type="number" label="Price" value={product.price.amount} onChange={(v) => updateProduct(idx, { price: { ...product.price, amount: v ?? 0 } })} min={0} />
                  <ProfileField type="select" label="Currency" value={product.price.currency} onChange={(v) => updateProduct(idx, { price: { ...product.price, currency: v } })} options={CURRENCIES} />
                  <ProfileField type="select" label="Unit" value={product.price.unit} onChange={(v) => updateProduct(idx, { price: { ...product.price, unit: v } })} options={UNITS} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <ProfileField type="toggle" label="Active" value={product.is_active} onChange={(v) => updateProduct(idx, { is_active: v })} />
                  <ProfileField type="toggle" label="Featured" value={product.is_featured} onChange={(v) => updateProduct(idx, { is_featured: v })} />
                </div>
                <ProfileField type="tags" label="Tags" value={product.tags} onChange={(v) => updateProduct(idx, { tags: v })} placeholder="Tag qo'shing..." />
                <div className="flex justify-end">
                  <button type="button" onClick={() => removeProduct(idx)} className="text-xs text-red-400 hover:underline">Remove product</button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Products'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-products.tsx
git commit -m "feat(dashboard): add Products tab for brand profile editor"
```

---

## Task 12: Promotions Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-promotions.tsx`

- [ ] **Step 1: Create the Promotions tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-promotions.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Promotion {
  id: string
  name: string
  description: string
  type: string
  value: number | undefined
  promo_code: string
  is_active: boolean
  announce_in_dm: boolean
}

const PROMO_TYPES = [
  { value: 'percentage', label: 'Foiz chegirma' },
  { value: 'fixed_amount', label: 'Qat\'iy summa' },
  { value: 'buy_x_get_y', label: 'X olsang Y bepul' },
  { value: 'bundle', label: 'To\'plam' },
  { value: 'free_delivery', label: 'Bepul yetkazish' },
  { value: 'gift', label: 'Sovg\'a' },
]

function newPromo(): Promotion {
  return { id: crypto.randomUUID().slice(0, 8), name: '', description: '', type: 'percentage', value: undefined, promo_code: '', is_active: true, announce_in_dm: false }
}

export function TabPromotions({ profile, saveSection, saving }: TabProps) {
  const [promos, setPromos] = useState<Promotion[]>(profile.promotions as Promotion[] ?? [])

  useEffect(() => {
    setPromos(profile.promotions as Promotion[] ?? [])
  }, [profile.promotions])

  function addPromo() { setPromos([...promos, newPromo()]) }
  function updatePromo(idx: number, updates: Partial<Promotion>) { setPromos(promos.map((p, i) => i === idx ? { ...p, ...updates } : p)) }
  function removePromo(idx: number) { setPromos(promos.filter((_, i) => i !== idx)) }

  function handleSave() { saveSection('promotions', promos.filter(p => p.name)) }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">Promotions</h3>
          <p className="text-xs text-muted-foreground mt-1">{promos.length} ta aksiya</p>
        </div>
        <Button variant="outline" size="sm" onClick={addPromo}>+ Add Promotion</Button>
      </div>

      {promos.length === 0 && (
        <div className="text-center py-12 text-muted-foreground/50">
          <p className="text-sm">Hali aksiya qo'shilmagan</p>
        </div>
      )}

      {promos.map((promo, idx) => (
        <div key={promo.id} className="rounded-lg border border-border p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Aksiya {idx + 1}</span>
            <button type="button" onClick={() => removePromo(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ProfileField type="text" label="Name" value={promo.name} onChange={(v) => updatePromo(idx, { name: v })} required placeholder="Yozgi chegirma" maxLength={80} />
            <ProfileField type="select" label="Type" value={promo.type} onChange={(v) => updatePromo(idx, { type: v })} options={PROMO_TYPES} />
          </div>
          <ProfileField type="textarea" label="Description" value={promo.description} onChange={(v) => updatePromo(idx, { description: v })} placeholder="Aksiya shartlari..." maxLength={400} rows={2} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <ProfileField type="number" label="Value" value={promo.value} onChange={(v) => updatePromo(idx, { value: v })} min={0} hint="Chegirma miqdori (% yoki summa)" />
            <ProfileField type="text" label="Promo Code" value={promo.promo_code} onChange={(v) => updatePromo(idx, { promo_code: v })} placeholder="SUMMER2026" />
            <div className="flex gap-4">
              <ProfileField type="toggle" label="Active" value={promo.is_active} onChange={(v) => updatePromo(idx, { is_active: v })} />
              <ProfileField type="toggle" label="DM da e'lon" value={promo.announce_in_dm} onChange={(v) => updatePromo(idx, { announce_in_dm: v })} />
            </div>
          </div>
        </div>
      ))}

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Promotions'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-promotions.tsx
git commit -m "feat(dashboard): add Promotions tab for brand profile editor"
```

---

## Task 13: Payment Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-payment.tsx`

- [ ] **Step 1: Create the Payment tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-payment.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const PAYMENT_METHODS = [
  { key: 'click', label: 'Click' },
  { key: 'payme', label: 'Payme' },
  { key: 'uzum', label: 'Uzum Bank' },
  { key: 'humo', label: 'Humo' },
  { key: 'uzcard', label: 'UzCard' },
  { key: 'visa', label: 'Visa/Mastercard' },
  { key: 'cash_on_delivery', label: 'Naqd (yetkazishda)' },
  { key: 'bank_transfer', label: 'Bank o\'tkazmasi' },
]

const INSTALLMENT_PROVIDERS = [
  { key: 'alif', label: 'Alif Nasiya' },
  { key: 'uzum_nasiya', label: 'Uzum Nasiya' },
  { key: 'anor', label: 'Anor Nasiya' },
  { key: 'intercard', label: 'Intercard' },
]

export function TabPayment({ profile, saveSection, saving }: TabProps) {
  const payment = (profile.payment ?? {}) as Record<string, any>

  const [methods, setMethods] = useState<string[]>(payment.methods ?? ['cash_on_delivery'])
  const [prepaymentRequired, setPrepaymentRequired] = useState(payment.prepayment_required ?? false)
  const [prepaymentPct, setPrepaymentPct] = useState<number | undefined>(payment.prepayment_percentage)
  const [installmentAvailable, setInstallmentAvailable] = useState(payment.installment?.available ?? false)
  const [installmentProviders, setInstallmentProviders] = useState<string[]>(payment.installment?.providers ?? [])
  const [maxMonths, setMaxMonths] = useState<number | undefined>(payment.installment?.max_months)
  const [minAmount, setMinAmount] = useState<number | undefined>(payment.installment?.min_amount)
  const [invoiceAvailable, setInvoiceAvailable] = useState(payment.invoice_available ?? false)

  useEffect(() => {
    const p = (profile.payment ?? {}) as Record<string, any>
    setMethods(p.methods ?? ['cash_on_delivery'])
    setPrepaymentRequired(p.prepayment_required ?? false)
    setPrepaymentPct(p.prepayment_percentage)
    setInstallmentAvailable(p.installment?.available ?? false)
    setInstallmentProviders(p.installment?.providers ?? [])
    setMaxMonths(p.installment?.max_months)
    setMinAmount(p.installment?.min_amount)
    setInvoiceAvailable(p.invoice_available ?? false)
  }, [profile.payment])

  function toggleMethod(key: string) {
    setMethods(methods.includes(key) ? methods.filter(m => m !== key) : [...methods, key])
  }

  function toggleInstallmentProvider(key: string) {
    setInstallmentProviders(installmentProviders.includes(key) ? installmentProviders.filter(p => p !== key) : [...installmentProviders, key])
  }

  function handleSave() {
    saveSection('payment', {
      methods,
      prepayment_required: prepaymentRequired,
      prepayment_percentage: prepaymentRequired ? prepaymentPct : undefined,
      installment: installmentAvailable ? {
        available: true,
        providers: installmentProviders,
        max_months: maxMonths,
        min_amount: minAmount,
      } : { available: false },
      invoice_available: invoiceAvailable,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Payment</h3>
        <p className="text-xs text-muted-foreground mt-1">To'lov usullari va nasiya</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Payment Methods <span className="text-red-400">*</span></label>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {PAYMENT_METHODS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleMethod(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${
                methods.includes(key)
                  ? 'border-accent bg-accent/10 text-accent font-medium'
                  : 'border-border text-muted-foreground hover:border-accent/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="toggle" label="Prepayment Required" value={prepaymentRequired} onChange={setPrepaymentRequired} />
        {prepaymentRequired && (
          <ProfileField type="number" label="Prepayment %" value={prepaymentPct} onChange={setPrepaymentPct} min={0} max={100} />
        )}
      </div>

      <div className="space-y-3">
        <ProfileField type="toggle" label="Installment (Nasiya)" value={installmentAvailable} onChange={setInstallmentAvailable} />
        {installmentAvailable && (
          <div className="ml-4 space-y-3 border-l-2 border-accent/20 pl-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {INSTALLMENT_PROVIDERS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleInstallmentProvider(key)}
                  className={`rounded-md border px-3 py-2 text-xs transition-all ${
                    installmentProviders.includes(key)
                      ? 'border-accent bg-accent/10 text-accent font-medium'
                      : 'border-border text-muted-foreground hover:border-accent/50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <ProfileField type="number" label="Max Months" value={maxMonths} onChange={setMaxMonths} min={1} max={36} />
              <ProfileField type="number" label="Min Amount (UZS)" value={minAmount} onChange={setMinAmount} min={0} />
            </div>
          </div>
        )}
      </div>

      <ProfileField type="toggle" label="Invoice Available" value={invoiceAvailable} onChange={setInvoiceAvailable} hint="Yuridik shaxslar uchun schyot-faktura" />

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || methods.length === 0}>
          {saving ? 'Saving...' : 'Save Payment'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-payment.tsx
git commit -m "feat(dashboard): add Payment tab for brand profile editor"
```

---

## Task 14: Delivery Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-delivery.tsx`

- [ ] **Step 1: Create the Delivery & Returns tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-delivery.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Zone {
  id: string
  name: string
  regions: string[]
  price: number | undefined
  time: string
  method: string
  min_order: number | undefined
}

function newZone(): Zone {
  return { id: crypto.randomUUID().slice(0, 8), name: '', regions: [], price: undefined, time: '', method: '', min_order: undefined }
}

export function TabDelivery({ profile, saveSection, saving }: TabProps) {
  const delivery = (profile.delivery ?? {}) as Record<string, any>
  const returnPolicy = (profile.return_policy ?? {}) as Record<string, any>

  const [zones, setZones] = useState<Zone[]>(delivery.zones ?? [])
  const [freeThreshold, setFreeThreshold] = useState<number | undefined>(delivery.free_delivery_threshold)
  const [pickupAvailable, setPickupAvailable] = useState(delivery.pickup?.available ?? false)
  const [pickupAddress, setPickupAddress] = useState(delivery.pickup?.address ?? '')
  const [pickupHours, setPickupHours] = useState(delivery.pickup?.hours ?? '')
  const [expressAvailable, setExpressAvailable] = useState(delivery.express_available ?? false)
  const [trackingAvailable, setTrackingAvailable] = useState(delivery.tracking_available ?? false)

  const [returnAvailable, setReturnAvailable] = useState(returnPolicy.available ?? false)
  const [returnDays, setReturnDays] = useState<number | undefined>(returnPolicy.days)
  const [returnConditions, setReturnConditions] = useState(returnPolicy.conditions ?? '')
  const [returnExceptions, setReturnExceptions] = useState<string[]>(returnPolicy.exceptions ?? [])

  useEffect(() => {
    const d = (profile.delivery ?? {}) as Record<string, any>
    const r = (profile.return_policy ?? {}) as Record<string, any>
    setZones(d.zones ?? [])
    setFreeThreshold(d.free_delivery_threshold)
    setPickupAvailable(d.pickup?.available ?? false)
    setPickupAddress(d.pickup?.address ?? '')
    setPickupHours(d.pickup?.hours ?? '')
    setExpressAvailable(d.express_available ?? false)
    setTrackingAvailable(d.tracking_available ?? false)
    setReturnAvailable(r.available ?? false)
    setReturnDays(r.days)
    setReturnConditions(r.conditions ?? '')
    setReturnExceptions(r.exceptions ?? [])
  }, [profile.delivery, profile.return_policy])

  function addZone() { setZones([...zones, newZone()]) }
  function updateZone(idx: number, updates: Partial<Zone>) { setZones(zones.map((z, i) => i === idx ? { ...z, ...updates } : z)) }
  function removeZone(idx: number) { setZones(zones.filter((_, i) => i !== idx)) }

  async function handleSave() {
    await saveSection('delivery', {
      zones: zones.filter(z => z.name),
      free_delivery_threshold: freeThreshold,
      pickup: pickupAvailable ? { available: true, address: pickupAddress, hours: pickupHours } : { available: false },
      express_available: expressAvailable,
      tracking_available: trackingAvailable,
    })
    await saveSection('return_policy', {
      available: returnAvailable,
      days: returnDays,
      conditions: returnConditions || undefined,
      exceptions: returnExceptions.length > 0 ? returnExceptions : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Delivery & Returns</h3>
        <p className="text-xs text-muted-foreground mt-1">Yetkazish zonalari va qaytarish siyosati</p>
      </div>

      {/* Delivery Zones */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Delivery Zones</label>
          <button type="button" onClick={addZone} className="text-xs text-accent hover:underline">+ Add zone</button>
        </div>
        {zones.map((zone, idx) => (
          <div key={zone.id} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Zone {idx + 1}</span>
              <button type="button" onClick={() => removeZone(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="Name" value={zone.name} onChange={(v) => updateZone(idx, { name: v })} required placeholder="Toshkent shahar" />
              <ProfileField type="text" label="Time" value={zone.time} onChange={(v) => updateZone(idx, { time: v })} required placeholder="1-2 kun" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="number" label="Price (UZS)" value={zone.price} onChange={(v) => updateZone(idx, { price: v })} min={0} />
              <ProfileField type="text" label="Method" value={zone.method} onChange={(v) => updateZone(idx, { method: v })} placeholder="Kuryer" />
            </div>
            <ProfileField type="tags" label="Regions" value={zone.regions} onChange={(v) => updateZone(idx, { regions: v })} placeholder="Viloyat qo'shing..." />
          </div>
        ))}
      </div>

      <ProfileField type="number" label="Free Delivery Threshold (UZS)" value={freeThreshold} onChange={setFreeThreshold} min={0} hint="Shu summadan yuqori buyurtmalarga bepul yetkazish" />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ProfileField type="toggle" label="Pickup Available" value={pickupAvailable} onChange={setPickupAvailable} />
        <ProfileField type="toggle" label="Express Available" value={expressAvailable} onChange={setExpressAvailable} />
        <ProfileField type="toggle" label="Tracking Available" value={trackingAvailable} onChange={setTrackingAvailable} />
      </div>

      {pickupAvailable && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 ml-4 border-l-2 border-accent/20 pl-4">
          <ProfileField type="text" label="Pickup Address" value={pickupAddress} onChange={setPickupAddress} placeholder="Chilonzor, 1-kvartal" />
          <ProfileField type="text" label="Pickup Hours" value={pickupHours} onChange={setPickupHours} placeholder="09:00-18:00" />
        </div>
      )}

      {/* Return Policy */}
      <div className="border-t border-border pt-6 space-y-4">
        <h4 className="text-sm font-bold">Return Policy</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ProfileField type="toggle" label="Returns Available" value={returnAvailable} onChange={setReturnAvailable} />
          {returnAvailable && <ProfileField type="number" label="Return Days" value={returnDays} onChange={setReturnDays} min={0} max={365} />}
        </div>
        {returnAvailable && (
          <>
            <ProfileField type="textarea" label="Conditions" value={returnConditions} onChange={setReturnConditions} placeholder="Qaytarish shartlari..." maxLength={500} rows={2} />
            <ProfileField type="tags" label="Exceptions" value={returnExceptions} onChange={setReturnExceptions} placeholder="Qaytarib bo'lmaydigan tovarlar..." />
          </>
        )}
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Delivery & Returns'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-delivery.tsx
git commit -m "feat(dashboard): add Delivery & Returns tab for brand profile editor"
```

---

## Task 15: FAQ & Objections Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-faq.tsx`

- [ ] **Step 1: Create the FAQ tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-faq.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface FaqItem {
  id: string
  question: string
  question_aliases: string[]
  answer: string
  intent: string
  channel: string
  redirect_to_dm: boolean
  is_active: boolean
}

interface Objection {
  id: string
  trigger: string
  trigger_keywords: string[]
  response: string
  fallback: string
  max_retries: number | undefined
}

const INTENTS = [
  { value: 'price', label: 'Narx' },
  { value: 'delivery', label: 'Yetkazish' },
  { value: 'payment', label: 'To\'lov' },
  { value: 'stock', label: 'Mavjudlik' },
  { value: 'location', label: 'Manzil' },
  { value: 'hours', label: 'Ish vaqti' },
  { value: 'return', label: 'Qaytarish' },
  { value: 'warranty', label: 'Kafolat' },
  { value: 'other', label: 'Boshqa' },
]

const CHANNELS = [
  { value: 'both', label: 'Ikkalasida' },
  { value: 'comment_only', label: 'Faqat izoh' },
  { value: 'dm_only', label: 'Faqat DM' },
]

const FALLBACKS = [
  { value: 'escalate', label: 'Operatorga uzatish' },
  { value: 'stop_pushing', label: 'To\'xtatish' },
  { value: 'offer_alternative', label: 'Muqobil taklif' },
]

function newFaq(): FaqItem {
  return { id: crypto.randomUUID().slice(0, 8), question: '', question_aliases: [], answer: '', intent: 'other', channel: 'both', redirect_to_dm: false, is_active: true }
}

function newObjection(): Objection {
  return { id: crypto.randomUUID().slice(0, 8), trigger: '', trigger_keywords: [], response: '', fallback: 'stop_pushing', max_retries: 1 }
}

export function TabFaq({ profile, saveSection, saving }: TabProps) {
  const [faqs, setFaqs] = useState<FaqItem[]>(profile.faq as FaqItem[] ?? [])
  const [objections, setObjections] = useState<Objection[]>(profile.objections as Objection[] ?? [])

  useEffect(() => {
    setFaqs(profile.faq as FaqItem[] ?? [])
    setObjections(profile.objections as Objection[] ?? [])
  }, [profile.faq, profile.objections])

  function addFaq() { setFaqs([...faqs, newFaq()]) }
  function updateFaq(idx: number, updates: Partial<FaqItem>) { setFaqs(faqs.map((f, i) => i === idx ? { ...f, ...updates } : f)) }
  function removeFaq(idx: number) { setFaqs(faqs.filter((_, i) => i !== idx)) }

  function addObjection() { setObjections([...objections, newObjection()]) }
  function updateObjection(idx: number, updates: Partial<Objection>) { setObjections(objections.map((o, i) => i === idx ? { ...o, ...updates } : o)) }
  function removeObjection(idx: number) { setObjections(objections.filter((_, i) => i !== idx)) }

  async function handleSave() {
    await saveSection('faq', faqs.filter(f => f.question && f.answer))
    await saveSection('objections', objections.filter(o => o.trigger && o.response))
  }

  return (
    <div className="space-y-6">
      {/* FAQ Section */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">FAQ</h3>
          <p className="text-xs text-muted-foreground mt-1">{faqs.length} ta savol-javob</p>
        </div>
        <Button variant="outline" size="sm" onClick={addFaq}>+ Add FAQ</Button>
      </div>

      {faqs.map((faq, idx) => (
        <div key={faq.id} className="rounded-lg border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">FAQ {idx + 1}</span>
            <div className="flex gap-3">
              <ProfileField type="toggle" label="" value={faq.is_active} onChange={(v) => updateFaq(idx, { is_active: v })} />
              <button type="button" onClick={() => removeFaq(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
          </div>
          <ProfileField type="text" label="Question" value={faq.question} onChange={(v) => updateFaq(idx, { question: v })} required placeholder="Yetkazish qancha turadi?" maxLength={200} />
          <ProfileField type="tags" label="Question Aliases" value={faq.question_aliases} onChange={(v) => updateFaq(idx, { question_aliases: v })} placeholder="Muqobil savollar..." maxItems={8} />
          <ProfileField type="textarea" label="Answer" value={faq.answer} onChange={(v) => updateFaq(idx, { answer: v })} required placeholder="Javob matni..." maxLength={600} rows={3} />
          <div className="grid grid-cols-3 gap-3">
            <ProfileField type="select" label="Intent" value={faq.intent} onChange={(v) => updateFaq(idx, { intent: v })} options={INTENTS} />
            <ProfileField type="select" label="Channel" value={faq.channel} onChange={(v) => updateFaq(idx, { channel: v })} options={CHANNELS} />
            <ProfileField type="toggle" label="Redirect to DM" value={faq.redirect_to_dm} onChange={(v) => updateFaq(idx, { redirect_to_dm: v })} />
          </div>
        </div>
      ))}

      {/* Objections Section */}
      <div className="border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold">Objections</h4>
            <p className="text-xs text-muted-foreground mt-1">Mijoz e'tirozlariga javoblar</p>
          </div>
          <Button variant="outline" size="sm" onClick={addObjection}>+ Add Objection</Button>
        </div>
      </div>

      {objections.map((obj, idx) => (
        <div key={obj.id} className="rounded-lg border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Objection {idx + 1}</span>
            <button type="button" onClick={() => removeObjection(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
          </div>
          <ProfileField type="text" label="Trigger" value={obj.trigger} onChange={(v) => updateObjection(idx, { trigger: v })} required placeholder="Qimmat, arzon joydan topaman" />
          <ProfileField type="tags" label="Trigger Keywords" value={obj.trigger_keywords} onChange={(v) => updateObjection(idx, { trigger_keywords: v })} placeholder="qimmat, arzon..." />
          <ProfileField type="textarea" label="Response" value={obj.response} onChange={(v) => updateObjection(idx, { response: v })} required placeholder="Javob matni..." maxLength={400} rows={2} />
          <div className="grid grid-cols-2 gap-3">
            <ProfileField type="select" label="Fallback" value={obj.fallback} onChange={(v) => updateObjection(idx, { fallback: v })} options={FALLBACKS} />
            <ProfileField type="number" label="Max Retries" value={obj.max_retries} onChange={(v) => updateObjection(idx, { max_retries: v })} min={0} max={5} />
          </div>
        </div>
      ))}

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save FAQ & Objections'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-faq.tsx
git commit -m "feat(dashboard): add FAQ & Objections tab for brand profile editor"
```

---

## Task 16: Guardrails Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-guardrails.tsx`

- [ ] **Step 1: Create the Guardrails tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-guardrails.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const FORBIDDEN_TOPICS = [
  { key: 'politics', label: 'Siyosat' },
  { key: 'religion', label: 'Din' },
  { key: 'competitors', label: 'Raqobatchilar' },
  { key: 'medical_advice', label: 'Tibbiy maslahat' },
  { key: 'legal_advice', label: 'Huquqiy maslahat' },
  { key: 'adult', label: 'Kattalar kontenti' },
]

export function TabGuardrails({ profile, saveSection, saving }: TabProps) {
  const guardrails = (profile.guardrails ?? {}) as Record<string, any>
  const differentiators = (profile.differentiators ?? []) as string[]

  const [mustNeverSay, setMustNeverSay] = useState<string[]>(guardrails.must_never_say ?? [])
  const [forbiddenTopics, setForbiddenTopics] = useState<string[]>(guardrails.forbidden_topics ?? [])
  const [competitorsBlocklist, setCompetitorsBlocklist] = useState<string[]>(guardrails.competitors_blocklist ?? [])
  const [aiDisclosureEnabled, setAiDisclosureEnabled] = useState(guardrails.ai_disclosure?.enabled ?? true)
  const [aiDisclosureText, setAiDisclosureText] = useState(guardrails.ai_disclosure?.text ?? '')
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(guardrails.max_discount_authority)
  const [diffs, setDiffs] = useState<string[]>(differentiators)

  useEffect(() => {
    const g = (profile.guardrails ?? {}) as Record<string, any>
    setMustNeverSay(g.must_never_say ?? [])
    setForbiddenTopics(g.forbidden_topics ?? [])
    setCompetitorsBlocklist(g.competitors_blocklist ?? [])
    setAiDisclosureEnabled(g.ai_disclosure?.enabled ?? true)
    setAiDisclosureText(g.ai_disclosure?.text ?? '')
    setMaxDiscount(g.max_discount_authority)
    setDiffs((profile.differentiators ?? []) as string[])
  }, [profile.guardrails, profile.differentiators])

  function toggleTopic(key: string) {
    setForbiddenTopics(forbiddenTopics.includes(key) ? forbiddenTopics.filter(t => t !== key) : [...forbiddenTopics, key])
  }

  async function handleSave() {
    await saveSection('guardrails', {
      must_never_say: mustNeverSay.length > 0 ? mustNeverSay : undefined,
      forbidden_topics: forbiddenTopics,
      competitors_blocklist: competitorsBlocklist.length > 0 ? competitorsBlocklist : undefined,
      ai_disclosure: { enabled: aiDisclosureEnabled, text: aiDisclosureText || undefined },
      max_discount_authority: maxDiscount,
    })
    await saveSection('differentiators', diffs)
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Guardrails</h3>
        <p className="text-xs text-muted-foreground mt-1">AI xavfsizlik qoidalari va cheklovlar</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Forbidden Topics</label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {FORBIDDEN_TOPICS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleTopic(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${
                forbiddenTopics.includes(key)
                  ? 'border-red-400 bg-red-500/10 text-red-400 font-medium'
                  : 'border-border text-muted-foreground hover:border-red-400/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ProfileField type="tags" label="Must Never Say" value={mustNeverSay} onChange={setMustNeverSay} placeholder="AI hech qachon aytmaydigan so'zlar..." hint="Masalan: 'arzon', 'eng yaxshi', 'kafolatlaymiz'" />

      <ProfileField type="tags" label="Competitors Blocklist" value={competitorsBlocklist} onChange={setCompetitorsBlocklist} placeholder="Raqobatchi brendlar..." hint="AI bu brendlarni hech qachon tilga olmaydi" />

      <div className="space-y-3">
        <ProfileField type="toggle" label="AI Disclosure" value={aiDisclosureEnabled} onChange={setAiDisclosureEnabled} hint="Mijozga AI ekanligini aytish" />
        {aiDisclosureEnabled && (
          <ProfileField type="text" label="Disclosure Text" value={aiDisclosureText} onChange={setAiDisclosureText} placeholder="Men AI yordamchiman..." maxLength={200} />
        )}
      </div>

      <ProfileField type="number" label="Max Discount Authority (%)" value={maxDiscount} onChange={setMaxDiscount} min={0} max={100} hint="AI berishi mumkin bo'lgan maksimal chegirma foizi" />

      {/* Differentiators */}
      <div className="border-t border-border pt-6 space-y-3">
        <h4 className="text-sm font-bold">Differentiators (USP)</h4>
        <p className="text-xs text-muted-foreground">Brendning 5 tagacha noyob xususiyati</p>
        <ProfileField type="tags" label="" value={diffs} onChange={setDiffs} placeholder="Noyob xususiyat qo'shing..." maxItems={5} />
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Guardrails'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-guardrails.tsx
git commit -m "feat(dashboard): add Guardrails tab for brand profile editor"
```

---

## Task 17: Escalation Tab

**Files:**
- Create: `apps/dashboard/src/components/panels/brand-profile/tab-escalation.tsx`

- [ ] **Step 1: Create the Escalation tab**

```typescript
// apps/dashboard/src/components/panels/brand-profile/tab-escalation.tsx
'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Operator {
  name: string
  telegram_id: string
  role: string
  is_active: boolean
}

const HANDOFF_INTENTS = [
  { key: 'complaint', label: 'Shikoyat' },
  { key: 'refund', label: 'Qaytarish' },
  { key: 'warranty_claim', label: 'Kafolat' },
  { key: 'wholesale', label: 'Ulgurji' },
  { key: 'partnership', label: 'Hamkorlik' },
]

const ROLES = [
  { value: 'owner', label: 'Egasi' },
  { value: 'manager', label: 'Menejer' },
  { value: 'support', label: 'Support' },
]

export function TabEscalation({ profile, saveSection, saving }: TabProps) {
  const escalation = (profile.escalation ?? {}) as Record<string, any>

  const [handoffKeywords, setHandoffKeywords] = useState<string[]>(escalation.handoff_keywords ?? [])
  const [handoffIntents, setHandoffIntents] = useState<string[]>(escalation.handoff_on_intents ?? [])
  const [handoffLowConfidence, setHandoffLowConfidence] = useState(escalation.handoff_on_low_confidence ?? true)
  const [confidenceThreshold, setConfidenceThreshold] = useState<number | undefined>(escalation.confidence_threshold ?? 0.6)
  const [vipThreshold, setVipThreshold] = useState<number | undefined>(escalation.vip_order_threshold)
  const [businessHoursOnly, setBusinessHoursOnly] = useState(escalation.business_hours_only ?? false)
  const [operators, setOperators] = useState<Operator[]>(escalation.operators ?? [])

  useEffect(() => {
    const e = (profile.escalation ?? {}) as Record<string, any>
    setHandoffKeywords(e.handoff_keywords ?? [])
    setHandoffIntents(e.handoff_on_intents ?? [])
    setHandoffLowConfidence(e.handoff_on_low_confidence ?? true)
    setConfidenceThreshold(e.confidence_threshold ?? 0.6)
    setVipThreshold(e.vip_order_threshold)
    setBusinessHoursOnly(e.business_hours_only ?? false)
    setOperators(e.operators ?? [])
  }, [profile.escalation])

  function toggleIntent(key: string) {
    setHandoffIntents(handoffIntents.includes(key) ? handoffIntents.filter(i => i !== key) : [...handoffIntents, key])
  }

  function addOperator() {
    setOperators([...operators, { name: '', telegram_id: '', role: 'support', is_active: true }])
  }

  function updateOperator(idx: number, updates: Partial<Operator>) {
    setOperators(operators.map((o, i) => i === idx ? { ...o, ...updates } : o))
  }

  function removeOperator(idx: number) {
    setOperators(operators.filter((_, i) => i !== idx))
  }

  function handleSave() {
    saveSection('escalation', {
      handoff_keywords: handoffKeywords.length > 0 ? handoffKeywords : undefined,
      handoff_on_intents: handoffIntents,
      handoff_on_low_confidence: handoffLowConfidence,
      confidence_threshold: confidenceThreshold,
      vip_order_threshold: vipThreshold,
      business_hours_only: businessHoursOnly,
      operators: operators.filter(o => o.name),
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Escalation</h3>
        <p className="text-xs text-muted-foreground mt-1">Operatorga uzatish qoidalari</p>
      </div>

      <ProfileField type="tags" label="Handoff Keywords" value={handoffKeywords} onChange={setHandoffKeywords} placeholder="STOP, operator, menejer..." hint="Shu so'zlar kelganda operatorga uzatadi" />

      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Handoff on Intents</label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {HANDOFF_INTENTS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleIntent(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${
                handoffIntents.includes(key)
                  ? 'border-accent bg-accent/10 text-accent font-medium'
                  : 'border-border text-muted-foreground hover:border-accent/50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="toggle" label="Handoff on Low Confidence" value={handoffLowConfidence} onChange={setHandoffLowConfidence} />
        {handoffLowConfidence && (
          <ProfileField type="number" label="Confidence Threshold" value={confidenceThreshold} onChange={setConfidenceThreshold} min={0} max={1} step={0.1} hint="0.6 = 60% dan past ishonch" />
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="number" label="VIP Order Threshold (UZS)" value={vipThreshold} onChange={setVipThreshold} min={0} hint="Katta buyurtmalarni operatorga uzatish" />
        <ProfileField type="toggle" label="Business Hours Only" value={businessHoursOnly} onChange={setBusinessHoursOnly} hint="Faqat ish vaqtida uzatish" />
      </div>

      {/* Operators */}
      <div className="space-y-3 border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold">Operators</h4>
          <button type="button" onClick={addOperator} className="text-xs text-accent hover:underline">+ Add operator</button>
        </div>
        {operators.map((op, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <ProfileField type="toggle" label="" value={op.is_active} onChange={(v) => updateOperator(idx, { is_active: v })} />
              <button type="button" onClick={() => removeOperator(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <ProfileField type="text" label="Name" value={op.name} onChange={(v) => updateOperator(idx, { name: v })} required placeholder="Ism" />
              <ProfileField type="text" label="Telegram ID" value={op.telegram_id} onChange={(v) => updateOperator(idx, { telegram_id: v })} placeholder="@username yoki ID" />
              <ProfileField type="select" label="Role" value={op.role} onChange={(v) => updateOperator(idx, { role: v })} options={ROLES} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Saving...' : 'Save Escalation'}
        </Button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add apps/dashboard/src/components/panels/brand-profile/tab-escalation.tsx
git commit -m "feat(dashboard): add Escalation tab for brand profile editor"
```

---

## Task 18: Wire Up — Integrate Editor into Dashboard

**Files:**
- Modify: `apps/dashboard/src/components/panels/phoenix-brands-panel.tsx`
- Modify: `apps/dashboard/src/app/[[...panel]]/page.tsx:44,590`

- [ ] **Step 1: Add "Edit Profile" button and editor toggle to PhoenixBrandsPanel**

Replace the entire `phoenix-brands-panel.tsx` with updated version that includes profile editor integration:

In `phoenix-brands-panel.tsx`, add state and import for the editor at the top:

```typescript
import { BrandProfileEditor } from './brand-profile/brand-profile-editor'
```

Then add state inside the component:

```typescript
const [editingProfile, setEditingProfile] = useState<Brand | null>(null)
```

If `editingProfile` is set, render the editor instead of the brands list:

```typescript
if (editingProfile) {
  return (
    <BrandProfileEditor
      slug={editingProfile.slug}
      brandName={editingProfile.name || editingProfile.slug}
      onBack={() => { setEditingProfile(null); fetchBrands() }}
    />
  )
}
```

Add an "Edit Profile" button in the selected brand detail section, after the "Approve Response" button (line 116):

```typescript
<Button variant="outline" size="sm" className="mt-4 ml-2" onClick={() => setEditingProfile(selected)}>
  Edit Profile
</Button>
```

- [ ] **Step 2: Verify the import path resolves**

Run: `ls apps/dashboard/src/components/panels/brand-profile/`
Expected: All tab files and the editor shell listed

- [ ] **Step 3: Commit**

```bash
git add apps/dashboard/src/components/panels/phoenix-brands-panel.tsx
git commit -m "feat(dashboard): integrate brand profile editor into brands panel"
```

---

## Self-Review Checklist

1. **Spec coverage**: All 11 brand profile schema sections covered by tabs. Secret rotation addressed in Task 1. DB migration in Task 2. API CRUD in Task 3. Dashboard proxy in Task 4.

2. **Placeholder scan**: No TBD, TODO, or "fill in details" found. All tasks have complete code.

3. **Type consistency**: `TabProps` interface is consistent across all tabs. `ProfileField` props types are stable. `BrandProfileEditor` passes `{ profile, saveSection, saving }` to all tabs uniformly. `saveSection(section: string, data: unknown)` signature used consistently.

4. **Missing from schema but deferred**: `media_library` tab not included (requires file upload infra, separate effort). `collections` managed alongside products. Onboarding wizard is a separate future task.
