'use client'

import { useState } from 'react'
import { Lock, UserPlus } from 'lucide-react'
import { DRILL_LOCATIONS, useRally, type RosterPerson } from '@/lib/rally-store'
import { Field } from '@/components/attendance-view'
import { PendingTag } from '@/components/sync-banner'
import { StaffPins } from '@/components/staff-pins'
import { cn } from '@/lib/utils'

import { TEAMS } from '@/lib/teams'

export function RosterView() {
  const { roster, user, actions } = useRally()
  const isAdmin = user?.role === 'admin'
  const [name, setName] = useState('')
  const [team, setTeam] = useState(TEAMS[0])

  const [fireZone, setFireZone] = useState('')

  const active = roster.filter((p) => p.active)
  const inactive = roster.filter((p) => !p.active)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !isAdmin || !fireZone) return
    actions.addRosterPerson(trimmed.slice(0, 60), team, fireZone)
    setName('')
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Roster</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {active.length} active · {inactive.length} deactivated
        </p>
      </div>

      {isAdmin ? (
        <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-card p-4 ring-1 ring-border">
          <h2 className="text-lg font-bold">Add a person</h2>
          <Field label="Full name" id="r-name">
            <input
              id="r-name"
              required
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </Field>
          <Field label="Department" id="r-team">
            <select
              id="r-team"
              value={team}
              onChange={(e) => setTeam(e.target.value)}
              className="min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {TEAMS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </Field>
          <Field label="Fire rally zone" id="r-zone">
            <select id="r-zone" required value={fireZone} onChange={(e) => setFireZone(e.target.value)}
              className="min-h-14 w-full rounded-xl bg-background px-4 ring-1 ring-input">
              <option value="" disabled>Select a zone</option>
              {DRILL_LOCATIONS.fire.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <button
            type="submit"
            className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground active:scale-[0.98]"
          >
            <UserPlus className="size-6" aria-hidden="true" />
            Add to roster
          </button>
        </form>
      ) : (
        <p className="flex items-start gap-3 rounded-2xl bg-aqua p-4 text-sm leading-relaxed text-aqua-foreground">
          <Lock className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          Only admins can add or deactivate people. Sign in with an admin PIN to make changes.
        </p>
      )}

      <RosterList
        title="Active"
        people={active}
        isAdmin={isAdmin}
        onZoneChange={actions.setRosterZone}
        onToggle={(p) => actions.setRosterActive(p.id, !p.active)}
      />
      <RosterList
        title="Deactivated"
        people={inactive}
        isAdmin={isAdmin}
        onZoneChange={actions.setRosterZone}
        onToggle={(p) => actions.setRosterActive(p.id, !p.active)}
      />

      {isAdmin && <StaffPins />}
    </div>
  )
}

function RosterList({
  title,
  people,
  isAdmin,
  onToggle,
  onZoneChange,
}: {
  title: string
  people: RosterPerson[]
  isAdmin: boolean
  onZoneChange: (id: string, fireZone: string) => void
  onToggle: (p: RosterPerson) => void
}) {
  if (people.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
        {title} ({people.length})
      </h2>
      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">
        {people.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className={cn('min-w-0', !p.active && 'opacity-60')}>
              <p className="truncate font-semibold">
                {p.name}
                {p.pending && <PendingTag />}
              </p>
              <p className="truncate text-sm text-muted-foreground">{p.team}</p>
              {isAdmin ? (
                <select aria-label={`Fire zone for ${p.name}`} value={p.fireZone || ''}
                  onChange={(event) => onZoneChange(p.id, event.target.value)}
                  className="mt-1 min-h-10 max-w-full rounded-lg border bg-background px-2 text-sm">
                  <option value="" disabled>Unassigned</option>
                  {DRILL_LOCATIONS.fire.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
                </select>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {DRILL_LOCATIONS.fire.find(({ id }) => id === p.fireZone)?.label ?? 'Unassigned fire zone'}
                </p>
              )}
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onToggle(p)}
                className={cn(
                  'min-h-12 shrink-0 rounded-xl px-4 text-sm font-bold ring-1',
                  p.active
                    ? 'text-alert ring-alert/50 active:bg-alert/10'
                    : 'bg-primary text-primary-foreground ring-primary',
                )}
              >
                {p.active ? 'Deactivate' : 'Reactivate'}
                <span className="sr-only"> {p.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
