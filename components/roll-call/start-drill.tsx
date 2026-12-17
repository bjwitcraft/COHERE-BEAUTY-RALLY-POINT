'use client'

import { useState } from 'react'
import { Flame, Loader2, Lock, Tornado } from 'lucide-react'
import { DRILL_LOCATIONS, useRally, type DrillType } from '@/lib/rally-store'

const OPTIONS: Array<{ type: DrillType; label: string; note: string; Icon: typeof Flame }> = [
  { type: 'fire', label: 'Fire', note: 'Exit the building', Icon: Flame },
  { type: 'tornado', label: 'Tornado', note: 'Shelter inside', Icon: Tornado },
]

export function StartDrill() {
  const { actions, onsite, user, sync } = useRally()
  const canStart = user?.role === 'admin' || user?.role === 'lead'
  const [starting, setStarting] = useState<DrillType | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function start(type: DrillType) {
    setStarting(type)
    setError(null)
    const message = await actions.startDrill(type)
    setStarting(null)
    if (message) setError(message)
  }

  return (
    <section aria-labelledby="start-drill-title" className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 id="start-drill-title" className="text-2xl font-bold text-balance">
          Start a drill
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {onsite.length} {onsite.length === 1 ? 'person is' : 'people are'} marked onsite today and will be copied
          into the roll call.
        </p>
      </div>

      {!canStart && (
        <p className="flex items-start gap-3 rounded-2xl bg-aqua p-4 text-sm leading-relaxed text-aqua-foreground">
          <Lock className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          Waiting for a lead or admin to start a drill. Roll call opens here automatically.
        </p>
      )}

      {error && (
        <p role="alert" className="rounded-2xl bg-alert p-4 text-sm font-semibold text-alert-foreground">
          {error}
        </p>
      )}

      <div className="grid gap-4">
        {OPTIONS.map(({ type, label, note, Icon }) => (
          <button
            key={type}
            type="button"
            disabled={!canStart || starting !== null || sync.offline}
            onClick={() => start(type)}
            className="flex min-h-32 items-center gap-5 rounded-3xl bg-primary p-6 text-left text-primary-foreground shadow-md transition-transform active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100"
          >
            <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-aqua text-aqua-foreground">
              {starting === type ? (
                <Loader2 className="size-9 animate-spin" aria-hidden="true" />
              ) : (
                <Icon className="size-9" aria-hidden="true" />
              )}
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-3xl font-bold">{label}</span>
              <span className="text-sm text-primary-foreground/80">
                {note} · {DRILL_LOCATIONS[type].map(({ label }) => label).join(' & ')}
              </span>
            </span>
          </button>
        ))}
      </div>
      {canStart && sync.offline && (
        <p className="text-sm text-muted-foreground">Starting a drill needs a connection so every phone gets it.</p>
      )}
    </section>
  )
}
