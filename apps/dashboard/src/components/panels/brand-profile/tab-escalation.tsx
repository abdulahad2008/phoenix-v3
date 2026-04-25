'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Operator { name: string; telegram_id: string; role: string; is_active: boolean }

const HANDOFF_INTENTS = [
  { key: 'complaint', label: 'Shikoyat' }, { key: 'refund', label: 'Qaytarish' },
  { key: 'warranty_claim', label: 'Kafolat' }, { key: 'wholesale', label: 'Ulgurji' }, { key: 'partnership', label: 'Hamkorlik' },
]
const ROLES = [{ value: 'owner', label: 'Egasi' }, { value: 'manager', label: 'Menejer' }, { value: 'support', label: 'Support' }]

export function TabEscalation({ profile, saveSection, saving }: TabProps) {
  const escalation = (profile.escalation ?? {}) as Record<string, any>
  const [handoffKeywords, setHandoffKeywords] = useState<string[]>(escalation.handoff_keywords ?? [])
  const [handoffIntents, setHandoffIntents] = useState<string[]>(escalation.handoff_on_intents ?? [])
  const [handoffLowConfidence, setHandoffLowConfidence] = useState(escalation.handoff_on_low_confidence ?? true)
  const [confidenceThreshold, setConfidenceThreshold] = useState<number | undefined>(escalation.confidence_threshold ?? 0.6)
  const [vipThreshold, setVipThreshold] = useState<number | undefined>(escalation.vip_order_threshold)
  const [businessHoursOnly, setBusinessHoursOnly] = useState(escalation.business_hours_only ?? false)
  const [operators, setOperators] = useState<Operator[]>(escalation.operators ?? [])

  useEffect(() => {
    const e = (profile.escalation ?? {}) as Record<string, any>
    setHandoffKeywords(e.handoff_keywords ?? []); setHandoffIntents(e.handoff_on_intents ?? [])
    setHandoffLowConfidence(e.handoff_on_low_confidence ?? true); setConfidenceThreshold(e.confidence_threshold ?? 0.6)
    setVipThreshold(e.vip_order_threshold); setBusinessHoursOnly(e.business_hours_only ?? false); setOperators(e.operators ?? [])
  }, [profile.escalation])

  function toggleIntent(key: string) { setHandoffIntents(handoffIntents.includes(key) ? handoffIntents.filter(i => i !== key) : [...handoffIntents, key]) }
  function addOperator() { setOperators([...operators, { name: '', telegram_id: '', role: 'support', is_active: true }]) }
  function updateOperator(idx: number, updates: Partial<Operator>) { setOperators(operators.map((o, i) => i === idx ? { ...o, ...updates } : o)) }
  function removeOperator(idx: number) { setOperators(operators.filter((_, i) => i !== idx)) }

  function handleSave() {
    saveSection('escalation', {
      handoff_keywords: handoffKeywords.length > 0 ? handoffKeywords : undefined,
      handoff_on_intents: handoffIntents, handoff_on_low_confidence: handoffLowConfidence,
      confidence_threshold: confidenceThreshold, vip_order_threshold: vipThreshold,
      business_hours_only: businessHoursOnly, operators: operators.filter(o => o.name),
    })
  }

  return (
    <div className="space-y-6">
      <div><h3 className="text-base font-bold">Escalation</h3><p className="text-xs text-muted-foreground mt-1">Operatorga uzatish qoidalari</p></div>
      <ProfileField type="tags" label="Handoff Keywords" value={handoffKeywords} onChange={setHandoffKeywords} placeholder="STOP, operator, menejer..." hint="Shu so'zlar kelganda operatorga uzatadi" />
      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Handoff on Intents</label>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
          {HANDOFF_INTENTS.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => toggleIntent(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${handoffIntents.includes(key) ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-border text-muted-foreground hover:border-accent/50'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="toggle" label="Handoff on Low Confidence" value={handoffLowConfidence} onChange={setHandoffLowConfidence} />
        {handoffLowConfidence && <ProfileField type="number" label="Confidence Threshold" value={confidenceThreshold} onChange={setConfidenceThreshold} min={0} max={1} step={0.1} hint="0.6 = 60% dan past ishonch" />}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="number" label="VIP Order Threshold (UZS)" value={vipThreshold} onChange={setVipThreshold} min={0} hint="Katta buyurtmalarni operatorga uzatish" />
        <ProfileField type="toggle" label="Business Hours Only" value={businessHoursOnly} onChange={setBusinessHoursOnly} hint="Faqat ish vaqtida uzatish" />
      </div>
      <div className="space-y-3 border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold">Operators</h4>
          <button type="button" onClick={addOperator} className="text-xs text-accent hover:underline">+ Add operator</button>
        </div>
        {operators.map((op, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <ProfileField type="toggle" label="" value={op.is_active} onChange={(v) => updateOperator(idx, { is_active: v })} />
              <button type="button" onClick={() => removeOperator(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <ProfileField type="text" label="Name" value={op.name} onChange={(v) => updateOperator(idx, { name: v })} required placeholder="Ism" />
              <ProfileField type="text" label="Telegram ID" value={op.telegram_id} onChange={(v) => updateOperator(idx, { telegram_id: v })} placeholder="@username yoki ID" />
              <ProfileField type="select" label="Role" value={op.role} onChange={(v) => updateOperator(idx, { role: v })} options={ROLES} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Escalation'}</Button>
      </div>
    </div>
  )
}
