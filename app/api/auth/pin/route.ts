import { NextResponse } from 'next/server'
import { getAdmin } from '@/lib/server/firebase-admin'
import { clientKey, handleRouteError, hashPin, isValidPin, jsonError, rateLimit } from '@/lib/server/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const PER_DEVICE_LIMIT = 8
const PER_DEVICE_WINDOW_MS = 15 * 60_000
// Caps distributed guessing across all devices; existing signed-in phones are unaffected.
const GLOBAL_FAILURE_LIMIT = 40
const GLOBAL_WINDOW_MS = 60 * 60_000

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const pin = body?.pin
    if (!isValidPin(pin)) return jsonError('Enter a four-digit PIN.', 400)

    const { auth, db } = getAdmin()

    const device = await rateLimit(db, `pin-ip-${clientKey(request)}`, PER_DEVICE_LIMIT, PER_DEVICE_WINDOW_MS)
    if (!device.ok) {
      return jsonError(
        `Too many attempts. Try again in ${Math.ceil(device.retryAfterSec / 60)} min.`,
        429,
        { 'Retry-After': String(device.retryAfterSec) },
      )
    }
    const global = await rateLimit(db, 'pin-global-failures', GLOBAL_FAILURE_LIMIT, GLOBAL_WINDOW_MS, false)
    if (!global.ok) {
      return jsonError('PIN sign-in is paused after repeated failures. Ask an admin or try later.', 429, {
        'Retry-After': String(global.retryAfterSec),
      })
    }

    const pinDoc = await db.collection('pins').doc(hashPin(pin)).get()
    const uid = pinDoc.data()?.uid as string | undefined
    const staff = uid ? await db.collection('staff').doc(uid).get() : null

    if (!uid || !staff?.exists || staff.data()?.active !== true) {
      await rateLimit(db, 'pin-global-failures', GLOBAL_FAILURE_LIMIT, GLOBAL_WINDOW_MS)
      return jsonError('PIN not recognized. Try again.', 401)
    }

    const token = await auth.createCustomToken(uid)
    return NextResponse.json({ token }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return handleRouteError(error)
  }
}
