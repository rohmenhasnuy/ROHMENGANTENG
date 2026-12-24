import { useEffect } from 'react'
import { Outlet } from '@tanstack/react-router'
import { getCookie } from '@/lib/cookies'
import { startLive } from '@/lib/live'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SkipToMain } from '@/components/skip-to-main'

export function AppLayout() {
  useEffect(() => startLive(), [])
  return (
    <SearchProvider>
      <LayoutProvider>
        <SidebarProvider defaultOpen={getCookie('sidebar_state') !== 'false'}>
          <SkipToMain />
          <AppSidebar />
          <SidebarInset className='@container/content min-w-0'>
            <Outlet />
          </SidebarInset>
        </SidebarProvider>
      </LayoutProvider>
    </SearchProvider>
  )
}
