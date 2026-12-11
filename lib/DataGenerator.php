<?php
/**
 * lib/DataGenerator.php
 * =====================
 * Port PHP dari data_generator.py: menghasilkan data acak (dosen, asisten,
 * ruang lab + inventaris RFID, peralatan lab, sesi praktikum) dengan
 * format JSON identik versi Python.
 */
class DataGenerator
{
    const MATA_KULIAH = [
        "Algoritma & Pemrograman", "Basis Data", "Jaringan Komputer",
        "Sistem Operasi", "Kecerdasan Buatan", "Pemrograman Web",
        "Struktur Data", "Sistem Digital", "Mikrokontroler", "IoT",
        "Machine Learning", "Grafika Komputer", "Keamanan Jaringan",
        "Sistem Tertanam", "Rekayasa Perangkat Lunak", "Data Mining",
        "Pemrograman Mobile", "Robotika", "Komputasi Awan", "Multimedia",
    ];
    const NAMA_DEPAN = ["Adi", "Budi", "Citra", "Dewi", "Eka", "Farhan", "Gita",
        "Hadi", "Indah", "Joko", "Kartika", "Lutfi", "Maya", "Nanda", "Oka", "Putri",
        "Rama", "Sari", "Taufik", "Umi", "Vina", "Wira", "Yoga", "Zahra"];
    const GELAR = ["S.T., M.T.", "S.Kom., M.Kom.", "M.Eng.", "Ph.D.", "M.Cs."];
    const ASET_TETAP_LAB = [
        "Proyektor", "Layar Proyeksi", "PC Desktop Praktikum", "Access Point WiFi",
        "Switch Jaringan", "Router", "Papan Tulis Digital", "AC (Pendingin Ruangan)",
        "Server Rack", "UPS", "Kamera CCTV", "Printer 3D", "Osiloskop",
        "Modul Praktikum IoT", "Rak Peralatan", "Sound System", "Meja Kerja Lab",
        "Kabel Jaringan Terpasang", "Panel Listrik", "Whiteboard",
    ];
    const KONDISI = ["Baik", "Baik", "Baik", "Baik", "Perlu Perbaikan", "Dalam Perawatan"];
    const LEVEL_CONFIG = [
        1 => ['n_sesi' => 50, 'n_dosen' => 14, 'n_asisten' => 20, 'n_ruang' => 8, 'n_alat' => 14],
        2 => ['n_sesi' => 65, 'n_dosen' => 15, 'n_asisten' => 22, 'n_ruang' => 8, 'n_alat' => 15],
        3 => ['n_sesi' => 80, 'n_dosen' => 16, 'n_asisten' => 24, 'n_ruang' => 9, 'n_alat' => 16],
        4 => ['n_sesi' => 95, 'n_dosen' => 17, 'n_asisten' => 26, 'n_ruang' => 9, 'n_alat' => 17],
        5 => ['n_sesi' => 110, 'n_dosen' => 18, 'n_asisten' => 28, 'n_ruang' => 10, 'n_alat' => 18],
    ];
    const DESKRIPSI = [
        1 => "Ringan - sedikit sesi, sumber daya longgar",
        2 => "Sedang-ringan",
        3 => "Sedang",
        4 => "Sedang-berat",
        5 => "Berat - banyak sesi, sumber daya padat/terbatas",
    ];

    private static function pick(array $a) { return $a[mt_rand(0, count($a) - 1)]; }

    private static function sample(array $a, int $k): array
    {
        $keys = (array)array_rand($a, min($k, count($a)));
        $out = array_map(fn($i) => $a[$i], $keys);
        sort($out);
        return $out;
    }

    public static function rfid(): string
    {
        $s = '';
        for ($i = 0; $i < 12; $i++) $s .= '0123456789ABCDEF'[mt_rand(0, 15)];
        return 'RFID-' . $s;
    }

    public static function inventaris(array $ruang): array
    {
        $inv = [];
        foreach ($ruang as $r) {
            $items = self::sample(self::ASET_TETAP_LAB, mt_rand(4, 8));
            shuffle($items);
            $inv[$r] = array_map(fn($it) => [
                'nama_alat' => $it, 'rfid' => self::rfid(), 'kondisi' => self::pick(self::KONDISI),
            ], $items);
        }
        return $inv;
    }

    /**
     * @param array $cfg n_sesi, n_dosen, n_asisten, n_ruang, n_alat
     */
    public static function generate(array $cfg, ?int $seed = null, string $prefix = 'S', ?int $level = null, string $desc = ''): array
    {
        if ($seed !== null) mt_srand($seed);
        $dosen = [];
        for ($i = 0; $i < $cfg['n_dosen']; $i++)
            $dosen[] = sprintf("Dr. %s %s (D%02d)", self::pick(self::NAMA_DEPAN), self::pick(self::GELAR), $i + 1);
        $asisten = [];
        for ($i = 0; $i < $cfg['n_asisten']; $i++)
            $asisten[] = sprintf("%s (A%02d)", self::pick(self::NAMA_DEPAN), $i + 1);
        $ruang = [];
        for ($i = 0; $i < $cfg['n_ruang']; $i++)
            $ruang[] = 'Lab-' . ($i < 26 ? chr(65 + $i) : 'X' . ($i + 1));
        $alat = [];
        for ($i = 0; $i < $cfg['n_alat']; $i++) $alat[] = sprintf("Alat-%02d", $i + 1);

        $sesi = [];
        for ($i = 0; $i < $cfg['n_sesi']; $i++) {
            $sesi[] = [
                'id_sesi' => sprintf("%s-S%03d", $prefix, $i + 1),
                'mata_kuliah' => self::pick(self::MATA_KULIAH),
                'kelas' => self::pick(['A', 'B', 'C']),
                'dosen' => self::pick($dosen),
                'asisten' => self::sample($asisten, mt_rand(1, 2)),
                'ruang_lab' => self::pick($ruang),
                'peralatan_lab' => self::sample($alat, mt_rand(1, 3)),
                'durasi_slot' => 1,
            ];
        }
        $hari = HARI_DEFAULT;
        return [
            'level' => $level,
            'deskripsi_level' => $desc,
            'hari' => $hari,
            'slot_per_hari' => 10,
            'jam_mulai' => '07:00',
            'durasi_slot_menit' => 60,
            'total_slot_tersedia' => count($hari) * 10,
            'sumber_daya' => [
                'dosen' => $dosen,
                'asisten' => $asisten,
                'ruang_lab' => $ruang,
                'peralatan_lab' => $alat,
                'inventaris_lab' => self::inventaris($ruang),
                'rfid_alat' => array_combine($alat, array_map(fn() => self::rfid(), $alat)),
            ],
            'sesi_praktikum' => $sesi,
        ];
    }
}
