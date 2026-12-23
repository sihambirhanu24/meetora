'use client'

import { forwardRef, InputHTMLAttributes, useState } from 'react'
import { FieldError } from 'react-hook-form'
import { validatePasswordWithDetails, getPasswordStrength } from '@/lib/validation/password'

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string
  error?: FieldError | string
  showStrength?: boolean
  helperText?: string
  fullWidth?: boolean
}

const LockIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
    />
  </svg>
)

const EyeIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
    />
  </svg>
)

const EyeOffIcon = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
    />
  </svg>
)

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ label, error, showStrength = false, helperText, fullWidth = true, className = '', value, onChange, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false)
    const errorMessage = typeof error === 'string' ? error : error?.message
    const hasError = Boolean(errorMessage)

    // Calculate password strength if enabled and there's a value
    const passwordValue = typeof value === 'string' ? value : ''
    const strength = showStrength && passwordValue ? getPasswordStrength(passwordValue) : null
    const validation = showStrength && passwordValue ? validatePasswordWithDetails(passwordValue) : null

    const getStrengthColor = () => {
      if (!strength) return 'bg-gray-200'
      switch (strength.level) {
        case 'weak':
          return 'bg-red-500'
        case 'fair':
          return 'bg-yellow-500'
        case 'good':
          return 'bg-blue-500'
        case 'strong':
          return 'bg-green-500'
        default:
          return 'bg-gray-200'
      }
    }

    const getStrengthText = () => {
      if (!strength) return ''
      switch (strength.level) {
        case 'weak':
          return 'Weak password'
        case 'fair':
          return 'Fair strength'
        case 'good':
          return 'Good strength'
        case 'strong':
          return 'Strong password'
        default:
          return ''
      }
    }

    const getStrengthWidth = () => {
      if (!strength) return '0%'
      return `${(strength.score / 4) * 100}%`
    }

    return (
      <div className={fullWidth ? 'w-full' : ''}>
        <label
          htmlFor={props.id}
          className="block text-sm font-medium text-[#172033] mb-2"
        >
          {label}
          {props.required && <span className="text-red-500 ml-1">*</span>}
        </label>
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#64748B]">
            <LockIcon />
          </div>
          <input
            ref={ref}
            type={showPassword ? 'text' : 'password'}
            value={value}
            onChange={onChange}
            className={`
              w-full h-12 pl-12 pr-12
              border rounded-lg
              bg-white text-[#172033] placeholder-[#94A3B8]
              transition-all duration-200
              focus:outline-none focus:ring-2
              disabled:opacity-50 disabled:cursor-not-allowed disabled:bg-gray-50
              ${
                hasError
                  ? 'border-red-300 focus:border-red-500 focus:ring-red-500/20'
                  : 'border-[#E2E8F0] focus:border-[#2563EB] focus:ring-[#2563EB]/20'
              }
              ${className}
            `}
            aria-invalid={hasError}
            aria-describedby={
              errorMessage ? `${props.id}-error` : helperText ? `${props.id}-helper` : undefined
            }
            {...props}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute inset-y-0 right-0 pr-4 flex items-center text-[#64748B] hover:text-[#172033] transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOffIcon /> : <EyeIcon />}
          </button>
        </div>

        {/* Password Strength Indicator */}
        {showStrength && passwordValue && (
          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#64748B]">Password strength:</span>
              <span className={`font-medium ${strength?.level === 'weak' ? 'text-red-600' : strength?.level === 'fair' ? 'text-yellow-600' : strength?.level === 'good' ? 'text-blue-600' : 'text-green-600'}`}>
                {getStrengthText()}
              </span>
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div
                className={`h-full ${getStrengthColor()} transition-all duration-300 ease-out`}
                style={{ width: getStrengthWidth() }}
              />
            </div>
            {/* Validation hints */}
            {validation && !validation.isValid && (
              <div className="mt-2 space-y-1">
                {validation.errors.map((err, idx) => (
                  <p key={idx} className="text-xs text-[#64748B] flex items-start gap-1.5">
                    <span className="text-red-500 mt-0.5">•</span>
                    <span>{err}</span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {errorMessage && (
          <p
            id={`${props.id}-error`}
            className="mt-1.5 text-sm text-red-600 flex items-center gap-1"
            role="alert"
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                clipRule="evenodd"
              />
            </svg>
            {errorMessage}
          </p>
        )}
        {helperText && !errorMessage && !showStrength && (
          <p id={`${props.id}-helper`} className="mt-1.5 text-sm text-[#64748B]">
            {helperText}
          </p>
        )}
      </div>
    )
  }
)

PasswordInput.displayName = 'PasswordInput'
