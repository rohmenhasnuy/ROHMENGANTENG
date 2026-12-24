# Fasad Monitor

Dashboard online untuk smart adaptive building facade: LDR + DHT22 + 2 servo SG90,
Arduino Uno, dan ESP32.

```
Uno <-UART-> ESP32 --HTTPS--> Vercel (api/) --> Firebase --realtime--> Web
                   <-perintah-                                  Web --> api/control
```

## Isi repo

| Bagian | Fungsi |
| --- | --- |
| `src/`, `public/`, `index.html` | Web (berbasis shadcn-admin) |
| `api/telemetry.js` | Menerima data ESP32, membalas perintah servo |
| `api/control.js` | Mengubah mode/sudut dari web, wajib kata sandi |
| `api/history.js`, `api/events.js` | Riwayat 7 hari, CSV, dan catatan kejadian |
| `database.rules.json` | Rules yang ditempel di Firebase |
| `firmware/` | Kode Uno dan ESP32 |

## 1. Firebase

1. Buka https://console.firebase.google.com, buat proyek baru.
2. **Databases & Storage > Realtime Database > Create database**. Pilih lokasi
   Singapore dan **Locked mode**.
3. Tab **Rules**: hapus isinya, tempel isi `database.rules.json`, lalu **Publish**.
4. Tab **Data**: salin alamat database (`https://....firebasedatabase.app`).
5. **Project settings > Service accounts > Generate new private key**. Simpan file
   JSON-nya di komputer. **Jangan pernah dimasukkan ke GitHub.**

## 2. GitHub

Buat repository baru, pilih **uploading an existing file**, lalu seret **isi** folder
ini (bukan foldernya). `package.json` harus terlihat di halaman depan repo.

Jangan upload `node_modules/`, `dist/`, file JSON Firebase, atau kode ESP32 yang
sudah diisi password.

## 3. Vercel

1. https://vercel.com > **Add New > Project**, pilih repo tadi.
2. Sebelum menekan Deploy, buka **Environment Variables** dan isi:

| Nama | Isi |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Seluruh isi file JSON dari langkah 1.5 |
| `FIREBASE_DATABASE_URL` | Alamat database dari langkah 1.4 |
| `FASAD_DEVICE_TOKEN` | Teks acak buatan sendiri, misalnya 30 huruf dan angka |
| `FASAD_PASSWORD` | Kata sandi untuk mengontrol servo dari web, minimal 12 karakter |

3. **Deploy**. Catat alamatnya, misalnya `https://fasad-monitor.vercel.app`.

Jika Environment Variables diubah kemudian, buka **Deployments > ... > Redeploy**.

## 4. ESP32

Buka `firmware/esp32_bridge/esp32_bridge.ino` di Arduino IDE dan isi:

| Baris | Isi |
| --- | --- |
| `WIFI_SSID`, `WIFI_PASSWORD` | Hotspot 2,4 GHz |
| `SERVER_URL` | Alamat Vercel, diawali `https://`, tanpa `/` di akhir |
| `DEVICE_TOKEN` | Sama persis dengan `FASAD_DEVICE_TOKEN` |

Kode Uno di repo ini sama dengan versi terbaru yang dipakai versi laptop.

## Jika bermasalah

Buka Serial Monitor ESP32 (115200):

| Pesan | Artinya |
| --- | --- |
| `[TERKIRIM]` | Berhasil |
| `401` | `DEVICE_TOKEN` tidak sama dengan di Vercel |
| `401` dengan halaman login Vercel | Matikan **Settings > Deployment Protection**, atau pakai alamat Production |
| `404` | `SERVER_URL` salah |
| `503` | Environment Variables belum diisi atau belum Redeploy |
| `500` | Kunci JSON atau alamat database salah. Lihat **Logs** di Vercel |
| Tidak tersambung | Hotspot tidak punya internet |

Web menulis "Data realtime tidak bisa dibaca": Rules Firebase belum di-Publish.

Jika batas cahaya, histeresis, atau sudut servo di kode Uno diubah, ubah juga
`CONFIG` di `api/_fasad.js`.

## Catatan

- Siapa pun yang punya alamat web bisa melihat data. Menggerakkan servo butuh kata sandi.
- ESP32 mengirim tiap 3 detik, atau tiap 1 detik selama 2 menit setelah ada perintah
  dari web. Menyala 24 jam sebulan penuh memakai sekitar 900 ribu dari 1 juta
  panggilan gratis Vercel, jadi cabut ESP32 saat tidak dipakai.
- Mode Otomatis berjalan di Uno, jadi fasad tetap mengikuti cahaya walau internet mati.
- Riwayat disimpan satu data per menit.

Template: [shadcn-admin](https://github.com/satnaing/shadcn-admin) oleh satnaing,
lisensi MIT (`LICENSE-shadcn-admin`).
