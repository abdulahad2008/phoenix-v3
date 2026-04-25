'use client'

import { useState, useCallback } from 'react'
import { useSmartPoll } from '@/lib/use-smart-poll'
import { Loader } from '@/components/ui/loader'
import { Button } from '@/components/ui/button'
import { createClientLogger } from '@/lib/client-logger'
import { BrandProfileEditor } from './brand-profile/brand-profile-editor'
import { BrandOnboardingWizard } from './brand-profile/brand-onboarding-wizard'

const log = createClientLogger('PhoenixBrands')

interface Brand {
  id: string
  slug: string
  name: string
  status: string
  trust_level: number
  approved_count: number
  daily_budget: number
  created_at: string
}

export function PhoenixBrandsPanel() {
  const [brands, setBrands] = useState<Brand[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Brand | null>(null)
  const [editingProfile, setEditingProfile] = useState<Brand | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)

  const fetchBrands = useCallback(async () => {
    try {
      const res = await fetch('/api/phoenix/brands')
      if (res.ok) {
        const data = await res.json()
        const list = Array.isArray(data?.brands) ? data.brands : Array.isArray(data) ? data : []
        setBrands(list)
      }
    } catch (err) { log.error('Fetch error:', err) }
    finally { setLoading(false) }
  }, [])

  useSmartPoll(fetchBrands, 30000, { pauseWhenConnected: false })

  async function handleApprove(slug: string) {
    try {
      await fetch(`/api/phoenix/trust/${slug}/approve`, { method: 'POST' })
      fetchBrands()
    } catch {}
  }

  async function handleDelete(brand: Brand) {
    const confirmed = window.confirm(`"${brand.name || brand.slug}" brendini o'chirishni xohlaysizmi?\n\nBu barcha ma'lumotlarni (suhbatlar, mahsulotlar, profil) o'chiradi. Bu amalni qaytarib bo'lmaydi.`)
    if (!confirmed) return
    try {
      setSelected(null)
      setEditingProfile(null)
      const res = await fetch(`/api/phoenix/brands/${brand.slug}`, { method: 'DELETE' })
      if (res.ok) {
        setBrands(prev => prev.filter(b => b.id !== brand.id))
      }
      fetchBrands()
    } catch (err) { log.error('Delete error:', err) }
  }

  if (showOnboarding) {
    return (
      <BrandOnboardingWizard
        onComplete={(slug) => { setShowOnboarding(false); fetchBrands() }}
        onCancel={() => setShowOnboarding(false)}
      />
    )
  }

  if (editingProfile) {
    return (
      <BrandProfileEditor
        slug={editingProfile.slug}
        brandName={editingProfile.name || editingProfile.slug}
        onBack={() => { setEditingProfile(null); fetchBrands() }}
      />
    )
  }

  if (loading) return <Loader variant="panel" />

  return (
    <div className="flex h-full">
      <div className="w-80 border-r border-border flex flex-col">
        <div className="p-4 border-b border-border">
          <h2 className="text-sm font-bold">Brands</h2>
          <p className="text-[10px] text-muted-foreground mt-1">{brands.length} registered</p>
          <button onClick={() => setShowOnboarding(true)} className="mt-2 text-xs text-accent hover:underline">+ Yangi brend</button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {brands.map(b => (
            <div key={b.id} onClick={() => setSelected(b)}
              className={`p-3 border-b border-border/50 cursor-pointer transition-all ${selected?.id === b.id ? 'bg-accent/10 border-l-2 border-l-accent' : 'hover:bg-surface-1'}`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm">{b.name || b.slug}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${b.status === 'active' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-500/15 text-zinc-500'}`}>
                  {b.status}
                </span>
              </div>
              <p className="text-[10px] text-muted-foreground mt-1">Trust Level {b.trust_level} · {b.approved_count} approved</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 p-6">
        {selected ? (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-bold">{selected.name || selected.slug}</h2>
              <p className="text-xs text-muted-foreground">@{selected.slug} · ID: {selected.id.slice(0, 8)}...</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-surface-1 rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Trust Level</p>
                <p className="text-2xl font-bold mt-1">{selected.trust_level}</p>
              </div>
              <div className="bg-surface-1 rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Approved</p>
                <p className="text-2xl font-bold mt-1 text-emerald-400">{selected.approved_count}</p>
              </div>
              <div className="bg-surface-1 rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Daily Budget</p>
                <p className="text-2xl font-bold mt-1">${selected.daily_budget}</p>
              </div>
              <div className="bg-surface-1 rounded-lg border border-border p-4">
                <p className="text-xs text-muted-foreground">Status</p>
                <p className="text-2xl font-bold mt-1 text-emerald-400">{selected.status}</p>
              </div>
            </div>

            <div className="bg-surface-1 rounded-lg border border-border p-4">
              <h3 className="text-sm font-semibold mb-3">Trust Ramp</h3>
              <div className="space-y-2">
                {[
                  { level: 1, threshold: 10, label: 'Full Review' },
                  { level: 2, threshold: 25, label: 'Quality Gate (confidence>0.7, quality>=50)' },
                  { level: 3, threshold: 50, label: 'Auto-Publish (quality>=50)' },
                  { level: 4, threshold: Infinity, label: 'Full Auto (quality>=30)' },
                ].map(t => (
                  <div key={t.level} className={`flex items-center gap-3 text-sm ${selected.trust_level >= t.level ? 'text-foreground' : 'text-muted-foreground/40'}`}>
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${selected.trust_level >= t.level ? 'bg-emerald-500/20 text-emerald-400' : 'bg-zinc-500/10 text-zinc-500'}`}>{t.level}</span>
                    <span className="flex-1">{t.label}</span>
                    <span className="text-xs">{t.threshold === Infinity ? '50+' : t.threshold} approvals</span>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => handleApprove(selected.slug)}>
                + Approve Response
              </Button>
              <Button variant="outline" size="sm" className="mt-4 ml-2" onClick={() => setEditingProfile(selected)}>
                Edit Profile
              </Button>
            </div>

            <div className="bg-surface-1 rounded-lg border border-border p-4">
              <h3 className="text-sm font-semibold mb-2">Details</h3>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Created</span><span>{new Date(selected.created_at).toLocaleDateString('uz')}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Slug</span><span>{selected.slug}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">UUID</span><span className="font-mono text-[10px]">{selected.id}</span></div>
              </div>
            </div>

            {/* Delete */}
            <div className="pt-2">
              <button
                onClick={() => handleDelete(selected)}
                className="text-xs text-red-400/60 hover:text-red-400 transition-colors"
              >
                Brendni o'chirish
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground/30">
            <p className="text-sm">Select a brand</p>
          </div>
        )}
      </div>
    </div>
  )
}
