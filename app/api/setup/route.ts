import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { ConfigError, getAdmin } from '@/lib/server/firebase-admin'
import {
  HttpError,
  cleanName,
  clientKey,
  handleRouteError,
  hashPin,
  isValidPin,
  jsonError,
  rateLimit,
  secretsMatch,
} from '@/lib/server/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const { db } = getAdmin()
    const setup = await db.collection('system').doc('setup').get()
    return NextResponse.json({ completed: setup.exists }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return handleRouteError(error)
  }
}

export async function POST(request: Request) {
  try {
    const expected = process.env.SETUP_SECRET
    if (!expected || expected.length < 16) throw new ConfigError('SETUP_SECRET must be at least 16 characters.')

    const body = await request.json().catch(() => null)
    const name = cleanName(body?.name)
    const pin = body?.pin
    const secret = typeof body?.secret === 'string' ? body.secret : ''

    const { auth, db } = getAdmin()
    const limit = await rateLimit(db, `setup-ip-${clientKey(request)}`, 5, 60 * 60_000)
    if (!limit.ok) return jsonError('Too many setup attempts. Try again later.', 429)

    if (!secretsMatch(secret, expected)) return jsonError('Setup secret is incorrect.', 403)
    if (!name) return jsonError('Enter a name (1–60 characters).', 400)
    if (!isValidPin(pin)) return jsonError('PIN must be exactly four digits.', 400)

    const uid = `staff_${randomUUID()}`
    const pinRef = db.collection('pins').doc(hashPin(pin))
    const setupRef = db.collection('system').doc('setup')

    await db.runTransaction(async (tx) => {
      const [setup, existingPin] = await Promise.all([tx.get(setupRef), tx.get(pinRef)])
      if (setup.exists) throw new HttpError(409, 'Setup has already been completed.')
      if (existingPin.exists) throw new HttpError(409, 'That PIN is already in use.')
      tx.create(db.collection('staff').doc(uid), {
        name,
        role: 'admin',
        active: true,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: 'setup',
      })
      tx.create(pinRef, { uid, createdAt: FieldValue.serverTimestamp() })
      tx.create(setupRef, { completedAt: FieldValue.serverTimestamp(), adminUid: uid })
    })

    const token = await auth.createCustomToken(uid)
    return NextResponse.json({ token }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof HttpError) return jsonError(error.message, error.status)
    return handleRouteError(error)
  }
}
