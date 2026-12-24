# Perubahan v12 — Indikator Strategis Google Sheets

Basis: ZIP v11 `satu-data-blora-spa-pwa-v11-tabel-perbandingan-multiyear.zip`, tanpa perubahan pada modul tabel multi-tahun BPS.

## Penambahan

- Seksi `Indikator Strategis` di Dashboard SPA, berisi kartu responsif, tahun, nama indikator, nilai, satuan, keterangan, dan ikon gambar dari sheet lama.
- Sumber Google Sheets ID `1MSafdFvvdyqJrRKwLFN0xqpNKIsMbBXZPz9tVjG-1-w`, gid `0`; endpoint CSV langsung dari browser.
- Parser CSV lokal menangani header, koma dalam sel, multiline, escape kutipan, dan BOM.
- Popup detail indikator, menampilkan iframe Looker Studio hanya dari host resmi jika ada URL sah dalam `linklooker`.
- Retry, status, dan pesan error bila izin publik/CORS/koneksi Sheets bermasalah.
- Cache PWA dinaikkan ke v12; data Google Sheets tetap fetch online, bukan di-cache service worker.

## Pengujian

- 51 unit test Node.js berhasil.
- Uji interaksi Chromium dengan respons CSV simulasi: desktop 1365px dan mobile portrait 390px berhasil; tidak ada page JS error atau horizontal overflow; modal dan frame URL diuji.
- Data riil Google Sheets tidak dapat diambil oleh lingkungan build; verifikasi setelah Live Server/cPanel memerlukan sheet yang di-share publik.
