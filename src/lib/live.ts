import { create } from 'zustand'

type Command = {
  s1: number
  s2: number
  auto: 0 | 1
  p1: number
  p2: number
}

export type Reading = {
  ts: number
  ldr: number
  lux: number
  light: number
  temp?: number | null
  hum?: number | null
  s1: number
  s2: number
  p1: number
  p2: number
}

export type Config = {
  batas: number
  histeresis: number
  tutup: number
  buka: number
  cermin: boolean
}

/** Isi fasad/live di Firebase, ditulis oleh api/telemetry.js dan api/control.js */
type Live = {
  data?: Reading
  command?: Command
  terang?: boolean
  config?: Config
  device?: {
    ts: number
    uno: boolean
    dht?: boolean
    rssi?: number
    unoAuto?: number
  }
}

export type FacadeState = {
  now: number
  command: Command
  data: Reading | null
  terang: boolean | null
  device: {
    uno: boolean
    esp: boolean
    dht: boolean | null
    rssi: number | null
    unoAuto: number | null
    ts: number | null
  }
  config: Config
}

export type Sample = {
  ts: number
  ldr: number | null
  lux: number | null
  temp: number | null
  hum: number | null
  open: number | null
}

export type Range = '1h' | '6h' | '24h' | '7d'
export type FacadeEvent = {
  id: string
  ts: number
  kind: 'online' | 'offline' | 'mode' | 'fasad'
  text: string
}

export const WINDOW_MS = 5 * 60_000
/** Alat mengirim tiap 1-3 detik; lebih lama dari ini dianggap terputus. */
const ALAT_TIMEOUT_MS = 12_000

const CONFIG_AWAL: Config = {
  batas: 500,
  histeresis: 25,
  tutup: 0,
  buka: 90,
  cermin: true,
}
const COMMAND_AWAL: Command = { s1: 0, s2: 180, auto: 1, p1: 0, p2: 0 }

type Store = {
  /** Browser tersambung ke Firebase */
  online: boolean
  /** Sudah pernah mencoba tersambung, untuk membedakan "memuat" dan "terputus" */
  tried: boolean
  state: FacadeState | null
  /** Data 5 menit terakhir untuk grafik */
  samples: Sample[]
}

export const useLive = create<Store>(() => ({
  online: false,
  tried: false,
  state: null,
  samples: [],
}))

/** Salinan fasad/live, dan selisih jam browser terhadap jam server. */
let live: Live = {}
let selisih = 0

function turunkan(): FacadeState {
  const now = Date.now() + selisih
  const d = live.device
  const esp = !!d && now - d.ts < ALAT_TIMEOUT_MS
  return {
    now,
    command: live.command ?? COMMAND_AWAL,
    data: live.data ?? null,
    terang: live.terang ?? null,
    device: {
      esp,
      uno: esp && d.uno,
      dht: d?.dht ?? null,
      rssi: d?.rssi ?? null,
      unoAuto: d?.unoAuto ?? null,
      ts: d?.ts ?? null,
    },
    config: live.config ?? CONFIG_AWAL,
  }
}

function perbarui() {
  useLive.setState((prev) => {
    const state = turunkan()
    const d = state.data
    const last = prev.samples[prev.samples.length - 1]?.ts ?? 0
    let samples = prev.samples
    if (d && d.ts > last && state.now - d.ts < WINDOW_MS) {
      samples = samples.filter((s) => s.ts > state.now - WINDOW_MS - 60_000)
      // Jeda panjang berarti alat sempat mati: putuskan garis grafik.
      if (last && d.ts - last > 90_000)
        samples.push({
          ts: last + 1000,
          ldr: null,
          lux: null,
          temp: null,
          hum: null,
          open: null,
        })
      samples.push({
        ts: d.ts,
        ldr: d.ldr,
        lux: d.lux,
        temp: d.temp ?? null,
        hum: d.hum ?? null,
        open: Math.round((d.p1 + d.p2) / 2),
      })
    }
    return { state, samples }
  })
}

/** Firebase mengirim perubahan sebagai "path" + data; null berarti dihapus. */
function terapkan(path: string, data: unknown, gabung: boolean) {
  const kunci = path.split('/').filter(Boolean)
  if (gabung) {
    for (const [k, v] of Object.entries((data ?? {}) as object))
      terapkan([...kunci, ...k.split('/')].join('/'), v, false)
    return
  }
  if (!kunci.length) {
    live = (data ?? {}) as Live
    return
  }
  const akar = { ...live } as Record<string, unknown>
  let node = akar
  for (const k of kunci.slice(0, -1)) {
    node[k] = { ...((node[k] as object) ?? {}) }
    node = node[k] as Record<string, unknown>
  }
  const akhir = kunci[kunci.length - 1]
  if (data === null) delete node[akhir]
  else node[akhir] = data
  live = akar as Live
}

async function pesanError(r: Response) {
  const b = await r.json().catch(() => null)
  return new Error(b?.error ?? `Server menjawab ${r.status}`)
}

export async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url)
  if (!r.ok) throw await pesanError(r)
  return r.json()
}

export type History = { now: number; rows: Sample[] }

async function muatAwal() {
  const h = await getJson<History>('/api/history?range=1h')
  selisih = h.now - Date.now()
  useLive.setState((p) => {
    const awal = h.rows.filter((r) => r.ts > h.now - WINDOW_MS - 60_000)
    const last = awal[awal.length - 1]?.ts ?? 0
    return { samples: [...awal, ...p.samples.filter((s) => s.ts > last)] }
  })
  perbarui()
}

/** Membuka sambungan realtime. Mengembalikan fungsi untuk menutupnya. */
export function startLive() {
  let es: EventSource | null = null
  let lastMsg = 0
  let nextTry = 0

  const putus = () => {
    es?.close()
    es = null
    nextTry = Date.now() + 3000
    useLive.setState({ online: false, tried: true })
  }

  const buka = () => {
    if (!__DATABASE_URL__) return putus()
    lastMsg = Date.now()
    es = new EventSource(`${__DATABASE_URL__}/fasad/live.json`)
    const terima = (gabung: boolean) => (e: MessageEvent) => {
      lastMsg = Date.now()
      const m = JSON.parse(e.data) as { path: string; data: unknown }
      terapkan(m.path, m.data, gabung)
      useLive.setState({ online: true, tried: true })
      perbarui()
    }
    es.addEventListener('put', terima(false))
    es.addEventListener('patch', terima(true))
    es.addEventListener('keep-alive', () => (lastMsg = Date.now()))
    es.addEventListener('cancel', putus)
    es.onerror = putus
  }

  buka()
  muatAwal().catch(() => {})
  const timer = setInterval(() => {
    // Firebase mengirim tanda hidup tiap 30 detik.
    if (es && Date.now() - lastMsg > 45_000) putus()
    if (!es && Date.now() >= nextTry) buka()
    if (useLive.getState().state) perbarui()
  }, 1000)

  return () => {
    clearInterval(timer)
    es?.close()
    es = null
  }
}

/** Kata sandi hanya disimpan di tab ini dan hilang saat tab ditutup. */
const KUNCI = 'fasad-kata-sandi'
export const kataSandi = {
  baca() {
    try {
      return sessionStorage.getItem(KUNCI) ?? ''
    } catch {
      return ''
    }
  },
  simpan(v: string) {
    try {
      if (v) sessionStorage.setItem(KUNCI, v)
      else sessionStorage.removeItem(KUNCI)
    } catch {
      // Penyimpanan diblokir browser: kata sandi hanya berlaku sampai halaman dimuat ulang.
    }
  },
}

export class SandiSalah extends Error {}

/** Tanpa `body`, hanya memeriksa kata sandi. */
export async function sendControl(
  password: string,
  body: { auto?: 0 | 1; s1?: number; s2?: number } = {}
) {
  const r = await fetch('/api/control', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, password }),
  })
  if (r.status === 401) throw new SandiSalah('Kata sandi salah')
  if (!r.ok) throw await pesanError(r)
  const { command } = (await r.json()) as { command?: Command }
  if (command) {
    terapkan('command', command, false)
    perbarui()
  }
}

/** Persen bukaan -> sudut servo, mengikuti pengaturan yang sama dengan Uno. */
export function sudut(c: Config, p1: number, p2: number) {
  const f = (p: number) => Math.round(c.tutup + (p / 100) * (c.buka - c.tutup))
  return { s1: f(p1), s2: c.cermin ? 180 - f(p2) : f(p2) }
}

const jam = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
})
const jamDetik = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})
const hariJam = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
})
const hari = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
})
export const fmt = {
  jam: (t: number) => jam.format(t),
  jamDetik: (t: number) => jamDetik.format(t),
  hariJam: (t: number) => hariJam.format(t),
  hari: (t: number) => hari.format(t),
  angka: (v: number | null | undefined, desimal = 0) =>
    v == null
      ? '–'
      : v.toLocaleString('id-ID', {
          minimumFractionDigits: desimal,
          maximumFractionDigits: desimal,
        }),
}
