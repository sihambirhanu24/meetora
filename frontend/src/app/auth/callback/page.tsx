import { Suspense } from 'react'
import { AuthCallbackView } from '@/features/auth/components/auth-callback-view'

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={null}>
      <AuthCallbackView />
    </Suspense>
  )
}
