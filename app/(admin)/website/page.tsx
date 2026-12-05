// app/(admin)/website/page.tsx
import WebsiteSettingsForm from '@/components/website/WebsiteSettingsForm'

export const metadata = { title: 'Website | TaskLync Admin' }

export default function WebsitePage() {
  return (
    <div className="flex flex-col gap-4 px-6 py-5">
      <div>
        <h1 className="text-lg font-semibold text-gray-900">Website</h1>
        <p className="text-sm text-gray-500">App download links and launch messaging shown on tasklync.pk.</p>
      </div>
      <WebsiteSettingsForm />
    </div>
  )
}