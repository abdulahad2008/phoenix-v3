'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Promotion { id: string; name: string; description: string; type: string; value: number | undefined; promo_code: string; is_active: boolean; announce_in_dm: boolean }

const PROMO_TYPES = [
  { value: 'percentage', label: 'Foiz chegirma' }, { value: 'fixed_amount', label: 'Qat\'iy summa' },
  { value: 'buy_x_get_y', label: 'X olsang Y bepul' }, { value: 'bundle', label: 'To\'plam' },
  { value: 'free_delivery', label: 'Bepul yetkazish' }, { value: 'gift', label: 'Sovg\'a' },
]

function newPromo(): Promotion {
  return { id: crypto.randomUUID().slice(0, 8), name: '', description: '', type: 'percentage', value: undefined, promo_code: '', is_active: true, announce_in_dm: false }
}

export function TabPromotions({ profile, saveSection, saving }: TabProps) {
  const [promos, setPromos] = useState<Promotion[]>(profile.promotions as Promotion[] ?? [])
  useEffect(() => { setPromos(profile.promotions as Promotion[] ?? []) }, [profile.promotions])

  function addPromo() { setPromos([...promos, newPromo()]) }
  function updatePromo(idx: number, updates: Partial<Promotion>) { setPromos(promos.map((p, i) => i === idx ? { ...p, ...updates } : p)) }
  function removePromo(idx: number) { setPromos(promos.filter((_, i) => i !== idx)) }
  function handleSave() { saveSection('promotions', promos.filter(p => p.name)) }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">Promotions</h3>
          <p className="text-xs text-muted-foreground mt-1">{promos.length} ta aksiya</p>
        </div>
        <Button variant="outline" size="sm" onClick={addPromo}>+ Add Promotion</Button>
      </div>
      {promos.length === 0 && <div className="text-center py-12 text-muted-foreground/50"><p className="text-sm">Hali aksiya qo'shilmagan</p></div>}
      {promos.map((promo, idx) => (
        <div key={promo.id} className="rounded-lg border border-border p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Aksiya {idx + 1}</span>
            <button type="button" onClick={() => removePromo(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ProfileField type="text" label="Name" value={promo.name} onChange={(v) => updatePromo(idx, { name: v })} required placeholder="Yozgi chegirma" maxLength={80} />
            <ProfileField type="select" label="Type" value={promo.type} onChange={(v) => updatePromo(idx, { type: v })} options={PROMO_TYPES} />
          </div>
          <ProfileField type="textarea" label="Description" value={promo.description} onChange={(v) => updatePromo(idx, { description: v })} placeholder="Aksiya shartlari..." maxLength={400} rows={2} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <ProfileField type="number" label="Value" value={promo.value} onChange={(v) => updatePromo(idx, { value: v })} min={0} hint="Chegirma miqdori" />
            <ProfileField type="text" label="Promo Code" value={promo.promo_code} onChange={(v) => updatePromo(idx, { promo_code: v })} placeholder="SUMMER2026" />
            <div className="flex gap-4">
              <ProfileField type="toggle" label="Active" value={promo.is_active} onChange={(v) => updatePromo(idx, { is_active: v })} />
              <ProfileField type="toggle" label="DM da e'lon" value={promo.announce_in_dm} onChange={(v) => updatePromo(idx, { announce_in_dm: v })} />
            </div>
          </div>
        </div>
      ))}
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Promotions'}</Button>
      </div>
    </div>
  )
}
