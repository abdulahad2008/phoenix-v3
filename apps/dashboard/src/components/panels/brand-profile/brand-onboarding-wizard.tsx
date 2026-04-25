'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'
import { createClientLogger } from '@/lib/client-logger'

const log = createClientLogger('BrandOnboarding')

const CATEGORIES = [
  { value: 'food', label: 'Oziq-ovqat', emoji: '🍔' },
  { value: 'fashion', label: 'Moda', emoji: '👗' },
  { value: 'beauty', label: 'Go\'zallik', emoji: '💄' },
  { value: 'electronics', label: 'Elektronika', emoji: '📱' },
  { value: 'home', label: 'Uy-ro\'zg\'or', emoji: '🏠' },
  { value: 'kids', label: 'Bolalar', emoji: '👶' },
  { value: 'service', label: 'Xizmat', emoji: '🔧' },
  { value: 'education', label: 'Ta\'lim', emoji: '📚' },
  { value: 'health', label: 'Salomatlik', emoji: '❤️' },
  { value: 'other', label: 'Boshqa', emoji: '📦' },
]

const LANGUAGES = [
  { value: 'uz-latin', label: 'O\'zbek (lotin)' },
  { value: 'uz-cyrillic', label: 'Ўзбек (кирилл)' },
  { value: 'ru', label: 'Русский' },
  { value: 'auto', label: 'Avtomatik' },
]

const PAYMENT_OPTIONS = [
  { key: 'click', label: 'Click', icon: '💳' },
  { key: 'payme', label: 'Payme', icon: '💳' },
  { key: 'uzum', label: 'Uzum Bank', icon: '💳' },
  { key: 'cash_on_delivery', label: 'Naqd', icon: '💵' },
]

const DAYS = [
  { key: 'mon', label: 'Du' },
  { key: 'tue', label: 'Se' },
  { key: 'wed', label: 'Ch' },
  { key: 'thu', label: 'Pa' },
  { key: 'fri', label: 'Ju' },
  { key: 'sat', label: 'Sh' },
  { key: 'sun', label: 'Ya' },
]

const PRESETS: Record<string, { personality: string[]; formality: string; emojiPolicy: string; forbiddenTopics: string[]; greeting: string }> = {
  food: {
    personality: ['samimiy', 'ishtahali', 'tezkor'],
    formality: 'sen',
    emojiPolicy: 'moderate',
    forbiddenTopics: ['politics', 'religion', 'competitors'],
    greeting: 'Salom! Bugun nima yeyishni xohlaysiz? 😋',
  },
  fashion: {
    personality: ['zamonaviy', 'stilist', 'ishonchli'],
    formality: 'siz',
    emojiPolicy: 'minimal',
    forbiddenTopics: ['politics', 'religion', 'competitors'],
    greeting: 'Salom! Yangi kolleksiyamiz bilan tanishing!',
  },
  beauty: {
    personality: ['g\'amxo\'r', 'professional', 'samimiy'],
    formality: 'siz',
    emojiPolicy: 'moderate',
    forbiddenTopics: ['politics', 'religion', 'medical_advice', 'competitors'],
    greeting: 'Salom! Go\'zallik bo\'yicha qanday yordam beray?',
  },
  electronics: {
    personality: ['texnik', 'aniq', 'yordam beruvchi'],
    formality: 'siz',
    emojiPolicy: 'none',
    forbiddenTopics: ['politics', 'religion', 'competitors'],
    greeting: 'Salom! Texnik savolingiz bo\'lsa, yozing!',
  },
  service: {
    personality: ['professional', 'ishonchli', 'tezkor'],
    formality: 'siz',
    emojiPolicy: 'minimal',
    forbiddenTopics: ['politics', 'religion', 'competitors'],
    greeting: 'Salom! Xizmatimiz haqida qanday yordam beray?',
  },
  education: {
    personality: ['bilimdon', 'sabr-toqatli', 'ilhomlovchi'],
    formality: 'siz',
    emojiPolicy: 'minimal',
    forbiddenTopics: ['politics', 'religion'],
    greeting: 'Salom! O\'qish haqida savolingiz bormi?',
  },
  health: {
    personality: ['g\'amxo\'r', 'professional', 'ishonchli'],
    formality: 'siz',
    emojiPolicy: 'none',
    forbiddenTopics: ['politics', 'religion', 'medical_advice', 'competitors'],
    greeting: 'Salom! Salomatlik mahsulotlarimiz haqida so\'rang!',
  },
}

const FAQ_PRESETS: Record<string, Array<{ question: string; answer: string; intent: string }>> = {
  food: [
    { question: 'Narxi qancha?', answer: 'Mahsulotga qarab. DM ga yozing, menyu yuboraman', intent: 'price' },
    { question: 'Yetkazib berasizmi?', answer: 'Ha! Toshkent bo\'ylab yetkazamiz', intent: 'delivery' },
    { question: 'Qachon yetadi?', answer: 'Buyurtmadan 30-60 daqiqada', intent: 'delivery' },
  ],
  fashion: [
    { question: 'O\'lchamlar bormi?', answer: 'Ha, S dan XXL gacha. O\'lchamingizni ayting', intent: 'stock' },
    { question: 'Narxi qancha?', answer: 'DM ga yozing, narxini aytaman', intent: 'price' },
    { question: 'Qaytarsa bo\'ladimi?', answer: 'Ha, 14 kun ichida qaytarish mumkin', intent: 'return' },
  ],
  beauty: [
    { question: 'Tabiiy mahsulotmi?', answer: 'Ha, sertifikatlangan tabiiy ingredientlar', intent: 'other' },
    { question: 'Narxi qancha?', answer: 'DM ga yozing, batafsil ma\'lumot beraman', intent: 'price' },
    { question: 'Yetkazib berasizmi?', answer: 'Ha, Toshkent bo\'ylab yetkazamiz', intent: 'delivery' },
  ],
  electronics: [
    { question: 'Kafolati bormi?', answer: 'Ha, 1 yillik rasmiy kafolat', intent: 'warranty' },
    { question: 'Narxi qancha?', answer: 'Modeliga qarab. Qaysi birini ko\'ryapsiz?', intent: 'price' },
    { question: 'Bo\'lib to\'lash bormi?', answer: 'Ha, Alif va Uzum Nasiya orqali', intent: 'payment' },
  ],
}

const DEFAULT_FAQ_PRESET = [
  { question: 'Narxi qancha?', answer: 'DM ga yozing, batafsil ma\'lumot beraman', intent: 'price' },
  { question: 'Yetkazib berasizmi?', answer: 'Ha, yetkazib berish mavjud', intent: 'delivery' },
  { question: 'Qanday to\'lash mumkin?', answer: 'Click, Payme, naqd — hammasi mumkin', intent: 'payment' },
]

const STEPS = [
  { id: 1, label: 'Tur' },
  { id: 2, label: 'Ma\'lumot' },
  { id: 3, label: 'Ovoz' },
  { id: 4, label: 'Vaqt' },
  { id: 5, label: 'Mahsulot' },
  { id: 6, label: 'To\'lov' },
  { id: 7, label: 'FAQ' },
]

interface Product {
  name: string
  price: number
  currency: string
}

interface FaqItem {
  question: string
  answer: string
  intent: string
}

interface DaySchedule {
  open: string
  close: string
  enabled: boolean
}

interface BrandOnboardingWizardProps {
  onComplete: (slug: string) => void
  onCancel: () => void
}

export function BrandOnboardingWizard({ onComplete, onCancel }: BrandOnboardingWizardProps) {
  const [step, setStep] = useState(1)
  const [creating, setCreating] = useState(false)
  const [created, setCreated] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Step 1: Category
  const [category, setCategory] = useState('')

  // Step 2: Basic info
  const [name, setName] = useState('')
  const [oneLiner, setOneLiner] = useState('')
  const [instagram, setInstagram] = useState('')
  const [primaryLang, setPrimaryLang] = useState('uz-latin')

  // Step 3: Voice
  const [personality, setPersonality] = useState<string[]>([])
  const [formality, setFormality] = useState('siz')
  const [emojiPolicy, setEmojiPolicy] = useState('minimal')

  // Step 4: Hours
  const [ai247, setAi247] = useState(true)
  const [schedule, setSchedule] = useState<Record<string, DaySchedule>>(
    Object.fromEntries(DAYS.map(d => [d.key, { open: '09:00', close: '18:00', enabled: true }]))
  )

  // Step 5: Products
  const [products, setProducts] = useState<Product[]>([
    { name: '', price: 0, currency: 'UZS' },
    { name: '', price: 0, currency: 'UZS' },
    { name: '', price: 0, currency: 'UZS' },
  ])

  // Step 6: Payment + Delivery
  const [paymentMethods, setPaymentMethods] = useState<string[]>([])
  const [zoneName, setZoneName] = useState('')
  const [zonePrice, setZonePrice] = useState(0)
  const [zoneTime, setZoneTime] = useState('')

  // Step 7: FAQ
  const [faqs, setFaqs] = useState<FaqItem[]>(DEFAULT_FAQ_PRESET)

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

  // Auto-fill from preset when category changes
  useEffect(() => {
    if (!category) return
    const preset = PRESETS[category]
    if (preset) {
      setPersonality(preset.personality)
      setFormality(preset.formality)
      setEmojiPolicy(preset.emojiPolicy)
    }
    const faqPreset = FAQ_PRESETS[category] ?? DEFAULT_FAQ_PRESET
    setFaqs(faqPreset)
  }, [category])

  function canNext(): boolean {
    switch (step) {
      case 1: return !!category
      case 2: return !!(name.trim() && oneLiner.trim() && instagram.trim())
      case 3: return personality.length >= 2
      case 4: return true
      case 5: return products.some(p => p.name.trim() && p.price > 0)
      case 6: return paymentMethods.length >= 1 && !!zoneName.trim()
      case 7: return true
      default: return true
    }
  }

  function updateProduct(index: number, field: keyof Product, value: string | number) {
    setProducts(prev => prev.map((p, i) => i === index ? { ...p, [field]: value } : p))
  }

  function updateFaq(index: number, field: keyof FaqItem, value: string) {
    setFaqs(prev => prev.map((f, i) => i === index ? { ...f, [field]: value } : f))
  }

  function togglePayment(key: string) {
    setPaymentMethods(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    )
  }

  function toggleDay(day: string) {
    setSchedule(prev => ({
      ...prev,
      [day]: { ...prev[day], enabled: !prev[day].enabled },
    }))
  }

  function updateDayTime(day: string, field: 'open' | 'close', value: string) {
    setSchedule(prev => ({
      ...prev,
      [day]: { ...prev[day], [field]: value },
    }))
  }

  function togglePersonality(tag: string) {
    setPersonality(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : prev.length < 5 ? [...prev, tag] : prev
    )
  }

  const PERSONALITY_OPTIONS = ['samimiy', 'professional', 'zamonaviy', 'g\'amxo\'r', 'tezkor', 'ishonchli', 'ilhomlovchi', 'texnik', 'aniq', 'do\'stona']

  async function handleCreate() {
    setCreating(true)
    setError(null)
    try {
      const brandRes = await fetch('/api/phoenix/brands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, name, trust_level: 1, daily_budget: 5 }),
      })
      if (!brandRes.ok) {
        const err = await brandRes.json().catch(() => ({}))
        throw new Error(err.error ?? 'Failed to create brand')
      }

      await fetch(`/api/phoenix/brands/${slug}/initialize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, instagramComments: true, instagramDm: true }),
      })

      const saveSection = async (section: string, data: unknown) => {
        await fetch(`/api/phoenix/brands/${slug}/profile?section=${section}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        })
      }

      await saveSection('identity', { name, category, one_liner: oneLiner, primary_language: primaryLang })
      await saveSection('contact', { instagram_handle: instagram })
      await saveSection('voice', { personality, formality, emoji_policy: emojiPolicy, sentence_max: 3, signature_greeting: PRESETS[category]?.greeting })
      await saveSection('hours', { timezone: 'Asia/Tashkent', ai_24_7: ai247, schedule: ai247 ? undefined : schedule })
      await saveSection('products', products.filter(p => p.name))
      await saveSection('payment', { methods: paymentMethods })
      await saveSection('delivery', { zones: [{ id: 'z1', name: zoneName, price: zonePrice, time: zoneTime }] })
      await saveSection('faq', faqs.filter(f => f.question && f.answer))
      await saveSection('guardrails', { forbidden_topics: PRESETS[category]?.forbiddenTopics ?? [], ai_disclosure: { enabled: true, text: `Men ${name} AI yordamchisiman.` } })

      setCreated(true)
    } catch (err) {
      log.error('Onboarding failed:', err)
      setError(err instanceof Error ? err.message : 'Failed to create brand')
    } finally {
      setCreating(false)
    }
  }

  // Success state
  if (created) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-6 p-8 text-center">
        <div className="text-5xl">🎉</div>
        <div>
          <h2 className="text-xl font-bold mb-2">Brendingiz tayyor!</h2>
          <p className="text-sm text-muted-foreground">
            <span className="font-mono text-foreground">{slug}</span> muvaffaqiyatli yaratildi
          </p>
        </div>
        <Button onClick={() => onComplete(slug)}>Profilni ko&apos;rish</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Progress bar */}
      <div className="px-6 pt-6 pb-4 border-b border-border">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold">Yangi brend qo&apos;shish</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Qadam {step} / {STEPS.length}</p>
          </div>
          <button onClick={onCancel} className="text-xs text-muted-foreground hover:text-foreground">Bekor qilish</button>
        </div>
        <div className="flex gap-1.5">
          {STEPS.map((s) => (
            <div key={s.id} className="flex-1">
              <div className={`h-1.5 rounded-full transition-all duration-300 ${
                s.id < step ? 'bg-emerald-500' : s.id === step ? 'bg-blue-500' : 'bg-surface-2'
              }`} />
              <p className={`text-[10px] mt-1 truncate ${s.id === step ? 'text-foreground font-medium' : 'text-muted-foreground'}`}>
                {s.label}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Step content */}
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-lg mx-auto space-y-5">

          {/* Step 1: Category cards */}
          {step === 1 && (
            <div>
              <p className="text-sm font-medium mb-4">Brend turini tanlang</p>
              <div className="grid grid-cols-5 gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    onClick={() => setCategory(cat.value)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition-all duration-150 hover:border-blue-400 hover:bg-blue-500/5 ${
                      category === cat.value
                        ? 'border-blue-500 bg-blue-500/10 shadow-sm'
                        : 'border-border bg-surface-1'
                    }`}
                  >
                    <span className="text-2xl leading-none">{cat.emoji}</span>
                    <span className={`text-[10px] font-medium text-center leading-tight ${
                      category === cat.value ? 'text-blue-400' : 'text-muted-foreground'
                    }`}>{cat.label}</span>
                  </button>
                ))}
              </div>
              {category && (
                <p className="text-[11px] text-emerald-400 mt-3">
                  ✓ {CATEGORIES.find(c => c.value === category)?.label} tanlandi — Voice va FAQ avtomatik to&apos;ldirildi
                </p>
              )}
            </div>
          )}

          {/* Step 2: Basic info */}
          {step === 2 && (
            <>
              <ProfileField type="text" label="Brand nomi" value={name} onChange={setName} required placeholder="Masalan: Rent Market" maxLength={60} hint={slug ? `Slug: ${slug}` : ''} />
              <ProfileField type="text" label="Qisqa tavsif" value={oneLiner} onChange={setOneLiner} required placeholder="Bir qatorlik tavsif" maxLength={160} />
              <ProfileField type="text" label="Instagram" value={instagram} onChange={setInstagram} required placeholder="@brandname" />
              <ProfileField type="select" label="Asosiy til" value={primaryLang} onChange={setPrimaryLang} options={LANGUAGES} />
            </>
          )}

          {/* Step 3: Voice */}
          {step === 3 && (
            <>
              <div>
                <p className="text-sm font-medium mb-2">Murojaat uslubi</p>
                <div className="flex gap-2">
                  {['siz', 'sen'].map(f => (
                    <button
                      key={f}
                      onClick={() => setFormality(f)}
                      className={`flex-1 py-2.5 rounded-lg border-2 text-sm font-medium transition-all ${
                        formality === f
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-border text-muted-foreground hover:border-blue-400'
                      }`}
                    >
                      {f === 'siz' ? 'Siz (hurmatli)' : 'Sen (samimiy)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium mb-2">Emoji siyosati</p>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 'none', label: 'Yo\'q' },
                    { value: 'minimal', label: 'Minimal' },
                    { value: 'moderate', label: 'O\'rtacha' },
                    { value: 'heavy', label: 'Ko\'p' },
                  ].map(opt => (
                    <button
                      key={opt.value}
                      onClick={() => setEmojiPolicy(opt.value)}
                      className={`py-2 rounded-lg border-2 text-xs font-medium transition-all ${
                        emojiPolicy === opt.value
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-border text-muted-foreground hover:border-blue-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium mb-1">Shaxsiyat xususiyatlari</p>
                <p className="text-xs text-muted-foreground mb-3">Kamida 2 ta tanlang (max 5)</p>
                <div className="flex flex-wrap gap-2">
                  {PERSONALITY_OPTIONS.map(tag => (
                    <button
                      key={tag}
                      onClick={() => togglePersonality(tag)}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                        personality.includes(tag)
                          ? 'border-blue-500 bg-blue-500/15 text-blue-400'
                          : 'border-border text-muted-foreground hover:border-blue-400'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
                {personality.length > 0 && (
                  <p className="text-[11px] text-muted-foreground mt-2">
                    Tanlangan: {personality.join(', ')}
                  </p>
                )}
              </div>
            </>
          )}

          {/* Step 4: Hours */}
          {step === 4 && (
            <>
              <div className="flex items-center justify-between p-4 rounded-xl border border-border bg-surface-1">
                <div>
                  <p className="text-sm font-medium">AI 24/7 ishlaydi</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Ish vaqtini cheklamaslik</p>
                </div>
                <button
                  onClick={() => setAi247(!ai247)}
                  className={`w-12 h-6 rounded-full transition-all duration-200 relative ${ai247 ? 'bg-blue-500' : 'bg-surface-2'}`}
                >
                  <span className={`absolute top-1 w-4 h-4 rounded-full bg-white shadow transition-all duration-200 ${ai247 ? 'left-7' : 'left-1'}`} />
                </button>
              </div>

              {!ai247 && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground mb-3">Ish kunlarini va vaqtlarini tanlang</p>
                  {DAYS.map(day => (
                    <div key={day.key} className="flex items-center gap-3">
                      <button
                        onClick={() => toggleDay(day.key)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold border-2 flex-shrink-0 transition-all ${
                          schedule[day.key]?.enabled
                            ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                            : 'border-border text-muted-foreground'
                        }`}
                      >
                        {day.label}
                      </button>
                      {schedule[day.key]?.enabled && (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="time"
                            value={schedule[day.key].open}
                            onChange={e => updateDayTime(day.key, 'open', e.target.value)}
                            className="flex-1 bg-surface-1 border border-border rounded-lg px-2 py-1 text-xs text-foreground"
                          />
                          <span className="text-xs text-muted-foreground">—</span>
                          <input
                            type="time"
                            value={schedule[day.key].close}
                            onChange={e => updateDayTime(day.key, 'close', e.target.value)}
                            className="flex-1 bg-surface-1 border border-border rounded-lg px-2 py-1 text-xs text-foreground"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {/* Step 5: Products */}
          {step === 5 && (
            <div>
              <p className="text-sm font-medium mb-1">Birinchi 3 mahsulot</p>
              <p className="text-xs text-muted-foreground mb-4">Kamida 1 ta mahsulot kiriting</p>
              <div className="space-y-3">
                {products.map((product, i) => (
                  <div key={i} className="flex gap-2 items-start p-3 rounded-xl border border-border bg-surface-1">
                    <div className="flex-shrink-0 w-5 h-5 rounded-full bg-surface-2 flex items-center justify-center mt-2.5">
                      <span className="text-[10px] text-muted-foreground font-bold">{i + 1}</span>
                    </div>
                    <div className="flex-1 space-y-2">
                      <input
                        type="text"
                        placeholder="Mahsulot nomi"
                        value={product.name}
                        onChange={e => updateProduct(i, 'name', e.target.value)}
                        className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                      />
                      <div className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Narx"
                          value={product.price || ''}
                          onChange={e => updateProduct(i, 'price', parseFloat(e.target.value) || 0)}
                          className="flex-1 bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                        />
                        <select
                          value={product.currency}
                          onChange={e => updateProduct(i, 'currency', e.target.value)}
                          className="w-24 bg-surface-2 border border-border rounded-lg px-2 py-2 text-sm text-foreground focus:outline-none focus:border-blue-500"
                        >
                          <option value="UZS">UZS</option>
                          <option value="USD">USD</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Step 6: Payment + Delivery */}
          {step === 6 && (
            <>
              <div>
                <p className="text-sm font-medium mb-3">To&apos;lov usullari</p>
                <div className="grid grid-cols-2 gap-2">
                  {PAYMENT_OPTIONS.map(opt => (
                    <button
                      key={opt.key}
                      onClick={() => togglePayment(opt.key)}
                      className={`flex items-center gap-2 p-3 rounded-xl border-2 text-sm font-medium transition-all ${
                        paymentMethods.includes(opt.key)
                          ? 'border-blue-500 bg-blue-500/10 text-blue-400'
                          : 'border-border text-muted-foreground hover:border-blue-400'
                      }`}
                    >
                      <span>{opt.icon}</span>
                      <span>{opt.label}</span>
                      {paymentMethods.includes(opt.key) && <span className="ml-auto text-emerald-400 text-xs">✓</span>}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium mb-3">Yetkazib berish zonasi</p>
                <div className="space-y-2 p-4 rounded-xl border border-border bg-surface-1">
                  <input
                    type="text"
                    placeholder="Zona nomi (masalan: Toshkent)"
                    value={zoneName}
                    onChange={e => setZoneName(e.target.value)}
                    className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                  />
                  <div className="flex gap-2">
                    <input
                      type="number"
                      placeholder="Narx (so'm)"
                      value={zonePrice || ''}
                      onChange={e => setZonePrice(parseFloat(e.target.value) || 0)}
                      className="flex-1 bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                    />
                    <input
                      type="text"
                      placeholder="Vaqt (masalan: 1-2 soat)"
                      value={zoneTime}
                      onChange={e => setZoneTime(e.target.value)}
                      className="flex-1 bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Step 7: FAQ */}
          {step === 7 && (
            <div>
              <p className="text-sm font-medium mb-1">Top 3 savol-javob</p>
              <p className="text-xs text-muted-foreground mb-4">Kategoriya asosida oldindan to&apos;ldirildi. Tahrirlashingiz mumkin.</p>
              <div className="space-y-4">
                {faqs.map((faq, i) => (
                  <div key={i} className="p-4 rounded-xl border border-border bg-surface-1 space-y-2">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="w-5 h-5 rounded-full bg-blue-500/15 text-blue-400 text-[10px] font-bold flex items-center justify-center flex-shrink-0">
                        {i + 1}
                      </span>
                      <span className="text-xs text-muted-foreground font-medium">Savol #{i + 1}</span>
                    </div>
                    <input
                      type="text"
                      placeholder="Savol..."
                      value={faq.question}
                      onChange={e => updateFaq(i, 'question', e.target.value)}
                      className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500"
                    />
                    <textarea
                      placeholder="Javob..."
                      value={faq.answer}
                      onChange={e => updateFaq(i, 'answer', e.target.value)}
                      rows={2}
                      className="w-full bg-transparent border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-blue-500 resize-none"
                    />
                  </div>
                ))}
              </div>
              {error && (
                <div className="rounded-lg bg-red-500/10 border border-red-500/20 p-3 text-xs text-red-400 mt-4">
                  {error}
                </div>
              )}
            </div>
          )}

        </div>
      </div>

      {/* Footer navigation */}
      <div className="px-6 py-4 border-t border-border flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => step > 1 ? setStep(step - 1) : onCancel()}>
          {step > 1 ? 'Orqaga' : 'Bekor qilish'}
        </Button>
        {step < 7 ? (
          <Button size="sm" onClick={() => setStep(step + 1)} disabled={!canNext()}>
            Keyingisi
          </Button>
        ) : (
          <Button size="sm" onClick={handleCreate} disabled={creating || !canNext()}>
            {creating ? 'Yaratilmoqda...' : '✨ Brendni yaratish'}
          </Button>
        )}
      </div>
    </div>
  )
}
