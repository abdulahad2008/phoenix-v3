'use client'

import { useState, useMemo } from 'react'
import type { ConvListItem } from './types'

// ─── Props ────────────────────────────────────────────────────────────────────

export interface ConversationListProps {
  conversations: ConvListItem[]
  selectedId: string | null
  onSelect: (id: string) => void
  activeFilter: string
  onFilterChange: (filter: string) => void
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FILTERS = [
  { key: 'awaiting_human', label: 'Ehtiyoj' },
  { key: 'ai_active', label: 'AI boshqaruvida' },
  { key: 'paused', label: 'Pauza' },
  { key: 'all', label: 'Barchasi' },
] as const

const CHANNEL_TABS = [
  { key: 'all', label: 'Barchasi', icon: 'all' },
  { key: 'instagram_dm', label: 'DM', icon: 'dm' },
  { key: 'instagram_comments', label: 'Izohlar', icon: 'comment' },
  { key: 'story_mention', label: 'Story', icon: 'story' },
] as const

const TRUST_COLORS: Record<number, string> = {
  1: 'bg-red-500',
  2: 'bg-orange-400',
  3: 'bg-blue-400',
  4: 'bg-emerald-400',
  5: 'bg-emerald-500',
}

const AVATAR_COLORS = [
  'bg-rose-500/20 text-rose-400',
  'bg-blue-500/20 text-blue-400',
  'bg-emerald-500/20 text-emerald-400',
  'bg-amber-500/20 text-amber-400',
  'bg-purple-500/20 text-purple-400',
  'bg-cyan-500/20 text-cyan-400',
]

// ─── Helpers ──────────────────────────────────────────────────────────────────

function nameHash(name: string): number {
  return name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
}

function timeAgo(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime()
  const min = Math.floor(diff / 60000)
  if (min < 1) return 'hozir'
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h`
  const d = Math.floor(hr / 24)
  if (d === 1) return 'Kecha'
  return `${d}k`
}

function truncate(text: string, max: number): string {
  if (!text) return ''
  return text.length > max ? text.slice(0, max) + '...' : text
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({ name }: { name: string }) {
  const idx = nameHash(name) % AVATAR_COLORS.length
  return (
    <div className={`w-10 h-10 rounded-full ${AVATAR_COLORS[idx]} flex items-center justify-center font-bold text-sm shrink-0`}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  )
}

function ChannelBadge({ channel }: { channel: string }) {
  const isDm = channel === 'instagram_dm'
  return (
    <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-surface-1 flex items-center justify-center">
      <svg className={`w-3 h-3 ${isDm ? 'text-purple-400' : 'text-pink-400'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {isDm ? (
          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
        ) : (
          <>
            <rect x="2" y="2" width="20" height="20" rx="5" />
            <circle cx="12" cy="12" r="5" />
            <circle cx="17.5" cy="6.5" r="1.5" fill="currentColor" />
          </>
        )}
      </svg>
    </div>
  )
}

function WindowRing({ hoursRemaining }: { hoursRemaining: number }) {
  if (hoursRemaining >= 2) return null
  // SVG ring showing countdown urgency
  const pct = Math.max(0, hoursRemaining / 24)
  const r = 22
  const circ = 2 * Math.PI * r
  const offset = circ * (1 - pct)
  return (
    <svg className="absolute inset-0 w-10 h-10 -rotate-90" viewBox="0 0 48 48">
      <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(239,68,68,0.3)" strokeWidth="2.5" />
      <circle
        cx="24" cy="24" r={r} fill="none"
        stroke="#ef4444" strokeWidth="2.5"
        strokeDasharray={circ}
        strokeDashoffset={offset}
        strokeLinecap="round"
      />
    </svg>
  )
}

function TrustDot({ level }: { level?: number }) {
  if (!level) return null
  return (
    <span
      className={`w-2 h-2 rounded-full shrink-0 ${TRUST_COLORS[level] ?? 'bg-zinc-500'}`}
      title={`Trust L${level}`}
    />
  )
}

function IntentTag({ intent }: { intent?: string }) {
  if (!intent) return null
  return (
    <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-500/15 text-indigo-300 border border-indigo-500/20 whitespace-nowrap">
      {intent}
    </span>
  )
}

function AttentionIndicator({ score }: { score?: number }) {
  if (!score || score <= 0.7) return null
  return <span className="text-xs shrink-0" title={`Diqqat: ${(score * 100).toFixed(0)}%`}>⚠️</span>
}

// ─── Channel Tab Icon ─────────────────────────────────────────────────────────

function ChannelTabIcon({ type }: { type: string }) {
  const cn = "w-3.5 h-3.5"
  switch (type) {
    case 'dm':
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      )
    case 'comment':
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      )
    case 'story':
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
        </svg>
      )
    default:
      return (
        <svg className={cn} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
        </svg>
      )
  }
}

// ─── Conversation Card ────────────────────────────────────────────────────────

function ConversationCard({
  conv,
  isSelected,
  onSelect,
}: {
  conv: ConvListItem
  isSelected: boolean
  onSelect: () => void
}) {
  const isPaused = conv.status === 'paused'
  const isAwaiting = conv.status === 'awaiting_human'

  let borderClass = 'border-transparent'
  if (isSelected) borderClass = 'border-blue-500'
  else if (isAwaiting) borderClass = 'border-purple-500/50'

  let bgClass = 'bg-surface-1'
  if (isSelected) bgClass = 'bg-blue-500/10'

  return (
    <button
      onClick={onSelect}
      className={`w-full text-left px-3 py-2.5 border-l-2 ${borderClass} ${bgClass} hover:bg-white/5 transition-colors cursor-pointer`}
    >
      <div className="flex items-start gap-2.5">
        {/* Avatar with channel badge + 24h ring */}
        <div className="relative shrink-0">
          <Avatar name={conv.externalUserId} />
          <ChannelBadge channel={conv.channel} />
          {conv.windowHoursRemaining != null && (
            <WindowRing hoursRemaining={conv.windowHoursRemaining} />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Top row: username + time */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-sm text-foreground truncate max-w-[18ch]">
                {truncate(conv.externalUserId, 18)}
              </span>
              <TrustDot level={conv.trustLevel} />
              <AttentionIndicator score={conv.attentionScore} />
              {isPaused && (
                <svg className="w-3 h-3 text-muted-foreground shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              )}
            </div>
            <span className="text-[11px] text-muted-foreground whitespace-nowrap shrink-0">
              {timeAgo(conv.updated_at)}
            </span>
          </div>

          {/* Message preview */}
          <p className="text-xs text-muted-foreground mt-0.5 truncate">
            {truncate(conv.lastMessage ?? '', 45)}
          </p>

          {/* Intent tag row */}
          {conv.intent && (
            <div className="mt-1">
              <IntentTag intent={conv.intent} />
            </div>
          )}
        </div>
      </div>
    </button>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function ConversationList({
  conversations,
  selectedId,
  onSelect,
  activeFilter,
  onFilterChange,
}: ConversationListProps) {
  const [channelFilter, setChannelFilter] = useState('all')
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    let list = [...conversations]

    // Status filter
    if (activeFilter !== 'all') {
      list = list.filter(c => c.status === activeFilter)
    }

    // Channel filter
    if (channelFilter !== 'all') {
      list = list.filter(c => c.channel === channelFilter)
    }

    // Search
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(c =>
        c.externalUserId.toLowerCase().includes(q) ||
        c.lastMessage?.toLowerCase().includes(q) ||
        c.intent?.toLowerCase().includes(q)
      )
    }

    // Sort: awaiting_human first, then by updated_at desc
    list.sort((a, b) => {
      if (a.status === 'awaiting_human' && b.status !== 'awaiting_human') return -1
      if (b.status === 'awaiting_human' && a.status !== 'awaiting_human') return 1
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    })

    return list
  }, [conversations, activeFilter, channelFilter, search])

  const awaitingCount = conversations.filter(c => c.status === 'awaiting_human').length

  return (
    <div className="flex flex-col h-full bg-surface-1 border-r border-border">
      {/* Header */}
      <div className="border-b border-border">
        {/* Channel tabs — full width, no padding */}
        <div className="flex border-b border-border/50">
          {CHANNEL_TABS.map(tab => {
            const isActive = channelFilter === tab.key
            const count = tab.key === 'all'
              ? conversations.length
              : conversations.filter(c => c.channel === tab.key).length
            return (
              <button
                key={tab.key}
                onClick={() => setChannelFilter(tab.key)}
                className={`flex-1 px-2 py-2.5 text-xs font-medium transition-colors relative cursor-pointer ${
                  isActive
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground/70'
                }`}
              >
                <div className="flex items-center justify-center gap-1.5">
                  <ChannelTabIcon type={tab.icon} />
                  <span>{tab.label}</span>
                  {count > 0 && (
                    <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-blue-500/20 text-blue-300' : 'bg-white/5 text-muted-foreground'
                    }`}>
                      {count}
                    </span>
                  )}
                </div>
                {isActive && (
                  <div className="absolute bottom-0 left-2 right-2 h-0.5 bg-blue-500 rounded-full" />
                )}
              </button>
            )
          })}
        </div>

        {/* Filters + Search — with padding */}
        <div className="px-3 pt-2.5 pb-2 space-y-2.5">
          {/* Status filter pills */}
          <div className="flex gap-1.5 flex-wrap">
            {FILTERS.map(f => {
              const isActive = activeFilter === f.key
              const count = f.key === 'awaiting_human' ? awaitingCount : undefined
              return (
                <button
                  key={f.key}
                  onClick={() => onFilterChange(f.key)}
                  className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                      : 'bg-white/5 text-muted-foreground border border-transparent hover:bg-white/10'
                  }`}
                >
                  {f.label}
                  {count != null && count > 0 && (
                    <span className={`ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                      isActive ? 'bg-blue-500/30 text-blue-200' : 'bg-red-500/20 text-red-400'
                    }`}>
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Search */}
          <div className="relative">
            <svg className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <path d="M21 21l-4.35-4.35" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Qidirish..."
              className="w-full h-8 pl-7 pr-2 rounded-md text-xs bg-white/5 border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-blue-500/50"
            />
          </div>
        </div>
      </div>

      {/* Conversation list */}
      <div className="flex-1 overflow-y-auto divide-y divide-border">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted-foreground">
            Suhbatlar topilmadi
          </div>
        ) : (
          filtered.map(conv => (
            <ConversationCard
              key={conv.id}
              conv={conv}
              isSelected={selectedId === conv.id}
              onSelect={() => onSelect(conv.id)}
            />
          ))
        )}
      </div>

      {/* Footer count */}
      <div className="px-3 py-2 border-t border-border text-[11px] text-muted-foreground">
        {filtered.length} ta suhbat
      </div>
    </div>
  )
}
