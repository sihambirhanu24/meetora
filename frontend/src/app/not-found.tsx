import Link from 'next/link'
import { Compass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { BrandLogo } from '@/components/layout/brand-logo'

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12">
      <div className="mb-8">
        <BrandLogo size="lg" />
      </div>
      <div className="w-full max-w-lg">
        <EmptyState
          icon={<Compass />}
          title="Page not found"
          description="The page you are looking for does not exist or may have been moved."
          action={
            <Button variant="primary" asChild>
              <Link href="/dashboard">Go to Dashboard</Link>
            </Button>
          }
          secondaryAction={
            <Button variant="secondary" asChild>
              <Link href="/">Back to Home</Link>
            </Button>
          }
        />
      </div>
    </div>
  )
}
