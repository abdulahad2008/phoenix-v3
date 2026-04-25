'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const CATEGORIES = [
  { value: 'food', label: 'Oziq-ovqat' },
  { value: 'fashion', label: 'Moda' },
  { value: 'beauty', label: 'Go\'zallik' },
  { value: 'electronics', label: 'Elektronika' },
  { value: 'home', label: 'Uy-ro\'zg\'or' },
  { value: 'kids', label: 'Bolalar' },
  { value: 'service', label: 'Xizmat' },
  { value: 'education', label: 'Ta\'lim' },
  { value: 'health', label: 'Salomatlik' },
  { value: 'other', label: 'Boshqa' },
]

const LANGUAGES = [
  { value: 'uz-latin', label: 'O\'zbek (lotin)' },
  { value: 'uz-cyrillic', label: 'Ўзбек (кирилл)' },
  { value: 'ru', label: 'Русский' },
  { value: 'auto', label: 'Avtomatik' },
]

export function TabIdentity({ profile, saveSection, saving }: TabProps) {
  const identity = (profile.identity ?? {}) as Record<string, any>

  const [name, setName] = useState(identity.name ?? '')
  const [legalName, setLegalName] = useState(identity.legal_name ?? '')
  const [category, setCategory] = useState(identity.category ?? '')
  const [subcategory, setSubcategory] = useState(identity.subcategory ?? '')
  const [logoUrl, setLogoUrl] = useState(identity.logo_url ?? '')
  const [coverUrl, setCoverUrl] = useState(identity.cover_url ?? '')
  const [primaryColor, setPrimaryColor] = useState(identity.brand_colors?.primary ?? '#3B82F6')
  const [secondaryColor, setSecondaryColor] = useState(identity.brand_colors?.secondary ?? '#6366F1')
  const [oneLiner, setOneLiner] = useState(identity.one_liner ?? '')
  const [story, setStory] = useState(identity.story_short ?? '')
  const [foundedYear, setFoundedYear] = useState<number | undefined>(identity.founded_year)
  const [primaryLang, setPrimaryLang] = useState(identity.primary_language ?? 'uz-latin')
  const [supportedLangs, setSupportedLangs] = useState<string[]>(identity.supported_languages ?? ['uz-latin'])

  useEffect(() => {
    const i = (profile.identity ?? {}) as Record<string, any>
    setName(i.name ?? '')
    setLegalName(i.legal_name ?? '')
    setCategory(i.category ?? '')
    setSubcategory(i.subcategory ?? '')
    setLogoUrl(i.logo_url ?? '')
    setCoverUrl(i.cover_url ?? '')
    setPrimaryColor(i.brand_colors?.primary ?? '#3B82F6')
    setSecondaryColor(i.brand_colors?.secondary ?? '#6366F1')
    setOneLiner(i.one_liner ?? '')
    setStory(i.story_short ?? '')
    setFoundedYear(i.founded_year)
    setPrimaryLang(i.primary_language ?? 'uz-latin')
    setSupportedLangs(i.supported_languages ?? ['uz-latin'])
  }, [profile.identity])

  function handleSave() {
    saveSection('identity', {
      name, legal_name: legalName || undefined, category,
      subcategory: subcategory || undefined, logo_url: logoUrl || undefined,
      cover_url: coverUrl || undefined,
      brand_colors: { primary: primaryColor, secondary: secondaryColor },
      one_liner: oneLiner, story_short: story || undefined,
      founded_year: foundedYear, primary_language: primaryLang,
      supported_languages: supportedLangs,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-base font-bold">Identity</h3>
        <p className="text-xs text-muted-foreground mt-1">Brand name, category, and visual identity</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="text" label="Brand Name" value={name} onChange={setName} required placeholder="e.g. Rent Market" maxLength={60} />
        <ProfileField type="text" label="Legal Name" value={legalName} onChange={setLegalName} placeholder="e.g. Rent Market MCHJ" maxLength={120} />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="select" label="Category" value={category} onChange={setCategory} required options={CATEGORIES} />
        <ProfileField type="text" label="Subcategory" value={subcategory} onChange={setSubcategory} placeholder="e.g. Ko'chmas mulk" maxLength={40} />
      </div>
      <ProfileField type="text" label="One-liner" value={oneLiner} onChange={setOneLiner} required placeholder="Bir qatorlik tavsif (10-160 belgi)" maxLength={160} hint="Instagram bio-da ko'rinadigan qisqa tavsif" />
      <ProfileField type="textarea" label="Brand Story" value={story} onChange={setStory} placeholder="Brend haqida qisqacha hikoya..." maxLength={600} rows={4} />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="url" label="Logo URL" value={logoUrl} onChange={setLogoUrl} placeholder="https://..." />
        <ProfileField type="url" label="Cover URL" value={coverUrl} onChange={setCoverUrl} placeholder="https://..." />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">Primary Color</label>
          <div className="flex items-center gap-2">
            <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="h-8 w-8 rounded border border-border cursor-pointer" />
            <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-mono" />
          </div>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-foreground">Secondary Color</label>
          <div className="flex items-center gap-2">
            <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="h-8 w-8 rounded border border-border cursor-pointer" />
            <input type="text" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm font-mono" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="select" label="Primary Language" value={primaryLang} onChange={setPrimaryLang} required options={LANGUAGES} />
        <ProfileField type="number" label="Founded Year" value={foundedYear} onChange={setFoundedYear} min={1900} max={2030} />
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || !name || !category || !oneLiner}>
          {saving ? 'Saving...' : 'Save Identity'}
        </Button>
      </div>
    </div>
  )
}
