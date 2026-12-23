'use client'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 py-12 font-sans text-ink-primary">
        <div className="w-full max-w-md rounded-2xl border border-subtle bg-surface p-8 text-center shadow-lg">
          <h1 className="text-xl font-semibold tracking-tight text-ink-primary">
            Unable to load Meetora
          </h1>
          <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
            A critical application error occurred. Please try reloading the page.
          </p>
          {error.digest ? (
            <p className="mt-3 font-mono text-xs text-ink-muted">
              Reference: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            className="mt-6 inline-flex h-10 items-center justify-center rounded-lg bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Reload application
          </button>
        </div>
      </body>
    </html>
  )
}
