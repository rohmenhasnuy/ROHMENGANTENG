import { type QueryClient } from '@tanstack/react-query'
import {
  createRootRouteWithContext,
  Link,
  Outlet,
} from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import { NavigationProgress } from '@/components/navigation-progress'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()(
  {
    component: () => (
      <>
        <NavigationProgress />
        <Outlet />
        <Toaster duration={5000} />
      </>
    ),
    notFoundComponent: () => (
      <Pesan
        judul='Halaman tidak ditemukan'
        isi='Alamat ini tidak ada di dashboard fasad.'
      />
    ),
    errorComponent: () => (
      <Pesan
        judul='Halaman gagal ditampilkan'
        isi='Muat ulang halaman. Jika masih terjadi, periksa log di Vercel.'
      />
    ),
  }
)

function Pesan({ judul, isi }: { judul: string; isi: string }) {
  return (
    <div className='flex h-svh flex-col items-start justify-center gap-3 px-8 sm:px-24'>
      <h1 className='text-3xl font-semibold'>{judul}</h1>
      <p className='text-muted-foreground'>{isi}</p>
      <Button asChild className='mt-2'>
        <Link to='/'>Buka pemantauan</Link>
      </Button>
    </div>
  )
}
