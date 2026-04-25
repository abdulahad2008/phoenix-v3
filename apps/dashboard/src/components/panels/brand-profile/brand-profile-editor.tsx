'use client'

import { useState, useCallback, useEffect } from 'react'
import { Loader } from '@/components/ui/loader'
import { createClientLogger } from '@/lib/client-logger'
import { useDebounce } from '@/lib/use-debounce'
import { PublishBar } from './publish-bar'
import { LivePreview } from './live-preview'
import { TabIdentity } from './tab-identity'
import { TabContact } from './tab-contact'
import { TabVoice } from './tab-voice'
import { TabHours } from './tab-hours'
import { TabProducts } from './tab-products'
import { TabPromotions } from './tab-promotions'
import { TabPayment } from './tab-payment'
import { TabDelivery } from './tab-delivery'
import { TabFaq } from './tab-faq'
import { TabGuardrails } from './tab-guardrails'
import { TabEscalation } from './tab-escalation'

const log = createClientLogger('BrandProfileEditor')

const TABS = [
  { id: 'identity', label: 'Umumiy', icon: '🏠' },
  { id: 'contact', label: 'Aloqa', icon: '📞' },
  { id: 'voice', label: 'Ovoz', icon: '🎨' },
  { id: 'hours', label: 'Vaqt', icon: '⏰' },
  { id: 'products', label: 'Mahsulotlar', icon: '📦' },
  { id: 'promotions', label: 'Aksiyalar', icon: '🎁' },
  { id: 'payment', label: 'To\'lov', icon: '💳' },
  { id: 'delivery', label: 'Yetkazish', icon: '🚚' },
  { id: 'faq', label: 'FAQ', icon: '❓' },
  { id: 'guardrails', label: 'Xavfsizlik', icon: '🛡' },
  { id: 'escalation', label: 'Eskalatsiya', icon: '🚨' },
] as const

type TabId = typeof TABS[number]['id']

interface BrandProfileEditorProps {
  slug: string
  brandName: string
  onBack: () => void
}

export function BrandProfileEditor({ slug, brandName, onBack }: BrandProfileEditorProps) {
  const [activeTab, setActiveTab] = useState<TabId>('identity')
  const [profile, setProfile] = useState<Record<string, unknown>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const [publishStatus, setPublishStatus] = useState<'draft' | 'published' | 'archived'>('draft')
  const [lastSaved, setLastSaved] = useState<Date | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [showPreview, setShowPreview] = useState(true)

  // Fetch profile
  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch(`/api/phoenix/brands/${slug}/profile`)
      if (res.ok) {
        const data = await res.json()
        setProfile(data.profile ?? {})
        const meta = (data.profile?.meta ?? {}) as Record<string, unknown>
        setPublishStatus((meta.publish_status as 'draft' | 'published' | 'archived') ?? 'draft')
      }
    } catch (err) {
      log.error('Failed to fetch profile:', err)
    } finally {
      setLoading(false)
    }
  }, [slug])

  useEffect(() => { fetchProfile() }, [fetchProfile])

  // Save a single section to API
  const saveSection = useCallback(async (section: string, data: unknown) => {
    setSaving(true)
    try {
      const res = await fetch(`/api/phoenix/brands/${slug}/profile?section=${section}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (res.ok) {
        setProfile((prev) => ({ ...prev, [section]: data }))
        setLastSaved(new Date())
        // If currently published, mark as draft (unsaved changes)
        if (publishStatus === 'published') {
          setPublishStatus('draft')
        }
      } else {
        const err = await res.json().catch(() => ({}))
        setFeedback({ ok: false, text: err.error ?? 'Save failed' })
        setTimeout(() => setFeedback(null), 3000)
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error' })
      setTimeout(() => setFeedback(null), 3000)
    } finally {
      setSaving(false)
    }
  }, [slug, publishStatus])

  // Autosave with 3-second debounce
  const autosave = useDebounce(saveSection, 3000)

  // Publish handler
  async function handlePublish() {
    setPublishing(true)
    setFeedback(null)
    try {
      const res = await fetch(`/api/phoenix/brands/${slug}/profile/publish`, { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setPublishStatus('published')
        setFeedback({ ok: true, text: `Published v${data.version}` })
        // Refresh profile to get updated meta
        fetchProfile()
      } else {
        const err = await res.json().catch(() => ({}))
        setFeedback({ ok: false, text: err.errors?.join(', ') ?? err.error ?? 'Publish failed' })
      }
    } catch {
      setFeedback({ ok: false, text: 'Network error' })
    } finally {
      setPublishing(false)
      setTimeout(() => setFeedback(null), 5000)
    }
  }

  if (loading) return <Loader variant="panel" />

  const tabProps = { profile, saveSection: autosave, saving }

  return (
    <div className="flex flex-col h-full">
      {/* Top: Publish bar with completeness + draft/publish */}
      <PublishBar
        profile={profile}
        publishStatus={publishStatus}
        saving={saving}
        lastSaved={lastSaved}
        onPublish={handlePublish}
        publishing={publishing}
      />

      {/* Feedback banner */}
      {feedback && (
        <div className={`px-6 py-2 text-xs font-medium ${
          feedback.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
        }`}>
          {feedback.text}
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Left sidebar — tab list */}
        <div className="w-56 border-r border-border flex flex-col shrink-0">
          <div className="p-4 border-b border-border">
            <button onClick={onBack} className="text-xs text-muted-foreground hover:text-foreground transition-colors">
              &larr; Brendlarga qaytish
            </button>
            <h2 className="text-sm font-bold mt-2">{brandName}</h2>
            <button
              onClick={() => setShowPreview(!showPreview)}
              className="text-[10px] text-accent hover:underline mt-1"
            >
              {showPreview ? 'Preview yopish' : 'Preview ochish'}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto py-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full text-left px-4 py-2 text-sm transition-all ${
                  activeTab === tab.id
                    ? 'bg-accent/10 text-foreground font-medium border-l-2 border-l-accent'
                    : 'text-muted-foreground hover:text-foreground hover:bg-surface-1'
                }`}
              >
                <span className="mr-2">{tab.icon}</span>
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Center — active tab content */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-2xl mx-auto p-6">
            {activeTab === 'identity' && <TabIdentity {...tabProps} />}
            {activeTab === 'contact' && <TabContact {...tabProps} />}
            {activeTab === 'voice' && <TabVoice {...tabProps} />}
            {activeTab === 'hours' && <TabHours {...tabProps} />}
            {activeTab === 'products' && <TabProducts {...tabProps} />}
            {activeTab === 'promotions' && <TabPromotions {...tabProps} />}
            {activeTab === 'payment' && <TabPayment {...tabProps} />}
            {activeTab === 'delivery' && <TabDelivery {...tabProps} />}
            {activeTab === 'faq' && <TabFaq {...tabProps} />}
            {activeTab === 'guardrails' && <TabGuardrails {...tabProps} />}
            {activeTab === 'escalation' && <TabEscalation {...tabProps} />}
          </div>
        </div>

        {/* Right — live preview panel */}
        {showPreview && (
          <div className="w-80 border-l border-border shrink-0 hidden lg:flex flex-col">
            <LivePreview profile={profile} />
          </div>
        )}
      </div>
    </div>
  )
}
