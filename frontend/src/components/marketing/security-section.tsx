import {
  ShieldCheck,
  RefreshCw,
  Lock,
  UserCheck,
  Laptop,
  Link2,
} from 'lucide-react'

const SECURITY_PILLARS = [
  {
    icon: Lock,
    title: 'HTTP-Only Cookie Sessions',
    description:
      'Access and refresh tokens live in HttpOnly, Secure, SameSite=Lax cookies—never exposed to browser localStorage.',
  },
  {
    icon: RefreshCw,
    title: 'Rotating Refresh Tokens',
    description:
      'Refresh tokens are stored as SHA-256 hashes and rotated atomically. Reusing a rotated token revokes the entire token family.',
  },
  {
    icon: ShieldCheck,
    title: 'CSRF & Origin Defense',
    description:
      'Mutating API requests enforce exact-origin allowlists, CORS credentials checks, and double-submit X-CSRF-Token headers.',
  },
  {
    icon: UserCheck,
    title: 'Server-Enforced RBAC',
    description:
      'Every workspace, meeting, message, and notification operation verifies ownership and membership strictly on the backend.',
  },
  {
    icon: Laptop,
    title: 'Active Session Management',
    description:
      'View active signed-in devices, revoke individual sessions, or log out everywhere from your security settings.',
  },
  {
    icon: Link2,
    title: 'Explicit Google Account Linking',
    description:
      'OAuth uses signed CSRF state cookies and requires password reauthentication to link Google to an existing account.',
  },
] as const

export function SecuritySection() {
  return (
    <section
      id="security"
      aria-labelledby="security-heading"
      className="scroll-mt-[var(--header-height)] bg-brand-gradient py-20 text-white sm:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/90">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Security &amp; Privacy
          </span>
          <h2
            id="security-heading"
            className="mt-4 text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl"
          >
            Security built into the architecture
          </h2>
          <p className="mt-3 text-base leading-relaxed text-white/75">
            Practical, verifiable engineering safeguards protect every session,
            invitation, and real-time room—without relying on buzzwords.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SECURITY_PILLARS.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-white/[0.06] p-6 backdrop-blur-sm transition-colors hover:border-white/20 hover:bg-white/[0.09]"
            >
              <span className="inline-flex size-10 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-white">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-white/75">
                {description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
