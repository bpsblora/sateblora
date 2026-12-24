# Perbaikan v11 — satu tabel perbandingan multi-tahun

Berangkat dari v10 (termasuk fallback `?year=YYYY` yang berhasil pada PDRB ADHB).

- Sebelumnya setiap tahun membuat tabel terpisah. Sekarang satu tabel dengan kolom `Kategori | 2025 | 2024 | 2023`.
- Menggunakan kode/nama kategori untuk menyelaraskan baris di beberapa respons API. Kategori baru pada tahun lain ditambahkan sebagai baris baru.
- Bila BPS mengembalikan nilai kosong pada salah satu tahun, tampil `—`, bukan nol.
- Jika terdapat subdimensi (misal jenis kelamin atau semester), header tetap bertingkat di bawah masing-masing tahun agar data tidak dibuang.
- Tombol `Unduh CSV` kini mengekspor data gabungan (bukan satu periode saja).
- Batas akses API sama seperti v10, maksimum enam tahun dalam sekali tampilan.
- Cache PWA dinaikkan ke v11.

Cara uji: `Katalog → Tabel Statistik → Statistik Ekonomi → Neraca Ekonomi → Distribusi PDRB Menurut Lapangan Usaha ADHB`, lalu centang 2025, 2024, 2023.

**Catatan:** Pengujian memakai mock JSON untuk kesesuaian struktur dan UI; endpoint Web API BPS asli tetap perlu diuji dengan kredensial pengguna.
