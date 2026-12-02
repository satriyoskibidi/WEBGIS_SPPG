# WebGIS Dinamis SPPG Kabupaten Tulang Bawang

Aplikasi WebGIS untuk melihat sebaran SPPG (dapur Makan Bergizi Gratis), sekolah sasaran, dan cakupan layanan radius 6 km di Kabupaten Tulang Bawang, Lampung. Peta dan analisis ditampilkan di browser, sedangkan data aplikasi disimpan di Supabase (PostgreSQL + PostGIS).

**Repository:** [satriyoskibidi/WEBGIS_SPPG](https://github.com/satriyoskibidi/WEBGIS_SPPG)  
**Demo GitHub Pages:** [https://satriyoskibidi.github.io/WEBGIS_SPPG/](https://satriyoskibidi.github.io/WEBGIS_SPPG/) *(tersedia setelah GitHub Pages diaktifkan dan deployment selesai)*

> **Status data:** tanggal operasi SPPG dan beberapa angka merupakan simulasi untuk keperluan tugas. Jangan gunakan sebagai data operasional tanpa verifikasi.

## Fitur

- Peta interaktif dengan basemap Esri, OpenStreetMap, dan citra satelit.
- Layer batas kecamatan, SPPG beserta radius layanan 6 km, dan sekolah.
- Ringkasan cakupan sekolah serta grafik tren per kecamatan.
- Slider periode bulanan dari September 2025 sampai Oktober 2026.
- Tambah, ubah, dan hapus SPPG langsung di Supabase; setelah perubahan disimpan, data dimuat ulang dan peta, ringkasan, serta grafik dihitung ulang.

## Teknologi

Leaflet, Chart.js, JavaScript, Supabase REST API, PostgreSQL, PostGIS, dan GitHub Pages.

## Struktur proyek

```text
index.html                 Halaman utama aplikasi
styles.css                 Gaya tampilan aplikasi
config.js                  Project URL dan publishable key Supabase
db.js                      Klien REST Supabase dan pemuatan data
app.js                     Peta, analisis, grafik, dan pengelolaan SPPG
lib/                       Pustaka Leaflet dan Chart.js
sql/schema.sql             Tabel, indeks, kebijakan RLS, hak akses, fungsi PostGIS
sql/seed.sql               Data awal kecamatan, SPPG, dan sekolah
data-sumber/               Arsip data GeoJSON dan CSV hasil pengolahan
docs/                      Hasil peta dan dokumentasi
```


## Konfigurasi aplikasi

1. Di dashboard Supabase, buka **Project Settings → API Keys** (pada tampilan lama dapat bernama **Project Settings → API**).
2. Salin **Project URL**. URL biasanya berbentuk `https://PROJECT-REF.supabase.co`.
3. Salin **Publishable key**. Jangan gunakan secret key atau `service_role`.
4. Buka `config.js` dan isi kedua nilai di dalam tanda kutip:

   ```js
   const SUPABASE_URL = "https://PROJECT-REF.supabase.co";
   const SUPABASE_KEY = "sb_publishable_ganti_dengan_key_project";
   ```

Publishable key digunakan di browser. Keamanan akses data bergantung pada hak akses database dan kebijakan Row Level Security (RLS), bukan pada kerahasiaan publishable key.

## Data dan keamanan

- Data sekolah bersumber dari OpenStreetMap (ODbL); batas kecamatan bersumber dari OCHA/HDX COD-AB (valid 2020-04-01).
- Titik SPPG berasal dari digitasi dan pemberitaan. Tanggal operasi diberi label simulasi karena data tanggal resmi belum tersedia.
- Sebagian sekolah belum memiliki jenjang dan NPSN yang teridentifikasi.
- **Jangan pernah memasukkan `service_role` atau secret key ke `config.js`, repository, maupun kode frontend.**
- Kebijakan SQL untuk demo ini mengizinkan pengunjung tanpa login membaca data dan menambah, mengubah, atau menghapus SPPG. Karena itu, situs publik dapat diubah oleh siapa pun yang menemukannya. Batasi kebijakan RLS atau tambahkan autentikasi sebelum menggunakan aplikasi untuk data penting atau operasional.
- Peta dasar Esri dan OpenStreetMap dimuat dari layanan mereka; penggunaan tetap mengikuti atribusi dan ketentuan penyedia peta.

## Troubleshooting

| Masalah | Yang perlu diperiksa |
|---|---|
| `config.js belum diisi` | Pastikan Project URL dan publishable key benar dan file sudah disimpan. |
| HTTP 401 atau `permission denied` | Pastikan schema terbaru sudah dijalankan agar hak akses SQL dan kebijakan RLS tersedia. Jangan gunakan secret key sebagai pengganti. |
| HTTP 404 atau tabel tidak ditemukan | Jalankan `sql/schema.sql`, kemudian `sql/seed.sql` pada project Supabase yang benar. |
| Data tidak muncul setelah seed | Periksa hasil query jumlah data di bagian Persiapan Supabase dan baca pesan error SQL Editor. |
| Pustaka atau peta tidak termuat | Pastikan folder `lib/` ikut ter-upload dan buka aplikasi melalui server, bukan file lokal. |
| Perubahan lokal tidak terlihat di Pages | Pastikan perubahan sudah dikirim ke branch/folder yang dipilih, tunggu deployment, lalu muat ulang browser. |

## Anggota Kelompok IK08

- Satriyo Wicaksono - 2417051041
Universitas Lampung - Mata Kuliah Sistem Informasi Geografis, 2026.
