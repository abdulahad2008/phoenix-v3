'use client'

import { useState, useCallback } from 'react'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'
import { Button } from '@/components/ui/button'

const log = createClientLogger('PhoenixQueue')

interface QueuedAction {
  id: string
  action_type: string
  proposed_message: string
  reason: string
  confidence: number
  status: string
  created_at: string
  expires_at: string
  external_user_id?: string
  channel?: string
}

const ACTION_LABELS: Record<string, string> = {
  followup: 'Follow-up',
  upsell: 'Upsell',
  reengagement: 'Re-engagement',
  cart_recovery: 'Cart Recovery',
}

function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="bg-surface-1 rounded-lg border border-border p-3 text-center">
      <p className="text-xs text-muted-foreground uppercase">{label}</p>
      <p className={`text-xl font-bold mt-1 ${color ?? 'text-foreground'}`}>{value}</p>
    </div>
  )
}

export function PhoenixQueuePanel() {
  const [actions, setActions] = useState<QueuedAction[]>([])
  const [stats, setStats] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [flashMap, setFlashMap] = useState<Record<string, 'approve' | 'reject'>>({})

  const fetchData = useCallback(async () => {
    try {
      const [actionsRes, statsRes] = await Promise.all([
        fetch('/api/phoenix/queued-actions?status=pending'),
        fetch('/api/phoenix/queued-actions/stats?brandId=wolteruz'),
      ])
      if (actionsRes.ok) {
        const data = await actionsRes.json()
        setActions(data.actions ?? [])
      }
      if (statsRes.ok) {
        setStats(await statsRes.json())
      }
    } catch (err) {
      log.error('Failed to fetch queue data:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useSmartPoll(fetchData, 30000, { pauseWhenConnected: false })

  const handleAction = async (id: string, action: 'approve' | 'reject') => {
    setFlashMap((prev) => ({ ...prev, [id]: action }))
    try {
      await fetch(`/api/phoenix/queued-actions/${id}/${action}`, { method: 'POST' })
      setTimeout(() => {
        setFlashMap((prev) => { const next = { ...prev }; delete next[id]; return next })
        fetchData()
      }, 600)
    } catch (err) {
      log.error(`Failed to ${action} action ${id}:`, err)
      setFlashMap((prev) => { const next = { ...prev }; delete next[id]; return next })
    }
  }

  if (loading) return <Loader variant="panel" />

  return (
    <div className="flex flex-col h-full overflow-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Proactive Queue</h2>
        <div className="flex items-center gap-1.5">
          <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs text-muted-foreground">Live</span>
        </div>
      </div>

      {/* Summary Stat Cards */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard
          label="Pending"
          value={stats.pending ?? 0}
          color={(stats.pending ?? 0) > 0 ? 'text-amber-400' : 'text-foreground'}
        />
        <StatCard
          label="Approved Today"
          value={stats.approved ?? 0}
          color="text-emerald-400"
        />
        <StatCard
          label="Rejected Today"
          value={stats.rejected ?? 0}
          color={(stats.rejected ?? 0) > 0 ? 'text-red-400' : 'text-foreground'}
        />
      </div>

      {/* Full Stats */}
      {Object.keys(stats).length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(stats)
            .filter(([k]) => k !== 'total' && k !== 'pending' && k !== 'approved' && k !== 'rejected')
            .map(([key, val]) => (
              <StatCard
                key={key}
                label={key}
                value={val}
                color={key === 'sent' ? 'text-emerald-400' : undefined}
              />
            ))}
        </div>
      )}

      {/* Pending Actions */}
      {actions.length === 0 ? (
        <div className="bg-surface-1 rounded-lg border border-border p-12 flex flex-col items-center gap-4 text-center">
          <div className="w-16 h-16 rounded-full bg-surface-2 flex items-center justify-center">
            <svg className="w-8 h-8 text-muted-foreground/40" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">All caught up</p>
            <p className="text-xs text-muted-foreground mt-1">No pending actions — the AI is running smoothly.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {actions.map((action) => {
            const flash = flashMap[action.id]
            return (
              <div
                key={action.id}
                className={`rounded-lg border p-4 transition-colors duration-300 ${
                  flash === 'approve'
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : flash === 'reject'
                    ? 'bg-red-500/10 border-red-500/40'
                    : 'bg-surface-1 border-border'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="bg-amber-500/15 text-amber-400 text-xs px-2 py-0.5 rounded font-medium">
                        {ACTION_LABELS[action.action_type] ?? action.action_type}
                      </span>
                      <span className="text-muted-foreground text-xs">{Math.round(action.confidence * 100)}% confidence</span>
                      {action.channel && (
                        <span className="text-muted-foreground text-xs">| {action.channel}</span>
                      )}
                    </div>
                    <p className="text-sm text-foreground mb-1">{action.proposed_message}</p>
                    <p className="text-xs text-muted-foreground">{action.reason}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Expires: {new Date(action.expires_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <Button
                      size="sm"
                      variant="default"
                      disabled={!!flash}
                      onClick={() => handleAction(action.id, 'approve')}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs"
                    >
                      {flash === 'approve' ? 'Approved ✓' : 'Approve'}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!!flash}
                      onClick={() => handleAction(action.id, 'reject')}
                      className={`text-xs ${flash === 'reject' ? 'border-red-500/60 text-red-400' : 'text-muted-foreground'}`}
                    >
                      {flash === 'reject' ? 'Rejected ✗' : 'Reject'}
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
