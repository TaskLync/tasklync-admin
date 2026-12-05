// app/(admin)/support/[submissionId]/page.tsx
'use client'

import { use } from 'react'
import SubmissionDetailView from '@/components/submissions/SubmissionDetailView'

export default function SupportDetailPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = use(params)
  return (
    <div className="px-6 py-5">
      <SubmissionDetailView scope="support" submissionId={submissionId} />
    </div>
  )
}