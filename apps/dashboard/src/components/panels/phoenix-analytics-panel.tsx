'use client'

import { useState, useCallback } from 'react'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from 'recharts'

const log = createClientLogger('PhoenixAnalytics')

/* ---------- Types ---------- */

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

interface CostData {
  today: number
  total: number
  byModel?: Record<string, number>
}

interface Brand {
  id: string
  name: string
  slug: string
}

/* ---------- Helpers ---------- */

function fmt(n: number): string {
  return n.toLocaleString()
}

function fmtCost(n: number): string {
  return `$${(Number(n) || 0).toFixed(4)}`
}

/* ---------- Sub-components ---------- */

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="bg-surface-1 rounded-lg border border-border p-4 flex flex-col gap-1">
      <p className="text-xs text-muted-foreground uppercase tracking-wide">{label}</p>
      <p className={`text-2xl font-bold ${color ?? 'text-foreground'}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  )
}

function HBar({ label, value, total, color, onClick }: { label: string; value: number; total: number; color: string; onClick?: () => void }) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div className={`flex items-center gap-3 text-sm group ${onClick ? 'cursor-pointer hover:opacity-80' : ''}`} onClick={onClick}>
      <span className="w-28 text-muted-foreground truncate capitalize">{label.replace(/_/g, ' ')}</span>
      <div className="flex-1 h-3 bg-surface-2 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-700 ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="w-16 text-right font-mono text-xs text-muted-foreground">{fmt(value)} <span className="text-[10px]">({pct}%)</span></span>
    </div>
  )
}

function DailyChart({ data }: { data: { date: string; count: number }[] }) {
  if (data.length === 0) return <p className="text-xs text-muted-foreground text-center py-8">No data yet</p>

  const chartData = data.map(d => ({ name: d.date.slice(5), count: d.count }))

  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={chartData} margin={{ top: 5, right: 5, bottom: 5, left: -10 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
        <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} axisLine={false} tickLine={false} allowDecimals={false} />
        <Tooltip
          contentStyle={{ background: '#1f1f23', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '12px' }}
          labelStyle={{ color: '#9ca3af' }}
          itemStyle={{ color: '#34d399' }}
        />
        <Bar dataKey="count" fill="#34d399" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  )
}

/* ---------- Pie chart for cost breakdown ---------- */

const PIE_COLORS = ['#06b6d4', '#8b5cf6', '#f43f5e', '#f59e0b', '#10b981', '#0ea5e9', '#ec4899', '#84cc16']

function CostPieChart({ data }: { data: Record<string, number> }) {
  const entries = Object.entries(data).map(([model, cost]) => ({
    name: model.split('/').pop() ?? model,
    value: cost,
    fullName: model,
  }))

  if (entries.length === 0) return null

  return (
    <div className="flex items-center gap-6">
      <ResponsiveContainer width={160} height={160}>
        <PieChart>
          <Pie data={entries} dataKey="value" cx="50%" cy="50%" innerRadius={40} outerRadius={70} paddingAngle={2} strokeWidth={0}>
            {entries.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
          </Pie>
          <Tooltip
            contentStyle={{ background: '#1f1f23', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', fontSize: '11px' }}
            formatter={(value) => [`$${Number(value).toFixed(4)}`, '']}
          />
        </PieChart>
      </ResponsiveContainer>
      <div className="flex-1 space-y-1.5">
        {entries.map((entry, i) => (
          <div key={entry.fullName} className="flex items-center gap-2 text-xs">
            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
            <span className="text-muted-foreground truncate flex-1 font-mono">{entry.name}</span>
            <span className="font-mono text-foreground">${(Number(entry.value) || 0).toFixed(4)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Status / Channel color maps ---------- */

const STATUS_COLORS: Record<string, string> = {
  ai_active: 'bg-emerald-500',
  awaiting_human: 'bg-amber-500',
  human_active: 'bg-blue-500',
  open: 'bg-slate-400',
  closed: 'bg-zinc-500',
}

const CHANNEL_COLORS: Record<string, string> = {
  instagram_dm: 'bg-purple-500',
  instagram_comments: 'bg-blue-500',
}

/* ---------- Main Panel ---------- */

export function PhoenixAnalyticsPanel() {
  const [metrics, setMetrics] = useState<Metrics | null>(null)
  const [costData, setCostData] = useState<CostData | null>(null)
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  const [dateRange, setDateRange] = useState<'7d' | '14d' | '30d' | '90d'>('7d')
  const [drilldown, setDrilldown] = useState<{ type: string; key: string; label: string } | null>(null)
  const [drilldownData, setDrilldownData] = useState<any[]>([])
  const [drilldownLoading, setDrilldownLoading] = useState(false)

  const fetchAll = useCallback(async () => {
    try {
      const [metricsRes, costRes, brandsRes] = await Promise.allSettled([
        fetch('/api/phoenix/metrics'),
        fetch(`/api/phoenix/analytics/cost?days=${dateRange.replace('d', '')}`),
        fetch('/api/phoenix/brands'),
      ])

      if (metricsRes.status === 'fulfilled' && metricsRes.value.ok) {
        setMetrics(await metricsRes.value.json())
      }
      if (costRes.status === 'fulfilled' && costRes.value.ok) {
        setCostData(await costRes.value.json())
      }
      if (brandsRes.status === 'fulfilled' && brandsRes.value.ok) {
        const data = await brandsRes.value.json()
        setBrands(Array.isArray(data) ? data : data?.brands ?? [])
      }
    } catch (err) {
      log.error('Failed to fetch analytics:', err)
    } finally {
      setLoading(false)
    }
  }, [dateRange])

  async function handleDrilldown(type: string, key: string, label: string) {
    if (drilldown?.key === key && drilldown?.type === type) {
      setDrilldown(null)
      return
    }
    setDrilldown({ type, key, label })
    setDrilldownLoading(true)
    try {
      const params = new URLSearchParams()
      if (type === 'status') params.set('status', key)
      if (type === 'channel') params.set('channel', key)
      const res = await fetch(`/api/phoenix/conversations?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setDrilldownData(data.conversations ?? [])
      }
    } catch { setDrilldownData([]) }
    finally { setDrilldownLoading(false) }
  }

  useSmartPoll(fetchAll, 30_000, { pauseWhenConnected: false })

  if (loading) return <Loader variant="panel" />

  const conv = metrics?.conversations
  const msgs = metrics?.messages
  const dlq = metrics?.dlq

  return (
    <div className="flex flex-col h-full overflow-auto p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Phoenix Analytics</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {brands.length > 0 ? `${brands.length} brand${brands.length > 1 ? 's' : ''} active` : 'Pipeline overview'}
            {' \u00b7 '}Auto-refresh 30s
          </p>
        </div>
        {/* Date range selector */}
        <div className="flex items-center gap-1.5">
          {(['7d', '14d', '30d', '90d'] as const).map(range => (
            <button
              key={range}
              onClick={() => setDateRange(range)}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                dateRange === range
                  ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                  : 'bg-white/5 text-muted-foreground border border-transparent hover:bg-white/10'
              }`}
            >
              {range}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs text-muted-foreground">Live</span>
        </div>
      </div>

      {/* Top row stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <StatCard label="Total Conversations" value={fmt(conv?.total ?? 0)} />
        <StatCard label="Today" value={fmt(conv?.today ?? 0)} color="text-emerald-400" />
        <StatCard label="Total Messages" value={fmt(msgs?.total ?? 0)} />
        <StatCard
          label="DLQ Pending"
          value={fmt(dlq?.pending ?? 0)}
          color={(dlq?.pending ?? 0) > 0 ? 'text-red-400' : 'text-emerald-400'}
        />
        <StatCard
          label="Total Cost"
          value={fmtCost(costData?.total ?? 0)}
          sub={costData?.today ? `Today: ${fmtCost(costData.today)}` : undefined}
          color="text-amber-400"
        />
      </div>

      {/* Charts grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Trend */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-4">
            Daily Conversations
            <span className="text-xs font-normal text-muted-foreground ml-2">
              {conv?.daily && conv.daily.length > 0
                ? `${conv.daily[0].date.slice(5)} — ${conv.daily[conv.daily.length - 1].date.slice(5)}`
                : `Last ${dateRange.replace('d', '')} Days`}
            </span>
          </h3>
          <DailyChart data={conv?.daily ?? []} />
        </div>

        {/* Status Breakdown */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-4">Status Breakdown</h3>
          <div className="space-y-2.5">
            {Object.entries(conv?.byStatus ?? {}).map(([status, count]) => (
              <HBar
                key={status}
                label={status}
                value={count}
                total={conv?.total ?? 0}
                color={STATUS_COLORS[status] ?? 'bg-zinc-500'}
                onClick={() => handleDrilldown('status', status, status.replace(/_/g, ' '))}
              />
            ))}
            {Object.keys(conv?.byStatus ?? {}).length === 0 && (
              <p className="text-xs text-muted-foreground">No data</p>
            )}
          </div>
        </div>

        {/* Channel Breakdown */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-4">Channel Breakdown</h3>
          <div className="space-y-2.5">
            {Object.entries(conv?.byChannel ?? {}).map(([ch, count]) => (
              <HBar
                key={ch}
                label={ch === 'instagram_dm' ? 'DM' : ch === 'instagram_comments' ? 'Comments' : ch}
                value={count}
                total={conv?.total ?? 0}
                color={CHANNEL_COLORS[ch] ?? 'bg-slate-400'}
                onClick={() => handleDrilldown('channel', ch, ch === 'instagram_dm' ? 'DM' : ch === 'instagram_comments' ? 'Comments' : ch)}
              />
            ))}
            {Object.keys(conv?.byChannel ?? {}).length === 0 && (
              <p className="text-xs text-muted-foreground">No data</p>
            )}
          </div>
        </div>

        {/* Messages by Sender */}
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-4">Messages by Sender</h3>
          <div className="space-y-2.5">
            {Object.entries(msgs?.bySender ?? {}).map(([sender, count]) => (
              <HBar
                key={sender}
                label={sender === 'ai' ? 'AI' : sender === 'human' ? 'Human' : 'System'}
                value={count}
                total={msgs?.total ?? 0}
                color={sender === 'ai' ? 'bg-emerald-500' : sender === 'human' ? 'bg-blue-500' : 'bg-amber-500'}
              />
            ))}
            {Object.keys(msgs?.bySender ?? {}).length === 0 && (
              <p className="text-xs text-muted-foreground">No data</p>
            )}
          </div>
        </div>
      </div>

      {/* Drilldown panel */}
      {drilldown && (
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold capitalize">{drilldown.label} — {drilldownData.length} ta suhbat</h3>
            <button onClick={() => setDrilldown(null)} className="text-xs text-muted-foreground hover:text-foreground">&times; Yopish</button>
          </div>
          {drilldownLoading ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Yuklanmoqda...</p>
          ) : drilldownData.length === 0 ? (
            <p className="text-xs text-muted-foreground py-4 text-center">Ma'lumot topilmadi</p>
          ) : (
            <div className="divide-y divide-border max-h-64 overflow-y-auto">
              {drilldownData.slice(0, 20).map((conv: any) => (
                <div key={conv.id} className="flex items-center justify-between py-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${
                      conv.status === 'ai_active' ? 'bg-emerald-500' :
                      conv.status === 'awaiting_human' ? 'bg-amber-500' :
                      conv.status === 'closed' ? 'bg-zinc-500' : 'bg-blue-500'
                    }`} />
                    <span className="font-medium truncate">{conv.external_user_id}</span>
                    <span className="text-muted-foreground">{conv.channel === 'instagram_dm' ? 'DM' : conv.channel === 'instagram_comments' ? 'Comment' : conv.channel}</span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-muted-foreground capitalize">{conv.status?.replace(/_/g, ' ')}</span>
                    <span className="text-muted-foreground">{new Date(conv.updated_at).toLocaleDateString('uz')}</span>
                  </div>
                </div>
              ))}
              {drilldownData.length > 20 && (
                <p className="text-[10px] text-muted-foreground py-2 text-center">+{drilldownData.length - 20} ta ko'proq</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Cost Section */}
      {costData && (
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-4">Cost Breakdown</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <p className="text-xs text-muted-foreground">Today</p>
              <p className="text-lg font-bold text-amber-400">{fmtCost(costData.today)}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-lg font-bold text-foreground">{fmtCost(costData.total)}</p>
            </div>
          </div>
          {costData.byModel && Object.keys(costData.byModel).length > 0 && (
            <div className="mt-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-3">By Model</p>
              <CostPieChart data={costData.byModel} />
            </div>
          )}
        </div>
      )}

      {/* Brands context */}
      {brands.length > 0 && (
        <div className="bg-surface-1 rounded-lg border border-border p-4">
          <h3 className="text-sm font-semibold mb-3">Active Brands</h3>
          <div className="flex flex-wrap gap-2">
            {brands.map((b) => (
              <span
                key={b.id}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-2 border border-border text-xs text-foreground"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                {b.name || b.slug}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
