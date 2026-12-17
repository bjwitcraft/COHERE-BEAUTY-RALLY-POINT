import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { ConfigError, getAdmin } from '@/lib/server/firebase-admin'

export const PIN_PATTERN = /^\d{4}$/

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === 'string' && PIN_PATTERN.test(pin)
}

export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const name = value.trim().replace(/\s+/g, ' ')
  return name.length >= 1 && name.length <= 60 ? name : null
}

const sha256 = (value: string) => createHash('sha256').update(value).digest()

/** PINs are stored only as keyed hashes; the 10,000-PIN space can't be reversed without PIN_HASH_SECRET. */
export function hashPin(pin: string) {
  const secret = process.env.PIN_HASH_SECRET
  if (!secret || secret.length < 32) throw new ConfigError('PIN_HASH_SECRET must be at least 32 characters.')
  return createHmac('sha256', secret).update(`pin:${pin}`).digest('hex')
}

export function secretsMatch(provided: string, expected: string) {
  return timingSafeEqual(sha256(provided), sha256(expected))
}

export function clientKey(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown'
  return sha256(`ip:${ip}`).toString('hex').slice(0, 40)
}

interface LimitResult {
  ok: boolean
  retryAfterSec: number
}

/**
 * Fixed-window limiter stored in Firestore so it survives cold starts and is shared by every
 * serverless instance. When `consume` is false the window is only checked.
 */
export async function rateLimit(
  db: Firestore,
  key: string,
  limit: number,
  windowMs: number,
  consume = true,
): Promise<LimitResult> {
  const ref = db.collection('rateLimits').doc(key)
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const now = Date.now()
    const data = snap.data() as { count?: number; resetAt?: Timestamp } | undefined
    const resetAt = data?.resetAt?.toMillis() ?? 0
    const windowOpen = resetAt > now
    const count = windowOpen ? (data?.count ?? 0) : 0

    if (count >= limit) {
      return { ok: false, retryAfterSec: Math.ceil((resetAt - now) / 1000) }
    }
    if (consume) {
      const nextReset = windowOpen ? resetAt : now + windowMs
      tx.set(ref, {
        count: count + 1,
        resetAt: Timestamp.fromMillis(nextReset),
        // Optional: add a Firestore TTL policy on this field to auto-delete old windows.
        expiresAt: Timestamp.fromMillis(nextReset + windowMs),
        updatedAt: FieldValue.serverTimestamp(),
      })
    }
    return { ok: true, retryAfterSec: 0 }
  })
}

export function jsonError(message: string, status: number, headers?: HeadersInit) {
  return NextResponse.json({ error: message }, { status, headers })
}

export function handleRouteError(error: unknown) {
  if (error instanceof ConfigError) {
    console.error('[rally] configuration error:', error.message)
    return jsonError('The server is not configured yet. Check the Vercel environment variables.', 503)
  }
  console.error('[rally] unexpected error:', error)
  return jsonError('Something went wrong. Try again.', 500)
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

/** Verifies the Firebase ID token and that the caller is an active admin in Firestore. */
export async function requireAdmin(request: Request) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) throw new HttpError(401, 'Sign in again.')
  const { auth, db } = getAdmin()
  let uid: string
  try {
    uid = (await auth.verifyIdToken(token, true)).uid
  } catch {
    throw new HttpError(401, 'Your session expired. Sign in again.')
  }
  const staff = await db.collection('staff').doc(uid).get()
  const data = staff.data()
  if (!staff.exists || data?.active !== true || data?.role !== 'admin') {
    throw new HttpError(403, 'Only admins can manage PINs.')
  }
  return { uid, auth, db }
}
