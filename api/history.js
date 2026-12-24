import { denganFirebase, fasadRef, kunciMenit, MENIT, persenBuka, reply } from './_fasad.js'

const RENTANG = { '1h': 60, '6h': 360, '24h': 1440, '7d': 10080 } // menit
const TITIK = 300 // jumlah titik maksimal di grafik

const rata = (rows, k, desimal = 0) => {
  const v = rows.map((r) => r[k]).filter((x) => typeof x === 'number')
  return v.length ? Number((v.reduce((a, b) => a + b, 0) / v.length).toFixed(desimal)) : null
}

function ringkas(rows, menit) {
  const lebar = Math.max(1, Math.ceil(menit / TITIK)) * MENIT
  const grup = new Map()
  for (const r of rows) {
    const k = Math.floor(r.ts / lebar)
    if (!grup.has(k)) grup.set(k, [])
    grup.get(k).push(r)
  }
  const out = []
  for (const isi of grup.values()) {
    const ts = isi[0].ts
    const sebelum = out.at(-1)?.ts
    // Alat mati: sisipkan titik kosong supaya garis grafik terputus.
    if (sebelum && ts - sebelum > lebar * 3)
      out.push({ ts: sebelum + lebar, ldr: null, lux: null, temp: null, hum: null, open: null })
    const { p1, p2 } = persenBuka(rata(isi, 's1', 1), rata(isi, 's2', 1))
    out.push({
      ts,
      ldr: rata(isi, 'ldr'),
      lux: rata(isi, 'lux'),
      temp: rata(isi, 'temp', 1),
      hum: rata(isi, 'hum', 1),
      open: Math.round((p1 + p2) / 2),
    })
  }
  return out
}

const waktu = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'short',
  timeStyle: 'medium',
})

function csv(rows) {
  const isi = rows.map((r) =>
    [
      waktu.format(r.ts),
      r.ldr,
      r.lux,
      r.temp ?? '',
      r.hum ?? '',
      r.s1,
      r.s2,
      r.auto ? 'otomatis' : 'manual',
    ].join(',')
  )
  return [
    'waktu_wib,ldr_0_1023,perkiraan_lux,suhu_c,kelembapan_persen,servo1_derajat,servo2_derajat,mode',
    ...isi,
  ].join('\r\n')
}

/** GET /api/history?range=1h|6h|24h|7d  tambahkan &format=csv untuk mengunduh */
export default {
  async fetch(request) {
    if (request.method !== 'GET') return reply({ error: 'Gunakan GET' }, 405)
    const q = new URL(request.url, 'http://localhost').searchParams
    const menit = RENTANG[q.get('range') ?? '1h']
    if (!menit) return reply({ error: 'range tidak valid' }, 400)

    return denganFirebase(async () => {
      const now = Date.now()
      const snap = await fasadRef()
        .child('samples')
        .orderByKey()
        .startAt(kunciMenit(now - menit * MENIT))
        .get()
      const rows = Object.values(snap.val() ?? {}).sort((a, b) => a.ts - b.ts)
      if (q.get('format') === 'csv')
        return new Response('\ufeff' + csv(rows), {
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="riwayat-fasad-${q.get('range')}.csv"`,
            'Cache-Control': 'no-store',
          },
        })
      return reply({ now, rows: ringkas(rows, menit) })
    })
  },
}
