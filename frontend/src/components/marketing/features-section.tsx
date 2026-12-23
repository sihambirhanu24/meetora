import {
  Video,
  Layers,
  CalendarClock,
  MessageSquare,
  Radio,
  KeyRound,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

const FEATURES = [
  {
    icon: Layers,
    title: 'Unified Workspaces',
    description:
      'Organize teams with Owner, Admin, and Member roles, email invitations, and dedicated workspace meeting hubs.',
    tag: 'Core',
  },
  {
    icon: CalendarClock,
    title: 'Instant & Scheduled Meetings',
    description:
      'Start an instant call, share your personal room slug, or schedule timezone-aware meetings with RSVP tracking.',
    tag: 'Core',
  },
  {
    icon: Video,
    title: 'LiveKit Video Rooms',
    description:
      'Check camera and microphone settings in a distraction-free pre-join lobby, then connect with WebRTC video and screen sharing.',
    tag: 'Real-Time',
  },
  {
    icon: Radio,
    title: 'Live Chat & Reactions',
    description:
      'Exchange messages, reactions, and raised hands in real time over Socket.IO with PostgreSQL persistence and reconnection catch-up.',
    tag: 'Real-Time',
  },
  {
    icon: MessageSquare,
    title: 'Direct & Group Messaging',
    description:
      'Keep context before and after calls with persistent direct and group threads, clean history, and unified search.',
    tag: 'Messaging',
  },
  {
    icon: KeyRound,
    title: 'Session & Account Control',
    description:
      'Sign in with email or Google OAuth, verify your address, review active signed-in devices, and revoke sessions anytime.',
    tag: 'Security',
  },
] as const

export function FeaturesSection() {
  return (
    <section
      id="features"
      aria-labelledby="features-heading"
      className="scroll-mt-[var(--header-height)] border-t border-subtle bg-surface py-20 sm:py-24"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="primary">Features</Badge>
          <h2
            id="features-heading"
            className="mt-4 text-3xl font-bold tracking-[-0.025em] text-ink-primary sm:text-4xl"
          >
            Built around how teams actually meet
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Everything essential for focused calls, organized teams, and
            persistent context—without bloated dashboards or clutter.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description, tag }) => (
            <Card
              key={title}
              interactive
              className="group flex flex-col justify-between p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex size-11 items-center justify-center rounded-xl border border-subtle bg-accent-soft text-primary transition-transform duration-150 group-hover:scale-105">
                    <Icon className="size-5" aria-hidden="true" />
                  </div>
                  <Badge variant="outline">{tag}</Badge>
                </div>
                <h3 className="mt-5 text-base font-semibold tracking-[-0.01em] text-ink-primary">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {description}
                </p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </section>
  )
}
