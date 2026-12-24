# Fix regresi periode PDRB (v10)

## Akar masalah
- **ZIP v8 unggahan pengguna**: jika respons `view?model=tablestatistic&id=...` kosong (`tahun: []`, `datacontent: []`), fungsi `openTable` tetap mencoba `getCSA(..., { id, year: 2026 })`, lalu mundur ke 2025, dst. Begitu tahun berisi angka, tabel terlihat.
- **ZIP v9**: fallback tersebut dihapus; kode hanya membaca `baseMatrix.years` dan `yearsOf(baseValue)` dari respons awal. Untuk PDRB ADHB yang tidak memiliki daftar tahun pada respons awal, daftar periode menjadi kosong dan muncul pesan yang keliru.

## Perbaikan
- Kembalikan pengecekan request `year` khusus tabel dinamis bila metadata awal kosong, kemudian gunakan hasil yang valid untuk memilih tahun awal.
- Tampilkan tahun kandidat sebagai chip multi-select; setiap pilihan diuji melalui request tahun bersangkutan. Jangan menganggap semua tahun kandidat tersedia.
- Cache hasil percobaan untuk mencegah request berulang saat pengguna mencentang/menghapus centang periode.
- Pertahankan popup modal, cover, tab katalog, dan fitur PWA v9.
- Versi cache PWA v10 dan cache-busting CSS/JS baru.

## Pengujian
- Tes unit: `node --test tests/*.test.mjs`
- Uji browser simulasi: respons PDRB awal tanpa tahun, `year=2026` tanpa angka, `year=2025` punya angka, lalu pilih tambahan `year=2024`.
- Integrasi live dengan key BPS asli belum diuji; pengguna perlu cek respons API pada Live Server.
