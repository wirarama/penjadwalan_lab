# LabSched — Sistem Penjadwalan Praktikum Laboratorium

Aplikasi web (HTML + JavaScript + PHP, tanpa database) untuk menjadwalkan sesi
praktikum dengan **graph coloring**, membandingkan **Sequential Greedy Coloring**
dan **DSATUR**, lengkap dengan visualisasi graph, editor jadwal drag & drop,
dan manajemen data. Data memakai format JSON yang sama dengan proyek Python
`coloring_graph_python`.

## Menjalankan (XAMPP)

1. Jalankan **Apache** dari XAMPP Control Panel (MySQL tidak diperlukan).
2. Buka `http://localhost/penjadwalan_lab/`.
3. Pastikan folder `data/` dapat ditulis oleh Apache.

Butuh PHP 8.0+ (diuji dengan PHP 8.0.30 bawaan XAMPP). Tidak memakai CDN,
jadi tetap jalan tanpa internet.

## Menu

| Menu | Fungsi |
|---|---|
| Dashboard | Ringkasan dataset aktif, statistik conflict graph, Greedy vs DSATUR, status jadwal, beban dosen/ruang/alat |
| Dataset | Buat (generator acak per level / kosong / salin), impor & ekspor JSON, atur hari & slot, aktifkan, hapus |
| Dosen, Asisten, Peralatan Lab | CRUD master; ganti nama otomatis diterapkan ke semua sesi |
| Ruang Lab | CRUD ruang + inventaris aset tetap (RFID, kondisi) |
| Sesi Praktikum | CRUD sesi (node graph), perkiraan jumlah konflik, filter, urut, hapus massal |
| Graph Coloring | Greedy vs DSATUR berdampingan: animasi langkah demi langkah, jejak algoritma, legenda warna, verifikasi silang JS vs PHP, simpan hasil sebagai jadwal |
| Editor Jadwal | Grid hari × slot, drag & drop, pratinjau sel bentrok saat drag, daftar bentrok, panel "belum terjadwal", undo, sorot per dosen/ruang/asisten/alat, ekspor JSON/CSV, cetak |
| Evaluasi Algoritma | Setara `evaluate.py`: tabel metrik semua dataset + grafik jumlah warna & waktu, unduh CSV |
| Scan RFID | Uji peminjaman alat: pilih waktu sekarang atau tanggal & jam manual, scan tag dengan USB RFID scanner, lalu sistem menentukan diizinkan/ditolak sesuai jadwal. Info RFID tetap tampil walau tag tidak terdaftar, ada jadwal mingguan alat/ruang dan riwayat scan |

## RFID & peminjaman alat

- **USB RFID scanner (mode keyboard).** Halaman Scan RFID dan dialog rekam RFID memakai textbox tersembunyi yang selalu difokuskan. Scanner "mengetik" nomor tag lalu Enter, dan nomor itu langsung diproses. Bila indikator menunjukkan *jeda*, klik area scan untuk mengaktifkannya kembali.
- **Rekam RFID alat** di menu Peralatan Lab dengan tombol **Scan** pada tiap alat. Tag disimpan di `sumber_daya.rfid_alat` pada file dataset. Tag yang sudah dipakai alat lain bisa dipindahkan, sedangkan tag milik inventaris ruang ditolak. Tombol **Scan cari alat** menampilkan jadwal alat dari tag yang discan, dan tombol **RFID acak** mengisi tag simulasi.
- **Aturan izin:** alat portable diizinkan dipinjam bila ada sesi terjadwal yang memakai alat itu pada hari dan slot yang dipilih. Untuk aset tetap ruang (inventaris RFID), aset boleh dipakai di dalam ruang bila ruang sedang ada sesi dan kondisinya "Baik".
- **Jam slot** diatur per dataset (menu Dataset → pengaturan): `jam_mulai` (default 07:00) dan `durasi_slot_menit` (default 60). Slot 1 = 07:00–08:00, dan seterusnya.
- Riwayat scan disimpan di `data/rfid_log.json` (500 terakhir). Zona waktu server diatur di `config.php` (default `Asia/Makassar`, UTC+8).

## Model graph

- **Node** = sesi praktikum
- **Edge** = dua sesi berbagi dosen, asisten, ruang lab, atau peralatan lab
- **Warna** = slot waktu (hari × slot)
- `inventaris_lab` (aset RFID) **tidak** dipakai untuk membangun edge, hanya informasi ruang.

Pemetaan warna ke slot tersedia dua mode, sama seperti versi Python:
- **Distribusi penuh** (`distribute_full_schedule`): kelompok warna disebar proporsional ke seluruh slot Senin–Jumat.
- **Padat** (`map_colors_to_schedule`): warna ke-k langsung = slot ke-k.

Catatan: pada nilai saturasi dan derajat yang sama persis, DSATUR versi ini
memilih node yang muncul lebih dulu di data. Versi Python memilih dari `set`
yang urutannya acak, sehingga jumlah warna DSATUR bisa berbeda 1 pada data
tertentu. Keduanya tetap valid (0 bentrok).

## Struktur

```
penjadwalan_lab/
├── index.php              # router + layout sidebar
├── api.php                # backend JSON (dataset, algoritma, jadwal)
├── config.php             # helper, path, ikon SVG
├── lib/
│   ├── GraphColoring.php  # port scheduler.py (Greedy, DSATUR, distribusi, validasi, evaluasi)
│   ├── Rfid.php           # logika scan RFID, slot dari jam, jadwal per alat
│   └── DataGenerator.php  # port data_generator.py
├── pages/                 # tampilan tiap menu
├── assets/
│   ├── css/app.css        # tema lab
│   └── js/
│       ├── core.js        # API, modal, toast, palet warna
│       ├── coloring.js    # algoritma versi JavaScript (untuk animasi)
│       ├── graph.js       # visualisasi graph SVG (force layout, zoom, hover)
│       ├── rfid.js        # pembaca USB RFID scanner (textbox tersembunyi)
│       └── page-*.js      # logika tiap halaman
└── data/
    ├── datasets/          # data_level1..5.json (disalin dari versi Python) + dataset baru
    ├── jadwal/            # jadwal per dataset
    └── backup/            # salinan otomatis sebelum file ditimpa/dihapus (15 terakhir per file)
```

## API ringkas (`api.php?action=...`)

`datasets`, `dataset_get`, `dataset_save`, `dataset_create`, `dataset_delete`,
`dataset_import`, `dataset_export`, `run` (algo=greedy|dsatur, mode=full|compact),
`evaluate`, `jadwal_get`, `jadwal_save`, `jadwal_delete`, `jadwal_export` (format=json|csv),
`rfid_scan` (rfid, tanggal, jam), `rfid_assign`, `rfid_lookup`, `jadwal_alat`, `rfid_log`, `rfid_log_clear`.
