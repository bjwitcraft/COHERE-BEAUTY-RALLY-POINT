'use client'

import { CloudOff, RefreshCw, X } from 'lucide-react'
import { formatTime, useRally } from '@/lib/rally-store'

export function SyncBanner() {
  const { sync } = useRally()
  if (!sync.offline && sync.pendingCount === 0) return null

  const pending =
    sync.pendingCount > 0
      ? `${sync.pendingCount} ${sync.pendingCount === 1 ? 'change' : 'changes'} pending`
      : 'No pending changes'

  if (sync.offline) {
    return (
      <div role="status" className="bg-alert text-alert-foreground">
        <div className="mx-auto flex max-w-xl items-start gap-3 px-4 py-3">
          <CloudOff className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p className="text-sm leading-relaxed">
            <span className="font-bold">Offline.</span> Showing data last synced{' '}
            {sync.lastSyncedAt ? formatTime(sync.lastSyncedAt) : 'before this session'}. {pending} — they send
            automatically when the connection returns.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div role="status" className="bg-aqua text-aqua-foreground">
      <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2.5">
        <RefreshCw className="size-4 shrink-0 animate-spin" aria-hidden="true" />
        <p className="text-sm font-semibold">Syncing · {pending}</p>
      </div>
    </div>
  )
}

export function NoticeToast() {
  const { notice, clearNotice, user } = useRally()
  if (!notice || !user) return null
  return (
    <div className="fixed inset-x-0 bottom-22 z-20 px-4">
      <div
        role="alert"
        className="mx-auto flex max-w-xl items-start gap-3 rounded-2xl bg-foreground p-4 text-background shadow-lg"
      >
        <p className="flex-1 text-sm leading-relaxed">{notice}</p>
        <button
          type="button"
          onClick={clearNotice}
          className="-m-2 flex size-12 shrink-0 items-center justify-center rounded-xl active:bg-background/10"
        >
          <X className="size-5" aria-hidden="true" />
          <span className="sr-only">Dismiss</span>
        </button>
      </div>
    </div>
  )
}

export function PendingTag() {
  return (
    <span className="ml-2 inline-flex items-center rounded-full bg-aqua px-2 py-0.5 align-middle text-xs font-bold uppercase tracking-wider text-aqua-foreground">
      Pending sync
    </span>
  )
}
