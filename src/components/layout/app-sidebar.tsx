import { Link } from '@tanstack/react-router'
import { useLive } from '@/lib/live'
import { useLayout } from '@/context/layout-provider'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import { StatusDot } from '@/components/status-dot'
import { sidebarData } from './data/sidebar-data'
import { NavGroup } from './nav-group'

export function AppSidebar() {
  const { collapsible, variant } = useLayout()
  const { setOpenMobile } = useSidebar()
  const device = useLive((s) => (s.online ? s.state?.device : undefined))
  return (
    <Sidebar collapsible={collapsible} variant={variant}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size='lg' asChild tooltip='Fasad Adaptif'>
              <Link to='/' onClick={() => setOpenMobile(false)}>
                <img src='/favicon.svg' alt='' className='size-8' />
                <span className='grid leading-tight'>
                  <span className='truncate font-semibold'>Fasad Adaptif</span>
                  <span className='truncate text-xs text-muted-foreground'>
                    Cahaya dan suhu realtime
                  </span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {sidebarData.navGroups.map((props) => (
          <NavGroup key={props.title} {...props} />
        ))}
      </SidebarContent>
      <SidebarFooter className='group-data-[collapsible=icon]:hidden'>
        <dl className='grid gap-1.5 px-2 pb-2 text-sm'>
          {(
            [
              ['Arduino Uno', device?.uno],
              ['ESP32', device?.esp],
              ['DHT22', device?.uno ? device.dht : false],
            ] as const
          ).map(([nama, ok]) => (
            <div key={nama} className='flex items-center justify-between gap-2'>
              <dt className='text-muted-foreground'>{nama}</dt>
              <dd>
                <StatusDot ok={!!ok}>{ok ? 'Aktif' : 'Terputus'}</StatusDot>
              </dd>
            </div>
          ))}
        </dl>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
