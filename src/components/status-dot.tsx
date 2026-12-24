import { cn } from '@/lib/utils'

/** Titik penuh = aktif, cincin kosong = terputus (tidak bergantung warna saja). */
export function StatusDot({
  ok,
  children,
  className,
}: {
  ok: boolean
  children: React.ReactNode
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden
        className={cn(
          'size-2.5 shrink-0 rounded-full border-2',
          ok ? 'border-baik bg-baik' : 'border-destructive'
        )}
      />
      {children}
    </span>
  )
}
