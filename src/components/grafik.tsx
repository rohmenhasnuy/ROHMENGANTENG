import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmt, type Sample } from '@/lib/live'

type Kunci = 'ldr' | 'temp' | 'hum' | 'open'

export const seri: Record<
  Kunci,
  { nama: string; satuan: string; warna: string; desimal: number }
> = {
  ldr: { nama: 'Cahaya', satuan: '', warna: 'var(--cahaya)', desimal: 0 },
  temp: { nama: 'Suhu', satuan: ' °C', warna: 'var(--suhu)', desimal: 1 },
  hum: { nama: 'Kelembapan', satuan: '%', warna: 'var(--lembap)', desimal: 1 },
  open: { nama: 'Bukaan', satuan: '%', warna: 'var(--bukaan)', desimal: 0 },
}

/** Garis sumbu Y untuk suhu/kelembapan: jarak rata dan angka bulat. */
function skalaY(data: Sample[], k: Kunci, min: number): number[] {
  const v = data.map((d) => d[k]).filter((x) => x != null)
  if (!v.length) return [0, min]
  const lo = Math.min(...v)
  const hi = Math.max(...v)
  const pad = Math.max(0, (min - (hi - lo)) / 2)
  const langkah =
    [1, 2, 5, 10, 20].find((s) => (hi - lo + 2 * pad) / s <= 4) ?? 25
  const out = []
  let y = Math.floor((lo - pad) / langkah) * langkah
  for (; y < hi + pad; y += langkah) out.push(y)
  return [...out, y]
}

type Props = {
  data: Sample[]
  kunci: Kunci
  domain: [number, number]
  ticks: number[]
  labelWaktu: (t: number) => string
  labelTooltip: (t: number) => string
  batas?: number
  tinggi?: number
  syncId?: string
}

export function Grafik({
  data,
  kunci,
  domain,
  ticks,
  labelWaktu,
  labelTooltip,
  batas,
  tinggi = 200,
  syncId,
}: Props) {
  const s = seri[kunci]
  const yTicks =
    kunci === 'ldr'
      ? [0, 250, 500, 750, 1023]
      : kunci === 'open'
        ? [0, 50, 100]
        : skalaY(data, kunci, kunci === 'temp' ? 4 : 10)

  if (!data.some((d) => d[kunci] != null))
    return (
      <div
        style={{ height: tinggi }}
        className='flex items-center justify-center text-sm text-muted-foreground'
      >
        Belum ada data {s.nama.toLowerCase()} pada rentang ini.
      </div>
    )

  return (
    <div style={{ height: tinggi }} role='img' aria-label={`Grafik ${s.nama}`}>
      <ResponsiveContainer width='100%' height='100%'>
        <AreaChart
          data={data}
          syncId={syncId}
          syncMethod='value'
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={false} stroke='var(--border)' />
          <XAxis
            dataKey='ts'
            type='number'
            scale='time'
            domain={domain}
            ticks={ticks}
            allowDataOverflow
            tickFormatter={labelWaktu}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            minTickGap={28}
          />
          <YAxis
            width={40}
            domain={[yTicks[0], yTicks[yTicks.length - 1]]}
            ticks={yTicks}
            allowDecimals={false}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }}
            content={({ active, payload, label }) => {
              const v = payload?.[0]?.value
              if (!active || v == null) return null
              return (
                <div className='rounded-md border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-sm'>
                  <p className='font-semibold'>
                    {s.nama} {fmt.angka(Number(v), s.desimal)}
                    {s.satuan}
                  </p>
                  <p className='text-muted-foreground'>
                    {labelTooltip(Number(label))}
                  </p>
                  {batas != null && (
                    <p className='text-muted-foreground'>Batas {batas}</p>
                  )}
                </div>
              )
            }}
          />
          {batas != null && (
            <ReferenceLine
              y={batas}
              stroke='var(--muted-foreground)'
              strokeWidth={1.5}
              strokeDasharray='6 4'
              label={{
                value: `Batas ${batas}`,
                position: 'insideBottomLeft',
                fill: 'var(--muted-foreground)',
                fontSize: 12,
              }}
            />
          )}
          <Area
            dataKey={kunci}
            type={kunci === 'open' ? 'stepAfter' : 'linear'}
            stroke={s.warna}
            strokeWidth={2}
            strokeLinejoin='round'
            fill={s.warna}
            fillOpacity={0.1}
            baseValue='dataMin'
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
