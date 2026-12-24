import { TriangleAlert } from 'lucide-react'
import { diagnosa } from '@/lib/diagnosa'
import { useLive } from '@/lib/live'

export function Peringatan() {
  const online = useLive((s) => s.online)
  const tried = useLive((s) => s.tried)
  const state = useLive((s) => s.state)
  const d = diagnosa(online, tried, state)
  if (!d) return null
  return (
    <div
      role='status'
      className='mb-4 flex gap-3 rounded-md border border-peringatan-garis bg-peringatan px-4 py-3 text-sm text-peringatan-teks'
    >
      <TriangleAlert className='mt-0.5 size-4 shrink-0' />
      <div>
        <p className='font-semibold'>{d.judul}</p>
        <p className='mt-0.5'>{d.saran}</p>
      </div>
    </div>
  )
}
