import { Suspense } from 'react'
import { AuthGuard } from '@/features/auth/components/auth-guard'
import { PremiumMessagesWorkspace } from '@/components/messages/v3/premium-messages-workspace'
import { Loader2 } from 'lucide-react'

export default function MessagesPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-gradient-to-br from-[#0A1931] via-[#1A3D63] to-[#0A1931] p-6">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="size-10 animate-spin text-[#B3CFE5]" />
            <p className="text-sm font-medium text-[#F6FAFD]">Loading messages...</p>
          </div>
        </div>
      }
    >
      <AuthGuard>
        <PremiumMessagesWorkspace />
      </AuthGuard>
    </Suspense>
  )
}
