import {
  angka,
  denganFirebase,
  fasadRef,
  kejadian,
  perintah,
  perintahAwal,
  reply,
  samaRahasia,
} from './_fasad.js'

/** Dipanggil web untuk mengubah mode atau sudut servo. Wajib memakai FASAD_PASSWORD. */
export default {
  async fetch(request) {
    if (request.method !== 'POST') return reply({ error: 'Gunakan POST' }, 405)
    const password = process.env.FASAD_PASSWORD
    if (!password) return reply({ error: 'FASAD_PASSWORD belum diatur di Vercel' }, 503)
    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return reply({ error: 'JSON tidak valid' }, 400)
    if (!samaRahasia(body.password ?? '', password)) return reply({ error: 'Kata sandi salah' }, 401)

    const { auto } = body
    if (auto !== undefined && auto !== 0 && auto !== 1)
      return reply({ error: 'auto harus 0 atau 1' }, 400)
    const sudut = {}
    for (const k of ['s1', 's2']) {
      if (body[k] === undefined) continue
      const v = angka(body[k], 0, 180)
      if (v === null) return reply({ error: `${k} harus angka 0-180` }, 400)
      sudut[k] = Math.round(v)
    }
    // Tanpa isi: hanya memeriksa kata sandi.
    if (auto === undefined && !Object.keys(sudut).length) return reply({ ok: true })

    return denganFirebase(async () => {
      const ref = fasadRef()
      const live = (await ref.child('live').get()).val() ?? {}
      const lama = live.command ?? perintahAwal()
      const now = Date.now()
      const mode = auto ?? lama.auto
      // Pindah ke manual: tetap di posisi yang sedang dituju Otomatis supaya fasad tidak melompat.
      const dasar =
        mode === 0 && lama.auto === 1 && typeof live.terang === 'boolean'
          ? perintahAwal(live.terang)
          : lama
      const command = perintah(sudut.s1 ?? dasar.s1, sudut.s2 ?? dasar.s2, mode, now)
      await ref.update({
        'live/command': command,
        ...(mode !== lama.auto &&
          kejadian(now, 'mode', `Mode diubah ke ${mode ? 'Otomatis' : 'Manual'}`)),
      })
      return reply({ command })
    })
  },
}
