import { NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { HttpError, handleRouteError, jsonError, requireAdmin } from '@/lib/server/security'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function DELETE(request: Request, { params }: { params: Promise<{ uid: string }> }) {
  try {
    const { uid: targetUid } = await params
    const { uid: adminUid, auth, db } = await requireAdmin(request)
    if (!/^staff_[0-9a-f-]{36}$/.test(targetUid)) return jsonError('Unknown person.', 404)
    if (targetUid === adminUid) return jsonError("You can't revoke your own PIN.", 400)

    const staffRef = db.collection('staff').doc(targetUid)
    await db.runTransaction(async (tx) => {
      const staff = await tx.get(staffRef)
      if (!staff.exists) throw new HttpError(404, 'Unknown person.')
      const pins = await tx.get(db.collection('pins').where('uid', '==', targetUid))
      pins.forEach((pin) => tx.delete(pin.ref))
      tx.update(staffRef, { active: false, revokedAt: FieldValue.serverTimestamp(), revokedBy: adminUid })
    })
    // Firestore rules already block the revoked person; this also ends their refresh tokens.
    await auth.revokeRefreshTokens(targetUid).catch(() => undefined)

    return NextResponse.json({ ok: true })
  } catch (error) {
    if (error instanceof HttpError) return jsonError(error.message, error.status)
    return handleRouteError(error)
  }
}
