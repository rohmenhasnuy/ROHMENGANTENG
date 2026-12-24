import { createFileRoute } from '@tanstack/react-router'
import { Pemantauan } from '@/features/pemantauan'

export const Route = createFileRoute('/_app/')({ component: Pemantauan })
