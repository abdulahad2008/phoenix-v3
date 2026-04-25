'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Zone { id: string; name: string; regions: string[]; price: number | undefined; time: string; method: string; min_order: number | undefined }

function newZone(): Zone {
  return { id: crypto.randomUUID().slice(0, 8), name: '', regions: [], price: undefined, time: '', method: '', min_order: undefined }
}

export function TabDelivery({ profile, saveSection, saving }: TabProps) {
  const delivery = (profile.delivery ?? {}) as Record<string, any>
  const returnPolicy = (profile.return_policy ?? {}) as Record<string, any>

  const [zones, setZones] = useState<Zone[]>(delivery.zones ?? [])
  const [freeThreshold, setFreeThreshold] = useState<number | undefined>(delivery.free_delivery_threshold)
  const [pickupAvailable, setPickupAvailable] = useState(delivery.pickup?.available ?? false)
  const [pickupAddress, setPickupAddress] = useState(delivery.pickup?.address ?? '')
  const [pickupHours, setPickupHours] = useState(delivery.pickup?.hours ?? '')
  const [expressAvailable, setExpressAvailable] = useState(delivery.express_available ?? false)
  const [trackingAvailable, setTrackingAvailable] = useState(delivery.tracking_available ?? false)

  const [returnAvailable, setReturnAvailable] = useState(returnPolicy.available ?? false)
  const [returnDays, setReturnDays] = useState<number | undefined>(returnPolicy.days)
  const [returnConditions, setReturnConditions] = useState(returnPolicy.conditions ?? '')
  const [returnExceptions, setReturnExceptions] = useState<string[]>(returnPolicy.exceptions ?? [])

  useEffect(() => {
    const d = (profile.delivery ?? {}) as Record<string, any>
    const r = (profile.return_policy ?? {}) as Record<string, any>
    setZones(d.zones ?? []); setFreeThreshold(d.free_delivery_threshold)
    setPickupAvailable(d.pickup?.available ?? false); setPickupAddress(d.pickup?.address ?? '')
    setPickupHours(d.pickup?.hours ?? ''); setExpressAvailable(d.express_available ?? false)
    setTrackingAvailable(d.tracking_available ?? false); setReturnAvailable(r.available ?? false)
    setReturnDays(r.days); setReturnConditions(r.conditions ?? ''); setReturnExceptions(r.exceptions ?? [])
  }, [profile.delivery, profile.return_policy])

  function addZone() { setZones([...zones, newZone()]) }
  function updateZone(idx: number, updates: Partial<Zone>) { setZones(zones.map((z, i) => i === idx ? { ...z, ...updates } : z)) }
  function removeZone(idx: number) { setZones(zones.filter((_, i) => i !== idx)) }

  async function handleSave() {
    await saveSection('delivery', {
      zones: zones.filter(z => z.name), free_delivery_threshold: freeThreshold,
      pickup: pickupAvailable ? { available: true, address: pickupAddress, hours: pickupHours } : { available: false },
      express_available: expressAvailable, tracking_available: trackingAvailable,
    })
    await saveSection('return_policy', {
      available: returnAvailable, days: returnDays,
      conditions: returnConditions || undefined, exceptions: returnExceptions.length > 0 ? returnExceptions : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div><h3 className="text-base font-bold">Delivery & Returns</h3><p className="text-xs text-muted-foreground mt-1">Yetkazish zonalari va qaytarish siyosati</p></div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Delivery Zones</label>
          <button type="button" onClick={addZone} className="text-xs text-accent hover:underline">+ Add zone</button>
        </div>
        {zones.map((zone, idx) => (
          <div key={zone.id} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Zone {idx + 1}</span>
              <button type="button" onClick={() => removeZone(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="Name" value={zone.name} onChange={(v) => updateZone(idx, { name: v })} required placeholder="Toshkent shahar" />
              <ProfileField type="text" label="Time" value={zone.time} onChange={(v) => updateZone(idx, { time: v })} required placeholder="1-2 kun" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="number" label="Price (UZS)" value={zone.price} onChange={(v) => updateZone(idx, { price: v })} min={0} />
              <ProfileField type="text" label="Method" value={zone.method} onChange={(v) => updateZone(idx, { method: v })} placeholder="Kuryer" />
            </div>
            <ProfileField type="tags" label="Regions" value={zone.regions} onChange={(v) => updateZone(idx, { regions: v })} placeholder="Viloyat qo'shing..." />
          </div>
        ))}
      </div>
      <ProfileField type="number" label="Free Delivery Threshold (UZS)" value={freeThreshold} onChange={setFreeThreshold} min={0} hint="Shu summadan yuqori buyurtmalarga bepul yetkazish" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ProfileField type="toggle" label="Pickup Available" value={pickupAvailable} onChange={setPickupAvailable} />
        <ProfileField type="toggle" label="Express Available" value={expressAvailable} onChange={setExpressAvailable} />
        <ProfileField type="toggle" label="Tracking Available" value={trackingAvailable} onChange={setTrackingAvailable} />
      </div>
      {pickupAvailable && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 ml-4 border-l-2 border-accent/20 pl-4">
          <ProfileField type="text" label="Pickup Address" value={pickupAddress} onChange={setPickupAddress} placeholder="Chilonzor, 1-kvartal" />
          <ProfileField type="text" label="Pickup Hours" value={pickupHours} onChange={setPickupHours} placeholder="09:00-18:00" />
        </div>
      )}
      <div className="border-t border-border pt-6 space-y-4">
        <h4 className="text-sm font-bold">Return Policy</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ProfileField type="toggle" label="Returns Available" value={returnAvailable} onChange={setReturnAvailable} />
          {returnAvailable && <ProfileField type="number" label="Return Days" value={returnDays} onChange={setReturnDays} min={0} max={365} />}
        </div>
        {returnAvailable && (
          <>
            <ProfileField type="textarea" label="Conditions" value={returnConditions} onChange={setReturnConditions} placeholder="Qaytarish shartlari..." maxLength={500} rows={2} />
            <ProfileField type="tags" label="Exceptions" value={returnExceptions} onChange={setReturnExceptions} placeholder="Qaytarib bo'lmaydigan tovarlar..." />
          </>
        )}
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Delivery & Returns'}</Button>
      </div>
    </div>
  )
}
