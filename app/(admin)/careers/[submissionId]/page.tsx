// app/(admin)/careers/[submissionId]/page.tsx
'use client'

import { use } from 'react'
import SubmissionDetailView from '@/components/submissions/SubmissionDetailView'

export default function CareersDetailPage({ params }: { params: Promise<{ submissionId: string }> }) {
  const { submissionId } = use(params)
  return (
    <div className="px-6 py-5">
      <SubmissionDetailView scope="careers" submissionId={submissionId} />
    </div>
  )
}