'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

interface Product {
  id: string
  name: string
  short_desc: string
  price: { amount: number; currency: string; unit: string }
  is_active: boolean
  is_featured: boolean
  tags: string[]
  collection_id: string
}

const CURRENCIES = [{ value: 'UZS', label: 'UZS (so\'m)' }, { value: 'USD', label: 'USD' }]
const UNITS = [
  { value: 'dona', label: 'Dona' }, { value: 'kg', label: 'Kg' }, { value: 'g', label: 'Gramm' },
  { value: 'litr', label: 'Litr' }, { value: 'porsiya', label: 'Porsiya' }, { value: 'oy', label: 'Oylik' },
  { value: 'soat', label: 'Soatlik' }, { value: 'metr', label: 'Metr' }, { value: 'set', label: 'To\'plam' },
]

function newProduct(): Product {
  return { id: crypto.randomUUID().slice(0, 8), name: '', short_desc: '', price: { amount: 0, currency: 'UZS', unit: 'dona' }, is_active: true, is_featured: false, tags: [], collection_id: '' }
}

export function TabProducts({ profile, saveSection, saving }: TabProps) {
  const [products, setProducts] = useState<Product[]>(() => (profile.products as Product[] ?? []).length > 0 ? profile.products as Product[] : [])
  const [editId, setEditId] = useState<string | null>(null)
  const [collections, setCollections] = useState<Array<{id: string; name: string; sort_order: number}>>(
    (profile.collections as any[]) ?? []
  )
  const [collectionFilter, setCollectionFilter] = useState<string>('all')

  useEffect(() => { setProducts((profile.products as Product[] ?? []).length > 0 ? profile.products as Product[] : []) }, [profile.products])
  useEffect(() => {
    setCollections((profile.collections as any[]) ?? [])
  }, [profile.collections])

  function addProduct() {
    if (products.some(p => p.name)) saveSection('products', products.filter(p => p.name))
    const p = newProduct()
    setProducts([...products, p])
    setEditId(p.id)
  }
  function updateProduct(idx: number, updates: Partial<Product>) { setProducts(products.map((p, i) => i === idx ? { ...p, ...updates } : p)) }
  function removeProduct(idx: number) { const p = products[idx]; setProducts(products.filter((_, i) => i !== idx)); if (editId === p?.id) setEditId(null) }
  function handleSave() {
    saveSection('products', products.filter(p => p.name))
    saveSection('collections', collections)
  }

  // Auto-save individual product when accordion closes
  function handleToggleEdit(productId: string) {
    if (editId === productId) {
      setEditId(null)
      saveSection('products', products.filter(p => p.name))
    } else {
      if (editId !== null) {
        saveSection('products', products.filter(p => p.name))
      }
      setEditId(productId)
    }
  }

  const filteredProducts = collectionFilter === 'all'
    ? products
    : products.filter(p => p.collection_id === collectionFilter)

  function handleCsvImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const text = event.target?.result as string
      if (!text) return

      const lines = text.split('\n').filter(l => l.trim())
      if (lines.length < 2) return

      const header = lines[0].toLowerCase().split(',').map(h => h.trim())
      const nameIdx = header.indexOf('name')
      const priceIdx = header.indexOf('price')
      const currencyIdx = header.indexOf('currency')
      const descIdx = header.indexOf('description')
      const tagsIdx = header.indexOf('tags')

      if (nameIdx === -1) {
        alert('CSV da "name" ustuni topilmadi')
        return
      }

      const imported: Product[] = []
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(',').map(c => c.trim())
        const name = cols[nameIdx]
        if (!name) continue

        imported.push({
          id: crypto.randomUUID().slice(0, 8),
          name,
          short_desc: descIdx >= 0 ? cols[descIdx] ?? '' : '',
          price: {
            amount: priceIdx >= 0 ? Number(cols[priceIdx]) || 0 : 0,
            currency: currencyIdx >= 0 ? cols[currencyIdx] || 'UZS' : 'UZS',
            unit: 'dona',
          },
          is_active: true,
          is_featured: false,
          tags: tagsIdx >= 0 && cols[tagsIdx] ? cols[tagsIdx].split(';').map(t => t.trim()) : [],
          collection_id: '',
        })
      }

      if (imported.length > 0) {
        setProducts(prev => [...prev, ...imported])
        alert(`${imported.length} ta mahsulot import qilindi`)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  function handleTemplateDownload() {
    const csv = 'name,price,currency,description,tags\nMisol mahsulot,50000,UZS,Qisqa tavsif,tag1;tag2'
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = 'products-template.csv'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold">Products</h3>
          <p className="text-xs text-muted-foreground mt-1">{products.length} ta mahsulot</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleTemplateDownload}
            className="text-[10px] text-muted-foreground hover:text-accent transition-colors"
          >
            Shablon yuklab olish
          </button>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-surface-1 cursor-pointer transition-colors">
            CSV Import
            <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvImport} />
          </label>
          <Button variant="outline" size="sm" onClick={addProduct}>+ Add Product</Button>
        </div>
      </div>
      {/* Collections */}
      <div className="space-y-2 mb-6">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-foreground">Kategoriyalar</label>
          <button type="button" onClick={() => {
            const name = prompt('Kategoriya nomi:')
            if (name) {
              const newCol = { id: crypto.randomUUID().slice(0, 8), name, sort_order: collections.length }
              const updated = [...collections, newCol]
              setCollections(updated)
              saveSection('collections', updated)
            }
          }} className="text-xs text-accent hover:underline">+ Qo&apos;shish</button>
        </div>
        <div className="flex flex-wrap gap-2">
          {collections.map(col => (
            <div key={col.id} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-accent/10 border border-accent/20 text-xs">
              <span className="font-medium text-accent">{col.name}</span>
              <button type="button" onClick={() => {
                const updated = collections.filter(c => c.id !== col.id)
                setCollections(updated)
                saveSection('collections', updated)
              }} className="text-accent/40 hover:text-accent">&times;</button>
            </div>
          ))}
          {collections.length === 0 && <span className="text-xs text-muted-foreground">Kategoriya yo&apos;q</span>}
        </div>
      </div>

      {collections.length > 0 && (
        <div className="flex items-center gap-2 mb-4">
          <span className="text-xs text-muted-foreground">Filter:</span>
          <select value={collectionFilter} onChange={e => setCollectionFilter(e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1 text-xs">
            <option value="all">Barchasi</option>
            {collections.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      )}

      {products.length === 0 && (
        <div className="text-center py-12 text-muted-foreground/50">
          <p className="text-sm">Hali mahsulot qo&apos;shilmagan</p>
          <button onClick={addProduct} className="text-xs text-accent hover:underline mt-2">Birinchi mahsulotni qo&apos;shing</button>
        </div>
      )}
      <div className="space-y-2">
        {filteredProducts.map((product) => {
          const idx = products.findIndex(p => p.id === product.id)
          const isEditing = editId === product.id
          return (
            <div key={product.id} className="rounded-lg border border-border overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-surface-1 transition-colors" onClick={() => handleToggleEdit(product.id)}>
              <span className={`w-2 h-2 rounded-full ${product.is_active ? 'bg-emerald-500' : 'bg-zinc-500'}`} />
              <span className="flex-1 text-sm font-medium">{product.name || '(nomsiz)'}</span>
              <span className="text-xs text-muted-foreground">{product.price.amount > 0 ? `${product.price.amount.toLocaleString()} ${product.price.currency}` : '—'}</span>
              <span className="text-xs text-muted-foreground">{isEditing ? '▲' : '▼'}</span>
            </div>
            {isEditing && (
              <div className="px-4 pb-4 pt-2 border-t border-border/50 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <ProfileField type="text" label="Name" value={product.name} onChange={(v) => updateProduct(idx, { name: v })} required placeholder="Mahsulot nomi" maxLength={120} />
                  <ProfileField type="text" label="Description" value={product.short_desc} onChange={(v) => updateProduct(idx, { short_desc: v })} placeholder="Qisqa tavsif" maxLength={200} />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <ProfileField type="number" label="Price" value={product.price.amount} onChange={(v) => updateProduct(idx, { price: { ...product.price, amount: v ?? 0 } })} min={0} />
                  <ProfileField type="select" label="Currency" value={product.price.currency} onChange={(v) => updateProduct(idx, { price: { ...product.price, currency: v } })} options={CURRENCIES} />
                  <ProfileField type="select" label="Unit" value={product.price.unit} onChange={(v) => updateProduct(idx, { price: { ...product.price, unit: v } })} options={UNITS} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <ProfileField type="toggle" label="Active" value={product.is_active} onChange={(v) => updateProduct(idx, { is_active: v })} />
                  <ProfileField type="toggle" label="Featured" value={product.is_featured} onChange={(v) => updateProduct(idx, { is_featured: v })} />
                </div>
                <ProfileField type="tags" label="Tags" value={product.tags} onChange={(v) => updateProduct(idx, { tags: v })} placeholder="Tag qo'shing..." />
                {collections.length > 0 && (
                  <ProfileField type="select" label="Kategoriya" value={product.collection_id ?? ''}
                    onChange={(v) => updateProduct(idx, { collection_id: v })}
                    options={collections.map(c => ({ value: c.id, label: c.name }))} />
                )}
                <div className="flex justify-end"><button type="button" onClick={() => removeProduct(idx)} className="text-xs text-red-400 hover:underline">Remove product</button></div>
              </div>
            )}
            </div>
          )
        })}
      </div>
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>{saving ? 'Saving...' : 'Save Products'}</Button>
      </div>
    </div>
  )
}
