import { ChartLine, Cpu, PanelsTopLeft } from 'lucide-react'
import { type SidebarData } from '../types'

export const sidebarData: SidebarData = {
  navGroups: [
    {
      title: 'Menu',
      items: [
        { title: 'Pemantauan', url: '/', icon: PanelsTopLeft },
        { title: 'Riwayat', url: '/riwayat', icon: ChartLine },
        { title: 'Perangkat', url: '/perangkat', icon: Cpu },
      ],
    },
  ],
}
