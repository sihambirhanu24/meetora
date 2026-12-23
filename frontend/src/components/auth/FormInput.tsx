'use client'

import { forwardRef, InputHTMLAttributes, ReactNode } from 'react'
import { FieldError } from 'react-hook-form'

export interface FormInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
  error?: FieldError | string
  icon?: ReactNode
  helperText?: string
  fullWidth?: boolean
}

export const FormInput = forwardRef<HTMLInputElement, FormInputProps>(
  ({ label, error, icon, helperText, fullWidth = true, className = '', ...props }, ref) => {
    const errorMessage = typeof error === 'string' ? error : error?.message
    const hasError = Boolean(errorMessage)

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
          {icon && (
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-[#64748B]">
              {icon}
            </div>
          )}
          <input
            ref={ref}
            className={`
              w-full h-12 
              ${icon ? 'pl-12' : 'pl-4'} pr-4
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
        </div>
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
        {helperText && !errorMessage && (
          <p id={`${props.id}-helper`} className="mt-1.5 text-sm text-[#64748B]">
            {helperText}
          </p>
        )}
      </div>
    )
  }
)

FormInput.displayName = 'FormInput'
