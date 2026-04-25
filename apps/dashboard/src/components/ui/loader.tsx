'use client'

import { useTranslations } from 'next-intl'
import { APP_VERSION } from '@/lib/version'

interface InitStep {
  key: string
  label: string
  status: 'pending' | 'done'
}

interface LoaderProps {
  variant?: 'page' | 'panel' | 'inline'
  label?: string
  steps?: InitStep[]
}

// AI-themed neural pulse animation (no external brand logos needed)

function LoaderDots({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const dotSize = size === 'sm' ? 'w-1 h-1' : 'w-1.5 h-1.5'
  return (
    <div className="flex items-center gap-1.5">
      <div className={`${dotSize} rounded-full bg-void-cyan animate-pulse`} style={{ animationDelay: '0ms' }} />
      <div className={`${dotSize} rounded-full bg-void-cyan animate-pulse`} style={{ animationDelay: '200ms' }} />
      <div className={`${dotSize} rounded-full bg-void-cyan animate-pulse`} style={{ animationDelay: '400ms' }} />
    </div>
  )
}

function PageLoader({ steps }: { steps?: InitStep[] }) {
  const t = useTranslations('boot')

  const doneCount = steps?.filter(s => s.status === 'done').length ?? 0
  const totalCount = steps?.length ?? 1
  const progress = steps ? (doneCount / totalCount) * 100 : 0
  const allDone = steps ? doneCount === totalCount : false
  const activeStep = steps?.find(s => s.status === 'pending')

  return (
    <div className="flex items-center justify-center min-h-screen bg-background">
      <div className="flex flex-col items-center gap-8 w-64">
        {/* AI Neural Pulse Animation */}
        <div className="relative flex items-center justify-center h-28 w-full">
          {/* Outer ring pulse */}
          <div className="absolute w-24 h-24 rounded-full border border-emerald-500/20 animate-ping" style={{ animationDuration: '2s' }} />
          <div className="absolute w-20 h-20 rounded-full border border-blue-500/15 animate-ping" style={{ animationDuration: '2.5s', animationDelay: '0.3s' }} />

          {/* Core AI brain */}
          <div className="relative w-16 h-16 flex items-center justify-center">
            {/* Glow */}
            <div className="absolute inset-0 rounded-full bg-emerald-500/10 blur-xl animate-pulse" />

            {/* Neural network icon */}
            <svg className="w-12 h-12 text-emerald-400" viewBox="0 0 48 48" fill="none">
              {/* Center node */}
              <circle cx="24" cy="24" r="4" fill="currentColor" className="animate-pulse" />

              {/* Outer nodes */}
              <circle cx="24" cy="8" r="2.5" fill="currentColor" opacity="0.7">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" repeatCount="indefinite" />
              </circle>
              <circle cx="38" cy="16" r="2.5" fill="currentColor" opacity="0.5">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="0.2s" repeatCount="indefinite" />
              </circle>
              <circle cx="38" cy="32" r="2.5" fill="currentColor" opacity="0.6">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="0.4s" repeatCount="indefinite" />
              </circle>
              <circle cx="24" cy="40" r="2.5" fill="currentColor" opacity="0.4">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="0.6s" repeatCount="indefinite" />
              </circle>
              <circle cx="10" cy="32" r="2.5" fill="currentColor" opacity="0.7">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="0.8s" repeatCount="indefinite" />
              </circle>
              <circle cx="10" cy="16" r="2.5" fill="currentColor" opacity="0.5">
                <animate attributeName="opacity" values="0.3;1;0.3" dur="1.5s" begin="1s" repeatCount="indefinite" />
              </circle>

              {/* Connection lines */}
              <line x1="24" y1="20" x2="24" y2="10" stroke="currentColor" strokeWidth="1" opacity="0.3" />
              <line x1="27" y1="21" x2="36" y2="16" stroke="currentColor" strokeWidth="1" opacity="0.3" />
              <line x1="27" y1="27" x2="36" y2="32" stroke="currentColor" strokeWidth="1" opacity="0.3" />
              <line x1="24" y1="28" x2="24" y2="38" stroke="currentColor" strokeWidth="1" opacity="0.3" />
              <line x1="21" y1="27" x2="12" y2="32" stroke="currentColor" strokeWidth="1" opacity="0.3" />
              <line x1="21" y1="21" x2="12" y2="16" stroke="currentColor" strokeWidth="1" opacity="0.3" />
            </svg>
          </div>
        </div>

        {/* Title */}
        <div className="flex flex-col items-center gap-1">
          <h1 className="font-mono text-sm tracking-[0.2em] uppercase text-foreground font-medium">
            AI Dashboard
          </h1>
          <p className="text-[10px] text-muted-foreground/60">
            Phoenix V3 — Agent Orchestration
          </p>
        </div>

        {/* Progress */}
        {steps ? (
          <div className="w-full flex flex-col items-center gap-3" style={{ animation: 'mcFadeIn 0.4s ease-out 0.3s forwards', opacity: 0 }}>
            <div className="w-full h-1 bg-border/30 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
            <div className="h-5 flex items-center justify-center">
              {activeStep ? (
                <div key={activeStep.key} className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="font-mono text-[10px] tracking-wide text-muted-foreground">{activeStep.label}</span>
                </div>
              ) : allDone ? (
                <div className="flex items-center gap-2">
                  <svg className="w-3 h-3 text-emerald-500" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 8.5l3.5 3.5 6.5-8" /></svg>
                  <span className="font-mono text-[10px] tracking-wide text-emerald-400/70">Ready</span>
                </div>
              ) : null}
            </div>
          </div>
        ) : (
          <LoaderDots />
        )}

        <span className="text-[10px] font-mono text-muted-foreground/30">v{APP_VERSION}</span>
      </div>
    </div>
  )
}

export function Loader({ variant = 'panel', label, steps }: LoaderProps) {
  if (variant === 'page') {
    return <PageLoader steps={steps} />
  }

  if (variant === 'inline') {
    return (
      <div className="flex items-center gap-2">
        <LoaderDots size="sm" />
        {label && <span className="text-sm text-muted-foreground">{label}</span>}
      </div>
    )
  }

  // panel (default)
  return (
    <div className="flex items-center justify-center py-12">
      <div className="flex flex-col items-center gap-3">
        <LoaderDots />
        {label && <span className="text-sm text-muted-foreground">{label}</span>}
      </div>
    </div>
  )
}
