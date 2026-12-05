// app/(admin)/forms/new/page.tsx
import FormEditor from '@/components/forms/FormEditor'

export const metadata = { title: 'New form | TaskLync Admin' }

export default function NewFormPage() {
  return (
    <div className="px-6 py-5">
      <h1 className="mb-4 text-lg font-semibold text-gray-900">New form</h1>
      <FormEditor />
    </div>
  )
}