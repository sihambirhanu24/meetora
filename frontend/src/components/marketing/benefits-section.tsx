import {
  CheckCircle2,
  SunMoon,
  Smartphone,
  Focus,
  GitBranch,
  MessageCircle,
  Calendar,
  Users,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'

const BENEFITS = [
  {
    icon: Focus,
    title: 'Calm, distraction-free meeting rooms',
    description:
      'Active calls shift automatically into a high-contrast studio canvas so faces and shared screens stay front and center.',
  },
  {
    icon: GitBranch,
    title: 'Connected context across teams',
    description:
      'Workspaces link people, meeting schedules, invitations, and persistent messaging instead of scattering them across tools.',
  },
  {
    icon: SunMoon,
    title: 'Light, dark, and system themes',
    description:
      'A single semantic token system adapts cleanly to your display preference and persists across sessions with zero flicker.',
  },
  {
    icon: Smartphone,
    title: 'Responsive on every screen size',
    description:
      'Accessible keyboard navigation, clean slide-over menus, and layouts crafted to stay legible from phone to widescreen.',
  },
] as const

export function BenefitsSection() {
  return (
    <section
      id="benefits"
      aria-labelledby="benefits-heading"
      className="scroll-mt-[var(--header-height)] border-t border-subtle bg-surface py-20 sm:py-24"
    >
      <div className="mx-auto grid max-w-[1280px] items-center gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8">
        {/* Left copy & benefit list */}
        <div>
          <Badge variant="accent">Collaboration benefits</Badge>
          <h2
            id="benefits-heading"
            className="mt-4 text-3xl font-bold tracking-[-0.025em] text-ink-primary sm:text-4xl"
          >
            Less switching between apps. More clarity for your team.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-ink-secondary">
            Meetora is designed for small-to-midsize teams and client-facing
            professionals who prefer clean defaults over sprawling enterprise
            clutter.
          </p>

          <ul className="mt-8 flex flex-col gap-5">
            {BENEFITS.map(({ icon: Icon, title, description }) => (
              <li key={title} className="flex items-start gap-4">
                <span className="mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-subtle bg-accent-soft text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-ink-primary">
                    {title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    {description}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Right visual summary: Connected workflow card */}
        <div className="relative">
          <div className="rounded-2xl border border-subtle bg-canvas p-6 shadow-md">
            <div className="flex items-center justify-between border-b border-subtle pb-4">
              <div>
                <div className="text-sm font-semibold text-ink-primary">
                  One connected workflow
                </div>
                <div className="text-xs text-ink-muted">
                  How Meetora keeps every call tied to your team
                </div>
              </div>
              <CheckCircle2 className="size-5 text-success" aria-hidden="true" />
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {[
                {
                  icon: Users,
                  label: 'Workspace membership & roles',
                  detail: 'Invite teammates once and manage access centrally.',
                },
                {
                  icon: Calendar,
                  label: 'Scheduled & instant meetings',
                  detail: 'Track upcoming calls, invitations, and past history.',
                },
                {
                  icon: MessageCircle,
                  label: 'Persistent chat continuity',
                  detail: 'In-meeting messages and direct threads stay saved in PostgreSQL.',
                },
              ].map(({ icon: Icon, label, detail }) => (
                <div
                  key={label}
                  className="flex items-start gap-3.5 rounded-xl border border-subtle bg-surface p-4"
                >
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-primary">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-ink-primary">
                      {label}
                    </div>
                    <div className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
                      {detail}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-xl border border-primary/15 bg-accent-soft px-4 py-3 text-xs leading-relaxed text-accent-soft-foreground">
              Built on open, battle-tested foundations: <strong>Next.js</strong>,{' '}
              <strong>NestJS</strong>, <strong>PostgreSQL</strong>,{' '}
              <strong>Socket.IO</strong>, and <strong>LiveKit</strong>.
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
