'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { CheckCircle2, Loader2 } from 'lucide-react'
import { CohereHeader } from '@/components/cohere-header'
import { Field } from '@/components/attendance-view'
import { firebaseConfigured, getFirebase } from '@/lib/firebase/client'
import { signInWithCustomToken } from 'firebase/auth'
import { cn } from '@/lib/utils'

const inputClass =
  'min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring'

const fetcher = async (url: string) => {
  const res = await fetch(url, { cache: 'no-store' })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? 'Setup status unavailable.')
  return data as { completed: boolean }
}

export function SetupForm() {
  const { data, error, isLoading, mutate } = useSWR('/api/setup', fetcher, { revalidateOnFocus: false })
  const [secret, setSecret] = useState('')
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage(null)
    try {
      const res = await fetch('/api/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret, name, pin }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(body.error ?? 'Setup failed.')
        if (res.status === 409) mutate()
        return
      }
      if (firebaseConfigured && typeof body.token === 'string') {
        await signInWithCustomToken(getFirebase().auth, body.token).catch(() => undefined)
      }
      setSecret('')
      setPin('')
      setDone(true)
    } catch {
      setMessage('No connection. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <CohereHeader />
      <main className="mx-auto flex w-full max-w-md flex-col gap-5 px-4 py-8">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold text-balance">Create the first admin</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            One-time setup. After this runs, the page locks permanently and admins manage PINs from the Roster tab.
          </p>
        </div>

        {isLoading ? (
          <Loader2 className="size-8 animate-spin self-center text-primary" aria-label="Loading" />
        ) : error ? (
          <p role="alert" className="rounded-2xl bg-alert p-4 text-sm font-semibold text-alert-foreground">
            {error.message}
          </p>
        ) : done ? (
          <div className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-primary-foreground">
            <p className="flex items-center gap-2 text-lg font-bold">
              <CheckCircle2 className="size-6" aria-hidden="true" />
              Admin created
            </p>
            <p className="text-sm leading-relaxed text-primary-foreground/85">
              You are signed in. Add people in Roster, then give each lead their own PIN.
            </p>
            <a
              href="/"
              className="flex min-h-14 items-center justify-center rounded-xl bg-aqua text-base font-bold text-aqua-foreground"
            >
              Open Rally Point
            </a>
          </div>
        ) : data?.completed ? (
          <div className="flex flex-col gap-4 rounded-2xl bg-card p-5 ring-1 ring-border">
            <p className="text-lg font-bold">Setup is already complete</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Ask an admin to add or reset your PIN from the Roster tab.
            </p>
            <a
              href="/"
              className="flex min-h-14 items-center justify-center rounded-xl bg-primary text-base font-bold text-primary-foreground"
            >
              Go to sign in
            </a>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl bg-card p-4 ring-1 ring-border">
            <Field label="Setup secret" id="setup-secret">
              <input
                id="setup-secret"
                type="password"
                required
                autoComplete="off"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Admin name" id="setup-name">
              <input
                id="setup-name"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Admin four-digit PIN" id="setup-pin">
              <input
                id="setup-pin"
                required
                inputMode="numeric"
                autoComplete="off"
                pattern="\d{4}"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className={cn(inputClass, 'font-mono text-xl tracking-[0.5em]')}
              />
            </Field>
            {message && (
              <p role="alert" className="rounded-xl bg-alert p-3 text-sm font-semibold text-alert-foreground">
                {message}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || pin.length !== 4}
              className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground active:scale-[0.98] disabled:opacity-50"
            >
              {busy && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
              Create admin
            </button>
          </form>
        )}
      </main>
    </div>
  )
}
