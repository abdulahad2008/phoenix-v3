'use client'

import { useState } from 'react'

interface BaseFieldProps {
  label: string
  hint?: string
  required?: boolean
  error?: string
}

interface TextFieldProps extends BaseFieldProps {
  type: 'text' | 'email' | 'url' | 'tel'
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  pattern?: string
}

interface TextareaFieldProps extends BaseFieldProps {
  type: 'textarea'
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  rows?: number
}

interface NumberFieldProps extends BaseFieldProps {
  type: 'number'
  value: number | undefined
  onChange: (v: number | undefined) => void
  min?: number
  max?: number
  step?: number
}

interface SelectFieldProps extends BaseFieldProps {
  type: 'select'
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
}

interface ToggleFieldProps extends BaseFieldProps {
  type: 'toggle'
  value: boolean
  onChange: (v: boolean) => void
}

interface TagsFieldProps extends BaseFieldProps {
  type: 'tags'
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  maxItems?: number
}

export type ProfileFieldProps =
  | TextFieldProps
  | TextareaFieldProps
  | NumberFieldProps
  | SelectFieldProps
  | ToggleFieldProps
  | TagsFieldProps

export function ProfileField(props: ProfileFieldProps) {
  const { label, hint, required, error } = props

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-foreground">
        {label}
        {required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {renderInput(props)}
      {hint && !error && <p className="text-[10px] text-muted-foreground">{hint}</p>}
      {error && <p className="text-[10px] text-red-400">{error}</p>}
    </div>
  )
}

function renderInput(props: ProfileFieldProps) {
  const base = "w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-accent"

  switch (props.type) {
    case 'text':
    case 'email':
    case 'url':
    case 'tel':
      return (
        <input
          type={props.type}
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          pattern={props.pattern}
          className={base}
        />
      )

    case 'textarea':
      return (
        <textarea
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          placeholder={props.placeholder}
          maxLength={props.maxLength}
          rows={props.rows ?? 3}
          className={base + " resize-y"}
        />
      )

    case 'number':
      return (
        <input
          type="number"
          value={props.value ?? ''}
          onChange={(e) => props.onChange(e.target.value ? Number(e.target.value) : undefined)}
          min={props.min}
          max={props.max}
          step={props.step}
          className={base}
        />
      )

    case 'select':
      return (
        <select
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          className={base}
        >
          <option value="">—</option>
          {props.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      )

    case 'toggle':
      return (
        <button
          type="button"
          role="switch"
          aria-checked={props.value}
          onClick={() => props.onChange(!props.value)}
          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${props.value ? 'bg-emerald-500' : 'bg-zinc-600'}`}
        >
          <span className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${props.value ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
      )

    case 'tags':
      return <TagsInput value={props.value} onChange={props.onChange} placeholder={props.placeholder} maxItems={props.maxItems} />
  }
}

function TagsInput({ value, onChange, placeholder, maxItems }: {
  value: string[]
  onChange: (v: string[]) => void
  placeholder?: string
  maxItems?: number
}) {
  const [input, setInput] = useState('')

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      const tag = input.trim()
      if (tag && !value.includes(tag) && (!maxItems || value.length < maxItems)) {
        onChange([...value, tag])
        setInput('')
      }
    }
    if (e.key === 'Backspace' && !input && value.length > 0) {
      onChange(value.slice(0, -1))
    }
  }

  return (
    <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-background px-2 py-1.5 min-h-[38px]">
      {value.map((tag) => (
        <span key={tag} className="inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-0.5 text-xs text-accent">
          {tag}
          <button type="button" onClick={() => onChange(value.filter(t => t !== tag))} className="text-accent/50 hover:text-accent">&times;</button>
        </span>
      ))}
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={value.length === 0 ? placeholder : ''}
        className="flex-1 min-w-[80px] bg-transparent text-sm text-foreground outline-none"
      />
    </div>
  )
}
