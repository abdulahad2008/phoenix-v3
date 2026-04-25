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
              : 'Profil to\'liq!'}
          </span>
          {saving && <span className="text-[10px] text-amber-400 animate-pulse">Saqlanmoqda...</span>}
          {!saving && lastSaved && (
            <span className="text-[10px] text-muted-foreground/50">
              Saqlangan: {lastSaved.toLocaleTimeString('uz', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
        </div>
      </div>
      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
        publishStatus === 'published' ? 'bg-emerald-500/15 text-emerald-400' :
        publishStatus === 'draft' ? 'bg-amber-500/15 text-amber-400' :
        'bg-zinc-500/15 text-zinc-400'
      }`}>
        {publishStatus === 'published' ? 'Published' : publishStatus === 'draft' ? 'Draft' : 'Archived'}
      </span>
      <Button size="sm" onClick={onPublish} disabled={!canPublish}
        className={publishStatus === 'published' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}>
        {publishing ? 'Publishing...' : publishStatus === 'published' ? 'Re-publish' : 'Publish'}
      </Button>
    </div>
  )
}
