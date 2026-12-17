import type { Metadata } from 'next'
import { SetupForm } from '@/components/setup-form'

export const metadata: Metadata = {
  title: 'First admin setup · I Street Rally Point',
  robots: { index: false, follow: false },
}

export default function SetupPage() {
  return <SetupForm />
}
