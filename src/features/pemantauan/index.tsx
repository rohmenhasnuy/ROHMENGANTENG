import { fmt, useLive, WINDOW_MS } from '@/lib/live'
import { cn } from '@/lib/utils'
import { Grafik } from '@/components/grafik'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/page-header'
import { Peringatan } from '@/components/peringatan'
import { Bangunan } from './bangunan'
import { Kontrol } from './kontrol'

export function Pemantauan() {
  const state = useLive((s) => s.state)
  const samples = useLive((s) => s.samples)
  const aktif = useLive((s) => s.online && !!s.state?.device.uno)
  const d = state?.data
  const now = state?.now ?? 0
  const menit = Math.floor(now / 60_000) * 60_000
  const waktu = {
    data: samples,
    domain: [now - WINDOW_MS, now] as [number, number],
    ticks: [4, 3, 2, 1, 0].map((i) => menit - i * 60_000),
    labelWaktu: fmt.jam,
    labelTooltip: fmt.jamDetik,
    syncId: 'live',
  }

  return (
    <>
      <PageHeader title='Pemantauan' />
      <Main id='content'>
        <Peringatan />
        <section className='grid gap-6 @4xl/content:grid-cols-[1fr_19rem]'>
          <Bangunan />
          <Kontrol />
        </section>

        <section
          aria-label='Pembacaan terakhir'
          className={cn(
            'mt-6 grid grid-cols-2 gap-y-5 border-y py-5 @3xl/content:grid-cols-4 @3xl/content:divide-x',
            !aktif && 'text-muted-foreground'
          )}
        >
          <Angka
            nama='Cahaya'
            nilai={fmt.angka(d?.ldr)}
            ket={d ? `Perkiraan ${fmt.angka(d.lux)} lux` : 'Nilai LDR 0–1023'}
          />
          <Angka
            nama='Suhu'
            nilai={fmt.angka(d?.temp, 1)}
            satuan='°C'
            ket={d && d.temp == null ? 'DHT22 tidak terbaca' : 'Sensor DHT22'}
          />
          <Angka
            nama='Kelembapan'
            nilai={fmt.angka(d?.hum, 1)}
            satuan='%'
            ket={d && d.hum == null ? 'DHT22 tidak terbaca' : 'Sensor DHT22'}
          />
          <Angka
            nama='Sudut servo'
            nilai={d ? `${d.s1}° / ${d.s2}°` : '–'}
            ket='Servo 1 dan servo 2'
          />
        </section>
        {d && !aktif && (
          <p className='mt-2 text-sm text-muted-foreground'>
            Angka terakhir diterima pukul {fmt.jamDetik(d.ts)}.
          </p>
        )}

        <section className='mt-8'>
          <h2 className='text-lg font-semibold'>5 menit terakhir</h2>
          <h3 className='mt-4 mb-1 text-sm font-medium'>Cahaya (LDR 0–1023)</h3>
          <Grafik
            {...waktu}
            kunci='ldr'
            batas={state?.config.batas}
            tinggi={220}
          />
          <div className='mt-6 grid gap-6 @3xl/content:grid-cols-2'>
            <div>
              <h3 className='mb-1 text-sm font-medium'>Suhu (°C)</h3>
              <Grafik {...waktu} kunci='temp' tinggi={180} />
            </div>
            <div>
              <h3 className='mb-1 text-sm font-medium'>Kelembapan (%)</h3>
              <Grafik {...waktu} kunci='hum' tinggi={180} />
            </div>
          </div>
        </section>
      </Main>
    </>
  )
}

function Angka(props: {
  nama: string
  nilai: string
  satuan?: string
  ket: string
}) {
  return (
    <div className='@3xl/content:px-6 @3xl/content:first:ps-0'>
      <p className='text-sm text-muted-foreground'>{props.nama}</p>
      <p className='mt-1 text-3xl font-semibold whitespace-nowrap'>
        {props.nilai}
        {props.satuan && props.nilai !== '–' && (
          <span className='ms-1 text-lg font-medium'>{props.satuan}</span>
        )}
      </p>
      <p className='mt-1 text-sm text-muted-foreground'>{props.ket}</p>
    </div>
  )
}
