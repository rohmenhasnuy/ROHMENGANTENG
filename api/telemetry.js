import {
  angka,
  CONFIG,
  denganFirebase,
  fasadRef,
  kejadian,
  kunciMenit,
  perintahAwal,
  persenBuka,
  reply,
  samaRahasia,
  SIMPAN_MS,
} from './_fasad.js'

const PUTUS_MS = 15_000 // jeda kiriman yang dianggap alat sempat terputus
const TAHAN_DHT_MS = 10_000 // nilai DHT22 terakhir masih dipakai saat sesekali gagal baca

/** Alat lebih sering mengirim sesaat setelah web memberi perintah, supaya servo cepat merespons. */
const jedaBerikut = (command, now) => (now - command.ts < 120_000 ? 1000 : 3000)

function bacaSensor(body) {
  const r = {
    ldr: angka(body.ldr_raw, 0, 1023),
    lux: angka(body.lux, 0, 200000),
    light: angka(body.light_pct, 0, 100),
    s1: angka(body.s1, 0, 180),
    s2: angka(body.s2, 0, 180),
  }
  return Object.values(r).includes(null) ? null : r
}

/** Dipanggil ESP32. Menyimpan data sensor lalu membalas dengan perintah servo terbaru. */
export default {
  async fetch(request) {
    if (request.method !== 'POST') return reply({ error: 'Gunakan POST' }, 405)
    const token = process.env.FASAD_DEVICE_TOKEN
    if (!token) return reply({ error: 'FASAD_DEVICE_TOKEN belum diatur di Vercel' }, 503)
    if (!samaRahasia(request.headers.get('authorization') ?? '', `Bearer ${token}`))
      return reply({ error: 'Token alat salah' }, 401)

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return reply({ error: 'JSON tidak valid' }, 400)
    // ESP32 mengirim "uno":0 saat Arduino Uno diam, supaya web tahu bagian mana yang putus.
    const unoAktif = body.uno !== 0
    const sensor = unoAktif ? bacaSensor(body) : null
    if (unoAktif && !sensor) return reply({ error: 'Data sensor tidak lengkap' }, 400)

    return denganFirebase(async () => {
      const ref = fasadRef()
      const live = (await ref.child('live').get()).val() ?? {}
      const now = Date.now()
      const command = live.command ?? perintahAwal()
      const lama = live.device
      const update = { 'live/config': CONFIG }
      const catat = (kind, text) => Object.assign(update, kejadian(now, kind, text))

      if (!lama) catat('online', 'Alat pertama kali terhubung')
      else if (now - lama.ts > PUTUS_MS) catat('online', 'Alat terhubung kembali')

      const device = { ts: now, uno: unoAktif, rssi: angka(body.rssi, -127, 0) }
      if (lama && lama.uno !== unoAktif)
        catat(
          unoAktif ? 'online' : 'offline',
          unoAktif ? 'Arduino Uno mengirim data' : 'Arduino Uno berhenti mengirim data'
        )

      if (sensor) {
        // Saat ok=0 Uno tetap mengirim angka lama/bawaan, jadi angka itu bukan hasil ukur.
        const temp = angka(body.temp, -40, 125)
        const hum = angka(body.hum, 0, 100)
        const terbaca = body.ok !== 0 && temp !== null && hum !== null
        device.dhtTs = terbaca ? now : (lama?.dhtTs ?? 0)
        device.dht = now - device.dhtTs <= TAHAN_DHT_MS
        device.unoAuto = angka(body.auto, 0, 1)
        if (typeof lama?.dht === 'boolean' && lama.dht !== device.dht)
          catat(
            device.dht ? 'online' : 'offline',
            device.dht ? 'DHT22 terbaca kembali' : 'DHT22 tidak terbaca'
          )

        let terang = live.terang ?? sensor.ldr > CONFIG.batas
        if (sensor.ldr > CONFIG.batas + CONFIG.histeresis) terang = true
        else if (sensor.ldr < CONFIG.batas - CONFIG.histeresis) terang = false

        const { p1, p2 } = persenBuka(sensor.s1, sensor.s2)
        const data = {
          ts: now,
          ...sensor,
          temp: terbaca ? temp : device.dht ? (live.data?.temp ?? null) : null,
          hum: terbaca ? hum : device.dht ? (live.data?.hum ?? null) : null,
          p1,
          p2,
        }
        const posisi =
          Math.min(p1, p2) >= 98 ? 'terbuka' : Math.max(p1, p2) <= 2 ? 'tertutup' : 'sebagian'
        const diam = live.data?.s1 === data.s1 && live.data?.s2 === data.s2
        if (diam && posisi !== live.posisi) {
          if (live.posisi)
            catat(
              'fasad',
              `${
                {
                  terbuka: 'Fasad terbuka penuh',
                  tertutup: 'Fasad tertutup',
                  sebagian: `Fasad terbuka sebagian (${Math.round((p1 + p2) / 2)}%)`,
                }[posisi]
              }, cahaya ${data.ldr}`
            )
          update['live/posisi'] = posisi
        }
        update['live/terang'] = terang
        update['live/data'] = data
        update[`samples/${kunciMenit(now)}`] = {
          ts: now,
          ldr: data.ldr,
          lux: data.lux,
          temp: data.temp,
          hum: data.hum,
          s1: data.s1,
          s2: data.s2,
          auto: device.unoAuto ?? command.auto,
        }
      } else if (typeof lama?.dht === 'boolean') {
        device.dht = lama.dht
        device.dhtTs = lama.dhtTs ?? 0
      }
      update['live/device'] = device
      await ref.update(update)

      // Sekali tiap jam, buang riwayat yang lebih lama dari 7 hari.
      if (lama && Math.floor(lama.ts / 3_600_000) !== Math.floor(now / 3_600_000))
        await bersihkan(ref, now - SIMPAN_MS)

      return reply({
        s1: command.s1,
        s2: command.s2,
        auto: command.auto,
        tunggu: jedaBerikut(command, now),
      })
    })
  },
}

async function bersihkan(ref, batas) {
  const hapus = {}
  for (const [node, kunci] of [
    ['samples', kunciMenit(batas)],
    ['events', String(batas)],
  ]) {
    const lama = await ref.child(node).orderByKey().endAt(kunci).limitToFirst(500).get()
    for (const k of Object.keys(lama.val() ?? {})) hapus[`${node}/${k}`] = null
  }
  if (Object.keys(hapus).length) await ref.update(hapus)
}
