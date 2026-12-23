import { UserPlus, CalendarCheck2, Video } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

const STEPS = [
  {
    step: '01',
    icon: UserPlus,
    title: 'Create your workspace',
    description:
      'Sign up with email or Google, create a team workspace, and invite collaborators by email with clear Owner, Admin, or Member roles.',
  },
  {
    step: '02',
    icon: CalendarCheck2,
    title: 'Start or schedule a meeting',
    description:
      'Launch an instant room, share your personal meeting link, or schedule ahead with accurate timezone handling and invitations.',
  },
  {
    step: '03',
    icon: Video,
    title: 'Collaborate without losing context',
    description:
      'Confirm your devices in the pre-join lobby, talk over LiveKit WebRTC, chat in real time, and revisit saved threads and history anytime.',
  },
] as const

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-heading"
      className="scroll-mt-[var(--header-height)] border-t border-subtle bg-canvas py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="default">How it works</Badge>
          <h2
            id="how-heading"
            className="mt-4 text-3xl font-bold tracking-[-0.025em] text-ink-primary sm:text-4xl"
          >
            From sign-up to your first call in minutes
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Three straightforward steps to bring your team&apos;s calls and
            conversations into one predictable workflow.
          </p>
        </div>

        <ol className="relative mt-14 grid gap-6 md:grid-cols-3">
          {/* Subtle connecting hairline on desktop */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[16%] right-[16%] top-9 hidden h-px bg-subtle md:block"
          />

          {STEPS.map(({ step, icon: Icon, title, description }) => (
            <li
              key={step}
              className="relative flex flex-col items-start rounded-2xl border border-subtle bg-surface p-6 shadow-xs"
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex size-12 items-center justify-center rounded-xl bg-accent-soft text-primary border border-primary/15">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs font-semibold tracking-wider text-ink-muted tabular-nums">
                  STEP {step}
                </span>
              </div>
              <h3 className="mt-5 text-base font-semibold tracking-[-0.01em] text-ink-primary">
                {title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                {description}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
