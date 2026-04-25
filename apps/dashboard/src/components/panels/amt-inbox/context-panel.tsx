'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'

// ─── Types ────────────────────────────────────────────────────────────────────

interface ContextPanelProps {
  conversation: any | null
  attention: { attentionScore: number; hoursRemaining: number; windowExpiresAt: string } | null
  onAction: (action: string, data?: any) => void
  onClose: () => void
}

interface PauseState {
  active: boolean
  reason: string
  duration: string
  endsAt: number | null
}

// ─── Constants ────────────────────────────────────────────────────────────────

const PAUSE_DURATIONS = [
  { value: '15m', label: '15 daq' },
  { value: '30m', label: '30 daq' },
  { value: '1h', label: '1 soat' },
  { value: 'session', label: "To'liq seans" },
  { value: 'until_reply', label: 'Mijoz javobigacha' },
]

const PAUSE_REASONS = [
  { value: 'complex_complaint', label: 'Murakkab shikoyat' },
  { value: 'personal_chat', label: 'Shaxsiy suhbat' },
  { value: 'escalate', label: "Menejerga uzatish" },
  { value: 'ai_wrong', label: "AI noto'g'ri javob" },
  { value: 'trust_building', label: 'Ishonch qurish' },
  { value: 'other', label: 'Boshqa' },
]

const TRUST_LEVELS = [
  { level: 1, label: 'L1', description: 'Har bir xabar tasdiq kerak' },
  { level: 2, label: 'L2', description: 'AI javob beradi, noaniq holatlarni belgilaydi' },
  { level: 3, label: 'L3', description: 'AI avto-yuboradi, keyinchalik tekshiriladi' },
  { level: 4, label: 'L4', description: "To'liq avtonomiya" },
]

const INTENT_LABELS: Record<string, string> = {
  searching: 'Qidirmoqda',
  interested: 'Qiziqmoqda',
  active: 'Faol',
  ready_to_buy: "Sotib olishga tayyor",
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatCountdown(hoursRemaining: number): string {
  const totalMin = Math.max(0, Math.floor(hoursRemaining * 60))
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0')
  const mm = String(totalMin % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

function windowColor(hours: number): string {
  if (hours > 6) return 'text-emerald-400'
  if (hours > 2) return 'text-amber-400'
  return 'text-red-400'
}

function windowBg(hours: number): string {
  if (hours > 6) return 'bg-emerald-500/10 border-emerald-500/20'
  if (hours > 2) return 'bg-amber-500/10 border-amber-500/20'
  return 'bg-red-500/10 border-red-500/20'
}

function parsePauseDuration(value: string): number | null {
  if (value === '15m') return 15 * 60 * 1000
  if (value === '30m') return 30 * 60 * 1000
  if (value === '1h') return 60 * 60 * 1000
  return null // session, until_reply = no countdown
}

function formatPauseRemaining(endsAt: number): string {
  const diff = Math.max(0, endsAt - Date.now())
  const min = Math.ceil(diff / 60000)
  if (min >= 60) return `${Math.floor(min / 60)} soat ${min % 60} daq`
  return `${min} daq`
}

function formatDate(ts: string): string {
  return new Date(ts).toLocaleDateString('uz', { day: 'numeric', month: 'short', year: 'numeric' })
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 mb-2">
      {children}
    </h3>
  )
}

function Divider() {
  return <div className="border-t border-zinc-800 my-3" />
}

// ─── Section 1: 24-soat oyna ─────────────────────────────────────────────────

function WindowCountdown({ attention }: { attention: ContextPanelProps['attention'] }) {
  const [, setTick] = useState(0)

  useEffect(() => {
    const iv = setInterval(() => setTick(t => t + 1), 30000)
    return () => clearInterval(iv)
  }, [])

  const hours = attention?.hoursRemaining ?? 0
  const color = windowColor(hours)
  const bg = windowBg(hours)

  return (
    <div className={`rounded-lg border p-3 ${bg}`}>
      <div className="flex items-center justify-between mb-1">
        <SectionHeader>24-soat oyna</SectionHeader>
        <svg className={`w-4 h-4 ${color}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      </div>
      <div className={`text-3xl font-mono font-bold tabular-nums ${color}`}>
        {formatCountdown(hours)}
      </div>
      <p className="text-[11px] text-zinc-400 mt-1.5 leading-snug">
        Instagram 24 soatlik oyna. Muddati tugagach proaktiv xabar yubora olmaysiz.
      </p>
    </div>
  )
}

// ─── Section 2: Boshqaruv va Pauza ───────────────────────────────────────────

function PauseControl({
  conversation,
  onAction,
}: {
  conversation: any
  onAction: ContextPanelProps['onAction']
}) {
  const [pause, setPause] = useState<PauseState>({
    active: false,
    reason: 'complex_complaint',
    duration: '15m',
    endsAt: null,
  })
  const [showPicker, setShowPicker] = useState(false)
  const [, setTick] = useState(0)

  // Tick for countdown
  useEffect(() => {
    if (!pause.active || !pause.endsAt) return
    const iv = setInterval(() => {
      if (pause.endsAt && Date.now() >= pause.endsAt) {
        setPause(p => ({ ...p, active: false, endsAt: null }))
        onAction('resume_ai')
      }
      setTick(t => t + 1)
    }, 5000)
    return () => clearInterval(iv)
  }, [pause.active, pause.endsAt, onAction])

  const trustLevel = conversation?.trustLevel ?? 3
  const statusLabel = pause.active ? 'Pauzada' : `AI faol (L${trustLevel})`
  const statusColor = pause.active ? 'bg-amber-400' : 'bg-emerald-400'

  function handlePause() {
    const ms = parsePauseDuration(pause.duration)
    const endsAt = ms ? Date.now() + ms : null
    setPause(p => ({ ...p, active: true, endsAt }))
    onAction('pause_ai', { duration: pause.duration, reason: pause.reason })
    setShowPicker(false)
  }

  function handleResume() {
    setPause(p => ({ ...p, active: false, endsAt: null }))
    onAction('resume_ai')
  }

  return (
    <div>
      <SectionHeader>Boshqaruv</SectionHeader>

      {/* Current state */}
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-2 h-2 rounded-full ${statusColor} ${pause.active ? 'animate-pulse' : ''}`} />
        <span className="text-xs font-medium text-zinc-300">{statusLabel}</span>
      </div>

      {pause.active ? (
        <div className="space-y-2">
          {pause.endsAt && (
            <div className="text-xs text-amber-400 font-mono">
              {formatPauseRemaining(pause.endsAt)} qoldi
            </div>
          )}
          {!pause.endsAt && (
            <div className="text-xs text-amber-400">
              {pause.duration === 'session' ? "Seans tugaguncha" : "Mijoz javobigacha"}
            </div>
          )}
          <button
            onClick={handleResume}
            className="w-full px-3 py-1.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-400 border border-emerald-500/20 hover:bg-emerald-500/25 transition-colors"
          >
            AI ni qayta boshlash
          </button>
        </div>
      ) : (
        <div>
          {!showPicker ? (
            <button
              onClick={() => setShowPicker(true)}
              className="w-full px-3 py-1.5 rounded text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/20 hover:bg-amber-500/25 transition-colors"
            >
              Pauzaga olish
            </button>
          ) : (
            <div className="space-y-2 p-2 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
              {/* Duration picker */}
              <label className="text-[10px] text-zinc-500 uppercase tracking-wide">Muddat</label>
              <div className="flex flex-wrap gap-1">
                {PAUSE_DURATIONS.map(d => (
                  <button
                    key={d.value}
                    onClick={() => setPause(p => ({ ...p, duration: d.value }))}
                    className={`px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                      pause.duration === d.value
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-zinc-800 text-zinc-400 border-zinc-700 hover:border-zinc-600'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              {/* Reason picker */}
              <label className="text-[10px] text-zinc-500 uppercase tracking-wide">Sabab</label>
              <select
                value={pause.reason}
                onChange={e => setPause(p => ({ ...p, reason: e.target.value }))}
                className="w-full px-2 py-1.5 rounded text-xs bg-zinc-800 border border-zinc-700 text-zinc-300 focus:outline-none focus:border-zinc-500"
              >
                {PAUSE_REASONS.map(r => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>

              <div className="flex gap-2">
                <button
                  onClick={handlePause}
                  className="flex-1 px-3 py-1.5 rounded text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition-colors"
                >
                  Pauzalash
                </button>
                <button
                  onClick={() => setShowPicker(false)}
                  className="px-3 py-1.5 rounded text-xs font-medium bg-zinc-800 text-zinc-400 border border-zinc-700 hover:border-zinc-600 transition-colors"
                >
                  Bekor
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Section 3: Ishonch darajasi ─────────────────────────────────────────────

function TrustLevel({ level }: { level: number }) {
  const current = TRUST_LEVELS.find(t => t.level === level) ?? TRUST_LEVELS[0]

  return (
    <div>
      <SectionHeader>Ishonch darajasi</SectionHeader>

      {/* Level dots */}
      <div className="flex items-center gap-1.5 mb-2">
        {TRUST_LEVELS.map(t => (
          <div
            key={t.level}
            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border transition-all ${
              t.level === level
                ? 'bg-blue-500/20 text-blue-400 border-blue-500/40 ring-1 ring-blue-500/20'
                : t.level < level
                  ? 'bg-blue-500/10 text-blue-500/50 border-blue-500/15'
                  : 'bg-zinc-800 text-zinc-600 border-zinc-700'
            }`}
          >
            {t.level}
          </div>
        ))}
      </div>

      {/* Current level description */}
      <div className="flex items-start gap-2 p-2 rounded bg-zinc-800/50 border border-zinc-700/50">
        <span className="text-xs font-bold text-blue-400 shrink-0">{current.label}</span>
        <span className="text-[11px] text-zinc-400 leading-snug">{current.description}</span>
      </div>
    </div>
  )
}

// ─── Section 4: Mijoz ma'lumotlari ───────────────────────────────────────────

function CustomerInsights({ conversation }: { conversation: any }) {
  const sentimentHistory: number[] = conversation?.intelligence?.sentimentTrajectory ?? []
  const purchaseIntent: number | null = conversation?.purchaseIntent ?? null
  const channel: string = conversation?.channel ?? ''
  const intents: string[] = conversation?.sessionIntents ?? []

  const intentLabel = useMemo(() => {
    if (purchaseIntent === null) return "Hali aniqlanmagan"
    if (purchaseIntent >= 80) return "Sotib olishga tayyor"
    if (purchaseIntent >= 50) return 'Faol'
    if (purchaseIntent >= 25) return 'Qiziqmoqda'
    return 'Qidirmoqda'
  }, [purchaseIntent])

  const intentColor = useMemo(() => {
    if (purchaseIntent === null) return 'text-zinc-500'
    if (purchaseIntent >= 80) return 'text-emerald-400'
    if (purchaseIntent >= 50) return 'text-blue-400'
    if (purchaseIntent >= 25) return 'text-amber-400'
    return 'text-zinc-400'
  }, [purchaseIntent])

  return (
    <div>
      <SectionHeader>Mijoz ma'lumotlari</SectionHeader>

      {/* Sentiment mini bar chart */}
      <div className="mb-3">
        <div className="text-[10px] text-zinc-500 mb-1">Kayfiyat trajektoriyasi</div>
        {sentimentHistory.length > 0 ? (
          <div className="flex items-end gap-1 h-8">
            {sentimentHistory.slice(-5).map((val, i) => {
              const height = Math.max(4, val * 32)
              const color = val >= 0.6 ? 'bg-emerald-400' : val >= 0.4 ? 'bg-amber-400' : 'bg-red-400'
              return (
                <div
                  key={i}
                  className={`w-4 rounded-sm ${color} transition-all`}
                  style={{ height: `${height}px` }}
                  title={`${Math.round(val * 100)}%`}
                />
              )
            })}
          </div>
        ) : (
          <div className="text-[11px] text-zinc-600 italic">Ma'lumot yo'q</div>
        )}
      </div>

      {/* Purchase intent */}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[10px] text-zinc-500">Xarid niyati</span>
          <span className={`text-xs font-medium ${intentColor}`}>
            {purchaseIntent !== null ? `${purchaseIntent}% — ${intentLabel}` : intentLabel}
          </span>
        </div>
        {purchaseIntent !== null && (
          <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                purchaseIntent >= 80 ? 'bg-emerald-400' :
                purchaseIntent >= 50 ? 'bg-blue-400' :
                purchaseIntent >= 25 ? 'bg-amber-400' : 'bg-zinc-500'
              }`}
              style={{ width: `${purchaseIntent}%` }}
            />
          </div>
        )}
      </div>

      {/* Channel info */}
      <div className="flex items-center justify-between mb-3">
        <span className="text-[10px] text-zinc-500">Kanal</span>
        <span className="text-xs text-zinc-300 font-medium">{channel || "Noma'lum"}</span>
      </div>

      {/* Session intents */}
      {intents.length > 0 && (
        <div>
          <div className="text-[10px] text-zinc-500 mb-1">Session niyatlari</div>
          <div className="flex flex-wrap gap-1">
            {intents.map((intent, i) => (
              <span
                key={i}
                className="px-2 py-0.5 rounded text-[10px] font-medium bg-purple-500/10 text-purple-400 border border-purple-500/20"
              >
                {intent}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Section 5: Kontakt ──────────────────────────────────────────────────────

function ContactInfo({
  conversation,
  onAction,
}: {
  conversation: any
  onAction: ContextPanelProps['onAction']
}) {
  const [newTag, setNewTag] = useState('')
  const username: string = conversation?.externalUserId ?? 'noma\'lum'
  const firstSeen: string = conversation?.created_at ?? ''
  const tags: string[] = conversation?.tags ?? []

  function handleAddTag() {
    const tag = newTag.trim()
    if (!tag) return
    onAction('add_tag', { tag })
    setNewTag('')
  }

  function handleRemoveTag(tag: string) {
    onAction('remove_tag', { tag })
  }

  return (
    <div>
      <SectionHeader>Kontakt</SectionHeader>

      {/* Instagram username */}
      <div className="flex items-center gap-2 mb-2">
        <svg className="w-3.5 h-3.5 text-pink-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="17.5" cy="6.5" r="1.5" fill="currentColor" />
        </svg>
        <a
          href={`https://instagram.com/${username}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs text-blue-400 hover:underline font-medium"
        >
          @{username}
        </a>
      </div>

      {/* First seen */}
      {firstSeen && (
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-zinc-500">Birinchi ko'rilgan</span>
          <span className="text-xs text-zinc-400">{formatDate(firstSeen)}</span>
        </div>
      )}

      {/* Tags */}
      <div>
        <div className="text-[10px] text-zinc-500 mb-1">Teglar</div>
        <div className="flex flex-wrap gap-1 mb-2">
          {tags.map(tag => (
            <span
              key={tag}
              className="group flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-zinc-800 text-zinc-300 border border-zinc-700"
            >
              {tag}
              <button
                onClick={() => handleRemoveTag(tag)}
                className="text-zinc-600 hover:text-red-400 transition-colors"
              >
                x
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-1">
          <input
            value={newTag}
            onChange={e => setNewTag(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAddTag()}
            placeholder="Teg qo'shish..."
            className="flex-1 px-2 py-1 rounded text-xs bg-zinc-800 border border-zinc-700 text-zinc-300 placeholder-zinc-600 focus:outline-none focus:border-zinc-500"
          />
          <button
            onClick={handleAddTag}
            className="px-2 py-1 rounded text-xs font-medium bg-zinc-800 text-zinc-400 border border-zinc-700 hover:border-zinc-600 transition-colors"
          >
            +
          </button>
        </div>
      </div>
    </div>
  )
}

// ─── Section 6: Amallar ──────────────────────────────────────────────────────

function Actions({ onAction }: { onAction: ContextPanelProps['onAction'] }) {
  return (
    <div>
      <SectionHeader>Amallar</SectionHeader>
      <div className="space-y-1.5">
        <button
          onClick={() => onAction('export_transcript')}
          className="w-full flex items-center gap-2 px-3 py-1.5 rounded text-xs text-zinc-300 bg-zinc-800/50 border border-zinc-700/50 hover:bg-zinc-800 hover:border-zinc-600 transition-colors text-left"
        >
          <svg className="w-3.5 h-3.5 text-zinc-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          Transkripsiya eksport
        </button>

        <button
          onClick={() => onAction('report_ai_error')}
          className="w-full flex items-center gap-2 px-3 py-1.5 rounded text-xs text-zinc-300 bg-zinc-800/50 border border-zinc-700/50 hover:bg-zinc-800 hover:border-zinc-600 transition-colors text-left"
        >
          <svg className="w-3.5 h-3.5 text-zinc-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          AI xatolik haqida xabar
        </button>

        <button
          onClick={() => onAction('close_conversation')}
          className="w-full flex items-center gap-2 px-3 py-1.5 rounded text-xs text-red-400/80 bg-red-500/5 border border-red-500/10 hover:bg-red-500/10 hover:border-red-500/20 transition-colors text-left"
        >
          <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="15" y1="9" x2="9" y2="15" />
            <line x1="9" y1="9" x2="15" y2="15" />
          </svg>
          Suhbatni yopish
        </button>
      </div>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ContextPanel({ conversation, attention, onAction, onClose }: ContextPanelProps) {
  if (!conversation) {
    return (
      <div className="h-full flex items-center justify-center p-6">
        <p className="text-xs text-zinc-600 text-center">
          Suhbatni tanlang — kontekst panel bu yerda ko'rinadi
        </p>
      </div>
    )
  }

  const trustLevel = conversation?.trustLevel ?? 3

  return (
    <div className="h-full flex flex-col bg-zinc-900/50">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
        <h2 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">Kontekst</h2>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-zinc-800 text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-0">
        {/* Section 1: 24-soat oyna (sticky) */}
        <div className="sticky top-0 z-10 pb-3">
          <WindowCountdown attention={attention} />
        </div>

        <Divider />

        {/* Section 2: Boshqaruv va Pauza */}
        <PauseControl conversation={conversation} onAction={onAction} />

        <Divider />

        {/* Section 3: Ishonch darajasi */}
        <TrustLevel level={trustLevel} />

        <Divider />

        {/* Section 4: Mijoz ma'lumotlari */}
        <CustomerInsights conversation={conversation} />

        <Divider />

        {/* Section 5: Kontakt */}
        <ContactInfo conversation={conversation} onAction={onAction} />

        <Divider />

        {/* Section 6: Amallar */}
        <Actions onAction={onAction} />

        {/* Bottom spacer */}
        <div className="h-4" />
      </div>
    </div>
  )
}
