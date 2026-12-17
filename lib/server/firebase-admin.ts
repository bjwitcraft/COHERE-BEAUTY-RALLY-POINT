import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'

export class ConfigError extends Error {}

export function getAdmin() {
  let app = getApps()[0]
  if (!app) {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY
    if (!raw) throw new ConfigError('FIREBASE_SERVICE_ACCOUNT_KEY is not set.')
    let account: { project_id?: string; client_email?: string; private_key?: string }
    try {
      account = JSON.parse(raw)
    } catch {
      throw new ConfigError('FIREBASE_SERVICE_ACCOUNT_KEY must be the full service account JSON.')
    }
    if (!account.project_id || !account.client_email || !account.private_key) {
      throw new ConfigError('FIREBASE_SERVICE_ACCOUNT_KEY is missing project_id, client_email, or private_key.')
    }
    app = initializeApp({
      credential: cert({
        projectId: account.project_id,
        clientEmail: account.client_email,
        privateKey: account.private_key,
      }),
      projectId: account.project_id,
    })
  }
  return { auth: getAuth(app), db: getFirestore(app) }
}
