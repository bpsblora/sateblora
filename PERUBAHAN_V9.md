# Ringkasan perubahan v9

Basis: arsip ZIP terakhir yang diunggah pengguna, bukan rekonstruksi versi sebelumnya.

| Berkas | Perubahan |
|---|---|
| `index.html` | Menghapus tab dinamis; mengganti filter tahun tunggal menjadi checkbox multi; menambahkan dialog tabel CSA dengan pemilih periode |
| `assets/js/app.js` | Menggunakan cover publikasi/infografis, kartu baris klik, filter banyak tahun, menghilangkan referensi dropdown lama |
| `assets/js/api.js` | Memvalidasi URL cover dan menaikkan HTTP ke HTTPS hanya pada domain BPS |
| `assets/js/csa-ui.js` | Menghapus respons JSON mentah, membuka tabel pada dialog, memfilter beberapa tahun dari matriks BPS, menampilkan metadata/tabel terkait saat nilai kosong |
| `assets/js/periods.js` | Modul murni untuk pilihan periode multi dan pemfilteran kolom tabel |
| `assets/css/style.css` | Style thumbnail, popover, chip periode, dialog rata tengah, serta mobile responsive |
| `sw.js` | Cache v9 dan aset `periods.js` |
| `tests/` | Memperbarui pengujian layout dan menambahkan pengujian perubahan v9 |

**Perhatian:** Kode BPS asli belum diuji melalui API key pengguna. Jika field API ternyata berbeda dari fixture, penyesuaian parser tetap mungkin diperlukan.
