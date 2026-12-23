import { Suspense } from 'react'
import { SignInView } from '@/features/auth/components/sign-in-view'

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInView />
    </Suspense>
  )
}
