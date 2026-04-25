'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface ToneExample { scenario: string; good: string; bad: string }

export function TabVoice({ profile, saveSection, saving }: TabProps) {
  const voice = (profile.voice ?? {}) as Record<string, any>
  const [personality, setPersonality] = useState<string[]>(voice.personality ?? [])
  const [formality, setFormality] = useState(voice.formality ?? 'siz')
  const [sentenceMax, setSentenceMax] = useState<number | undefined>(voice.sentence_max ?? 3)
  const [emojiPolicy, setEmojiPolicy] = useState(voice.emoji_policy ?? 'minimal')
  const [emojiWhitelist, setEmojiWhitelist] = useState<string[]>(voice.emoji_whitelist ?? [])
  const [lovedWords, setLovedWords] = useState<string[]>(voice.loved_words ?? [])
  const [forbiddenWords, setForbiddenWords] = useState<string[]>(voice.forbidden_words ?? [])
  const [greeting, setGreeting] = useState(voice.signature_greeting ?? '')
  const [closing, setClosing] = useState(voice.signature_closing ?? '')
  const [toneExamples, setToneExamples] = useState<ToneExample[]>(voice.tone_examples ?? [])

  useEffect(() => {
    const v = (profile.voice ?? {}) as Record<string, any>
    setPersonality(v.personality ?? [])
    setFormality(v.formality ?? 'siz')
    setSentenceMax(v.sentence_max ?? 3)
    setEmojiPolicy(v.emoji_policy ?? 'minimal')
    setEmojiWhitelist(v.emoji_whitelist ?? [])
    setLovedWords(v.loved_words ?? [])
    setForbiddenWords(v.forbidden_words ?? [])
    setGreeting(v.signature_greeting ?? '')
    setClosing(v.signature_closing ?? '')
    setToneExamples(v.tone_examples ?? [])
  }, [profile.voice])

  function addToneExample() { setToneExamples([...toneExamples, { scenario: '', good: '', bad: '' }]) }
  function updateToneExample(idx: number, field: keyof ToneExample, value: string) { setToneExamples(toneExamples.map((t, i) => i === idx ? { ...t, [field]: value } : t)) }
  function removeToneExample(idx: number) { setToneExamples(toneExamples.filter((_, i) => i !== idx)) }

  function handleSave() {
    saveSection('voice', {
      personality, formality, sentence_max: sentenceMax, emoji_policy: emojiPolicy,
      emoji_whitelist: emojiWhitelist.length > 0 ? emojiWhitelist : undefined,
      loved_words: lovedWords.length > 0 ? lovedWords : undefined,
      forbidden_words: forbiddenWords.length > 0 ? forbiddenWords : undefined,
      signature_greeting: greeting || undefined, signature_closing: closing || undefined,
      tone_examples: toneExamples.length > 0 ? toneExamples : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Voice</h3>
        <p className="text-xs text-muted-foreground mt-1">AI ning gaplashish uslubi va shaxsiyati</p>
      </div>
      <ProfileField type="tags" label="Personality Traits" value={personality} onChange={setPersonality} required placeholder="samimiy, professional, yordam beruvchi..." maxItems={5} hint="2-5 ta xususiyat" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ProfileField type="select" label="Formality" value={formality} onChange={setFormality} required options={[{ value: 'siz', label: 'Siz (hurmatli)' }, { value: 'sen', label: 'Sen (samimiy)' }]} />
        <ProfileField type="number" label="Max Sentences" value={sentenceMax} onChange={setSentenceMax} min={1} max={6} hint="Har bir javobdagi max gap soni" />
        <ProfileField type="select" label="Emoji Policy" value={emojiPolicy} onChange={setEmojiPolicy} options={[{ value: 'none', label: 'Yo\'q' }, { value: 'minimal', label: 'Minimal' }, { value: 'moderate', label: 'O\'rtacha' }, { value: 'heavy', label: 'Ko\'p' }]} />
      </div>
      <ProfileField type="tags" label="Emoji Whitelist" value={emojiWhitelist} onChange={setEmojiWhitelist} placeholder="Ruxsat berilgan emojilar..." maxItems={10} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="tags" label="Loved Words" value={lovedWords} onChange={setLovedWords} placeholder="Yoqtiradigan so'zlar..." maxItems={20} hint="AI ko'p ishlatadigan so'zlar" />
        <ProfileField type="tags" label="Forbidden Words" value={forbiddenWords} onChange={setForbiddenWords} placeholder="Taqiqlangan so'zlar..." maxItems={30} hint="AI hech qachon ishlatmaydigan so'zlar" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Signature Greeting" value={greeting} onChange={setGreeting} placeholder="Salom! Sizga qanday yordam beray?" maxLength={200} />
        <ProfileField type="text" label="Signature Closing" value={closing} onChange={setClosing} placeholder="Yana savollaringiz bo'lsa, yozing!" maxLength={200} />
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Tone Examples</label>
          <button type="button" onClick={addToneExample} className="text-xs text-accent hover:underline">+ Add example</button>
        </div>
        {toneExamples.map((ex, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Example {idx + 1}</span>
              <button type="button" onClick={() => removeToneExample(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <ProfileField type="text" label="Scenario" value={ex.scenario} onChange={(v) => updateToneExample(idx, 'scenario', v)} placeholder="Mijoz narx so'raganda..." />
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="textarea" label="Good Response" value={ex.good} onChange={(v) => updateToneExample(idx, 'good', v)} placeholder="To'g'ri javob..." rows={2} />
              <ProfileField type="textarea" label="Bad Response" value={ex.bad} onChange={(v) => updateToneExample(idx, 'bad', v)} placeholder="Noto'g'ri javob..." rows={2} />
            </div>
          </div>
        ))}
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || personality.length < 2}>{saving ? 'Saving...' : 'Save Voice'}</Button>
      </div>
    </div>
  )
}
