'use client'

import { useState } from 'react'
import { ChevronDown, UserPlus, X } from 'lucide-react'
import { useRally, type AttendanceStatus } from '@/lib/rally-store'
import { PendingTag } from '@/components/sync-banner'
import { cn } from '@/lib/utils'
import { TEAMS } from '@/lib/teams'

const STATUSES: Array<{ value: AttendanceStatus; label: string }> = [
  { value: 'onsite', label: 'Onsite' },
  { value: 'absent', label: 'Absent' },
  { value: 'left', label: 'Left' },
]

export function AttendanceView() {
  const { attendancePeople, actions, shiftDate } = useRally()
  const [adding, setAdding] = useState(false)
  const counts = STATUSES.map((s) => ({ ...s, n: attendancePeople.filter((p) => p.status === s.value).length }))
  const unmarked = attendancePeople.filter((p) => !p.status).length
  const groups = [
    ...TEAMS.map((label) => ({
      label,
      people: attendancePeople.filter((person) => person.kind === 'staff' && person.team === label),
    })),
    {
      label: 'Other Teams',
      people: attendancePeople.filter((person) => person.kind === 'staff' && !TEAMS.includes(person.team)),
    },
    {
      label: 'Visitors and Temps',
      people: attendancePeople.filter((person) => person.kind !== 'staff'),
    },
  ].filter(({ people }) => people.length > 0)
  const shiftLabel = new Date(`${shiftDate}T12:00:00`).toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">Attendance</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {shiftLabel} shift. Only people marked Onsite are copied into a drill.
          {unmarked > 0 && ` ${unmarked} not marked yet.`}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {counts.map((c) => (
          <div key={c.value} className="rounded-2xl bg-card p-3 text-center ring-1 ring-border">
            <dt className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">{c.label}</dt>
            <dd className="text-2xl font-bold tabular-nums">{c.n}</dd>
          </div>
        ))}
      </dl>

      {adding ? (
        <AddVisitorForm onDone={() => setAdding(false)} />
      ) : (
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-aqua text-lg font-bold text-aqua-foreground ring-1 ring-primary/20 active:scale-[0.98]"
        >
          <UserPlus className="size-6" aria-hidden="true" />
          Add visitor or temp
        </button>
      )}

      {attendancePeople.length === 0 && (
        <p className="rounded-2xl bg-card p-4 text-sm leading-relaxed text-muted-foreground ring-1 ring-border">
          No one on the roster yet. An admin can add people from the Roster tab.
        </p>
      )}

      {groups.map(({ label, people }) => {
        const onsiteCount = people.filter((person) => person.status === 'onsite').length
        const unmarkedCount = people.filter((person) => !person.status).length

        return (
          <details key={label} className="group rounded-2xl bg-card ring-1 ring-border">
            <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 [&::-webkit-details-marker]:hidden">
              <span>
                <span className="block font-bold">{label}</span>
                <span className="block text-sm text-muted-foreground">
                  {onsiteCount} of {people.length} onsite
                  {unmarkedCount > 0 && ` · ${unmarkedCount} unmarked`}
                </span>
              </span>
              <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
            </summary>
              <ul className="flex flex-col gap-3 p-3 pt-0">
                {people.map((p) => (
                  <li key={p.id} className="flex flex-col gap-3 rounded-2xl bg-card p-4 ring-1 ring-border">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-base font-semibold">
                        {p.name}
                        {p.pending && <PendingTag />}
                      </p>
                      <p className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {p.kind === 'staff' ? p.team : p.kind}
                      </p>
                    </div>
                    {p.kind === 'visitor' && (
                      <p className="-mt-2 text-sm text-muted-foreground">
                        {p.team}
                        {p.hostName && ` · Host: ${p.hostName}`}
                      </p>
                    )}
                    <div role="radiogroup" aria-label={`Attendance for ${p.name}`} className="grid grid-cols-3 gap-2">
                      {STATUSES.map((s) => {
                        const selected = p.status === s.value
                        return (
                          <button
                            key={s.value}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => actions.setStatus(p, s.value)}
                            className={cn(
                              'min-h-14 rounded-xl text-base font-bold ring-1 transition-colors',
                              selected
                                ? s.value === 'onsite'
                                  ? 'bg-primary text-primary-foreground ring-primary'
                                  : s.value === 'absent'
                                    ? 'bg-muted-foreground text-primary-foreground ring-muted-foreground'
                                    : 'bg-alert text-alert-foreground ring-alert'
                                : 'bg-background text-foreground ring-border active:bg-muted',
                            )}
                          >
                            {s.label}
                          </button>
                        )
                      })}
                    </div>
                  </li>
                ))}
              </ul>
          </details>
        )
      })}
    </div>
  )
}

function AddVisitorForm({ onDone }: { onDone: () => void }) {
  const { roster, actions } = useRally()
  const [kind, setKind] = useState<'visitor' | 'temp'>('visitor')
  const [name, setName] = useState('')
  const [org, setOrg] = useState('')
  const [host, setHost] = useState('')
  const hosts = roster.filter((p) => p.active)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    actions.addVisitor({
      kind,
      name: trimmed.slice(0, 60),
      team: org.trim().slice(0, 60) || (kind === 'visitor' ? 'Visitor' : 'Temp crew'),
      hostName: kind === 'visitor' && host ? host : undefined,
    })
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-card p-4 ring-2 ring-primary">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Add visitor or temp</h2>
        <button
          type="button"
          onClick={onDone}
          className="flex size-12 items-center justify-center rounded-xl active:bg-muted"
        >
          <X className="size-5" aria-hidden="true" />
          <span className="sr-only">Cancel</span>
        </button>
      </div>

      <div role="radiogroup" aria-label="Type" className="grid grid-cols-2 gap-2 rounded-2xl bg-aqua p-1.5">
        {(['visitor', 'temp'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              'min-h-12 rounded-xl text-base font-bold capitalize',
              kind === k ? 'bg-primary text-primary-foreground' : 'text-aqua-foreground',
            )}
          >
            {k}
          </button>
        ))}
      </div>

      <Field label="Full name" id="v-name">
        <input
          id="v-name"
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </Field>
      <Field label={kind === 'visitor' ? 'Company or reason' : 'Assigned team'} id="v-org">
        <input
          id="v-org"
          maxLength={60}
          value={org}
          onChange={(e) => setOrg(e.target.value)}
          className="min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </Field>
      {kind === 'visitor' && (
        <Field label="Host" id="v-host">
          <select
            id="v-host"
            value={host}
            onChange={(e) => setHost(e.target.value)}
            className="min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">No host</option>
            {hosts.map((h) => (
              <option key={h.id} value={h.name}>
                {h.name}
              </option>
            ))}
          </select>
        </Field>
      )}

      <button
        type="submit"
        className="min-h-16 rounded-2xl bg-primary text-lg font-bold text-primary-foreground active:scale-[0.98]"
      >
        Sign in as onsite
      </button>
    </form>
  )
}

export function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  )
}
