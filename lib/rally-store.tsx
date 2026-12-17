'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signInWithCustomToken, signOut as firebaseSignOut } from 'firebase/auth'
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
  type SnapshotMetadata,
} from 'firebase/firestore'
import { getFirebase } from '@/lib/firebase/client'

export type Role = 'admin' | 'lead'
export type PersonKind = 'staff' | 'visitor' | 'temp'
export type AttendanceStatus = 'onsite' | 'absent' | 'left'
export type DrillType = 'fire' | 'tornado'

export interface StaffProfile {
  uid: string
  name: string
  role: Role
  active: boolean
}

export interface RosterPerson {
  id: string
  name: string
  team: string
  fireZone?: string
  active: boolean
  pending: boolean
}

export interface Person {
  id: string
  name: string
  team: string
  fireZone?: string
  kind: PersonKind
  status?: AttendanceStatus
  hostName?: string
  pending?: boolean
}

export interface DrillLocation {
  id: string
  label: string
}

export interface Drill {
  id: string
  type: DrillType
  startedAt: number
  startedByName: string
  locations: DrillLocation[]
  roster: Record<string, { name: string; team: string; kind: PersonKind; fireZone?: string }>
}

export interface Checkoff {
  personId: string
  location: string
  locationLabel: string
  byName: string
  at: number
  pending: boolean
}

export interface LotStatus {
  id: string
  complete: boolean
  byName: string
  at: number
  pending: boolean
}

interface AttendanceRecord extends Person {
  status: AttendanceStatus
}

export const DRILL_LOCATIONS: Record<DrillType, DrillLocation[]> = {
  fire: [
    { id: 'zone-1', label: 'Zone 1' },
    { id: 'zone-2', label: 'Zone 2' },
    { id: 'zone-3', label: 'Zone 3' },
  ],
  tornado: [{ id: 'tunnel', label: 'Tunnel Under Building' }],
}

export const DRILL_LABEL: Record<DrillType, string> = {
  fire: 'Fire Drill',
  tornado: 'Tornado Drill',
}

export function shiftDateKey(date = new Date()) {
  return date.toLocaleDateString('en-CA')
}

function toMillis(value: unknown) {
  const ts = value as { toMillis?: () => number } | null
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : Date.now()
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)

function useShiftDate() {
  const [date, setDate] = useState(() => shiftDateKey())
  useEffect(() => {
    const id = setInterval(() => setDate(shiftDateKey()), 60_000)
    return () => clearInterval(id)
  }, [])
  return date
}

type AuthPhase = 'loading' | 'signedOut' | 'signedIn'

interface RallyContextValue {
  authPhase: AuthPhase
  user: StaffProfile | null
  shiftDate: string
  roster: RosterPerson[]
  attendancePeople: Person[]
  onsite: Person[]
  drill: Drill | null
  drillLoading: boolean
  drillPeople: Person[]
  checkoffs: Record<string, Checkoff>
  lots: Record<string, LotStatus>
  unaccounted: Person[]
  myLocation: DrillLocation | null
  setMyLocation: (id: string) => void
  staffList: StaffProfile[]
  sync: { online: boolean; offline: boolean; lastSyncedAt: number | null; pendingCount: number }
  notice: string | null
  clearNotice: () => void
  actions: {
    signInWithPin: (pin: string) => Promise<string | null>
    signInWithToken: (token: string) => Promise<void>
    signOut: () => void
    checkOff: (personId: string) => void
    undoCheckOff: (personId: string) => void
    setLotComplete: (locationId: string, complete: boolean) => void
    startDrill: (type: DrillType) => Promise<string | null>
    endDrill: () => void
    setStatus: (person: Person, status: AttendanceStatus) => void
    addVisitor: (v: { kind: 'visitor' | 'temp'; name: string; team: string; hostName?: string }) => void
    addRosterPerson: (name: string, team: string, fireZone: string) => void
    setRosterZone: (id: string, fireZone: string) => void
    setRosterActive: (id: string, active: boolean) => void
    authedFetch: (url: string, init?: RequestInit) => Promise<Response>
  }
}

const RallyContext = createContext<RallyContextValue | null>(null)

export function RallyProvider({ children }: { children: ReactNode }) {
  const { auth, db } = getFirebase()
  const shiftDate = useShiftDate()

  const [authPhase, setAuthPhase] = useState<AuthPhase>('loading')
  const [uid, setUid] = useState<string | null>(null)
  const [user, setUser] = useState<StaffProfile | null>(null)
  const [roster, setRoster] = useState<RosterPerson[]>([])
  const [attendance, setAttendance] = useState<Record<string, AttendanceRecord>>({})
  const [activeDrillId, setActiveDrillId] = useState<string | null | undefined>(undefined)
  const [drill, setDrill] = useState<Drill | null>(null)
  const [checkoffs, setCheckoffs] = useState<Record<string, Checkoff>>({})
  const [lots, setLots] = useState<Record<string, LotStatus>>({})
  const [staffList, setStaffList] = useState<StaffProfile[]>([])
  const [myLocationId, setMyLocation] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  const [metaFromCache, setMetaFromCache] = useState(false)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const markSynced = useCallback((meta: SnapshotMetadata) => {
    if (!meta.fromCache && !meta.hasPendingWrites) setLastSyncedAt(Date.now())
  }, [])

  const reportError = useCallback((label: string) => {
    return (error: { code?: string; message?: string }) => {
      console.error(`[rally] ${label}:`, error)
      setNotice(
        error.code === 'permission-denied'
          ? `You don't have permission to ${label}.`
          : `Couldn't ${label}. It will retry when the connection returns.`,
      )
    }
  }, [])

  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  useEffect(
    () =>
      onAuthStateChanged(auth, (fbUser) => {
        setUid(fbUser?.uid ?? null)
        setAuthPhase(fbUser ? 'signedIn' : 'signedOut')
        if (!fbUser) setUser(null)
      }),
    [auth],
  )

  useEffect(() => {
    if (!uid) return
    return onSnapshot(
      doc(db, 'staff', uid),
      (snap) => {
        const data = snap.data()
        if (!snap.exists() || data?.active !== true) {
          if (!snap.metadata.fromCache) {
            setNotice('This PIN has been revoked. Ask an admin for a new one.')
            firebaseSignOut(auth)
          }
          return
        }
        setUser({ uid, name: str(data.name, 'Lead'), role: data.role === 'admin' ? 'admin' : 'lead', active: true })
      },
      (error) => {
        console.error('[rally] staff profile:', error)
        firebaseSignOut(auth)
      },
    )
  }, [auth, db, uid])

  const signedIn = Boolean(user?.active)
  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    if (!signedIn) return
    return onSnapshot(
      collection(db, 'people'),
      { includeMetadataChanges: true },
      (snap) => {
        markSynced(snap.metadata)
        setRoster(
          snap.docs
            .map((d) => {
              const data = d.data()
              return {
                id: d.id,
                name: str(data.name),
                team: str(data.team),
                fireZone: str(data.fireZone),
                active: data.active === true,
                pending: d.metadata.hasPendingWrites,
              }
            })
            .sort((a, b) => a.name.localeCompare(b.name)),
        )
      },
      reportError('load the roster'),
    )
  }, [db, signedIn, markSynced, reportError])

  useEffect(() => {
    if (!signedIn) return
    return onSnapshot(
      collection(db, 'shifts', shiftDate, 'attendance'),
      { includeMetadataChanges: true },
      (snap) => {
        markSynced(snap.metadata)
        const next: Record<string, AttendanceRecord> = {}
        snap.docs.forEach((d) => {
          const data = d.data()
          const kind: PersonKind = data.kind === 'visitor' || data.kind === 'temp' ? data.kind : 'staff'
          next[d.id] = {
            id: d.id,
            name: str(data.name),
            team: str(data.team),
            kind,
            status: data.status,
            hostName: typeof data.hostName === 'string' ? data.hostName : undefined,
            pending: d.metadata.hasPendingWrites,
          }
        })
        setAttendance(next)
      },
      reportError('load attendance'),
    )
  }, [db, signedIn, shiftDate, markSynced, reportError])

  useEffect(() => {
    if (!signedIn) return
    return onSnapshot(
      doc(db, 'meta', 'activeDrill'),
      { includeMetadataChanges: true },
      (snap) => {
        setMetaFromCache(snap.metadata.fromCache)
        markSynced(snap.metadata)
        const id = snap.data()?.drillId
        setActiveDrillId(typeof id === 'string' ? id : null)
      },
      reportError('load the active drill'),
    )
  }, [db, signedIn, markSynced, reportError])

  useEffect(() => {
    if (!signedIn || !isAdmin) {
      setStaffList([])
      return
    }
    return onSnapshot(
      collection(db, 'staff'),
      (snap) =>
        setStaffList(
          snap.docs
            .map((d) => {
              const data = d.data()
              return {
                uid: d.id,
                name: str(data.name),
                role: data.role === 'admin' ? ('admin' as const) : ('lead' as const),
                active: data.active === true,
              }
            })
            .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
        ),
      reportError('load lead PINs'),
    )
  }, [db, signedIn, isAdmin, reportError])

  useEffect(() => {
    setDrill(null)
    setCheckoffs({})
    setLots({})
    if (!signedIn || !activeDrillId) return

    const parseDrill = (id: string, data: DocumentData): Drill => ({
      id,
      type: data.type === 'tornado' ? 'tornado' : 'fire',
      startedAt: toMillis(data.startedAt),
      startedByName: str(data.startedByName),
      locations: Array.isArray(data.locations) ? data.locations : DRILL_LOCATIONS.fire,
      roster: data.roster ?? {},
    })

    const unsubDrill = onSnapshot(
      doc(db, 'drills', activeDrillId),
      (snap) => {
        const data = snap.data({ serverTimestamps: 'estimate' })
        setDrill(snap.exists() && data?.status === 'active' ? parseDrill(snap.id, data) : null)
      },
      reportError('load the drill'),
    )
    const unsubCheckoffs = onSnapshot(
      collection(db, 'drills', activeDrillId, 'checkoffs'),
      { includeMetadataChanges: true },
      (snap) => {
        markSynced(snap.metadata)
        const next: Record<string, Checkoff> = {}
        snap.docs.forEach((d) => {
          const data = d.data({ serverTimestamps: 'estimate' })
          next[d.id] = {
            personId: d.id,
            location: str(data.location),
            locationLabel: str(data.locationLabel),
            byName: str(data.byName),
            at: toMillis(data.at),
            pending: d.metadata.hasPendingWrites,
          }
        })
        setCheckoffs(next)
      },
      reportError('load check-offs'),
    )
    const unsubLots = onSnapshot(
      collection(db, 'drills', activeDrillId, 'lots'),
      { includeMetadataChanges: true },
      (snap) => {
        markSynced(snap.metadata)
        const next: Record<string, LotStatus> = {}
        snap.docs.forEach((d) => {
          const data = d.data({ serverTimestamps: 'estimate' })
          next[d.id] = {
            id: d.id,
            complete: data.complete === true,
            byName: str(data.byName),
            at: toMillis(data.at),
            pending: d.metadata.hasPendingWrites,
          }
        })
        setLots(next)
      },
      reportError('load roll call status'),
    )
    return () => {
      unsubDrill()
      unsubCheckoffs()
      unsubLots()
    }
  }, [db, signedIn, activeDrillId, markSynced, reportError])

  const value = useMemo<RallyContextValue>(() => {
    const activeRoster = roster.filter((p) => p.active)
    const attendancePeople: Person[] = [
      ...activeRoster.map((p) => ({
        id: p.id,
        name: p.name,
        team: p.team,
        fireZone: p.fireZone,
        kind: 'staff' as const,
        status: attendance[p.id]?.status,
        pending: attendance[p.id]?.pending,
      })),
      ...Object.values(attendance)
        .filter((a) => a.kind !== 'staff')
        .sort((a, b) => a.name.localeCompare(b.name)),
    ]
    const onsite = attendancePeople.filter((p) => p.status === 'onsite')

    const drillPeople: Person[] = drill
      ? Object.entries(drill.roster)
          .map(([id, p]) => ({ id, name: p.name, team: p.team, kind: p.kind, fireZone: p.fireZone }))
          .sort((a, b) => a.name.localeCompare(b.name))
      : []
    const unaccounted = drillPeople.filter((p) => !checkoffs[p.id])
    const myLocation = drill
      ? (drill.locations.find((l) => l.id === myLocationId) ?? drill.locations[0] ?? null)
      : null

    const pendingCount =
      Object.values(checkoffs).filter((c) => c.pending).length +
      Object.values(lots).filter((l) => l.pending).length +
      Object.values(attendance).filter((a) => a.pending).length +
      roster.filter((r) => r.pending).length

    const requireUser = () => {
      if (!user) throw new Error('Not signed in')
      return user
    }

    const actions: RallyContextValue['actions'] = {
      async signInWithPin(pin) {
        if (!navigator.onLine) return 'No connection. PIN sign-in needs the internet.'
        try {
          const res = await fetch('/api/auth/pin', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pin }),
          })
          const data = await res.json().catch(() => ({}))
          if (!res.ok || typeof data.token !== 'string') return data.error ?? 'Sign-in failed. Try again.'
          await signInWithCustomToken(auth, data.token)
          return null
        } catch (error) {
          console.error('[rally] sign-in:', error)
          return 'Sign-in failed. Check the connection and try again.'
        }
      },
      async signInWithToken(token) {
        await signInWithCustomToken(auth, token)
      },
      signOut() {
        firebaseSignOut(auth)
      },
      checkOff(personId) {
        if (!drill || !myLocation || checkoffs[personId]) return
        const me = requireUser()
        const name = drill.roster[personId]?.name ?? 'That person'
        setDoc(doc(db, 'drills', drill.id, 'checkoffs', personId), {
          location: myLocation.id,
          locationLabel: myLocation.label,
          by: me.uid,
          byName: me.name,
          at: serverTimestamp(),
        }).catch((error: { code?: string }) => {
          setNotice(
            error.code === 'permission-denied'
              ? `${name} was already checked off by another lead. Their first location was kept.`
              : `Couldn't save the check-off for ${name}.`,
          )
        })
      },
      undoCheckOff(personId) {
        if (!drill) return
        deleteDoc(doc(db, 'drills', drill.id, 'checkoffs', personId)).catch(reportError('undo that check-off'))
      },
      setLotComplete(locationId, complete) {
        if (!drill) return
        const me = requireUser()
        setDoc(doc(db, 'drills', drill.id, 'lots', locationId), {
          complete,
          by: me.uid,
          byName: me.name,
          at: serverTimestamp(),
        }).catch(reportError('update roll call status'))
      },
      async startDrill(type) {
        const me = requireUser()
        if (me.role !== 'admin' && me.role !== 'lead') return 'Only leads and admins can start a drill.'
        if (!navigator.onLine) return 'You need a connection to start a drill.'
        if (onsite.length === 0) return 'Mark at least one person onsite in Attendance first.'
        const drillRef = doc(collection(db, 'drills'))
        const metaRef = doc(db, 'meta', 'activeDrill')
        const locations = DRILL_LOCATIONS[type]
        const drillRoster = Object.fromEntries(
          onsite.map((p) => [p.id, { name: p.name, team: p.team, kind: p.kind, ...(p.fireZone ? { fireZone: p.fireZone } : {}) }]),
        )
        try {
          await runTransaction(db, async (tx) => {
            const meta = await tx.get(metaRef)
            const currentId = meta.data()?.drillId
            if (typeof currentId === 'string') {
              const current = await tx.get(doc(db, 'drills', currentId))
              if (current.data()?.status === 'active') throw new Error('A drill is already in progress.')
            }
            tx.set(drillRef, {
              type,
              status: 'active',
              startedAt: serverTimestamp(),
              startedBy: me.uid,
              startedByName: me.name,
              shiftDate,
              locations,
              locationIds: locations.map((l) => l.id),
              roster: drillRoster,
            })
            tx.set(metaRef, { drillId: drillRef.id, updatedAt: serverTimestamp(), updatedBy: me.uid })
          })
          setMyLocation(locations[0].id)
          return null
        } catch (error) {
          console.error('[rally] start drill:', error)
          return error instanceof Error && error.message.startsWith('A drill')
            ? error.message
            : "Couldn't start the drill. Check the connection and try again."
        }
      },
      endDrill() {
        if (!drill) return
        const me = requireUser()
        const batch = writeBatch(db)
        batch.update(doc(db, 'drills', drill.id), {
          status: 'ended',
          endedAt: serverTimestamp(),
          endedBy: me.uid,
        })
        batch.set(doc(db, 'meta', 'activeDrill'), {
          drillId: null,
          updatedAt: serverTimestamp(),
          updatedBy: me.uid,
        })
        batch.commit().catch(reportError('end the drill'))
      },
      setStatus(person, status) {
        const me = requireUser()
        setDoc(doc(db, 'shifts', shiftDate, 'attendance', person.id), {
          status,
          kind: person.kind,
          name: person.name,
          team: person.team,
          ...(person.hostName ? { hostName: person.hostName } : {}),
          updatedBy: me.uid,
          updatedByName: me.name,
          updatedAt: serverTimestamp(),
        }).catch(reportError('save attendance'))
      },
      addVisitor({ kind, name, team, hostName }) {
        const me = requireUser()
        const ref = doc(collection(db, 'shifts', shiftDate, 'attendance'))
        setDoc(ref, {
          status: 'onsite',
          kind,
          name,
          team,
          ...(hostName ? { hostName } : {}),
          updatedBy: me.uid,
          updatedByName: me.name,
          updatedAt: serverTimestamp(),
        }).catch(reportError(`add that ${kind}`))
      },
      addRosterPerson(name, team, fireZone) {
        const me = requireUser()
        setDoc(doc(collection(db, 'people')), {
          name,
          team,
          fireZone,
          active: true,
          createdAt: serverTimestamp(),
          createdBy: me.uid,
        }).catch(reportError('add that person'))
      },
      setRosterZone(id, fireZone) {
        const me = requireUser()
        updateDoc(doc(db, 'people', id), {
          fireZone,
          updatedAt: serverTimestamp(),
          updatedBy: me.uid,
        }).catch(reportError('update the fire zone'))
      },
      setRosterActive(id, active) {
        const me = requireUser()
        updateDoc(doc(db, 'people', id), {
          active,
          updatedAt: serverTimestamp(),
          updatedBy: me.uid,
        }).catch(reportError('update the roster'))
      },
      async authedFetch(url, init) {
        const token = await auth.currentUser?.getIdToken()
        if (!token) throw new Error('Not signed in')
        return fetch(url, {
          ...init,
          headers: { 'Content-Type': 'application/json', ...init?.headers, Authorization: `Bearer ${token}` },
        })
      },
    }

    return {
      authPhase,
      user,
      shiftDate,
      roster,
      attendancePeople,
      onsite,
      drill,
      drillLoading: signedIn && (activeDrillId === undefined || (Boolean(activeDrillId) && !drill)),
      drillPeople,
      checkoffs,
      lots,
      unaccounted,
      myLocation,
      setMyLocation,
      staffList,
      sync: { online, offline: !online || metaFromCache, lastSyncedAt, pendingCount },
      notice,
      clearNotice: () => setNotice(null),
      actions,
    }
  }, [
    auth,
    db,
    authPhase,
    user,
    signedIn,
    shiftDate,
    roster,
    attendance,
    activeDrillId,
    drill,
    checkoffs,
    lots,
    myLocationId,
    staffList,
    online,
    metaFromCache,
    lastSyncedAt,
    notice,
    reportError,
  ])

  return <RallyContext.Provider value={value}>{children}</RallyContext.Provider>
}

export function useRally() {
  const ctx = useContext(RallyContext)
  if (!ctx) throw new Error('useRally must be used inside RallyProvider')
  return ctx
}

export function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}
