import { Suspense } from 'react'
import { SignUpView } from '@/features/auth/components/sign-up-view'

export default function SignUpPage() {
  return (
    <Suspense fallback={null}>
      <SignUpView />
    </Suspense>
  )
}
