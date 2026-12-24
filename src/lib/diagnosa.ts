import { type FacadeState } from './live'

/** Mencari mata rantai pertama yang putus: Firebase -> ESP32 -> Uno -> DHT22. */
export function diagnosa(
  online: boolean,
  tried: boolean,
  s: FacadeState | null
) {
  if (!__DATABASE_URL__)
    return {
      judul: 'Firebase belum diatur',
      saran:
        'Isi FIREBASE_DATABASE_URL di Vercel (Settings, Environment Variables), lalu Redeploy.',
    }
  if (!online)
    return tried
      ? {
          judul: 'Data realtime tidak bisa dibaca',
          saran:
            'Periksa internet Anda. Jika baru pertama dipasang, pastikan Rules di Firebase sudah diisi dan di-Publish.',
        }
      : null
  if (!s) return null
  if (!s.device.esp)
    return {
      judul: s.device.ts
        ? 'ESP32 terputus'
        : 'ESP32 belum pernah mengirim data',
      saran:
        'Pastikan ESP32 menyala dan hotspot aktif di 2,4 GHz. Lihat Serial Monitor (115200): 401 berarti DEVICE_TOKEN tidak sama dengan yang di Vercel.',
    }
  if (!s.device.uno)
    return {
      judul: 'ESP32 tersambung, tetapi data dari Arduino Uno tidak masuk',
      saran:
        'Pasang kembali kabel D0 dan D1 setelah upload, periksa RX/TX tidak tertukar, dan pastikan GND Uno dan ESP32 terhubung.',
    }
  if (s.device.dht === false)
    return {
      judul: 'DHT22 tidak terbaca',
      saran:
        'Periksa kabel data di pin D2, VCC, dan GND. Cahaya dan servo tetap bekerja.',
    }
  return null
}
