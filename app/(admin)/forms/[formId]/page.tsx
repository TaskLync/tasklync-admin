// app/(admin)/forms/[formId]/page.tsx
'use client'

import { use } from 'react'
import FormEditor from '@/components/forms/FormEditor'

export default function EditFormPage({ params }: { params: Promise<{ formId: string }> }) {
  const { formId } = use(params)
  return (
    <div className="px-6 py-5">
      <h1 className="mb-4 text-lg font-semibold text-gray-900">Edit form</h1>
      <FormEditor formId={formId} />
    </div>
  )
}