'use client'

import { useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { useRally, type Role } from '@/lib/rally-store'
import { Field } from '@/components/attendance-view'
import { cn } from '@/lib/utils'

const inputClass =
  'min-h-14 w-full rounded-xl bg-background px-4 text-base ring-1 ring-input focus:outline-none focus:ring-2 focus:ring-ring'

export function StaffPins() {
  const { staffList, user, actions, sync } = useRally()
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [role, setRole] = useState<Role>('lead')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  async function call(key: string, url: string, init: RequestInit, success: string) {
    setBusy(key)
    setMessage(null)
    try {
      const res = await actions.authedFetch(url, init)
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage({ ok: false, text: data.error ?? 'That did not work. Try again.' })
        return false
      }
      setMessage({ ok: true, text: success })
      return true
    } catch {
      setMessage({ ok: false, text: 'No connection. PIN changes need the internet.' })
      return false
    } finally {
      setBusy(null)
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !/^\d{4}$/.test(pin)) return
    const ok = await call(
      'add',
      '/api/staff',
      { method: 'POST', body: JSON.stringify({ name: trimmed, pin, role }) },
      `${trimmed} can now sign in with their PIN.`,
    )
    if (ok) {
      setName('')
      setPin('')
      setRole('lead')
    }
  }

  const active = staffList.filter((s) => s.active)
  const revoked = staffList.filter((s) => !s.active)

  return (
    <section aria-labelledby="pins-title" className="flex flex-col gap-4 border-t-4 border-aqua pt-5">
      <div className="flex flex-col gap-1">
        <h2 id="pins-title" className="flex items-center gap-2 text-2xl font-bold">
          <KeyRound className="size-6" aria-hidden="true" />
          Lead PINs
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Each lead gets one unique four-digit PIN. Revoking signs them out of every phone.
        </p>
      </div>

      <form onSubmit={add} className="flex flex-col gap-4 rounded-2xl bg-card p-4 ring-1 ring-border">
        <Field label="Lead name" id="s-name">
          <input
            id="s-name"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Four-digit PIN" id="s-pin">
          <input
            id="s-pin"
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
        <div role="radiogroup" aria-label="Role" className="grid grid-cols-2 gap-2 rounded-2xl bg-aqua p-1.5">
          {(['lead', 'admin'] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => setRole(r)}
              className={cn(
                'min-h-12 rounded-xl text-base font-bold capitalize',
                role === r ? 'bg-primary text-primary-foreground' : 'text-aqua-foreground',
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <button
          type="submit"
          disabled={busy !== null || sync.offline || pin.length !== 4}
          className="flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground active:scale-[0.98] disabled:opacity-50"
        >
          {busy === 'add' && <Loader2 className="size-5 animate-spin" aria-hidden="true" />}
          Add PIN
        </button>
      </form>

      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={cn(
            'rounded-2xl p-4 text-sm font-semibold',
            message.ok ? 'bg-aqua text-aqua-foreground' : 'bg-alert text-alert-foreground',
          )}
        >
          {message.text}
        </p>
      )}

      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-2xl bg-card ring-1 ring-border">
        {[...active, ...revoked].map((s) => (
          <li key={s.uid} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className={cn('min-w-0', !s.active && 'opacity-60')}>
              <p className="truncate font-semibold">{s.name}</p>
              <p className="text-sm text-muted-foreground">
                {s.role === 'admin' ? 'Admin' : 'Lead'}
                {!s.active && ' · Revoked'}
                {s.uid === user?.uid && ' · You'}
              </p>
            </div>
            {s.active && s.uid !== user?.uid && (
              <button
                type="button"
                disabled={busy !== null || sync.offline}
                onClick={() => {
                  if (!window.confirm(`Revoke ${s.name}'s PIN?`)) return
                  call(`revoke-${s.uid}`, `/api/staff/${s.uid}`, { method: 'DELETE' }, `${s.name}'s PIN was revoked.`)
                }}
                className="flex min-h-12 shrink-0 items-center gap-2 rounded-xl px-4 text-sm font-bold text-alert ring-1 ring-alert/50 active:bg-alert/10 disabled:opacity-50"
              >
                {busy === `revoke-${s.uid}` && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                Revoke
                <span className="sr-only"> {s.name}</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
