'use client'

import { useState, useMemo } from 'react'

interface LivePreviewProps {
  profile: Record<string, unknown>
}

const SAMPLE_QUESTIONS = [
  { q: 'Narxi qancha?', intent: 'price' },
  { q: 'Yetkazib berasizmi?', intent: 'delivery' },
  { q: 'Salom!', intent: 'greeting' },
]

export function LivePreview({ profile }: LivePreviewProps) {
  const [activeQ, setActiveQ] = useState(0)

  const identity = (profile.identity ?? {}) as Record<string, unknown>
  const voice = (profile.voice ?? {}) as Record<string, unknown>
  const faq = (profile.faq ?? []) as Array<Record<string, unknown>>
  const delivery = (profile.delivery ?? {}) as Record<string, unknown>
  const products = (profile.products ?? []) as Array<Record<string, unknown>>

  const greeting = (voice.signature_greeting as string) || `Salom! ${identity.name || 'Brend'} yordamchisi xizmatda.`
  const formality = (voice.formality as string) || 'siz'

  const generateResponse = useMemo(() => {
    const q = SAMPLE_QUESTIONS[activeQ]
    if (!q) return ''

    if (q.intent === 'greeting') return greeting

    if (q.intent === 'price') {
      const matchedFaq = faq.find(f => f.intent === 'price')
      if (matchedFaq) return matchedFaq.answer as string
      if (products.length > 0) {
        const p = products[0] as Record<string, unknown>
        const price = (p.price as Record<string, unknown>)
        return `${p.name} — ${(price?.amount as number)?.toLocaleString()} ${price?.currency ?? 'UZS'}. Yana nima ${formality === 'sen' ? 'kerak' : 'kerak bo\'lsa ayting'}?`
      }
      return 'Mahsulot hali qo\'shilmagan.'
    }

    if (q.intent === 'delivery') {
      const matchedFaq = faq.find(f => f.intent === 'delivery')
      if (matchedFaq) return matchedFaq.answer as string
      const zones = (delivery.zones as Array<Record<string, unknown>>) ?? []
      if (zones.length > 0) {
        const z = zones[0]
        return `Ha, ${z.name} ga ${z.time} da yetkazamiz. Narxi: ${(z.price as number)?.toLocaleString()} so'm.`
      }
      return 'Yetkazib berish haqida ma\'lumot hali kiritilmagan.'
    }

    return ''
  }, [activeQ, greeting, formality, faq, products, delivery])

  const personality = ((voice.personality as string[]) ?? []).join(', ')

  return (
    <div className="flex flex-col h-full">
      <div className="px-4 py-3 border-b border-border">
        <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Live Preview</h3>
        <p className="text-[10px] text-muted-foreground mt-0.5">AI brendingiz nomidan shunday javob beradi</p>
      </div>

      {personality && (
        <div className="px-4 py-2 border-b border-border/50">
          <p className="text-[10px] text-muted-foreground">
            Shaxsiyat: <span className="text-foreground">{personality}</span>
            {' · '}{formality === 'siz' ? 'Hurmatli' : 'Samimiy'} ohang
          </p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        <div className="flex justify-end">
          <div className="bg-blue-500/20 rounded-2xl rounded-br-md px-3 py-2 max-w-[80%]">
            <p className="text-sm">{SAMPLE_QUESTIONS[activeQ]?.q}</p>
          </div>
        </div>
        <div className="flex justify-start">
          <div className="bg-surface-2 rounded-2xl rounded-bl-md px-3 py-2 max-w-[80%]">
            <p className="text-sm">{generateResponse || '...'}</p>
          </div>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-border">
        <p className="text-[10px] text-muted-foreground mb-2">Sinab ko'ring:</p>
        <div className="flex gap-1.5 flex-wrap">
          {SAMPLE_QUESTIONS.map((sq, i) => (
            <button key={i} onClick={() => setActiveQ(i)}
              className={`px-2.5 py-1 rounded-full text-[10px] transition-colors ${
                activeQ === i ? 'bg-blue-500/20 text-blue-300 font-medium' : 'bg-white/5 text-muted-foreground hover:bg-white/10'
              }`}>
              {sq.q}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
