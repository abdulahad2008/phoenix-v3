'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface DaySchedule { is_open: boolean; open: string; close: string }

const DAYS = [
  { key: 'mon', label: 'Dushanba' }, { key: 'tue', label: 'Seshanba' },
  { key: 'wed', label: 'Chorshanba' }, { key: 'thu', label: 'Payshanba' },
  { key: 'fri', label: 'Juma' }, { key: 'sat', label: 'Shanba' },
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
    for (const d of DAYS) { s[d.key] = hours.schedule?.[d.key] ?? { ...DEFAULT_DAY } }
    return s
  })

  useEffect(() => {
    const h = (profile.hours ?? {}) as Record<string, any>
    setTimezone(h.timezone ?? 'Asia/Tashkent')
    setAi247(h.ai_24_7 ?? true)
    setOutOfHoursMsg(h.out_of_hours_message ?? '')
    const s: Record<string, DaySchedule> = {}
    for (const d of DAYS) { s[d.key] = h.schedule?.[d.key] ?? { ...DEFAULT_DAY } }
    setSchedule(s)
  }, [profile.hours])

  function updateDay(key: string, field: keyof DaySchedule, value: unknown) {
    setSchedule((prev) => ({ ...prev, [key]: { ...prev[key], [field]: value } }))
  }

  function handleSave() {
    saveSection('hours', { timezone, schedule, ai_24_7: ai247, out_of_hours_message: outOfHoursMsg || undefined })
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
      {!ai247 && <ProfileField type="textarea" label="Out-of-hours Message" value={outOfHoursMsg} onChange={setOutOfHoursMsg} placeholder="Hozir ish vaqti emas. Ertaga 09:00 da javob beramiz." maxLength={300} rows={2} />}
      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Weekly Schedule</label>
        <div className="rounded-lg border border-border overflow-hidden">
          {DAYS.map(({ key, label }) => (
            <div key={key} className={`flex items-center gap-3 px-3 py-2 ${key !== 'sun' ? 'border-b border-border/50' : ''}`}>
              <button type="button" onClick={() => updateDay(key, 'is_open', !schedule[key].is_open)}
                className={`w-4 h-4 rounded border ${schedule[key].is_open ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-500'}`} />
              <span className="text-sm w-24">{label}</span>
              {schedule[key].is_open ? (
                <div className="flex items-center gap-2 text-sm">
                  <input type="time" value={schedule[key].open} onChange={(e) => updateDay(key, 'open', e.target.value)} className="rounded border border-border bg-background px-2 py-1 text-sm" />
                  <span className="text-muted-foreground">—</span>
                  <input type="time" value={schedule[key].close} onChange={(e) => updateDay(key, 'close', e.target.value)} className="rounded border border-border bg-background px-2 py-1 text-sm" />
                </div>
              ) : <span className="text-xs text-muted-foreground">Yopiq</span>}
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Hours'}</Button>
      </div>
    </div>
  )
}
