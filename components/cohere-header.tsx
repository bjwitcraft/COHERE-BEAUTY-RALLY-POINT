'use client'

import { LogOut } from 'lucide-react'

export function CohereHeader({
  compact = false,
  user,
  onSignOut,
}: {
  compact?: boolean
  user?: { name: string; role: 'admin' | 'lead' } | null
  onSignOut?: () => void
}) {
  return (
    <header className="border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 pt-4 pb-3">
        <div className="flex flex-col">
          <p className="text-xl font-semibold tracking-tight">Cohere Beauty</p>
          {!compact && (
            <p className="mt-2 text-sm font-semibold uppercase tracking-widest text-primary-foreground/90">
              I Street Rally Point
            </p>
          )}
        </div>

        {user && (
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-sm font-semibold leading-tight">{user.name}</p>
              <p className="text-xs uppercase tracking-wider text-aqua">
                {user.role === 'admin' ? 'Admin' : 'Lead'}
              </p>
            </div>
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="flex size-12 items-center justify-center rounded-lg bg-primary-foreground/10 transition-colors hover:bg-primary-foreground/20 active:bg-primary-foreground/25"
              >
                <LogOut className="size-5" aria-hidden="true" />
                <span className="sr-only">Sign out</span>
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
