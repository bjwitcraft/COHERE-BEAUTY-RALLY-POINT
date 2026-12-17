'use client'

import { useState } from 'react'
import { Delete, Loader2 } from 'lucide-react'
import { useRally } from '@/lib/rally-store'
import { cn } from '@/lib/utils'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export function PinScreen() {
  const { actions, notice } = useRally()
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function press(digit: string) {
    if (busy || pin.length >= 4) return
    const next = pin + digit
    setError(null)
    setPin(next)
    if (next.length === 4) {
      setBusy(true)
      const message = await actions.signInWithPin(next)
      setBusy(false)
      if (message) {
        setError(message)
        setTimeout(() => setPin(''), 350)
      }
    }
  }

  const message = error ?? notice

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center gap-8 px-6 py-8">
      <div className="flex flex-col items-center gap-2 text-center">
        <h1 className="text-2xl font-bold text-balance">Enter your 4-digit PIN</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Leads and admins sign in to run roll call.
        </p>
      </div>

      <div className="flex gap-4" role="status" aria-live="polite" aria-label={`${pin.length} of 4 digits entered`}>
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              'size-5 rounded-full border-2 border-primary transition-colors',
              i < pin.length && (error ? 'border-alert bg-alert' : 'bg-primary'),
            )}
          />
        ))}
      </div>
      <p className="-mt-4 min-h-5 text-center text-sm font-semibold text-alert" aria-live="assertive">
        {busy ? (
          <span className="flex items-center gap-2 text-primary">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            Checking PIN…
          </span>
        ) : (
          (message ?? '')
        )}
      </p>

      <div className="grid w-full grid-cols-3 gap-3">
        {KEYS.map((k) => (
          <KeyButton key={k} disabled={busy} onClick={() => press(k)}>
            {k}
          </KeyButton>
        ))}
        <span aria-hidden="true" />
        <KeyButton disabled={busy} onClick={() => press('0')}>
          0
        </KeyButton>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setError(null)
            setPin((p) => p.slice(0, -1))
          }}
          className="flex h-18 items-center justify-center rounded-2xl text-primary active:bg-muted disabled:opacity-50"
        >
          <Delete className="size-7" aria-hidden="true" />
          <span className="sr-only">Delete last digit</span>
        </button>
      </div>
    </main>
  )
}

function KeyButton({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex h-18 items-center justify-center rounded-2xl bg-card text-3xl font-semibold shadow-sm ring-1 ring-border transition-transform active:scale-95 active:bg-aqua disabled:opacity-60"
    >
      {children}
    </button>
  )
}
