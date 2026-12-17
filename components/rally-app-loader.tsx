'use client'

import dynamic from 'next/dynamic'

// Firebase Auth and the Firestore offline cache live in the browser, so render on the client only.
const RallyApp = dynamic(() => import('@/components/rally-app'), {
  ssr: false,
  loading: () => <div className="min-h-dvh bg-primary" aria-busy="true" />,
})

export function RallyAppLoader() {
  return <RallyApp />
}
