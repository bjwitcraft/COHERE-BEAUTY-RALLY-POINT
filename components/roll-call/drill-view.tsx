'use client'

import { useEffect, useState } from 'react'
import { Check, CheckCircle2, CircleDashed, Flame, MapPin, Tornado, Undo2 } from 'lucide-react'
import { DRILL_LABEL, formatTime, useRally, type Person } from '@/lib/rally-store'
import { PendingTag } from '@/components/sync-banner'
import { cn } from '@/lib/utils'

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  const total = Math.max(0, Math.floor((now - since) / 1000))
  const m = Math.floor(total / 60)
  const s = String(total % 60).padStart(2, '0')
  return (
    <span className="font-mono tabular-nums">
      {m}:{s}
    </span>
  )
}

export function DrillView() {
  const { drill: maybeDrill, drillPeople, checkoffs, lots, unaccounted, myLocation, setMyLocation, actions, user } =
    useRally()
  const drill = maybeDrill!
  const location = myLocation!
  const myLot = lots[location.id]
  const myLotDone = myLot?.complete ? myLot : null
  const DrillIcon = drill.type === 'fire' ? Flame : Tornado
  const [showAllZones, setShowAllZones] = useState(false)
  const useZoneFilter = drill.type === 'fire' && !showAllZones
  const departments = new Map<string, Person[]>()
  for (const person of unaccounted) {
    const assignedZone = drill.locations.find(({ id }) => id === person.fireZone)
    if (useZoneFilter && assignedZone && assignedZone.id !== location.id) continue
    const department = person.team || 'No department'
    const people = departments.get(department) ?? []
    people.push(person)
    departments.set(department, people)
  }
  const canEnd = user?.role === 'admin' || user?.role === 'lead'

  const accountedHere = drillPeople
    .filter((p) => checkoffs[p.id]?.location === location.id)
    .sort((a, b) => checkoffs[b.id].at - checkoffs[a.id].at)
  const accountedElsewhere = drillPeople.filter(
    (p) => checkoffs[p.id] && checkoffs[p.id].location !== location.id,
  )

  const checkOff = (p: Person) => actions.checkOff(p.id)

  return (
    <div className="flex flex-col gap-5">
      {/* Drill banner */}
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-card px-4 py-3 ring-1 ring-border">
        <div className="flex items-center gap-3">
          <DrillIcon className="size-6 text-alert" aria-hidden="true" />
          <div>
            <h1 className="text-lg font-bold leading-tight">{DRILL_LABEL[drill.type]} in progress</h1>
            <p className="text-sm text-muted-foreground">
              Started {formatTime(drill.startedAt)} by {drill.startedByName.split(' ')[0]} ·{' '}
              <Elapsed since={drill.startedAt} />
            </p>
          </div>
        </div>
        {canEnd && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('End this drill for every phone?')) actions.endDrill()
            }}
            className="min-h-12 shrink-0 rounded-xl px-4 text-sm font-semibold text-primary ring-1 ring-primary/40 active:bg-muted"
          >
            End drill
          </button>
        )}
      </div>

      {/* Unaccounted For */}
      <section
        aria-labelledby="unaccounted-title"
        aria-live="polite"
        className={cn(
          'rounded-3xl p-5 shadow-md transition-colors',
          unaccounted.length > 0 ? 'bg-alert text-alert-foreground' : 'bg-primary text-primary-foreground',
        )}
      >
        <div className="flex items-end justify-between gap-4">
          <h2 id="unaccounted-title" className="text-lg font-bold uppercase tracking-wider">
            Unaccounted For
          </h2>
          <p className="text-6xl font-bold leading-none tabular-nums">
            {unaccounted.length}
            <span className="sr-only"> people</span>
          </p>
        </div>
        {unaccounted.length === 0 && (
          <p className="mt-3 flex items-center gap-2 text-base font-semibold">
            <CheckCircle2 className="size-5" aria-hidden="true" />
            Everyone on this drill roster is accounted for.
          </p>
        )}
      </section>

      {/* Lot status */}
      <section aria-labelledby="lot-status-title" className="flex flex-col gap-3">
        <h2 id="lot-status-title" className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          Roll call status
        </h2>
        <div className="grid grid-cols-2 gap-3">
          {drill.locations.map((loc) => {
            const lot = lots[loc.id]
            const done = lot?.complete ? lot : null
            const count = drillPeople.filter((p) => checkoffs[p.id]?.location === loc.id).length
            return (
              <div
                key={loc.id}
                className={cn(
                  'flex flex-col gap-2 rounded-2xl p-4 ring-1',
                  done ? 'bg-primary text-primary-foreground ring-primary' : 'bg-card ring-border',
                )}
              >
                <p className="text-base font-bold leading-tight">{loc.label}</p>
                <p className="text-3xl font-bold tabular-nums">{count}</p>
                <p className={cn('flex items-center gap-1.5 text-sm font-semibold', !done && 'text-muted-foreground')}>
                  {done ? (
                    <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <CircleDashed className="size-4 shrink-0" aria-hidden="true" />
                  )}
                  {done ? 'Complete' : 'In progress'}
                </p>
                {done && (
                  <p className="text-xs leading-snug text-primary-foreground/80">
                    {done.byName} · {formatTime(done.at)}
                    {done.pending && ' · pending sync'}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </section>

      {/* Location picker */}
      {drill.locations.length > 1 && (
        <section aria-labelledby="my-location-title" className="flex flex-col gap-3">
          <h2 id="my-location-title" className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
            {"I'm running roll call at"}
          </h2>
          <div
            role="radiogroup"
            aria-labelledby="my-location-title"
            className="grid grid-cols-2 gap-2 rounded-2xl bg-aqua p-1.5"
          >
            {drill.locations.map((loc) => {
              const selected = loc.id === location.id
              return (
                <button
                  key={loc.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setMyLocation(loc.id)}
                  className={cn(
                    'flex min-h-14 items-center justify-center gap-2 rounded-xl px-2 text-base font-bold transition-colors',
                    selected ? 'bg-primary text-primary-foreground shadow' : 'text-aqua-foreground',
                  )}
                >
                  <MapPin className="size-5 shrink-0" aria-hidden="true" />
                  {loc.label}
                </button>
              )
            })}
          </div>
        </section>
      )}

      {/* Check-off list */}
      <section aria-labelledby="checkoff-title" className="flex flex-col gap-3">
        <h2 id="checkoff-title" className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
          Check off at {location.label}
        </h2>
        {drill.type === 'fire' && (
          <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={showAllZones} onChange={(event) => setShowAllZones(event.target.checked)} />
            Show all zones
          </label>
        )}
        {departments.size === 0 && (
          <p className="rounded-2xl bg-card p-4 text-sm text-muted-foreground ring-1 ring-border">
            {unaccounted.length ? 'No outstanding names in this zone. Use Show all zones to see other names.' : 'No one left to check off.'}
          </p>
        )}
        {[...departments.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([department, people]) => (
          <details key={department} className="rounded-xl bg-card p-3 ring-1 ring-border">
            <summary className="min-h-11 cursor-pointer py-2 font-semibold">
              {department} · {people.length} unaccounted for
            </summary>
            <ul className="flex flex-col gap-2">
              {people.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-card p-3 pl-4 ring-1 ring-border"
              >
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold">{p.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {p.kind !== 'staff' && `${p.kind === 'visitor' ? 'Visitor' : 'Temp'} · `}
                    {drill.type === 'fire'
                      ? drill.locations.find(({ id }) => id === p.fireZone)?.label ?? 'Unassigned fire zone'
                      : p.team}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => checkOff(p)}
                  className="flex min-h-14 shrink-0 items-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-primary-foreground transition-transform active:scale-95"
                >
                  <Check className="size-5" aria-hidden="true" />
                  Here
                  <span className="sr-only">: check off {p.name}</span>
                </button>
              </li>
              ))}
            </ul>
          </details>
        ))}
      </section>

      {/* Complete lot */}
      {myLotDone ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-primary p-4 text-primary-foreground">
          <p className="flex items-center gap-2 text-lg font-bold">
            <CheckCircle2 className="size-6" aria-hidden="true" />
            {location.label} roll call complete
          </p>
          <p className="text-sm text-primary-foreground/80">
            Marked by {myLotDone.byName} at {formatTime(myLotDone.at)}
            {myLotDone.pending && ' · pending sync'}
          </p>
          <button
            type="button"
            onClick={() => actions.setLotComplete(location.id, false)}
            className="mt-1 min-h-12 self-start rounded-xl px-4 text-sm font-semibold ring-1 ring-primary-foreground/40 active:bg-primary-foreground/10"
          >
            Reopen roll call
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => actions.setLotComplete(location.id, true)}
          className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-lg font-bold text-primary-foreground shadow-md transition-transform active:scale-[0.98]"
        >
          <CheckCircle2 className="size-6 shrink-0" aria-hidden="true" />
          Mark {location.label} roll call complete
        </button>
      )}

      {/* Accounted lists */}
      <AccountedList title={`Accounted for at ${location.label}`} people={accountedHere} canUndo={!myLotDone} />
      <AccountedList title="Accounted for elsewhere" people={accountedElsewhere} canUndo={false} />
    </div>
  )
}

function AccountedList({ title, people, canUndo }: { title: string; people: Person[]; canUndo: boolean }) {
  const { checkoffs, actions } = useRally()
  if (people.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
        {title} ({people.length})
      </h2>
      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">
        {people.map((p) => {
          const entry = checkoffs[p.id]
          return (
            <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {p.name}
                  {entry.pending && <PendingTag />}
                </p>
                <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                  <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                  {entry.locationLabel} · {formatTime(entry.at)} · {entry.byName.split(' ')[0]}
                </p>
              </div>
              {canUndo && (
                <button
                  type="button"
                  onClick={() => actions.undoCheckOff(p.id)}
                  className="flex size-12 shrink-0 items-center justify-center rounded-xl text-muted-foreground active:bg-muted"
                >
                  <Undo2 className="size-5" aria-hidden="true" />
                  <span className="sr-only">Undo check-off for {p.name}</span>
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
