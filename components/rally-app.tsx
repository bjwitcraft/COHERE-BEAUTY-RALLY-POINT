'use client'

import { useState } from 'react'
import { ClipboardCheck, History, Loader2, Siren, Users } from 'lucide-react'
import { RallyProvider, useRally } from '@/lib/rally-store'
import { CLIENT_ENV_NAMES, firebaseConfigured } from '@/lib/firebase/client'
import { CohereHeader } from '@/components/cohere-header'
import { PinScreen } from '@/components/pin-screen'
import { StartDrill } from '@/components/roll-call/start-drill'
import { DrillView } from '@/components/roll-call/drill-view'
import { AttendanceView } from '@/components/attendance-view'
import { DrillHistory } from '@/components/drill-history'
import { RosterView } from '@/components/roster-view'
import { NoticeToast, SyncBanner } from '@/components/sync-banner'
import { cn } from '@/lib/utils'

type Tab = 'rollcall' | 'attendance' | 'roster' | 'history'

const TABS: Array<{ id: Tab; label: string; Icon: typeof Siren }> = [
  { id: 'rollcall', label: 'Roll Call', Icon: Siren },
  { id: 'attendance', label: 'Attendance', Icon: ClipboardCheck },
  { id: 'roster', label: 'Roster', Icon: Users },
  { id: 'history', label: 'Drill History', Icon: History },
]

export default function RallyApp() {
  if (!firebaseConfigured) return <NotConfigured />
  return (
    <RallyProvider>
      <Shell />
    </RallyProvider>
  )
}

function Loading() {
  return (
    <div className="flex flex-1 items-center justify-center p-10" role="status">
      <Loader2 className="size-8 animate-spin text-primary" aria-hidden="true" />
      <span className="sr-only">Loading</span>
    </div>
  )
}

function Shell() {
  const { authPhase, user, drill, drillLoading, unaccounted, actions } = useRally()
  const [tab, setTab] = useState<Tab>('rollcall')

  if (authPhase === 'loading' || (authPhase === 'signedIn' && !user)) {
    return (
      <div className="flex min-h-dvh flex-col">
        <CohereHeader />
        <Loading />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col">
        <CohereHeader />
        <PinScreen />
      </div>
    )
  }

  const isAdmin = user.role === 'admin'
  const activeTab = tab === 'history' && !isAdmin ? 'rollcall' : tab

  return (
    <div className="flex min-h-dvh flex-col print:min-h-0">
      <div className="print:hidden">
        <CohereHeader user={user} onSignOut={actions.signOut} />
        <SyncBanner />
      </div>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-5 pb-32 print:max-w-none print:p-0">
        {activeTab === 'rollcall' && (drillLoading ? <Loading /> : drill ? <DrillView /> : <StartDrill />)}
        {activeTab === 'attendance' && <AttendanceView />}
        {activeTab === 'roster' && <RosterView />}
        {activeTab === 'history' && isAdmin && <DrillHistory />}
      </main>
      <div className="print:hidden"><NoticeToast /></div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden"
      >
        <ul className={cn("mx-auto grid max-w-xl", isAdmin ? "grid-cols-4" : "grid-cols-3")}>
          {TABS.filter(({ id }) => isAdmin || id !== 'history').map(({ id, label, Icon }) => {
            const selected = activeTab === id
            const badge = id === 'rollcall' && drill ? unaccounted.length : 0
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => setTab(id)}
                  aria-current={selected ? 'page' : undefined}
                  className={cn(
                    'relative flex min-h-18 w-full flex-col items-center justify-center gap-1 text-sm font-bold transition-colors',
                    selected ? 'text-primary' : 'text-muted-foreground',
                  )}
                >
                  {selected && <span aria-hidden="true" className="absolute inset-x-6 top-0 h-1 rounded-b-full bg-primary" />}
                  <span className="relative">
                    <Icon className="size-6" aria-hidden="true" />
                    {badge > 0 && (
                      <span className="absolute -top-2 -right-3 flex min-w-5 items-center justify-center rounded-full bg-alert px-1 text-xs font-bold text-alert-foreground">
                        {badge}
                        <span className="sr-only"> unaccounted</span>
                      </span>
                    )}
                  </span>
                  {label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}

function NotConfigured() {
  return (
    <div className="flex min-h-dvh flex-col">
      <CohereHeader />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-8">
        <h1 className="text-2xl font-bold text-balance">Connect Firebase to start</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Add these environment variables in Vercel (or v0 Vars), then reload. Values come from Firebase Console →
          Project settings → Your apps → Web app.
        </p>
        <ul className="flex flex-col gap-2">
          {CLIENT_ENV_NAMES.map((name) => (
            <li key={name} className="rounded-xl bg-card px-4 py-3 font-mono text-sm ring-1 ring-border">
              {name}
            </li>
          ))}
        </ul>
      </main>
    </div>
  )
}
