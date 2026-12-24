import { useState } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { toast } from 'sonner'
import { kataSandi, SandiSalah, sendControl, sudut, useLive } from '@/lib/live'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'

export function Kontrol() {
  const state = useLive((s) => s.state)
  const online = useLive((s) => s.online)
  const [draft, setDraft] = useState<[number, number] | null>(null)
  const [terpisah, setTerpisah] = useState(false)
  const [sandi, setSandi] = useState(kataSandi.baca)
  const [sibuk, setSibuk] = useState(false)

  const kunci = () => {
    kataSandi.simpan('')
    setSandi('')
  }
  const perintah = async (body: Parameters<typeof sendControl>[1]) => {
    setSibuk(true)
    try {
      await sendControl(sandi, body)
    } catch (e) {
      if (e instanceof SandiSalah) kunci()
      toast.error('Perintah tidak terkirim', {
        description:
          e instanceof TypeError
            ? 'Periksa koneksi internet.'
            : (e as Error).message,
      })
    } finally {
      setSibuk(false)
    }
  }

  if (!state)
    return (
      <p className='text-sm text-muted-foreground'>
        Kontrol muncul setelah tersambung ke Firebase.
      </p>
    )

  const { command, config, data, device, terang } = state
  const auto = command.auto === 1
  const [p1, p2] = draft ?? [command.p1, command.p2]
  const beda = terpisah || p1 !== p2
  // Perintah dikirim saat slider dilepas, bukan selama digeser, supaya hemat kuota.
  const lepas = (v: [number, number]) => {
    setDraft(v)
    void perintah(sudut(config, v[0], v[1])).finally(() => setDraft(null))
  }
  const terkunci = !sandi
  const nonaktif = !online || sibuk

  const atas = config.batas + config.histeresis
  const bawah = config.batas - config.histeresis
  const bergerak =
    data &&
    (Math.abs(data.s1 - command.s1) > 1 || Math.abs(data.s2 - command.s2) > 1)
  const alatSiap = device.esp && device.uno

  return (
    <div className='flex h-full flex-col gap-5'>
      <Tabs
        value={auto ? 'auto' : 'manual'}
        onValueChange={(v) => void perintah({ auto: v === 'auto' ? 1 : 0 })}
      >
        <TabsList className='h-11 w-full' aria-label='Mode fasad'>
          <TabsTrigger value='auto' disabled={terkunci || nonaktif}>
            Otomatis
          </TabsTrigger>
          <TabsTrigger value='manual' disabled={terkunci || nonaktif}>
            Manual
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {auto ? (
        <>
          <div>
            <p className='text-2xl leading-tight font-semibold text-balance'>
              {terang == null
                ? 'Menunggu pembacaan cahaya'
                : terang
                  ? `Terang, fasad ${data && data.p1 >= 98 ? 'terbuka' : 'membuka'}`
                  : `Gelap, fasad ${data && data.p1 <= 2 ? 'tertutup' : 'menutup'}`}
            </p>
            <p className='mt-2 text-sm text-muted-foreground'>
              Arduino Uno mengatur servo langsung dari sensor LDR.
            </p>
          </div>
          <dl className='mt-auto divide-y border-y text-sm'>
            {[
              [`Di atas ${atas}`, 'Membuka'],
              [`${bawah} sampai ${atas}`, 'Posisi tetap'],
              [`Di bawah ${bawah}`, 'Menutup'],
            ].map(([a, b]) => (
              <div key={a} className='flex justify-between gap-4 py-2.5'>
                <dt className='text-muted-foreground'>
                  Cahaya {a.toLowerCase()}
                </dt>
                <dd className='font-medium'>{b}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : (
        <>
          {beda ? (
            <div className='grid gap-3'>
              <Panel
                nama='Panel 1'
                nilai={p1}
                sudut={sudut(config, p1, p2).s1}
                disabled={terkunci || nonaktif}
                onChange={(v) => setDraft([v, p2])}
                onCommit={(v) => lepas([v, p2])}
              />
              <Panel
                nama='Panel 2'
                nilai={p2}
                sudut={sudut(config, p1, p2).s2}
                disabled={terkunci || nonaktif}
                onChange={(v) => setDraft([p1, v])}
                onCommit={(v) => lepas([p1, v])}
              />
            </div>
          ) : (
            <Panel
              nama='Bukaan fasad'
              nilai={p1}
              besar
              disabled={terkunci || nonaktif}
              onChange={(v) => setDraft([v, v])}
              onCommit={(v) => lepas([v, v])}
            />
          )}
          <div className='grid grid-cols-3 gap-2'>
            {(
              [
                ['Tutup', 0],
                ['Setengah', 50],
                ['Buka', 100],
              ] as const
            ).map(([nama, v]) => (
              <Button
                key={nama}
                variant='outline'
                disabled={terkunci || nonaktif}
                onClick={() => lepas([v, v])}
              >
                {nama}
              </Button>
            ))}
          </div>
          <label className='flex items-center justify-between gap-4 text-sm'>
            Atur tiap panel sendiri
            <Switch
              checked={beda}
              disabled={terkunci || nonaktif}
              onCheckedChange={(on) => {
                setTerpisah(on)
                if (!on && p1 !== p2) lepas([p1, p1])
              }}
            />
          </label>
          <p
            aria-live='polite'
            className='mt-auto border-t pt-3 text-sm text-muted-foreground'
          >
            {!alatSiap
              ? 'Perintah disimpan dan dijalankan begitu alat tersambung.'
              : bergerak
                ? 'Servo sedang bergerak ke posisi ini.'
                : 'Servo sudah di posisi ini.'}
          </p>
        </>
      )}
      {terkunci ? (
        <BukaKunci
          onBuka={(v) => {
            kataSandi.simpan(v)
            setSandi(v)
          }}
        />
      ) : (
        <Button
          variant='ghost'
          size='sm'
          className='self-start'
          onClick={kunci}
        >
          <LockOpen /> Kunci kontrol
        </Button>
      )}
    </div>
  )
}

function Panel(props: {
  nama: string
  nilai: number
  sudut?: number
  besar?: boolean
  disabled: boolean
  onChange: (v: number) => void
  onCommit: (v: number) => void
}) {
  return (
    <div>
      <div className='flex items-baseline justify-between'>
        <span className='text-sm text-muted-foreground'>
          {props.nama}
          {props.sudut != null && `, servo ${props.sudut}°`}
        </span>
        <span
          className={
            props.besar ? 'text-3xl font-semibold' : 'text-lg font-semibold'
          }
        >
          {props.nilai}%
        </span>
      </div>
      <Slider
        label={props.nama}
        min={0}
        max={100}
        step={10}
        value={[props.nilai]}
        disabled={props.disabled}
        onValueChange={([v]) => props.onChange(v)}
        onValueCommit={([v]) => props.onCommit(v)}
      />
    </div>
  )
}

function BukaKunci({ onBuka }: { onBuka: (sandi: string) => void }) {
  const [isi, setIsi] = useState('')
  const [pesan, setPesan] = useState('')
  const [sibuk, setSibuk] = useState(false)
  return (
    <form
      className='border-t pt-4'
      onSubmit={async (e) => {
        e.preventDefault()
        setSibuk(true)
        setPesan('')
        try {
          await sendControl(isi)
          onBuka(isi)
        } catch (err) {
          setPesan(
            err instanceof TypeError
              ? 'Tidak ada koneksi internet.'
              : (err as Error).message
          )
          setSibuk(false)
        }
      }}
    >
      <label htmlFor='sandi' className='text-sm font-medium'>
        Kata sandi untuk mengontrol fasad
      </label>
      <div className='mt-2 flex gap-2'>
        <Input
          id='sandi'
          type='password'
          autoComplete='current-password'
          value={isi}
          aria-invalid={!!pesan}
          aria-describedby='sandi-pesan'
          onChange={(e) => setIsi(e.target.value)}
        />
        <Button type='submit' disabled={!isi || sibuk}>
          <Lock /> Buka
        </Button>
      </div>
      <p
        id='sandi-pesan'
        role='alert'
        className='mt-2 text-sm text-destructive'
      >
        {pesan}
      </p>
    </form>
  )
}
