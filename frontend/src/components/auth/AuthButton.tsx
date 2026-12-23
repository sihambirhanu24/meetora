'use client'

import { ButtonHTMLAttributes, ReactNode } from 'react'

export interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'google'
  size?: 'sm' | 'md' | 'lg'
  isLoading?: boolean
  loadingText?: string
  fullWidth?: boolean
  icon?: ReactNode
  children: ReactNode
}

const LoadingSpinner = ({ className = "w-5 h-5" }: { className?: string }) => (
  <svg
    className={`animate-spin ${className}`}
    fill="none"
    viewBox="0 0 24 24"
  >
    <circle
      className="opacity-25"
      cx="12"
      cy="12"
      r="10"
      stroke="currentColor"
      strokeWidth="4"
    />
    <path
      className="opacity-75"
      fill="currentColor"
      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
    />
  </svg>
)

export function AuthButton({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  loadingText,
  fullWidth = false,
  icon,
  children,
  className = '',
  disabled,
  ...props
}: AuthButtonProps) {
  const baseClasses = 'inline-flex items-center justify-center font-medium rounded-lg transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed'

  const variantClasses = {
    primary: 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] focus:ring-[#2563EB] shadow-sm hover:shadow-md active:scale-[0.98]',
    secondary: 'bg-[#64748B] text-white hover:bg-[#475569] focus:ring-[#64748B] shadow-sm hover:shadow-md active:scale-[0.98]',
    outline: 'bg-white border-2 border-[#E2E8F0] text-[#172033] hover:bg-gray-50 hover:border-[#CBD5E1] focus:ring-[#2563EB] active:scale-[0.98]',
    google: 'bg-white border-2 border-[#E2E8F0] text-[#172033] hover:bg-gray-50 hover:border-[#CBD5E1] focus:ring-[#2563EB] shadow-sm hover:shadow-md active:scale-[0.98]',
  }

  const sizeClasses = {
    sm: 'h-9 px-4 text-sm',
    md: 'h-12 px-6 text-base',
    lg: 'h-14 px-8 text-lg',
  }

  const widthClass = fullWidth ? 'w-full' : ''

  const isDisabled = disabled || isLoading

  return (
    <button
      className={`
        ${baseClasses}
        ${variantClasses[variant]}
        ${sizeClasses[size]}
        ${widthClass}
        ${className}
      `}
      disabled={isDisabled}
      {...props}
    >
      {isLoading ? (
        <>
          <LoadingSpinner className="w-5 h-5 mr-2" />
          <span>{loadingText || 'Loading...'}</span>
        </>
      ) : (
        <>
          {icon && <span className="mr-2 flex-shrink-0">{icon}</span>}
          <span>{children}</span>
        </>
      )}
    </button>
  )
}
