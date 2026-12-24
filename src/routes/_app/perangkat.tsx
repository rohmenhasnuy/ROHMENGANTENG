import { createFileRoute } from '@tanstack/react-router'
import { Perangkat } from '@/features/perangkat'

export const Route = createFileRoute('/_app/perangkat')({
  component: Perangkat,
})
