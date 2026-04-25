'use client'

import { useState, useRef, useEffect, useMemo, useCallback, type KeyboardEvent } from 'react'

// ─── Types ────────────────────────────────────────────────────────────────

interface ThreadProps {
  conversation: any | null
  messages: any[]
  onSend: (content: string, isNote?: boolean) => void
  onAction: (action: 'takeover' | 'resume' | 'close' | 'pause') => void
  onFeedback?: (messageId: string, rating: 'positive' | 'negative', reasons?: string[]) => void
  sending: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────

function formatDate(ts: string) {
  return new Date(ts).toLocaleDateString('uz', { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatTime(ts: string) {
  return new Date(ts).toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit' })
}

function Avatar({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const colors = [
    'bg-rose-500/20 text-rose-400',
    'bg-blue-500/20 text-blue-400',
    'bg-emerald-500/20 text-emerald-400',
    'bg-amber-500/20 text-amber-400',
    'bg-purple-500/20 text-purple-400',
    'bg-cyan-500/20 text-cyan-400',
  ]
  const idx = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0) % colors.length
  const sizes = { sm: 'w-8 h-8 text-xs', md: 'w-10 h-10 text-sm' }
  return (
    <div className={`${sizes[size]} rounded-full ${colors[idx]} flex items-center justify-center font-bold shrink-0`}>
      {name.slice(0, 2).toUpperCase()}
    </div>
  )
}

function ChannelBadge({ channel }: { channel?: string }) {
  const isDM = channel === 'instagram_dm'
  return (
    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
      isDM ? 'bg-purple-500/15 text-purple-400 border border-purple-500/20' : 'bg-pink-500/15 text-pink-400 border border-pink-500/20'
    }`}>
      {isDM ? (
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
        </svg>
      ) : (
        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="5" />
          <circle cx="17.5" cy="6.5" r="1.5" fill="currentColor" />
        </svg>
      )}
      {isDM ? 'DM' : 'Comment'}
    </span>
  )
}

function ControllerIndicator({ conversation }: { conversation: any }) {
  const status = conversation?.status
  const trustLevel = conversation?.trust_level ?? conversation?.meta?.trust_level ?? 3
  const pausedDays = conversation?.paused_days

  if (status === 'paused' || status === 'snoozed') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-amber-400/80 font-medium">
        <span className="text-sm">⏸</span> Pauza {pausedDays ? `${pausedDays}d` : ''}
      </span>
    )
  }

  if (status === 'human_active') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-blue-400 font-medium">
        <span className="text-sm">👤</span> Siz boshqaryapsiz
      </span>
    )
  }

  // ai_active, open, awaiting_human — show AI active
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-purple-400 font-medium">
      <span className="text-sm">🟣</span> AI faol (L{trustLevel})
    </span>
  )
}

function AIBadgeIcon() {
  return (
    <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-purple-500/30 shrink-0" title="AI agent">
      <svg className="w-2.5 h-2.5 text-purple-300" viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a2 2 0 012 2c0 .74-.4 1.39-1 1.73V7h1a7 7 0 017 7h1a1 1 0 110 2h-1.07A7.001 7.001 0 0113 22h-2a7.001 7.001 0 01-6.93-6H3a1 1 0 110-2h1a7 7 0 017-7h1V5.73A2.002 2.002 0 0112 2zm-1 7a5 5 0 00-5 5 5 5 0 005 5h2a5 5 0 005-5 5 5 0 00-5-5h-2zm-1 3a1.5 1.5 0 110 3 1.5 1.5 0 010-3zm4 0a1.5 1.5 0 110 3 1.5 1.5 0 010-3z" />
      </svg>
    </span>
  )
}

// ─── Date separator ───────────────────────────────────────────────────────

function DateSeparator({ date }: { date: string }) {
  return (
    <div className="flex items-center gap-3 my-4">
      <div className="flex-1 h-px bg-border/50" />
      <span className="text-[10px] text-muted-foreground/40 font-medium">{date}</span>
      <div className="flex-1 h-px bg-border/50" />
    </div>
  )
}

// ─── Control transition separator ─────────────────────────────────────────

function TransitionSeparator({ message }: { message: any }) {
  const actor = message.meta?.actor ?? 'AI'
  const target = message.meta?.target ?? ''
  const reason = message.meta?.reason ?? ''
  const time = formatTime(message.created_at)

  const text = target
    ? `${actor} ${target}ga topshirdi`
    : message.content ?? 'Boshqaruv o\'zgardi'

  return (
    <div className="flex items-center gap-2 my-3 px-2">
      <div className="flex-1 h-px bg-border/40" />
      <span className="text-[10px] text-muted-foreground/50 font-medium whitespace-nowrap">
        {text} · {time}{reason ? ` · Sabab: "${reason}"` : ''}
      </span>
      <div className="flex-1 h-px bg-border/40" />
    </div>
  )
}

// ─── AI Metadata Strip ────────────────────────────────────────────────────

function AIMetaStrip({ message }: { message: any }) {
  const meta = message.meta ?? message.ai_meta ?? {}
  const quality = meta.quality_score ?? meta.quality
  const intent = meta.intent ?? meta.intent_label
  const ragCount = meta.rag_sources ?? meta.rag_count
  const latency = meta.latency_ms ? `${(meta.latency_ms / 1000).toFixed(1)}s` : meta.latency
  const trustAction = meta.trust_action ?? meta.action

  const parts: string[] = []
  if (quality != null) parts.push(`Sifat ${typeof quality === 'number' && quality <= 1 ? quality.toFixed(2) : quality}`)
  if (intent) parts.push(`Niyat: ${intent}`)
  if (ragCount != null) parts.push(`RAG: ${ragCount} manba`)
  if (latency) parts.push(latency)
  if (trustAction) parts.push(trustAction)

  if (parts.length === 0) return null

  return (
    <p className="text-[10px] text-purple-400/50 mt-1 leading-relaxed">
      {parts.join(' · ')}
    </p>
  )
}

// ─── Message Bubble ───────────────────────────────────────────────────────

const FEEDBACK_REASONS = ['wrong_price', 'cold_tone', 'wrong_language', 'outdated', 'hallucinated', 'other'] as const

function FeedbackButtons({ messageId, onFeedback, showReasons, setShowReasons }: {
  messageId: string
  onFeedback?: (messageId: string, rating: 'positive' | 'negative', reasons?: string[]) => void
  showReasons: string | null
  setShowReasons: (id: string | null) => void
}) {
  if (!onFeedback) return null
  return (
    <div className="flex items-center gap-1 mt-1">
      <button onClick={() => onFeedback(messageId, 'positive')}
        className="text-[10px] px-1.5 py-0.5 rounded hover:bg-emerald-500/20 text-muted-foreground/50 hover:text-emerald-400 transition-colors"
        title="Yaxshi javob">👍</button>
      <button onClick={() => setShowReasons(showReasons === messageId ? null : messageId)}
        className="text-[10px] px-1.5 py-0.5 rounded hover:bg-red-500/20 text-muted-foreground/50 hover:text-red-400 transition-colors"
        title="Yomon javob">👎</button>
      {showReasons === messageId && (
        <div className="flex flex-wrap gap-1 ml-2">
          {FEEDBACK_REASONS.map(reason => (
            <button key={reason} onClick={() => { onFeedback(messageId, 'negative', [reason]); setShowReasons(null) }}
              className="text-[9px] px-1.5 py-0.5 rounded bg-surface-2 text-muted-foreground hover:bg-red-500/20 hover:text-red-400 transition-colors">
              {reason.replace('_', ' ')}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function MessageBubble({ message, customerName, onFeedback, showReasons, setShowReasons }: { message: any; customerName: string; onFeedback?: (messageId: string, rating: 'positive' | 'negative', reasons?: string[]) => void; showReasons: string | null; setShowReasons: (id: string | null) => void }) {
  const sender = message.sender_type

  // System / transition messages
  if (sender === 'transition') {
    return <TransitionSeparator message={message} />
  }

  // Internal notes (system messages with content, no transition meta)
  if (sender === 'system') {
    const hasTransitionMeta = message.meta?.actor || message.meta?.target
    if (hasTransitionMeta) return <TransitionSeparator message={message} />
    return (
      <div className="flex items-center justify-center mb-3">
        <div className="max-w-[75%] bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2">
          <div className="flex items-center gap-1.5 mb-0.5">
            <span className="text-[10px] text-amber-400 font-semibold">Eslatma</span>
          </div>
          <p className="text-[13px] leading-relaxed text-amber-200/80">{message.content}</p>
          <p className="text-[10px] text-muted-foreground/40 mt-0.5 text-right">{formatTime(message.created_at)}</p>
        </div>
      </div>
    )
  }

  const isCustomer = sender === 'human' || sender === 'customer' || sender === 'user'
  const isAI = sender === 'ai' || sender === 'agent'
  const isOperator = sender === 'operator'

  // Customer: left-aligned, gray
  if (isCustomer) {
    return (
      <div className="flex items-end gap-2 mb-3 justify-start">
        <Avatar name={customerName} size="sm" />
        <div className="max-w-[65%]">
          <div className="bg-surface-2 rounded-2xl rounded-tl-md px-3.5 py-2">
            <p className="text-[13px] leading-relaxed">{message.content}</p>
          </div>
          <p className="text-[10px] text-muted-foreground/40 mt-0.5 ml-1">{formatTime(message.created_at)}</p>
        </div>
      </div>
    )
  }

  // AI agent: right-aligned, purple
  if (isAI) {
    return (
      <div className="flex items-end gap-2 mb-3 justify-end">
        <div className="max-w-[65%]">
          <div className="bg-purple-500/20 rounded-2xl rounded-tr-md px-3.5 py-2">
            <div className="flex items-center gap-1.5 mb-0.5">
              <AIBadgeIcon />
              <span className="text-[10px] text-purple-300/70 font-medium">AI</span>
            </div>
            <p className="text-[13px] leading-relaxed text-foreground">{message.content}</p>
          </div>
          <AIMetaStrip message={message} />
          <FeedbackButtons messageId={message.id} onFeedback={onFeedback} showReasons={showReasons} setShowReasons={setShowReasons} />
          <p className="text-[10px] text-muted-foreground/40 mt-0.5 mr-1 text-right">{formatTime(message.created_at)}</p>
        </div>
      </div>
    )
  }

  // Human operator: right-aligned, blue
  return (
    <div className="flex items-end gap-2 mb-3 justify-end">
      <div className="max-w-[65%]">
        <div className="bg-accent/90 text-accent-foreground rounded-2xl rounded-tr-md px-3.5 py-2">
          <p className="text-[13px] leading-relaxed">{message.content}</p>
        </div>
        <p className="text-[10px] text-muted-foreground/40 mt-0.5 mr-1 text-right">{formatTime(message.created_at)}</p>
      </div>
    </div>
  )
}

// ─── Composer ─────────────────────────────────────────────────────────────

function Composer({ onSend, sending }: { onSend: (content: string, isNote?: boolean) => void; sending: boolean }) {
  const [text, setText] = useState('')
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const handleKeyDown = useCallback((e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (text.trim() && !sending) {
        onSend(text.trim(), mode === 'note')
        setText('')
      }
    }
  }, [text, sending, onSend, mode])

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current
    if (ta) {
      ta.style.height = 'auto'
      ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'
    }
  }, [text])

  const isNote = mode === 'note'

  return (
    <div className="border-t border-border bg-surface-1/20 shrink-0">
      {/* Tab row */}
      <div className="flex items-center gap-0.5 px-3 pt-2">
        <button
          onClick={() => setMode('reply')}
          className={`text-[11px] font-medium px-2.5 py-1 rounded-t transition-colors ${
            !isNote ? 'text-foreground bg-surface-2/50' : 'text-muted-foreground/50 hover:text-muted-foreground'
          }`}
        >
          Javob
        </button>
        <button
          onClick={() => setMode('note')}
          className={`text-[11px] font-medium px-2.5 py-1 rounded-t transition-colors ${
            isNote ? 'text-amber-400 bg-amber-500/10' : 'text-muted-foreground/50 hover:text-muted-foreground'
          }`}
        >
          Eslatma
        </button>
      </div>

      {/* Input area */}
      <div className="px-3 pb-3 pt-1.5">
        <div className="flex items-end gap-2">
          <div className="flex-1 relative">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={e => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={sending}
              rows={1}
              placeholder={isNote ? 'Ichki eslatma...' : 'Javob yozing...'}
              className={`w-full min-h-[40px] max-h-[120px] px-4 py-2.5 text-sm border rounded-xl placeholder:text-muted-foreground/30 focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/50 disabled:opacity-50 transition-all resize-none ${
                isNote
                  ? 'bg-amber-500/10 border-amber-500/20'
                  : 'bg-surface-2 border-border'
              }`}
            />
          </div>
          <button
            onClick={() => {
              if (text.trim() && !sending) {
                onSend(text.trim(), mode === 'note')
                setText('')
              }
            }}
            disabled={sending || !text.trim()}
            className="h-10 px-4 rounded-xl bg-accent text-accent-foreground text-sm font-medium hover:bg-accent/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shrink-0"
          >
            {sending ? '...' : 'Yuborish'}
          </button>
        </div>
        <div className="flex items-center gap-1 mt-1.5 px-1">
          <span className="text-[10px] text-muted-foreground/30">
            Enter — yuborish · Shift+Enter — yangi qator
          </span>
        </div>
      </div>
    </div>
  )
}

// ─── Empty State ──────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground/30 gap-3">
      <svg className="w-16 h-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
      <p className="text-sm">Suhbat tanlang</p>
      <p className="text-xs">Chap paneldan suhbatni bosing</p>
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────

export function ConversationThread({ conversation, messages, onSend, onAction, onFeedback, sending }: ThreadProps) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const prevMsgCount = useRef(0)
  const [showReasons, setShowReasons] = useState<string | null>(null)

  // Auto-scroll on new messages
  useEffect(() => {
    if (messages.length > prevMsgCount.current) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
    prevMsgCount.current = messages.length
  }, [messages])

  // Group messages by date
  const groupedMessages = useMemo(() => {
    const groups: { date: string; messages: any[] }[] = []
    let currentDate = ''
    for (const msg of messages) {
      const d = formatDate(msg.created_at)
      if (d !== currentDate) {
        currentDate = d
        groups.push({ date: d, messages: [] })
      }
      groups[groups.length - 1].messages.push(msg)
    }
    return groups
  }, [messages])

  if (!conversation) return <EmptyState />

  const customerName = conversation.external_user_id ?? conversation.customer_name ?? 'User'
  const status = conversation.status
  const isClosed = status === 'closed'

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0">
      {/* ─── Thread Header ────────────────────────────────────────────── */}
      <div className="h-14 border-b border-border px-4 flex items-center justify-between bg-surface-1/20 shrink-0">
        <div className="flex items-center gap-3">
          <Avatar name={customerName} />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold">{customerName}</h3>
              <ChannelBadge channel={conversation.channel} />
            </div>
            <div className="mt-0.5">
              <ControllerIndicator conversation={conversation} />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Pause — show when AI is active */}
          {['ai_active', 'open'].includes(status) && (
            <button
              onClick={() => onAction('pause')}
              className="text-[11px] h-7 px-2.5 rounded-md font-medium border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors"
            >
              Pauza
            </button>
          )}

          {/* Take Over — show when AI is active or awaiting */}
          {['ai_active', 'open', 'awaiting_human'].includes(status) && (
            <button
              onClick={() => onAction('takeover')}
              className="text-[11px] h-7 px-2.5 rounded-md font-medium border border-blue-500/30 text-blue-400 hover:bg-blue-500/10 transition-colors"
            >
              O&apos;z qo&apos;liga olish
            </button>
          )}

          {/* Resume AI — show when human is driving or paused */}
          {['human_active', 'paused', 'snoozed'].includes(status) && (
            <button
              onClick={() => onAction('resume')}
              className="text-[11px] h-7 px-2.5 rounded-md font-medium border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 transition-colors"
            >
              AI ga qaytarish
            </button>
          )}

          {/* Close */}
          {!isClosed ? (
            <button
              onClick={() => onAction('close')}
              className="text-[11px] h-7 px-2.5 rounded-md font-medium border border-border text-muted-foreground hover:bg-surface-2 transition-colors"
            >
              Yopish
            </button>
          ) : (
            <span className="text-[10px] text-muted-foreground/50 italic px-2">Yopilgan</span>
          )}
        </div>
      </div>

      {/* ─── Messages ─────────────────────────────────────────────────── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3">
        {groupedMessages.length === 0 && (
          <p className="text-center text-muted-foreground/40 text-xs mt-10">Xabarlar yo&apos;q</p>
        )}
        {groupedMessages.map((group) => (
          <div key={group.date}>
            <DateSeparator date={group.date} />
            {group.messages.map(msg => (
              <MessageBubble
                key={msg.id}
                message={msg}
                customerName={customerName}
                onFeedback={onFeedback}
                showReasons={showReasons}
                setShowReasons={setShowReasons}
              />
            ))}
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-2 px-4 py-2">
            <div className="flex gap-1">
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 rounded-full bg-muted-foreground/40 animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
            <span className="text-xs text-muted-foreground">Yuborilmoqda...</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* ─── Composer ─────────────────────────────────────────────────── */}
      {!isClosed && <Composer onSend={onSend} sending={sending} />}
    </div>
  )
}
