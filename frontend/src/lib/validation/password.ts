/**
 * Password validation constants
 * MUST match backend requirements in /backend/src/auth/validators/password.validator.ts
 *
 * Accepts any standard non-whitespace special character (not just @$!%*?&).
 */
export const PASSWORD_REQUIREMENTS = {
  minLength: 8,
  maxLength: 100,
  pattern: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S+$/,
  description:
    'Password must be 8–100 characters with at least one lowercase letter, one uppercase letter, one number, and one special character (no spaces).',
} as const

export interface PasswordRuleCheck {
  id: string
  label: string
  passed: boolean
}

export const PASSWORD_VALIDATION_RULES = {
  required: 'Password is required',
  minLength: {
    value: PASSWORD_REQUIREMENTS.minLength,
    message: `Password must be at least ${PASSWORD_REQUIREMENTS.minLength} characters long`,
  },
  maxLength: {
    value: PASSWORD_REQUIREMENTS.maxLength,
    message: `Password must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`,
  },
  pattern: {
    value: PASSWORD_REQUIREMENTS.pattern,
    message: PASSWORD_REQUIREMENTS.description,
  },
} as const

export function validatePasswordStrength(password: string): boolean {
  if (!password || typeof password !== 'string') return false
  if (
    password.length < PASSWORD_REQUIREMENTS.minLength ||
    password.length > PASSWORD_REQUIREMENTS.maxLength
  ) {
    return false
  }
  return PASSWORD_REQUIREMENTS.pattern.test(password)
}

export function getPasswordRuleChecks(password: string): PasswordRuleCheck[] {
  const value = password ?? ''
  return [
    {
      id: 'length',
      label: `At least ${PASSWORD_REQUIREMENTS.minLength} characters`,
      passed:
        value.length >= PASSWORD_REQUIREMENTS.minLength &&
        value.length <= PASSWORD_REQUIREMENTS.maxLength,
    },
    {
      id: 'lowercase',
      label: 'One lowercase letter (a–z)',
      passed: /[a-z]/.test(value),
    },
    {
      id: 'uppercase',
      label: 'One uppercase letter (A–Z)',
      passed: /[A-Z]/.test(value),
    },
    {
      id: 'number',
      label: 'One number (0–9)',
      passed: /\d/.test(value),
    },
    {
      id: 'special',
      label: 'One special character (e.g. ! @ # $ % & *)',
      passed: /[^A-Za-z0-9\s]/.test(value),
    },
    {
      id: 'no-spaces',
      label: 'No spaces',
      passed: value.length > 0 && !/\s/.test(value),
    },
  ]
}

export function validatePasswordWithDetails(password: string): {
  isValid: boolean
  errors: string[]
} {
  if (!password || typeof password !== 'string') {
    return { isValid: false, errors: ['Password is required'] }
  }

  const checks = getPasswordRuleChecks(password)
  const errors = checks.filter((c) => !c.passed).map((c) => c.label)

  if (password.length > PASSWORD_REQUIREMENTS.maxLength) {
    errors.push(`Must not exceed ${PASSWORD_REQUIREMENTS.maxLength} characters`)
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

export function getPasswordStrength(password: string): {
  level: 'empty' | 'weak' | 'fair' | 'good' | 'strong'
  score: number
  label: string
} {
  if (!password) {
    return { level: 'empty', score: 0, label: '' }
  }

  let score = 0
  if (password.length >= PASSWORD_REQUIREMENTS.minLength) score += 1
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password)) score += 1
  if (/[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9\s]/.test(password)) score += 1
  if (/\s/.test(password)) score = Math.max(1, score - 2)

  if (score <= 2) return { level: 'weak', score: 1, label: 'Weak' }
  if (score <= 4) return { level: 'fair', score: 2, label: 'Fair' }
  if (score === 5) return { level: 'good', score: 3, label: 'Good' }
  return { level: 'strong', score: 4, label: 'Strong' }
}
