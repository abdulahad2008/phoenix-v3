'use client'

import { useState, useCallback } from 'react'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'

const log = createClientLogger('PhoenixMonitor')

interface MonitorData {
  pipeline: { status: string; errorsLastHour: number; totalLastHour: number; errorRate: number }
  conversations: { active: number; aiControlled: number; humanControlled: number; paused: number; awaitingHuman: number }
  sentiment: { avg: number | null; positive: number; negative: number; neutral: number }
  quality: { avgScore: number | null; guardApprovalRate: number | null; guardRejections: number }
  proactiveQueue: { pending: number; approved: number; sent: number; expired: number }
  cost: { todayUsd: number }
  recentActivity: Array<{ id: string; senderType: string; content: string; sentiment: number | null; sentimentLabel: string | null; channel: string; createdAt: string }>
  timestamp: string
}

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="bg-surface-1 rounded-lg border border-border p-4">
      <p className="text-xs text-muted-foreground uppercase">{label}</p>
      <p className={`text-lg font-bold mt-1 ${color ?? 'text-foreground'}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  )
}

export function PhoenixMonitorPanel() {
  const [data, setData] = useState<MonitorData | null>(null)
  const [loading, setLoading] = useState(true)

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch('/api/phoenix/monitor')
      if (res.ok) {
        setData(await res.json())
      }
    } catch (err) {
      log.error('Failed to fetch monitor data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useSmartPoll(fetchData, 15000, { pauseWhenConnected: false })

  if (loading || !data) return <Loader variant="panel" />

  return (
    <div className="flex flex-col h-full overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">AI Monitor</h2>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs text-muted-foreground">Live</span>
        </div>
      </div>

      {/* Status Cards Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <StatCard
          label="Pipeline"
          value={data.pipeline.status === 'healthy' ? '● Healthy' : '● Degraded'}
          sub={`${data.pipeline.errorRate}% error rate`}
          color={data.pipeline.status === 'healthy' ? 'text-emerald-400' : 'text-red-400'}
        />
        <StatCard
          label="Active Conversations"
          value={data.conversations.active}
          sub={`AI: ${data.conversations.aiControlled} | Human: ${data.conversations.humanControlled}`}
        />
        <StatCard
          label="Sentiment (24h)"
          value={data.sentiment.avg !== null ? data.sentiment.avg.toFixed(2) : '—'}
          sub={`+${data.sentiment.positive} / ${data.sentiment.neutral} / -${data.sentiment.negative}`}
        />
        <StatCard
          label="Quality"
          value={data.quality.avgScore ?? '—'}
          sub={`Guard: ${data.quality.guardApprovalRate ?? '—'}% approved`}
        />
        <StatCard
          label="Proactive Queue"
          value={data.proactiveQueue.pending}
          sub={`Pending | ${data.proactiveQueue.sent} sent`}
          color={data.proactiveQueue.pending > 0 ? 'text-amber-400' : 'text-foreground'}
        />
        <StatCard
          label="Today's Cost"
          value={`$${data.cost.todayUsd.toFixed(4)}`}
        />
      </div>

      {/* Error Rate Visualization */}
      <div className="bg-surface-1 rounded-lg border border-border p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">Error Rate (last hour)</h3>
          <span className={`text-xs font-mono font-semibold px-2 py-0.5 rounded ${
            data.pipeline.errorRate === 0
              ? 'bg-emerald-500/15 text-emerald-400'
              : data.pipeline.errorRate < 5
              ? 'bg-amber-500/15 text-amber-400'
              : 'bg-red-500/15 text-red-400'
          }`}>
            {data.pipeline.errorRate}%
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex-1 h-2 bg-surface-2 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                data.pipeline.errorRate === 0
                  ? 'bg-emerald-500'
                  : data.pipeline.errorRate < 5
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(data.pipeline.errorRate, 100)}%` }}
            />
          </div>
          <span className="text-xs text-muted-foreground whitespace-nowrap">
            {data.pipeline.errorsLastHour} / {data.pipeline.totalLastHour} requests
          </span>
        </div>
        <div className="flex justify-between mt-1.5 text-xs text-muted-foreground">
          <span>0%</span>
          <span className="text-amber-400">5%</span>
          <span className="text-red-400">10%+</span>
        </div>
      </div>

      {/* Conversation Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">Conversation Breakdown</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">AI Controlled</span>
              <span className="font-mono">{data.conversations.aiControlled}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Human Controlled</span>
              <span className="font-mono">{data.conversations.humanControlled}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Paused</span>
              <span className="font-mono">{data.conversations.paused}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Awaiting Human</span>
              <span className="font-mono text-amber-400">{data.conversations.awaitingHuman}</span>
            </div>
          </div>
        </div>

        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">Proactive Queue</h3>
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pending</span>
              <span className="font-mono text-amber-400">{data.proactiveQueue.pending}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Approved</span>
              <span className="font-mono text-emerald-400">{data.proactiveQueue.approved}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sent</span>
              <span className="font-mono">{data.proactiveQueue.sent}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Expired</span>
              <span className="font-mono text-zinc-500">{data.proactiveQueue.expired}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-surface-1 rounded-lg border border-border">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="text-sm font-semibold">Recent Activity</h3>
        </div>
        <div className="divide-y divide-border">
          {data.recentActivity.length === 0 && (
            <div className="px-4 py-6 text-center text-sm text-muted-foreground">No recent activity</div>
          )}
          {data.recentActivity.map((msg) => (
            <div key={msg.id} className="px-4 py-2 flex items-center gap-3">
              <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                msg.senderType === 'ai' ? 'bg-emerald-500/15 text-emerald-400' :
                msg.senderType === 'human' ? 'bg-blue-500/15 text-blue-400' :
                'bg-zinc-500/15 text-zinc-400'
              }`}>{msg.senderType}</span>
              <span className="text-sm text-foreground truncate flex-1">{msg.content}</span>
              {msg.sentimentLabel && (
                <span className={`text-xs ${
                  msg.sentimentLabel === 'positive' ? 'text-emerald-400' :
                  msg.sentimentLabel === 'negative' ? 'text-red-400' : 'text-muted-foreground'
                }`}>{msg.sentimentLabel}</span>
              )}
              <span className="text-xs text-muted-foreground whitespace-nowrap">{new Date(msg.createdAt).toLocaleTimeString()}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="text-xs text-muted-foreground">
        Last updated: {new Date(data.timestamp).toLocaleTimeString()} | 15s interval
      </div>
    </div>
  )
}
