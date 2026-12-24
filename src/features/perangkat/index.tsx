import { fmt, useLive } from '@/lib/live'
import { cn } from '@/lib/utils'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Main } from '@/components/layout/main'
import { PageHeader } from '@/components/page-header'
import { Peringatan } from '@/components/peringatan'
import { StatusDot } from '@/components/status-dot'

const kabel = [
  ['LDR (dengan resistor pembagi tegangan)', 'A0', 'Arduino Uno'],
  ['DHT22, pin data', 'D2', 'Arduino Uno'],
  ['Servo 1, kabel sinyal', 'D9', 'Arduino Uno'],
  ['Servo 2, kabel sinyal', 'D10', 'Arduino Uno'],
  ['ESP32 GPIO17 (TX2), lewat LLC', 'D0 (RX)', 'Arduino Uno'],
  ['ESP32 GPIO16 (RX2), lewat LLC', 'D1 (TX)', 'Arduino Uno'],
  ['ESP32 GND', 'GND', 'Arduino Uno'],
]

function sinyal(rssi: number) {
  if (rssi >= -60) return 'kuat'
  if (rssi >= -75) return 'cukup'
  return 'lemah'
}

export function Perangkat() {
  const online = useLive((s) => s.online)
  const state = useLive((s) => s.state)
  const d = state?.device
  const esp = online && !!d?.esp
  const uno = online && !!d?.uno

  const rantai = [
    {
      nama: 'Sensor DHT22',
      ok: uno && !!d?.dht,
      ket: !uno
        ? 'Status sensor tidak diketahui selama Uno terputus'
        : d?.dht
          ? 'Suhu dan kelembapan terbaca tiap 2 detik'
          : 'Pembacaan gagal',
    },
    {
      nama: 'Arduino Uno',
      ok: uno,
      ket: uno
        ? `Mengirim data sensor, mode ${
            d?.unoAuto == null
              ? 'tidak dilaporkan'
              : d.unoAuto
                ? 'otomatis'
                : 'manual'
          }`
        : 'Tidak ada data sensor yang masuk',
    },
    {
      nama: 'ESP32',
      ok: esp,
      ket: esp
        ? d?.rssi == null
          ? 'Mengirim data ke Vercel'
          : `Mengirim data ke Vercel, sinyal Wi-Fi ${sinyal(d.rssi)} (${d.rssi} dBm)`
        : d?.ts
          ? `Terakhir mengirim ${fmt.hariJam(d.ts)}`
          : 'Belum pernah mengirim data',
    },
    {
      nama: 'Firebase',
      ok: online,
      ket: online ? 'Mengirim data realtime ke halaman ini' : 'Tidak terbaca',
    },
  ]

  return (
    <>
      <PageHeader title='Perangkat' />
      <Main id='content'>
        <Peringatan />
        <section className='max-w-3xl'>
          <h2 className='text-lg font-semibold'>Jalur data</h2>
          <p className='mt-1 text-sm text-muted-foreground'>
            Data berjalan dari atas ke bawah. Perintah servo berjalan
            sebaliknya.
          </p>
          <ol className='mt-5'>
            {rantai.map((r, i) => (
              <li key={r.nama} className='relative flex gap-4 pb-6 last:pb-0'>
                {i < rantai.length - 1 && (
                  <span
                    aria-hidden
                    className={cn(
                      'absolute top-5 bottom-0 left-1 border-s-2',
                      !(r.ok && rantai[i + 1].ok) && 'border-dashed'
                    )}
                  />
                )}
                <StatusDot ok={r.ok} className='relative h-6 bg-background'>
                  {null}
                </StatusDot>
                <div className='flex flex-1 flex-wrap justify-between gap-x-6'>
                  <div>
                    <p className='font-medium'>{r.nama}</p>
                    <p className='text-sm text-muted-foreground'>{r.ket}</p>
                  </div>
                  <p
                    className={cn(
                      'text-sm font-medium',
                      !r.ok && 'text-destructive'
                    )}
                  >
                    {r.ok ? 'Aktif' : 'Terputus'}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className='mt-10 max-w-3xl'>
          <h2 className='text-lg font-semibold'>Sambungan kabel</h2>
          <div className='mt-3 border-y'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dari</TableHead>
                  <TableHead>Ke pin</TableHead>
                  <TableHead>Papan</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {kabel.map((k) => (
                  <TableRow key={k[0]}>
                    <TableCell className='whitespace-normal'>{k[0]}</TableCell>
                    <TableCell className='font-medium'>{k[1]}</TableCell>
                    <TableCell>{k[2]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className='mt-4 list-disc space-y-1.5 ps-5 text-sm'>
            <li>Lepas kabel D0 dan D1 saat upload ke Uno, lalu pasang lagi.</li>
            <li>
              TX Uno bertegangan 5 V sedangkan ESP32 hanya tahan 3,3 V, jadi
              jangan sambungkan langsung tanpa LLC (logic level converter).
            </li>
            <li>
              Jika Uno sering reset saat servo bergerak, beri servo catu daya 5
              V terpisah dan satukan semua GND.
            </li>
          </ul>
        </section>
      </Main>
    </>
  )
}
