import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpError, cleanName, handleRouteError, hashPin, isValidPin, jsonError, requireAdmin } from '@/lib/server/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  try {
    const { uid: adminUid, db } = await requireAdmin(request)
    const body = await request.json().catch(() => null)
    const name = cleanName(body?.name)
    const pin = body?.pin
    const role = body?.role === 'admin' ? 'admin' : 'lead'
    if (!name) return jsonError('Enter a name (1–60 characters).', 400)
    if (!isValidPin(pin)) return jsonError('PIN must be exactly four digits.', 400)

    const uid = `staff_${randomUUID()}`
    const pinRef = db.collection('pins').doc(hashPin(pin))

    await db.runTransaction(async (tx) => {
      const existing = await tx.get(pinRef)
      if (existing.exists) throw new HttpError(409, 'That PIN is already in use. Choose another.')
      tx.create(db.collection('staff').doc(uid), {
        name,
        role,
        active: true,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: adminUid,
      })
      tx.create(pinRef, { uid, createdAt: FieldValue.serverTimestamp() })
    })

    return NextResponse.json({ uid }, { status: 201 })
  } catch (error) {
    if (error instanceof HttpError) return jsonError(error.message, error.status)
    return handleRouteError(error)
  }
}
