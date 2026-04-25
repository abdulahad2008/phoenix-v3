'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface FaqItem { id: string; question: string; question_aliases: string[]; answer: string; intent: string; channel: string; redirect_to_dm: boolean; is_active: boolean }
interface Objection { id: string; trigger: string; trigger_keywords: string[]; response: string; fallback: string; max_retries: number | undefined }

const INTENTS = [
  { value: 'price', label: 'Narx' }, { value: 'delivery', label: 'Yetkazish' }, { value: 'payment', label: 'To\'lov' },
  { value: 'stock', label: 'Mavjudlik' }, { value: 'location', label: 'Manzil' }, { value: 'hours', label: 'Ish vaqti' },
  { value: 'return', label: 'Qaytarish' }, { value: 'warranty', label: 'Kafolat' }, { value: 'other', label: 'Boshqa' },
]
const CHANNELS = [{ value: 'both', label: 'Ikkalasida' }, { value: 'comment_only', label: 'Faqat izoh' }, { value: 'dm_only', label: 'Faqat DM' }]
const FALLBACKS = [{ value: 'escalate', label: 'Operatorga uzatish' }, { value: 'stop_pushing', label: 'To\'xtatish' }, { value: 'offer_alternative', label: 'Muqobil taklif' }]

function newFaq(): FaqItem { return { id: crypto.randomUUID().slice(0, 8), question: '', question_aliases: [], answer: '', intent: 'other', channel: 'both', redirect_to_dm: false, is_active: true } }
function newObjection(): Objection { return { id: crypto.randomUUID().slice(0, 8), trigger: '', trigger_keywords: [], response: '', fallback: 'stop_pushing', max_retries: 1 } }

export function TabFaq({ profile, saveSection, saving }: TabProps) {
  const [faqs, setFaqs] = useState<FaqItem[]>(profile.faq as FaqItem[] ?? [])
  const [objections, setObjections] = useState<Objection[]>(profile.objections as Objection[] ?? [])

  useEffect(() => { setFaqs(profile.faq as FaqItem[] ?? []); setObjections(profile.objections as Objection[] ?? []) }, [profile.faq, profile.objections])

  function addFaq() { setFaqs([...faqs, newFaq()]) }
  function updateFaq(idx: number, updates: Partial<FaqItem>) { setFaqs(faqs.map((f, i) => i === idx ? { ...f, ...updates } : f)) }
  function removeFaq(idx: number) { setFaqs(faqs.filter((_, i) => i !== idx)) }

  function addObjection() { setObjections([...objections, newObjection()]) }
  function updateObjection(idx: number, updates: Partial<Objection>) { setObjections(objections.map((o, i) => i === idx ? { ...o, ...updates } : o)) }
  function removeObjection(idx: number) { setObjections(objections.filter((_, i) => i !== idx)) }

  async function handleSave() {
    await saveSection('faq', faqs.filter(f => f.question && f.answer))
    await saveSection('objections', objections.filter(o => o.trigger && o.response))
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h3 className="text-base font-bold">FAQ</h3><p className="text-xs text-muted-foreground mt-1">{faqs.length} ta savol-javob</p></div>
        <Button variant="outline" size="sm" onClick={addFaq}>+ Add FAQ</Button>
      </div>
      {faqs.map((faq, idx) => (
        <div key={faq.id} className="rounded-lg border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">FAQ {idx + 1}</span>
            <div className="flex gap-3">
              <ProfileField type="toggle" label="" value={faq.is_active} onChange={(v) => updateFaq(idx, { is_active: v })} />
              <button type="button" onClick={() => removeFaq(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
          </div>
          <ProfileField type="text" label="Question" value={faq.question} onChange={(v) => updateFaq(idx, { question: v })} required placeholder="Yetkazish qancha turadi?" maxLength={200} />
          <ProfileField type="tags" label="Question Aliases" value={faq.question_aliases} onChange={(v) => updateFaq(idx, { question_aliases: v })} placeholder="Muqobil savollar..." maxItems={8} />
          <ProfileField type="textarea" label="Answer" value={faq.answer} onChange={(v) => updateFaq(idx, { answer: v })} required placeholder="Javob matni..." maxLength={600} rows={3} />
          <div className="grid grid-cols-3 gap-3">
            <ProfileField type="select" label="Intent" value={faq.intent} onChange={(v) => updateFaq(idx, { intent: v })} options={INTENTS} />
            <ProfileField type="select" label="Channel" value={faq.channel} onChange={(v) => updateFaq(idx, { channel: v })} options={CHANNELS} />
            <ProfileField type="toggle" label="Redirect to DM" value={faq.redirect_to_dm} onChange={(v) => updateFaq(idx, { redirect_to_dm: v })} />
          </div>
        </div>
      ))}
      <div className="border-t border-border pt-6">
        <div className="flex items-center justify-between">
          <div><h4 className="text-sm font-bold">Objections</h4><p className="text-xs text-muted-foreground mt-1">Mijoz e'tirozlariga javoblar</p></div>
          <Button variant="outline" size="sm" onClick={addObjection}>+ Add Objection</Button>
        </div>
      </div>
      {objections.map((obj, idx) => (
        <div key={obj.id} className="rounded-lg border border-border p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Objection {idx + 1}</span>
            <button type="button" onClick={() => removeObjection(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
          </div>
          <ProfileField type="text" label="Trigger" value={obj.trigger} onChange={(v) => updateObjection(idx, { trigger: v })} required placeholder="Qimmat, arzon joydan topaman" />
          <ProfileField type="tags" label="Trigger Keywords" value={obj.trigger_keywords} onChange={(v) => updateObjection(idx, { trigger_keywords: v })} placeholder="qimmat, arzon..." />
          <ProfileField type="textarea" label="Response" value={obj.response} onChange={(v) => updateObjection(idx, { response: v })} required placeholder="Javob matni..." maxLength={400} rows={2} />
          <div className="grid grid-cols-2 gap-3">
            <ProfileField type="select" label="Fallback" value={obj.fallback} onChange={(v) => updateObjection(idx, { fallback: v })} options={FALLBACKS} />
            <ProfileField type="number" label="Max Retries" value={obj.max_retries} onChange={(v) => updateObjection(idx, { max_retries: v })} min={0} max={5} />
          </div>
        </div>
      ))}
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save FAQ & Objections'}</Button>
      </div>
    </div>
  )
}
