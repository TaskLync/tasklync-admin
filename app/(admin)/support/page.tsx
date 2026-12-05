// app/(admin)/support/page.tsx
import SubmissionsSection from '@/components/submissions/SubmissionsSection'

export const metadata = { title: 'Support Inbox | TaskLync Admin' }

export default function SupportPage() {
  return (
    <div className="flex flex-col gap-4 px-6 py-5">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Support Inbox</h1>
        <p className="text-sm text-gray-500">Support requests and enquiries from the website, stored here so nobody has to watch Gmail.</p>
      </div>
      <SubmissionsSection scope="support" />
    </div>
  )
}