import { useLive } from '@/lib/live'
import { cn } from '@/lib/utils'

type RGB = [number, number, number]
const campur = (a: RGB, b: RGB, t: number) =>
  `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * t)).join(' ')})`

/** Interpolasi malam -> senja -> siang mengikuti nilai LDR. */
function warna(t: number, malam: RGB, senja: RGB, siang: RGB) {
  return t < 0.5 ? campur(malam, senja, t * 2) : campur(senja, siang, t * 2 - 1)
}

const LANTAI = 5
const KOLOM = 8
const LEBAR = 32
const TINGGI = 54

function Sayap({
  x,
  buka,
  cermin,
  kaca,
  sirip,
}: {
  x: number
  buka: number
  cermin?: boolean
  kaca: string
  sirip: string
}) {
  // Sirip dilihat dari depan: makin terbuka makin tipis.
  const skala = 1 - 0.86 * Math.sin(((buka / 100) * Math.PI) / 2)
  return (
    <g>
      <rect
        x={x}
        y={16}
        width={KOLOM * LEBAR}
        height={LANTAI * (TINGGI + 8)}
        fill={kaca}
      />
      {Array.from({ length: LANTAI * KOLOM }, (_, i) => {
        const kx = x + (i % KOLOM) * LEBAR
        const ky = 16 + Math.floor(i / KOLOM) * (TINGGI + 8)
        return (
          <rect
            key={i}
            className='sirip'
            x={kx + 0.75}
            y={ky}
            width={LEBAR - 1.5}
            height={TINGGI}
            fill={sirip}
            style={{
              transformBox: 'fill-box',
              transformOrigin: cermin ? '100% 50%' : '0% 50%',
              transform: `scaleX(${skala.toFixed(3)})`,
            }}
          />
        )
      })}
    </g>
  )
}

export function Bangunan() {
  const data = useLive((s) => s.state?.data)
  const cfg = useLive((s) => s.state?.config)
  const aktif = useLive((s) => s.online && !!s.state?.device.uno)
  const ldr = data?.ldr ?? 0
  const t = ldr / 1023
  const batas = cfg?.batas ?? 500
  const p1 = data?.p1 ?? 0
  const p2 = data?.p2 ?? 0

  const langit = warna(t, [22, 34, 56], [92, 128, 156], [198, 226, 240])
  const dinding = warna(t, [58, 72, 92], [150, 164, 174], [232, 236, 238])
  const sirip = warna(t, [84, 99, 120], [176, 188, 196], [246, 248, 249])
  const kaca = warna(t, [214, 160, 74], [70, 112, 132], [28, 92, 118])
  const tanah = warna(t, [16, 24, 38], [38, 54, 66], [48, 66, 77])
  const tinta = t > 0.62 ? '#12262f' : '#ffffff'

  const ringkas = data
    ? `Cahaya ${ldr} dari 1023, batas ${batas}. Panel 1 terbuka ${p1} persen, panel 2 terbuka ${p2} persen.`
    : 'Menunggu data dari Arduino Uno.'

  return (
    <div
      role='img'
      aria-label={ringkas}
      className='langit relative flex h-90 flex-col overflow-hidden rounded-lg sm:h-107'
      style={{ backgroundColor: langit, color: tinta }}
    >
      <div className='relative flex min-h-0 flex-1'>
        {/* Skala LDR: matahari berdiri di nilai sensor, garis putus = batas buka/tutup */}
        <div className='relative my-9 w-28 shrink-0 text-xs font-medium sm:my-11 sm:w-52 sm:text-sm'>
          <span className='absolute bottom-full left-3 mb-1 sm:left-5'>
            1023
          </span>
          <span className='absolute top-full left-3 mt-1 sm:left-5'>0</span>
          <span className='absolute inset-y-0 left-3 w-px bg-current opacity-50 sm:left-5' />
          <span
            className='absolute left-3 w-[200vw] border-t-2 border-dashed border-current opacity-60 sm:left-5'
            style={{ bottom: `${(batas / 1023) * 100}%` }}
          />
          <span
            className='absolute left-5 pb-0.5 sm:left-8'
            style={{ bottom: `${(batas / 1023) * 100}%` }}
          >
            <span className='max-sm:hidden'>Batas </span>
            {batas}
          </span>
          {data && (
            <div
              className='absolute left-13 flex translate-y-1/2 items-center gap-2 sm:left-24'
              style={{ bottom: `${t * 100}%` }}
            >
              <span
                className='flex size-12 shrink-0 items-center justify-center rounded-full text-base font-semibold text-[#12262f] sm:size-14'
                style={{
                  backgroundColor: warna(
                    t,
                    [205, 214, 228],
                    [255, 214, 130],
                    [255, 190, 40]
                  ),
                }}
              >
                <span className='sm:hidden'>{ldr}</span>
              </span>
              <span className='text-2xl font-semibold max-sm:hidden'>
                {ldr}
              </span>
            </div>
          )}
        </div>
        <svg
          viewBox='0 0 560 326'
          preserveAspectRatio='xMidYMax meet'
          className={cn(
            'relative min-w-0 flex-1 pe-3 pt-6 sm:pe-8',
            !aktif && 'opacity-60'
          )}
          aria-hidden
        >
          <rect x={0} y={6} width={560} height={320} fill={dinding} />
          <Sayap x={8} buka={p1} kaca={kaca} sirip={sirip} />
          <Sayap x={296} buka={p2} cermin kaca={kaca} sirip={sirip} />
        </svg>
      </div>
      <div
        className='relative flex h-12 shrink-0 items-center text-sm text-white'
        style={{ backgroundColor: tanah }}
      >
        <span className='w-28 shrink-0 ps-3 sm:w-52 sm:ps-5'>Sensor LDR</span>
        <span className='flex-1 text-center'>
          Panel 1 <b className='font-semibold'>{data ? `${p1}%` : '–'}</b>
        </span>
        <span className='flex-1 pe-3 text-center sm:pe-8'>
          Panel 2 <b className='font-semibold'>{data ? `${p2}%` : '–'}</b>
        </span>
      </div>
    </div>
  )
}
