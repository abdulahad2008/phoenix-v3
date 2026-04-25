'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Address {
  label: string
  city: string
  district: string
  street: string
  lat?: number
  lng?: number
  is_pickup_point: boolean
}

export function TabContact({ profile, saveSection, saving }: TabProps) {
  const contact = (profile.contact ?? {}) as Record<string, any>
  const [phone, setPhone] = useState(contact.phone ?? '')
  const [phoneSecondary, setPhoneSecondary] = useState(contact.phone_secondary ?? '')
  const [email, setEmail] = useState(contact.email ?? '')
  const [website, setWebsite] = useState(contact.website ?? '')
  const [instagram, setInstagram] = useState(contact.instagram_handle ?? '')
  const [telegram, setTelegram] = useState(contact.telegram_handle ?? '')
  const [telegramChannel, setTelegramChannel] = useState(contact.telegram_channel ?? '')
  const [addresses, setAddresses] = useState<Address[]>(contact.addresses ?? [])

  useEffect(() => {
    const c = (profile.contact ?? {}) as Record<string, any>
    setPhone(c.phone ?? '')
    setPhoneSecondary(c.phone_secondary ?? '')
    setEmail(c.email ?? '')
    setWebsite(c.website ?? '')
    setInstagram(c.instagram_handle ?? '')
    setTelegram(c.telegram_handle ?? '')
    setTelegramChannel(c.telegram_channel ?? '')
    setAddresses(c.addresses ?? [])
  }, [profile.contact])

  function addAddress() { setAddresses([...addresses, { label: '', city: 'Toshkent', district: '', street: '', is_pickup_point: false }]) }
  function updateAddress(idx: number, field: keyof Address, value: unknown) { setAddresses(addresses.map((a, i) => i === idx ? { ...a, [field]: value } : a)) }
  function removeAddress(idx: number) { setAddresses(addresses.filter((_, i) => i !== idx)) }

  function handleSave() {
    saveSection('contact', {
      phone: phone || undefined, phone_secondary: phoneSecondary || undefined,
      email: email || undefined, website: website || undefined,
      instagram_handle: instagram || undefined, telegram_handle: telegram || undefined,
      telegram_channel: telegramChannel || undefined,
      addresses: addresses.length > 0 ? addresses : undefined,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Contact</h3>
        <p className="text-xs text-muted-foreground mt-1">Phone, email, social media, and addresses</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="tel" label="Phone" value={phone} onChange={setPhone} placeholder="+998901234567" hint="Format: +998XXXXXXXXX" />
        <ProfileField type="tel" label="Secondary Phone" value={phoneSecondary} onChange={setPhoneSecondary} placeholder="+998..." />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="email" label="Email" value={email} onChange={setEmail} placeholder="info@brand.uz" />
        <ProfileField type="url" label="Website" value={website} onChange={setWebsite} placeholder="https://brand.uz" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Instagram" value={instagram} onChange={setInstagram} placeholder="@brandname" />
        <ProfileField type="text" label="Telegram" value={telegram} onChange={setTelegram} placeholder="@brandname" />
      </div>
      <ProfileField type="text" label="Telegram Channel" value={telegramChannel} onChange={setTelegramChannel} placeholder="@brandchannel" />
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Addresses</label>
          <button type="button" onClick={addAddress} className="text-xs text-accent hover:underline">+ Add address</button>
        </div>
        {addresses.map((addr, idx) => (
          <div key={idx} className="rounded-lg border border-border p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">Address {idx + 1}</span>
              <button type="button" onClick={() => removeAddress(idx)} className="text-xs text-red-400 hover:underline">Remove</button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="Label" value={addr.label} onChange={(v) => updateAddress(idx, 'label', v)} placeholder="Asosiy ofis" />
              <ProfileField type="text" label="City" value={addr.city} onChange={(v) => updateAddress(idx, 'city', v)} placeholder="Toshkent" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <ProfileField type="text" label="District" value={addr.district} onChange={(v) => updateAddress(idx, 'district', v)} placeholder="Chilonzor" />
              <ProfileField type="text" label="Street" value={addr.street} onChange={(v) => updateAddress(idx, 'street', v)} placeholder="Bunyodkor 1" />
            </div>
            <ProfileField type="toggle" label="Pickup Point" value={addr.is_pickup_point} onChange={(v) => updateAddress(idx, 'is_pickup_point', v)} />
          </div>
        ))}
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Contact'}</Button>
      </div>
    </div>
  )
}
