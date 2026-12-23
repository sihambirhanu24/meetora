'use client'

import { Check, Circle } from 'lucide-react'
import {
  getPasswordRuleChecks,
  getPasswordStrength,
} from '@/lib/validation/password'
import { cn } from '@/lib/utils/cn'

const SEGMENT_ACTIVE_CLASSES = {
  empty: 'bg-subtle',
  weak: 'bg-danger',
  fair: 'bg-warning',
  good: 'bg-info',
  strong: 'bg-success',
} as const

const LABEL_COLOR_CLASSES = {
  empty: 'text-ink-muted',
  weak: 'text-danger-foreground',
  fair: 'text-warning-foreground',
  good: 'text-info-foreground',
  strong: 'text-success-foreground',
} as const

/**
 * Live password strength meter & requirement checklist synced 1:1 with backend policy.
 */
export function PasswordStrengthMeter({
  password,
  showChecklist = true,
}: {
  password: string
  showChecklist?: boolean
}) {
  if (!password) return null

  const strength = getPasswordStrength(password)
  const checks = getPasswordRuleChecks(password)

  return (
    <div className="mt-2 rounded-xl border border-subtle bg-surface-muted/60 p-3">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-ink-secondary">Password strength</span>
        <span className={cn('font-semibold', LABEL_COLOR_CLASSES[strength.level])}>
          {strength.label}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={strength.score}
        className="mt-2 grid grid-cols-4 gap-1.5"
      >
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              'h-1.5 rounded-full transition-colors duration-200',
              segment <= strength.score
                ? SEGMENT_ACTIVE_CLASSES[strength.level]
                : 'bg-subtle'
            )}
          />
        ))}
      </div>

      {showChecklist ? (
        <ul className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {checks.map((check) => (
            <li
              key={check.id}
              className={cn(
                'flex items-center gap-1.5 text-[11px] leading-snug transition-colors',
                check.passed ? 'text-success-foreground' : 'text-ink-muted'
              )}
            >
              {check.passed ? (
                <Check className="size-3 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <Circle className="size-3 shrink-0 opacity-60" aria-hidden="true" />
              )}
              <span>{check.label}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
