import { useLive } from '@/lib/live'
import { Header } from '@/components/layout/header'
import { Search } from '@/components/search'
import { StatusDot } from '@/components/status-dot'
import { ThemeSwitch } from '@/components/theme-switch'

export function PageHeader({ title }: { title: string }) {
  const online = useLive((s) => s.online)
  const uno = useLive((s) => !!s.state?.device.uno)
  return (
    <Header fixed className='bg-background'>
      <h1 className='text-lg font-semibold'>{title}</h1>
      <div className='ms-auto flex items-center gap-3'>
        <StatusDot ok={online && uno} className='text-sm max-sm:hidden'>
          {!online ? 'Terputus' : uno ? 'Realtime' : 'Menunggu alat'}
        </StatusDot>
        <Search className='max-lg:hidden' />
        <ThemeSwitch />
      </div>
    </Header>
  )
}
