# Audit teknis — Satu Data Blora v9

**Basis sumber:** ZIP `satu-data-blora-spa-katalog-csa-bps-v8.zip` yang diunggah pengguna. Semua perubahan merupakan patch atas versi tersebut.

## Implementasi

- Mempertahankan SPA Vanilla JS, navigasi bawah portrait, sidebar landscape, PWA, JSON API BPS domain 3316, dan klasifikasi CSA.
- Katalog: sampul Publikasi dan Infografis memanfaatkan field `cover` dari API melalui `normalizeItem` → `safeCoverUrl` → elemen `<img>`. Tersedia placeholder netral bila kosong/rusak.
- Menghapus tab Tabel Dinamis yang duplikatif. Modul parser data dinamis tetap dipakai oleh detail Tabel Statistik bersumber dinamis.
- Klik pada seluruh baris Katalog membuka dialog HTML; klik baris tabel CSA membuka dialog berbeda yang lebih lebar dan responsif. Header, metadata, tombol, dan isi popup disejajarkan ke tengah; tabel bergulir horizontal secara mandiri.
- Teks debug respons mentah dihapus dari HTML dan JavaScript.
- Filter tahun umum memakai checkbox multi-pilih pada hasil yang telah dimuat. Pada popup tabel, pilihan periode didasarkan pada dimensi `tahun` milik BPS, bukan dugaan kode. Bila beberapa tahun tersedia di matriks, kolom yang dipilih ditampilkan bersama; CSV sesuai matriks hasil filter.
- Tabel yang mengirim `tahun: []` dan `datacontent: []` ditampilkan sebagai metadata tanpa data, bukan error teknis; tautan sumber resmi dan `related` disajikan jika tersedia.
- Untuk sumber yang membutuhkan request tiap tahun, tampilan dibatasi maksimum enam periode per pembaruan. Perubahan chip cepat dibatasi dengan token render sehingga respons lama tidak menimpa pilihan terbaru.
- PWA cache `satudata-blora-shell-v9` dan cache busting `?v=20261113-9` mencegah JavaScript lama tertahan.

## Verifikasi

- 33 pengujian Node (`node --test tests/*.test.mjs`): **lulus**.
- Seluruh modul `.js`: `node --check` **lulus**.
- Uji interaksi dengan Chromium, DOM in-memory, dan respons BPS simulasi di ukuran 1365×900 serta 390×844: **lulus** (klik baris, cover, dialog, filter dua tahun, tabel dua tahun, dan scroll horizontal halaman utama tidak terjadi).
- Pembukaan URL localhost/host uji melalui `page.goto` diblokir oleh lingkungan browser, sehingga Live Server dan pengujian API asli dengan API key valid **belum terverifikasi**.

## Keamanan

API key tetap hanya diterima melalui dialog sesi pribadi; ZIP tidak menyertakan API key. `sessionStorage` browser **bukan penyimpanan aman untuk portal publik**, sebab key dikirim dalam request yang dapat diperiksa pengunjung. Untuk implementasi produksi diperlukan jalur kredensial yang tidak diungkap ke frontend, sesuai ketentuan Web API BPS.
