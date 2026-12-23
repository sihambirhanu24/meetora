import { Suspense } from 'react'
import { ForgotPasswordView } from '@/features/auth/components/forgot-password-view'

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ForgotPasswordView />
    </Suspense>
  )
}
