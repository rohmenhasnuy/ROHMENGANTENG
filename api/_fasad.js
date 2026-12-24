import { createHash, timingSafeEqual } from 'node:crypto'
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getDatabase } from 'firebase-admin/database'

/* Awalan "_" membuat Vercel tidak menjadikan berkas ini sebagai endpoint. */

// ---------- PENGATURAN (samakan dengan kode Arduino Uno) ----------
export const CONFIG = {
  batas: 500, // batasCahaya
  histeresis: 25, // histeresis
  tutup: 0, // sudutTutup
  buka: 90, // sudutBuka
  cermin: true, // MIRROR_SERVO2_AUTO
}

export const MENIT = 60_000
export const SIMPAN_MS = 7 * 24 * 60 * MENIT // riwayat disimpan 7 hari

/**
 * Isi database:
 *   fasad/live      keadaan terakhir, dibaca web secara realtime (publik)
 *   fasad/samples   satu data per menit untuk riwayat
 *   fasad/events    catatan kejadian
 */
export function fasadRef() {
  const app =
    getApps()[0] ??
    initializeApp({
      credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON)),
      databaseURL: process.env.FIREBASE_DATABASE_URL,
    })
  return getDatabase(app).ref('fasad')
}

export const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

/** Menjalankan akses Firebase dan mengubah kegagalan menjadi pesan yang jelas. */
export async function denganFirebase(fn) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON || !process.env.FIREBASE_DATABASE_URL)
    return reply({ error: 'Firebase belum diatur di Environment Variables Vercel' }, 503)
  try {
    return await fn()
  } catch (error) {
    console.error('Firebase error:', error)
    return reply({ error: 'Gagal mengakses Firebase' }, 500)
  }
}

const digest = (text) => createHash('sha256').update(text).digest()
export const samaRahasia = (a, b) => timingSafeEqual(digest(String(a)), digest(String(b)))

export const angka = (v, min, max) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null

/** Bukaan tiap panel: 0 = tertutup, 100 = terbuka penuh. */
export function persenBuka(s1, s2) {
  const f = (s) =>
    Math.round(Math.min(100, Math.max(0, ((s - CONFIG.tutup) / (CONFIG.buka - CONFIG.tutup)) * 100)))
  return { p1: f(s1), p2: f(CONFIG.cermin ? 180 - s2 : s2) }
}

export function perintah(s1, s2, auto, ts) {
  return { s1, s2, auto, ts, ...persenBuka(s1, s2) }
}

/** Perintah yang setara dengan posisi yang sedang dituju mode Otomatis. */
export function perintahAwal(terang = false, auto = 1, ts = 0) {
  const s = terang ? CONFIG.buka : CONFIG.tutup
  return perintah(s, CONFIG.cermin ? 180 - s : s, auto, ts)
}

export const kunciMenit = (ts) => `m${Math.floor(ts / MENIT)}`

export function kejadian(ts, kind, text) {
  const acak = Math.random().toString(36).slice(2, 8).padEnd(6, '0')
  return { [`events/${ts}-${acak}`]: { ts, kind, text } }
}
