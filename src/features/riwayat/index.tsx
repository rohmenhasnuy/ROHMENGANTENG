import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import {
  fmt,
  getJson,
  useLive,
  type FacadeEvent,
  type Range,
  type History,
  type Sample,
} from '@/lib/live'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Grafik, seri } from '@/components/grafik'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/page-header'
import { Peringatan } from '@/components/peringatan'

const MENIT = 60_000
const JAM = 60 * MENIT
const pilihan: Record<Range, { nama: string; ms: number; tick: number }> = {
  '1h': { nama: '1 jam', ms: JAM, tick: 10 * MENIT },
  '6h': { nama: '6 jam', ms: 6 * JAM, tick: JAM },
  '24h': { nama: '24 jam', ms: 24 * JAM, tick: 4 * JAM },
  '7d': { nama: '7 hari', ms: 168 * JAM, tick: 24 * JAM },
}
type Pilihan = keyof typeof pilihan

/** Posisi tick dibulatkan ke jam lokal (bukan UTC). */
function buatTicks(dari: number, sampai: number, langkah: number) {
  const geser = new Date(sampai).getTimezoneOffset() * MENIT
  const out = []
  let t = Math.ceil((dari - geser) / langkah) * langkah + geser
  for (; t <= sampai; t += langkah) out.push(t)
  return out
}

export function Riwayat() {
  const [range, setRange] = useState<Pilihan>('24h')
  const batas = useLive((s) => s.state?.config.batas)
  const history = useQuery({
    queryKey: ['history', range],
    queryFn: () => getJson<History>(`/api/history?range=${range}`),
    refetchInterval: range === '1h' ? 60_000 : 5 * 60_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
  })
  const events = useQuery({
    queryKey: ['events'],
    queryFn: () => getJson<FacadeEvent[]>('/api/events'),
    refetchInterval: 20_000,
  })

  const rows = history.data?.rows ?? []
  const sampai = history.data?.now ?? 0
  const p = pilihan[range]
  const waktu = {
    data: rows,
    domain: [sampai - p.ms, sampai] as [number, number],
    ticks: buatTicks(sampai - p.ms, sampai, p.tick),
    labelWaktu: range === '7d' ? fmt.hari : fmt.jam,
    labelTooltip: fmt.hariJam,
    syncId: 'riwayat',
    tinggi: 170,
  }

  return (
    <>
      <PageHeader title='Riwayat' />
      <Main id='content'>
        <Peringatan />
        <div className='flex flex-wrap items-center justify-between gap-3'>
          <Tabs value={range} onValueChange={(v) => setRange(v as Pilihan)}>
            <TabsList className='h-10' aria-label='Rentang waktu'>
              {(Object.keys(pilihan) as Pilihan[]).map((k) => (
                <TabsTrigger key={k} value={k} className='px-3'>
                  {pilihan[k].nama}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <Button variant='outline' asChild>
            <a href={`/api/history?format=csv&range=${range}`} download>
              <Download /> Unduh CSV
            </a>
          </Button>
        </div>

        {history.isError ? (
          <p className='mt-8 text-sm'>
            Riwayat gagal dimuat: {history.error.message}
          </p>
        ) : (
          <div className='mt-6 grid gap-x-8 gap-y-8 @4xl/content:grid-cols-2'>
            {(['ldr', 'open', 'temp', 'hum'] as const).map((k) => (
              <section key={k}>
                <Judul rows={rows} k={k} />
                <Grafik
                  {...waktu}
                  kunci={k}
                  batas={k === 'ldr' ? batas : undefined}
                />
              </section>
            ))}
          </div>
        )}

        <Tabs defaultValue='kejadian' className='mt-10'>
          <TabsList className='h-10'>
            <TabsTrigger value='kejadian' className='px-3'>
              Catatan kejadian
            </TabsTrigger>
            <TabsTrigger value='tabel' className='px-3'>
              Tabel data
            </TabsTrigger>
          </TabsList>
          <TabsContent value='kejadian' className='mt-2'>
            {events.data?.length ? (
              <ul className='max-h-112 divide-y overflow-y-auto border-y'>
                {events.data.map((e) => (
                  <li key={e.id} className='flex gap-4 py-2.5 text-sm'>
                    <time className='w-28 shrink-0 text-muted-foreground tabular-nums'>
                      {fmt.hariJam(e.ts)}
                    </time>
                    <span
                      className={e.kind === 'offline' ? 'text-destructive' : ''}
                    >
                      {e.text}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className='py-6 text-sm text-muted-foreground'>
                Belum ada kejadian. Perubahan mode, gerakan fasad, dan alat yang
                terputus akan dicatat di sini.
              </p>
            )}
          </TabsContent>
          <TabsContent value='tabel' className='mt-2'>
            <TabelData rows={rows} />
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}

function Judul({ rows, k }: { rows: Sample[]; k: keyof typeof seri }) {
  const s = seri[k]
  const v = rows.map((r) => r[k]).filter((x) => x != null)
  const f = (x: number) => fmt.angka(x, s.desimal)
  return (
    <div className='mb-1 flex flex-wrap items-baseline justify-between gap-x-4'>
      <h2 className='font-semibold'>
        {s.nama}
        {k === 'temp' ? ' (°C)' : k === 'ldr' ? ' (LDR 0–1023)' : ' (%)'}
      </h2>
      {v.length > 0 && (
        <p className='text-sm text-muted-foreground'>
          {f(Math.min(...v))} sampai {f(Math.max(...v))}, rata-rata{' '}
          {f(v.reduce((a, b) => a + b, 0) / v.length)}
        </p>
      )}
    </div>
  )
}

function TabelData({ rows }: { rows: Sample[] }) {
  const isi = rows.filter((r) => r.ldr != null).reverse()
  return (
    <div className='max-h-112 overflow-y-auto border-y'>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Waktu</TableHead>
            {['Cahaya', 'Perkiraan lux', 'Suhu', 'Kelembapan', 'Bukaan'].map(
              (h) => (
                <TableHead key={h} className='text-end'>
                  {h}
                </TableHead>
              )
            )}
          </TableRow>
        </TableHeader>
        <TableBody className='tabular-nums'>
          {isi.map((r) => (
            <TableRow key={r.ts}>
              <TableCell>{fmt.hariJam(r.ts)}</TableCell>
              <TableCell className='text-end'>{fmt.angka(r.ldr)}</TableCell>
              <TableCell className='text-end'>{fmt.angka(r.lux)}</TableCell>
              <TableCell className='text-end'>
                {fmt.angka(r.temp, 1)} °C
              </TableCell>
              <TableCell className='text-end'>{fmt.angka(r.hum, 1)}%</TableCell>
              <TableCell className='text-end'>{fmt.angka(r.open)}%</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {!isi.length && (
        <p className='py-6 text-sm text-muted-foreground'>
          Belum ada data pada rentang ini.
        </p>
      )}
    </div>
  )
}
