// app/(admin)/forms/page.tsx
import FormsSection from '@/components/forms/FormsSection'

export const metadata = { title: 'Forms | TaskLync Admin' }

export default function FormsPage() {
  return (
    <div className="flex flex-col gap-4 px-6 py-5">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Forms</h1>
        <p className="text-sm text-gray-500">Create and manage the forms on the website, including Careers.</p>
      </div>
      <FormsSection />
    </div>
  )
}