'use client'

import { useState, useCallback } from 'react'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'

const log = createClientLogger('PhoenixMetrics')

interface Metrics {
  conversations: {
    total: number
    today: number
    byStatus: Record<string, number>
    byChannel: Record<string, number>
    daily: { date: string; count: number }[]
  }
  messages: {
    total: number
    bySender: Record<string, number>
  }
  dlq: {
    pending: number
  }
}

function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="bg-surface-1 rounded-lg border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${color ?? 'text-foreground'}`}>{value}</p>
    </div>
  )
}

function StatusBar({ label, value, total, color }: { label: string; value: number; total: number; color: string }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-32 text-muted-foreground truncate">{label}</span>
      <div className="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-12 text-right font-mono text-xs">{value}</span>
    </div>
  )
}

export function PhoenixMetricsPanel() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchMetrics = useCallback(async () => {
    try {
      const res = await fetch('/api/phoenix/metrics')
      if (res.ok) {
        const data = await res.json()
        setMetrics(data)
      }
    } catch (err) {
      log.error('Failed to fetch metrics:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useSmartPoll(fetchMetrics, 30000, { pauseWhenConnected: false })

  if (loading || !metrics) return <Loader variant="panel" />

  const statusColors: Record<string, string> = {
    ai_active: 'bg-emerald-500',
    awaiting_human: 'bg-amber-500',
    human_active: 'bg-blue-500',
    open: 'bg-slate-500',
    closed: 'bg-zinc-500',
  }

  return (
    <div className="flex flex-col h-full overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Phoenix Pipeline Metrics</h2>
        <span className="text-xs text-muted-foreground">Auto-refresh: 30s</span>
      </div>

      {/* Top Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Conversations" value={metrics.conversations.total} />
        <StatCard label="Today" value={metrics.conversations.today} color="text-emerald-400" />
        <StatCard label="Total Messages" value={metrics.messages.total} />
        <StatCard label="DLQ Pending" value={metrics.dlq.pending} color={metrics.dlq.pending > 0 ? 'text-red-400' : 'text-emerald-400'} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Conversations by Status */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">By Status</h3>
          <div className="space-y-2">
            {Object.entries(metrics.conversations.byStatus).map(([status, count]) => (
              <StatusBar key={status} label={status.replace(/_/g, ' ')} value={count} total={metrics.conversations.total} color={statusColors[status] ?? 'bg-zinc-500'} />
            ))}
            {Object.keys(metrics.conversations.byStatus).length === 0 && (
              <p className="text-xs text-muted-foreground">No data</p>
            )}
          </div>
        </div>

        {/* Conversations by Channel */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">By Channel</h3>
          <div className="space-y-2">
            {Object.entries(metrics.conversations.byChannel).map(([channel, count]) => (
              <StatusBar key={channel} label={channel === 'instagram_dm' ? 'DM' : channel === 'instagram_comments' ? 'Comment' : channel} value={count} total={metrics.conversations.total} color={channel === 'instagram_dm' ? 'bg-purple-500' : 'bg-blue-500'} />
            ))}
            {Object.keys(metrics.conversations.byChannel).length === 0 && (
              <p className="text-xs text-muted-foreground">No data</p>
            )}
          </div>
        </div>

        {/* Messages by Sender */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">Messages by Sender</h3>
          <div className="space-y-2">
            {Object.entries(metrics.messages.bySender).map(([sender, count]) => (
              <StatusBar key={sender} label={sender === 'ai' ? 'AI' : sender === 'human' ? 'Human' : 'System'} value={count} total={metrics.messages.total} color={sender === 'ai' ? 'bg-emerald-500' : sender === 'human' ? 'bg-blue-500' : 'bg-amber-500'} />
            ))}
          </div>
        </div>

        {/* Daily Trend */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">Last 7 Days</h3>
          <div className="space-y-1">
            {metrics.conversations.daily.map((d) => (
              <div key={d.date} className="flex items-center gap-2 text-xs">
                <span className="w-20 text-muted-foreground font-mono">{d.date}</span>
                <div className="flex-1 h-3 bg-surface-2 rounded overflow-hidden">
                  <div className="h-full bg-accent rounded" style={{ width: `${Math.min(100, (d.count / Math.max(...metrics.conversations.daily.map(x => x.count), 1)) * 100)}%` }} />
                </div>
                <span className="w-8 text-right font-mono">{d.count}</span>
              </div>
            ))}
            {metrics.conversations.daily.length === 0 && (
              <p className="text-xs text-muted-foreground">No data yet</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
