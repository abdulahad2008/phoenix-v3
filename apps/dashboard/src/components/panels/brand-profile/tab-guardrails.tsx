'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const FORBIDDEN_TOPICS = [
  { key: 'politics', label: 'Siyosat' }, { key: 'religion', label: 'Din' }, { key: 'competitors', label: 'Raqobatchilar' },
  { key: 'medical_advice', label: 'Tibbiy maslahat' }, { key: 'legal_advice', label: 'Huquqiy maslahat' }, { key: 'adult', label: 'Kattalar kontenti' },
]

export function TabGuardrails({ profile, saveSection, saving }: TabProps) {
  const guardrails = (profile.guardrails ?? {}) as Record<string, any>
  const differentiators = (profile.differentiators ?? []) as string[]

  const [mustNeverSay, setMustNeverSay] = useState<string[]>(guardrails.must_never_say ?? [])
  const [forbiddenTopics, setForbiddenTopics] = useState<string[]>(guardrails.forbidden_topics ?? [])
  const [competitorsBlocklist, setCompetitorsBlocklist] = useState<string[]>(guardrails.competitors_blocklist ?? [])
  const [aiDisclosureEnabled, setAiDisclosureEnabled] = useState(guardrails.ai_disclosure?.enabled ?? true)
  const [aiDisclosureText, setAiDisclosureText] = useState(guardrails.ai_disclosure?.text ?? '')
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(guardrails.max_discount_authority)
  const [diffs, setDiffs] = useState<string[]>(differentiators)

  useEffect(() => {
    const g = (profile.guardrails ?? {}) as Record<string, any>
    setMustNeverSay(g.must_never_say ?? []); setForbiddenTopics(g.forbidden_topics ?? [])
    setCompetitorsBlocklist(g.competitors_blocklist ?? []); setAiDisclosureEnabled(g.ai_disclosure?.enabled ?? true)
    setAiDisclosureText(g.ai_disclosure?.text ?? ''); setMaxDiscount(g.max_discount_authority)
    setDiffs((profile.differentiators ?? []) as string[])
  }, [profile.guardrails, profile.differentiators])

  function toggleTopic(key: string) { setForbiddenTopics(forbiddenTopics.includes(key) ? forbiddenTopics.filter(t => t !== key) : [...forbiddenTopics, key]) }

  async function handleSave() {
    await saveSection('guardrails', {
      must_never_say: mustNeverSay.length > 0 ? mustNeverSay : undefined, forbidden_topics: forbiddenTopics,
      competitors_blocklist: competitorsBlocklist.length > 0 ? competitorsBlocklist : undefined,
      ai_disclosure: { enabled: aiDisclosureEnabled, text: aiDisclosureText || undefined }, max_discount_authority: maxDiscount,
    })
    await saveSection('differentiators', diffs)
  }

  return (
    <div className="space-y-6">
      <div><h3 className="text-base font-bold">Guardrails</h3><p className="text-xs text-muted-foreground mt-1">AI xavfsizlik qoidalari va cheklovlar</p></div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Forbidden Topics</label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {FORBIDDEN_TOPICS.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => toggleTopic(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${forbiddenTopics.includes(key) ? 'border-red-400 bg-red-500/10 text-red-400 font-medium' : 'border-border text-muted-foreground hover:border-red-400/50'}`}>{label}</button>
          ))}
        </div>
      </div>
      <ProfileField type="tags" label="Must Never Say" value={mustNeverSay} onChange={setMustNeverSay} placeholder="AI hech qachon aytmaydigan so'zlar..." hint="Masalan: 'arzon', 'eng yaxshi', 'kafolatlaymiz'" />
      <ProfileField type="tags" label="Competitors Blocklist" value={competitorsBlocklist} onChange={setCompetitorsBlocklist} placeholder="Raqobatchi brendlar..." hint="AI bu brendlarni hech qachon tilga olmaydi" />
      <div className="space-y-3">
        <ProfileField type="toggle" label="AI Disclosure" value={aiDisclosureEnabled} onChange={setAiDisclosureEnabled} hint="Mijozga AI ekanligini aytish" />
        {aiDisclosureEnabled && <ProfileField type="text" label="Disclosure Text" value={aiDisclosureText} onChange={setAiDisclosureText} placeholder="Men AI yordamchiman..." maxLength={200} />}
      </div>
      <ProfileField type="number" label="Max Discount Authority (%)" value={maxDiscount} onChange={setMaxDiscount} min={0} max={100} hint="AI berishi mumkin bo'lgan maksimal chegirma foizi" />
      <div className="border-t border-border pt-6 space-y-3">
        <h4 className="text-sm font-bold">Differentiators (USP)</h4>
        <p className="text-xs text-muted-foreground">Brendning 5 tagacha noyob xususiyati</p>
        <ProfileField type="tags" label="" value={diffs} onChange={setDiffs} placeholder="Noyob xususiyat qo'shing..." maxItems={5} />
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Guardrails'}</Button>
      </div>
    </div>
  )
}
