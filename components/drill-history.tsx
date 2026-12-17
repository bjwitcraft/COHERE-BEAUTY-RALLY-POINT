'use client'

import { useEffect, useState } from 'react'
import {
  collection, doc, getDocFromServer, getDocsFromServer, limit, orderBy, query,
  serverTimestamp, setDoc, startAfter, type QueryDocumentSnapshot, type Timestamp,
} from 'firebase/firestore'
import { Button } from '@/components/ui/button'
import { getFirebase } from '@/lib/firebase/client'
import { DRILL_LABEL, useRally, type Drill } from '@/lib/rally-store'

type CompletedDrill = {
  type: Drill['type']
  startedAt: Timestamp
  endedAt: Timestamp
  startedByName: string
  roster: Drill['roster']
  locations: Drill['locations']
}

type Checkoff = { at: Timestamp; location: string }
type Lot = { at: Timestamp; complete: boolean; byName: string }
const PAGE_SIZE = 25
const dateTime = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Chicago',
})

function duration(start: Timestamp, end: Timestamp) {
  const seconds = Math.max(0, Math.floor((end.toMillis() - start.toMillis()) / 1000))
  return `${Math.floor(seconds / 60)} min ${seconds % 60} sec`
}

export function DrillHistory() {
  const [rows, setRows] = useState<QueryDocumentSnapshot[]>([])
  const [selected, setSelected] = useState<QueryDocumentSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')

  async function load(cursor?: QueryDocumentSnapshot) {
    setLoading(true)
    setError('')
    try {
      const { db } = getFirebase()
      // The close operation is the only writer of endedAt. Firestore excludes
      // documents missing the ordered field, including all active drills.
      const sorted = query(collection(db, 'drills'), orderBy('endedAt', 'desc'))
      const page = await getDocsFromServer(
        cursor ? query(sorted, startAfter(cursor), limit(PAGE_SIZE)) : query(sorted, limit(PAGE_SIZE)),
      )
      setRows((previous) => cursor ? [...previous, ...page.docs] : page.docs)
      setMore(page.size === PAGE_SIZE)
    } catch {
      setError('Could not load drill history. Check your connection and try again.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  if (selected) {
    return <Report key={selected.id} id={selected.id} drill={selected.data() as CompletedDrill}
      onBack={() => setSelected(null)} />
  }

  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-bold">Drill History</h1>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">Loading completed drills…</p>}
      {!loading && !error && rows.length === 0 && <p>No completed drills yet.</p>}
      <ul className="space-y-2">
        {rows.map((row) => {
          const drill = row.data() as CompletedDrill
          return (
            <li key={row.id}>
              <button type="button" onClick={() => setSelected(row)}
                className="w-full rounded-xl border bg-card p-4 text-left">
                <span className="block font-bold">{DRILL_LABEL[drill.type]}</span>
                <span className="text-sm">{dateTime.format(drill.startedAt.toDate())} · {duration(drill.startedAt, drill.endedAt)}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {error && <Button disabled={loading} onClick={() => void load()}>Retry</Button>}
      {more && !error && <Button disabled={loading} onClick={() => void load(rows.at(-1))}>Load more</Button>}
    </section>
  )
}

function Report({ id, drill, onBack }: { id: string; drill: CompletedDrill; onBack: () => void }) {
  const { user } = useRally()
  const [details, setDetails] = useState<{ checks: Map<string, Checkoff>; lots: Map<string, Lot> }>()
  const [notes, setNotes] = useState('')
  const [savedNotes, setSavedNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let active = true
    const { db } = getFirebase()
    const ref = doc(db, 'drills', id)
    Promise.all([
      getDocsFromServer(collection(ref, 'checkoffs')),
      getDocsFromServer(collection(ref, 'lots')),
      getDocFromServer(doc(ref, 'reports', 'notes')),
    ]).then(([checks, lots, report]) => {
      if (!active) return
      setDetails({
        checks: new Map(checks.docs.map((entry) => [entry.id, entry.data() as Checkoff])),
        lots: new Map(lots.docs.map((entry) => [entry.id, entry.data() as Lot])),
      })
      const text = (report.data()?.notes as string | undefined) ?? ''
      setNotes(text)
      setSavedNotes(text)
    }).catch(() => { if (active) setMessage('Could not load this report. Go back and try again.') })
    return () => { active = false }
  }, [id])

  async function saveNotes() {
    if (!user || !navigator.onLine) {
      setMessage('Reconnect to save your notes.')
      return
    }
    setSaving(true)
    setMessage('')
    try {
      const { db } = getFirebase()
      await setDoc(doc(db, 'drills', id, 'reports', 'notes'), {
        notes, updatedBy: user.uid, updatedAt: serverTimestamp(),
      })
      setSavedNotes(notes)
      setMessage('Notes saved.')
    } catch {
      setMessage('Could not save notes. Check that the reporting rules are published.')
    } finally {
      setSaving(false)
    }
  }

  const roster = Object.entries(drill.roster)
  const accounted = details ? roster.flatMap(([personId]) => {
    const check = details.checks.get(personId)
    return check ? [check] : []
  }) : []
  const missing = details ? roster.filter(([personId]) => !details.checks.has(personId)) : []
  const last = accounted.reduce<Timestamp | null>((latest, { at }) =>
    !latest || at.toMillis() > latest.toMillis() ? at : latest, null)

  return (
    <section className="space-y-4 print:bg-white print:text-black">
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button variant="outline" onClick={onBack}>Back to history</Button>
        <Button disabled={!details || notes !== savedNotes} onClick={() => window.print()}>Print Report</Button>
      </div>
      <header>
        <p className="text-sm font-bold">Cohere Beauty · I Street</p>
        <h1 className="text-2xl font-bold">{DRILL_LABEL[drill.type]} Report</h1>
        <p className="text-sm">Drill ID {id}</p>
      </header>
      {!details && !message && <p role="status">Loading report…</p>}
      {details && (
        <>
          <dl className="grid grid-cols-1 gap-2 rounded-xl border p-4 sm:grid-cols-2 print:grid-cols-2">
            <div><dt className="font-bold">Started</dt><dd>{dateTime.format(drill.startedAt.toDate())}</dd></div>
            <div><dt className="font-bold">Closed</dt><dd>{dateTime.format(drill.endedAt.toDate())}</dd></div>
            <div><dt className="font-bold">Started by</dt><dd>{drill.startedByName}</dd></div>
            <div><dt className="font-bold">Total drill duration</dt><dd>{duration(drill.startedAt, drill.endedAt)}</dd></div>
            <div><dt className="font-bold">Expected onsite</dt><dd>{roster.length}</dd></div>
            <div><dt className="font-bold">Accounted for</dt><dd>{accounted.length}</dd></div>
            <div><dt className="font-bold">Unaccounted for at close</dt><dd>{missing.length}</dd></div>
            <div><dt className="font-bold">Time to account for everyone</dt><dd>
              {missing.length ? `${missing.length} unaccounted for at close` : last ? duration(drill.startedAt, last) : 'No checkoffs'}
            </dd></div>
          </dl>
          {!!missing.length && <section>
            <h2 className="font-bold">Unaccounted for at close</h2>
            <ul className="list-disc pl-5">
              {missing.map(([personId, person]) => <li key={personId}>{person.name} · {person.team}</li>)}
            </ul>
          </section>}
          <section>
            <h2 className="font-bold">Location results</h2>
            <ul className="space-y-2">
              {drill.locations.map(({ id: locationId, label }) => {
                const lot = details.lots.get(locationId)
                return <li key={locationId} className="break-inside-avoid rounded-lg border p-2">
                  <strong>{label}</strong> · {accounted.filter((check) => check.location === locationId).length} accounted for
                  <p>{lot?.complete ? `Complete at ${dateTime.format(lot.at.toDate())} by ${lot.byName}` : 'Roll call incomplete at close'}</p>
                </li>
              })}
            </ul>
          </section>
          <section>
            <h2 className="font-bold">Notes and follow-up</h2>
            <div className="space-y-2 print:hidden">
              <textarea aria-label="Notes and follow-up" rows={4} maxLength={4000}
                className="w-full rounded-lg border bg-background p-2" value={notes}
                onChange={(event) => setNotes(event.target.value)} />
              <Button disabled={saving || notes === savedNotes} onClick={() => void saveNotes()}>
                {saving ? 'Saving…' : 'Save notes'}
              </Button>
            </div>
            <p className="hidden whitespace-pre-wrap print:block">{savedNotes || 'None recorded.'}</p>
          </section>
        </>
      )}
      {message && <p role="status" className="print:hidden">{message}</p>}
    </section>
  )
}
