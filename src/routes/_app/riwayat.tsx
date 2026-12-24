import { createFileRoute } from '@tanstack/react-router'
import { Riwayat } from '@/features/riwayat'

export const Route = createFileRoute('/_app/riwayat')({ component: Riwayat })
