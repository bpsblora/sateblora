# Satu Data Blora — SPA/PWA v13

Website statis untuk Live Server dan cPanel.

**Langkah pertama:** isi `BPS_API_KEY` di `assets/js/config.js` kemudian buka `index.html` melalui HTTP/HTTPS. **Key di frontend publik tidak rahasia.** Untuk produksi dengan key rahasia, gunakan proxy PHP cPanel.

# Satu Data Blora — Perubahan v13

## 1. Isi API key sekali di kode
Buka `assets/js/config.js`, isi: `export const BPS_API_KEY = 'KEY_ANDA';`.

**PENTING: API key yang ditulis di JavaScript publik akan bisa dibaca semua pengunjung di DevTools/Network.** Ini bukan penyimpanan aman untuk API key rahasia. Permintaan pengguna untuk memasukkan key langsung ke kode diakomodasi; untuk website publik kantor, solusi aman tetap memakai proxy PHP di cPanel dan key disimpan di server. Jangan pernah mengirimkan key ke chat atau memasukkannya di repository publik.

## 2. Perubahan UI
- Popup pengaturan API dihapus, termasuk tombol roda gigi.
- Sidebar: **Rekap Konten** menggantikan **Visualisasi**; bottom nav: **Rekap** menggantikan **Grafik**.
- `#rekap` adalah hash baru; tautan `#visualisasi` lama tetap diarahkan ke panel rekap.
- Rekap Konten: total, ringkasan lima jenis konten, donut/bar chart, dan tombol langsung menuju katalog kategori yang dipilih.
- Indikator Strategis tetap memakai Google Sheets dan popup detail; tautan dan iframe Looker Studio serta label "Lihat visualisasi" dihapus.
- Tabel statistik CSA, pilihan multi tahun, popup detail tabel, publikasi dan infografis tetap berfungsi.

## 3. Pasang di Live Server atau cPanel
Ekstrak ZIP sampai `index.html` berada di document root. Isi `assets/js/config.js`, jalankan via HTTP/HTTPS, lalu lakukan hard refresh `Ctrl+Shift+R`. Jika cache PWA lama masih aktif, hapus cache/Service Worker dari DevTools > Application.

## 4. Batasan data
Rekap menghitung total konten sebagaimana dilaporkan lima endpoint API BPS yang berhasil dimuat, bukan total dataset unik, tren tahunan, atau jumlah OPD. Pengujian browser memakai API simulasi; pemanggilan live harus diverifikasi di website Anda.
