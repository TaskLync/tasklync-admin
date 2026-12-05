// app/(admin)/careers/page.tsx
import Link from 'next/link'
import SubmissionsSection from '@/components/submissions/SubmissionsSection'

export const metadata = { title: 'Careers | TaskLync Admin' }

export default function CareersPage() {
  return (
    <div className="flex flex-col gap-4 px-6 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-gray-900">Careers</h1>
          <p className="text-sm text-gray-500">Applications from the website. Move candidates through the pipeline and keep notes.</p>
        </div>
        <Link href="/forms" className="text-sm text-[#1F6F5F] hover:underline">Manage careers forms</Link>
      </div>
      <SubmissionsSection scope="careers" />
    </div>
  )
}