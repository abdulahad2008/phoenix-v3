'use client'

import { useState, useCallback, useRef, useEffect, useMemo } from 'react'
import { useMissionControl } from '@/store'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'
import { ConversationList } from './amt-inbox/conversation-list'
import { ConversationThread } from './amt-inbox/conversation-thread'
import { ContextPanel } from './amt-inbox/context-panel'
import type { ConvListItem } from './amt-inbox/types'

const log = createClientLogger('PhoenixInbox')

// ─── Main Panel ────────────────────────────────────────────────────────────

export function PhoenixConversationsPanel() {
  const {
    phoenixConversations, setPhoenixConversations,
    phoenixMessages, setPhoenixMessages,
    phoenixSelectedId, setPhoenixSelectedId,
    phoenixBrands, setPhoenixBrands,
  } = useMissionControl()

  const [loading, setLoading] = useState(true)
  const [activeFilter, setActiveFilter] = useState('awaiting_human')
  const [statusFilter, setStatusFilter] = useState('')
  const [brandFilter, setBrandFilter] = useState('')
  const [sending, setSending] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(true)
  const [attention, setAttention] = useState<{ attentionScore: number; hoursRemaining: number; windowExpiresAt: string } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Fetch brands
  useEffect(() => {
    fetch('/api/phoenix/brands').then(r => r.json()).then(d => setPhoenixBrands(d.brands ?? [])).catch(() => {})
  }, [setPhoenixBrands])

  // Fetch conversations (8s poll)
  const fetchConversations = useCallback(async () => {
    try {
      const params = new URLSearchParams()
      if (statusFilter) params.set('status', statusFilter)
      if (brandFilter) params.set('brandId', brandFilter)
      const qs = params.toString() ? `?${params.toString()}` : ''
      const res = await fetch(`/api/phoenix/conversations${qs}`)
      if (!res.ok) throw new Error(`API ${res.status}`)
      const data = await res.json()
      setPhoenixConversations(data.conversations ?? [])
      setLoading(false)
    } catch (err) { log.error('Fetch error:', err); setLoading(false) }
  }, [statusFilter, brandFilter, setPhoenixConversations])

  useSmartPoll(fetchConversations, 8000, { pauseWhenConnected: false })

  // Fetch messages when selected (4s poll)
  useEffect(() => {
    if (!phoenixSelectedId) { setPhoenixMessages([]); return }
    let active = true
    async function load() {
      try {
        const res = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/messages`)
        if (res.ok && active) { const d = await res.json(); setPhoenixMessages(d.messages ?? []) }
      } catch (err) {
        log.error('Message fetch failed:', err)
      }
    }
    load()
    const iv = setInterval(load, 4000)
    return () => { active = false; clearInterval(iv) }
  }, [phoenixSelectedId, setPhoenixMessages])

  // Fetch attention score when selected
  useEffect(() => {
    if (!phoenixSelectedId) { setAttention(null); return }
    let active = true
    async function load() {
      try {
        const res = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/attention`)
        if (res.ok && active) {
          const d = await res.json()
          setAttention(d)
        }
      } catch {
        // Attention endpoint may not exist yet — no-op
      }
    }
    load()
    return () => { active = false }
  }, [phoenixSelectedId])

  // Map PhoenixConversation[] → ConvListItem[] for the child component
  const convListItems: ConvListItem[] = useMemo(() => {
    return phoenixConversations.map(c => {
      const windowExpiry = new Date(c.created_at).getTime() + 24 * 60 * 60 * 1000
      const hoursRemaining = Math.max(0, (windowExpiry - Date.now()) / (60 * 60 * 1000))

      // Derive trust level from matching brand (brand_id matches brand id)
      const brand = phoenixBrands.find(b => b.id === c.brand_id)
      const trustLevel = brand?.trust_level ?? 4

      // Last message preview from currently loaded messages (best-effort for selected conv)
      const lastMsg = phoenixMessages.length > 0 && phoenixMessages[0]?.conversation_id === c.id
        ? phoenixMessages[phoenixMessages.length - 1]?.content
        : undefined

      // Attention score: awaiting_human is highest urgency, closed is zero
      const attentionScore = c.status === 'awaiting_human' ? 0.7 : c.status === 'closed' ? 0 : 0.3

      return {
        id: c.id,
        externalUserId: c.external_user_id,
        channel: c.channel,
        status: c.status,
        owner_type: c.owner_type,
        created_at: c.created_at,
        updated_at: c.updated_at,
        windowHoursRemaining: Math.round(hoursRemaining * 10) / 10,
        attentionScore,
        trustLevel,
        lastMessage: lastMsg,
      }
    })
  }, [phoenixConversations, phoenixBrands, phoenixMessages])

  // Selected conversation (raw store shape, for thread + context)
  const selected = phoenixConversations.find(c => c.id === phoenixSelectedId) ?? null

  // Selected conversation mapped for ContextPanel (needs externalUserId etc.)
  const selectedForContext = useMemo(() => {
    if (!selected) return null
    const brand = phoenixBrands.find(b => b.id === selected.brand_id)
    const trustLevel = brand?.trust_level ?? (selected as any).trust_level ?? (selected as any).trustLevel ?? 3
    return {
      ...selected,
      externalUserId: selected.external_user_id,
      external_user_id: selected.external_user_id,
      trustLevel,
    }
  }, [selected, phoenixBrands])

  // ─── Action Handlers ──────────────────────────────────────────────────────

  async function handleSend(content: string, isNote?: boolean) {
    if (!phoenixSelectedId || !content.trim()) return
    setSending(true)
    const senderType = isNote ? 'system' : 'human'
    // Optimistic update — show message immediately
    setPhoenixMessages([...phoenixMessages, {
      id: `temp-${Date.now()}`,
      conversation_id: phoenixSelectedId,
      sender_type: senderType,
      content,
      created_at: new Date().toISOString(),
    }])
    try {
      const res = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/reply`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, senderType }),
      })
      if (!res.ok) {
        log.error('Reply failed:', res.status)
        // Revert optimistic update
        const mr = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/messages`)
        if (mr.ok) { const d = await mr.json(); setPhoenixMessages(d.messages ?? []) }
        return
      }
      // Refetch to get real message with DB id
      const mr = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/messages`)
      if (mr.ok) { const d = await mr.json(); setPhoenixMessages(d.messages ?? []) }
      fetchConversations()
    } catch (err) { log.error('Send error:', err) }
    finally { setSending(false); inputRef.current?.focus() }
  }

  async function handleFeedback(messageId: string, rating: string, reasons?: string[]) {
    if (!phoenixSelectedId) return
    try {
      await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, rating, reasons }),
      })
    } catch (err) { log.error('Feedback error:', err) }
  }

  async function handleAction(action: string, data?: any) {
    if (!phoenixSelectedId) return
    try {
      // Map context panel actions to API endpoints
      const actionMap: Record<string, string> = {
        takeover: 'takeover',
        resume: 'resume',
        resume_ai: 'resume',
        close: 'close',
        close_conversation: 'close',
        pause: 'takeover', // pause maps to takeover (human takes control)
        pause_ai: 'takeover',
      }
      // Export transcript
      if (action === 'export_transcript') {
        try {
          const res = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/export`)
          if (res.ok) {
            const exportData = await res.json()
            const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `transcript-${phoenixSelectedId}.json`
            a.click()
            URL.revokeObjectURL(url)
          } else {
            log.error('Export failed:', res.status)
          }
        } catch (err) { log.error('Export failed:', err) }
        return
      }

      // Tag actions
      if (action === 'add_tag' || action === 'remove_tag') {
        const endpoint = action === 'add_tag' ? 'tags/add' : 'tags/remove'
        await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tag: data?.tag }),
        })
        fetchConversations()
        return
      }

      const endpoint = actionMap[action]
      if (endpoint) {
        const res = await fetch(`/api/phoenix/conversations/${phoenixSelectedId}/${endpoint}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: data ? JSON.stringify(data) : undefined,
        })
        if (!res.ok) {
          log.error(`Action ${action} failed: ${res.status}`)
        }
        fetchConversations()
      } else {
        log.info(`Action not yet implemented: ${action}`, data)
      }
    } catch (err) { log.error(`${action} failed:`, err) }
  }

  if (loading) return <Loader variant="panel" />

  // ─── RENDER ──────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full max-h-full bg-background">

      {/* Left: 360px conversation list */}
      <div className="w-[360px] border-r border-border flex flex-col shrink-0">
        <ConversationList
          conversations={convListItems}
          selectedId={phoenixSelectedId}
          onSelect={setPhoenixSelectedId}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
        />
      </div>

      {/* Center: flex thread */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {selected ? (
          <>
            {/* Inject the details toggle button into the thread header area */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
              <ConversationThread
                conversation={{
                  ...selected,
                  external_user_id: selected.external_user_id,
                  customer_name: selected.external_user_id,
                }}
                messages={phoenixMessages}
                onSend={handleSend}
                onAction={handleAction}
                onFeedback={handleFeedback}
                sending={sending}
              />
              {/* Details toggle overlay — positioned in the thread header */}
              <button
                onClick={() => setDetailsOpen(!detailsOpen)}
                className="absolute top-3.5 right-3 p-1.5 rounded hover:bg-surface-2 text-muted-foreground/60 hover:text-foreground transition-colors z-10"
                title={detailsOpen ? "Kontekst panelni yopish" : "Kontekst panelni ochish"}
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {detailsOpen ? (
                    <>
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <line x1="15" y1="3" x2="15" y2="21" />
                    </>
                  ) : (
                    <>
                      <rect x="3" y="3" width="18" height="18" rx="2" />
                      <line x1="15" y1="3" x2="15" y2="21" />
                      <line x1="9" y1="3" x2="9" y2="21" />
                    </>
                  )}
                </svg>
              </button>
            </div>
          </>
        ) : (
          <ConversationThread
            conversation={null}
            messages={[]}
            onSend={handleSend}
            onAction={handleAction}
            sending={sending}
          />
        )}
      </div>

      {/* Right: 340px context panel (collapsible) */}
      {selected && detailsOpen && (
        <div className="w-[340px] border-l border-border flex flex-col shrink-0 overflow-y-auto">
          <ContextPanel
            conversation={selectedForContext}
            attention={attention}
            onAction={handleAction}
            onClose={() => setDetailsOpen(false)}
          />
        </div>
      )}
    </div>
  )
}
