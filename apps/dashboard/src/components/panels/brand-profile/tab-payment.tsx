'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { ProfileField } from './profile-field'

interface TabProps {
  profile: Record<string, any>
  saveSection: (section: string, data: unknown) => Promise<void>
  saving: boolean
}

const PAYMENT_METHODS = [
  { key: 'click', label: 'Click' }, { key: 'payme', label: 'Payme' }, { key: 'uzum', label: 'Uzum Bank' },
  { key: 'humo', label: 'Humo' }, { key: 'uzcard', label: 'UzCard' }, { key: 'visa', label: 'Visa/Mastercard' },
  { key: 'cash_on_delivery', label: 'Naqd (yetkazishda)' }, { key: 'bank_transfer', label: 'Bank o\'tkazmasi' },
]

const INSTALLMENT_PROVIDERS = [
  { key: 'alif', label: 'Alif Nasiya' }, { key: 'uzum_nasiya', label: 'Uzum Nasiya' },
  { key: 'anor', label: 'Anor Nasiya' }, { key: 'intercard', label: 'Intercard' },
]

export function TabPayment({ profile, saveSection, saving }: TabProps) {
  const payment = (profile.payment ?? {}) as Record<string, any>
  const [methods, setMethods] = useState<string[]>(payment.methods ?? ['cash_on_delivery'])
  const [prepaymentRequired, setPrepaymentRequired] = useState(payment.prepayment_required ?? false)
  const [prepaymentPct, setPrepaymentPct] = useState<number | undefined>(payment.prepayment_percentage)
  const [installmentAvailable, setInstallmentAvailable] = useState(payment.installment?.available ?? false)
  const [installmentProviders, setInstallmentProviders] = useState<string[]>(payment.installment?.providers ?? [])
  const [maxMonths, setMaxMonths] = useState<number | undefined>(payment.installment?.max_months)
  const [minAmount, setMinAmount] = useState<number | undefined>(payment.installment?.min_amount)
  const [invoiceAvailable, setInvoiceAvailable] = useState(payment.invoice_available ?? false)

  useEffect(() => {
    const p = (profile.payment ?? {}) as Record<string, any>
    setMethods(p.methods ?? ['cash_on_delivery'])
    setPrepaymentRequired(p.prepayment_required ?? false)
    setPrepaymentPct(p.prepayment_percentage)
    setInstallmentAvailable(p.installment?.available ?? false)
    setInstallmentProviders(p.installment?.providers ?? [])
    setMaxMonths(p.installment?.max_months)
    setMinAmount(p.installment?.min_amount)
    setInvoiceAvailable(p.invoice_available ?? false)
  }, [profile.payment])

  function toggleMethod(key: string) { setMethods(methods.includes(key) ? methods.filter(m => m !== key) : [...methods, key]) }
  function toggleInstallmentProvider(key: string) { setInstallmentProviders(installmentProviders.includes(key) ? installmentProviders.filter(p => p !== key) : [...installmentProviders, key]) }

  function handleSave() {
    saveSection('payment', {
      methods, prepayment_required: prepaymentRequired,
      prepayment_percentage: prepaymentRequired ? prepaymentPct : undefined,
      installment: installmentAvailable ? { available: true, providers: installmentProviders, max_months: maxMonths, min_amount: minAmount } : { available: false },
      invoice_available: invoiceAvailable,
    })
  }

  return (
    <div className="space-y-6">
      <div><h3 className="text-base font-bold">Payment</h3><p className="text-xs text-muted-foreground mt-1">To'lov usullari va nasiya</p></div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-foreground">Payment Methods <span className="text-red-400">*</span></label>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {PAYMENT_METHODS.map(({ key, label }) => (
            <button key={key} type="button" onClick={() => toggleMethod(key)}
              className={`rounded-md border px-3 py-2 text-xs transition-all ${methods.includes(key) ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-border text-muted-foreground hover:border-accent/50'}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ProfileField type="toggle" label="Prepayment Required" value={prepaymentRequired} onChange={setPrepaymentRequired} />
        {prepaymentRequired && <ProfileField type="number" label="Prepayment %" value={prepaymentPct} onChange={setPrepaymentPct} min={0} max={100} />}
      </div>
      <div className="space-y-3">
        <ProfileField type="toggle" label="Installment (Nasiya)" value={installmentAvailable} onChange={setInstallmentAvailable} />
        {installmentAvailable && (
          <div className="ml-4 space-y-3 border-l-2 border-accent/20 pl-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {INSTALLMENT_PROVIDERS.map(({ key, label }) => (
                <button key={key} type="button" onClick={() => toggleInstallmentProvider(key)}
                  className={`rounded-md border px-3 py-2 text-xs transition-all ${installmentProviders.includes(key) ? 'border-accent bg-accent/10 text-accent font-medium' : 'border-border text-muted-foreground hover:border-accent/50'}`}>{label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <ProfileField type="number" label="Max Months" value={maxMonths} onChange={setMaxMonths} min={1} max={36} />
              <ProfileField type="number" label="Min Amount (UZS)" value={minAmount} onChange={setMinAmount} min={0} />
            </div>
          </div>
        )}
      </div>
      <ProfileField type="toggle" label="Invoice Available" value={invoiceAvailable} onChange={setInvoiceAvailable} hint="Yuridik shaxslar uchun schyot-faktura" />
      <div className="flex justify-end pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving || methods.length === 0}>{saving ? 'Saving...' : 'Save Payment'}</Button>
      </div>
    </div>
  )
}
