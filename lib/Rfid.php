<?php
/**
 * lib/Rfid.php
 * ============
 * Logika peminjaman alat berbasis RFID.
 *
 *  - Peralatan lab portable diberi tag RFID lewat sumber_daya.rfid_alat
 *    ( {"Alat-01": "RFID-XXXXXXXXXXXX", ...} ).
 *  - Aset tetap ruang (sumber_daya.inventaris_lab) sudah punya RFID sendiri.
 *  - Slot waktu dipetakan ke jam lewat jam_mulai + durasi_slot_menit pada dataset.
 *  - Saat RFID discan pada tanggal & jam tertentu: alat DIIZINKAN dipinjam bila
 *    ada sesi terjadwal yang memakai alat tersebut di hari+slot itu.
 */
class Rfid
{
    const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    public static function normTag(string $t): string
    {
        return strtoupper(preg_replace('/\s+/', '', $t));
    }

    /** Daftar rentang jam tiap slot: [slot => ['mulai'=>'07:00','selesai'=>'08:00']] */
    public static function slotRanges(array $d): array
    {
        $start = self::toMin($d['jam_mulai'] ?? '07:00');
        $dur = max(5, (int)($d['durasi_slot_menit'] ?? 60));
        $out = [];
        for ($s = 1; $s <= (int)($d['slot_per_hari'] ?? 10); $s++) {
            $a = $start + ($s - 1) * $dur;
            $out[$s] = ['mulai' => self::fmt($a), 'selesai' => self::fmt($a + $dur)];
        }
        return $out;
    }

    public static function toMin(string $hhmm): int
    {
        [$h, $m] = array_map('intval', explode(':', $hhmm . ':0'));
        return $h * 60 + $m;
    }

    public static function fmt(int $min): string
    {
        return sprintf('%02d:%02d', intdiv($min, 60) % 24, $min % 60);
    }

    /** Slot yang berlaku pada jam tertentu, atau null bila di luar jam praktikum. */
    public static function slotAt(array $d, string $jam): ?int
    {
        $t = self::toMin($jam);
        foreach (self::slotRanges($d) as $s => $r) {
            if ($t >= self::toMin($r['mulai']) && $t < self::toMin($r['mulai']) + max(5, (int)($d['durasi_slot_menit'] ?? 60))) return $s;
        }
        return null;
    }

    /** Cari pemilik tag: alat portable / inventaris tetap ruang. */
    public static function lookup(array $d, string $tag): ?array
    {
        $tag = self::normTag($tag);
        foreach ($d['sumber_daya']['rfid_alat'] ?? [] as $alat => $t) {
            if (self::normTag((string)$t) === $tag) return ['jenis' => 'alat', 'alat' => $alat];
        }
        foreach ($d['sumber_daya']['inventaris_lab'] ?? [] as $ruang => $items) {
            foreach ((array)$items as $it) {
                if (self::normTag((string)($it['rfid'] ?? '')) === $tag) {
                    return ['jenis' => 'inventaris', 'ruang' => $ruang, 'nama_alat' => $it['nama_alat'] ?? '', 'kondisi' => $it['kondisi'] ?? ''];
                }
            }
        }
        return null;
    }

    /**
     * Gabungkan jadwal tersimpan dengan atribut sesi terbaru dari dataset.
     * @return array baris sesi + hari + slot
     */
    public static function jadwalTerkini(array $d, $jadwalFile): array
    {
        $rows = is_array($jadwalFile) ? (isset($jadwalFile[0]) ? $jadwalFile : ($jadwalFile['jadwal'] ?? [])) : [];
        $pos = [];
        foreach ($rows as $r) $pos[$r['id_sesi']] = [$r['hari'], (int)$r['slot']];
        $out = [];
        foreach ($d['sesi_praktikum'] ?? [] as $s) {
            if (!isset($pos[$s['id_sesi']])) continue;
            $s['hari'] = $pos[$s['id_sesi']][0];
            $s['slot'] = $pos[$s['id_sesi']][1];
            $out[] = $s;
        }
        return $out;
    }

    private static function sortRows(array &$rows, array $hari): void
    {
        usort($rows, function ($a, $b) use ($hari) {
            $ia = array_search($a['hari'], $hari, true);
            $ib = array_search($b['hari'], $hari, true);
            return [$ia === false ? 99 : $ia, $a['slot']] <=> [$ib === false ? 99 : $ib, $b['slot']];
        });
    }

    /** Jadwal seminggu untuk satu alat (atau satu ruang bila $ruang diisi). */
    public static function jadwalAlat(array $d, array $jadwal, ?string $alat, ?string $ruang = null): array
    {
        $ranges = self::slotRanges($d);
        $rows = array_values(array_filter($jadwal, fn($s) => $alat !== null
            ? in_array($alat, $s['peralatan_lab'] ?? [], true)
            : ($s['ruang_lab'] ?? '') === $ruang));
        self::sortRows($rows, $d['hari'] ?? HARI_DEFAULT);
        return array_map(fn($s) => [
            'id_sesi' => $s['id_sesi'], 'mata_kuliah' => $s['mata_kuliah'], 'kelas' => $s['kelas'],
            'dosen' => $s['dosen'], 'asisten' => $s['asisten'], 'ruang_lab' => $s['ruang_lab'],
            'peralatan_lab' => $s['peralatan_lab'], 'hari' => $s['hari'], 'slot' => $s['slot'],
            'jam' => isset($ranges[$s['slot']]) ? $ranges[$s['slot']]['mulai'] . '–' . $ranges[$s['slot']]['selesai'] : '',
        ], $rows);
    }

    /** Proses satu scan. */
    public static function scan(array $d, $jadwalFile, string $tag, string $tanggal, string $jam): array
    {
        $tag = self::normTag($tag);
        $ts = strtotime($tanggal) ?: time();
        $namaHari = self::NAMA_HARI[(int)date('w', $ts)];
        $slot = self::slotAt($d, $jam);
        $ranges = self::slotRanges($d);
        $hariAktif = in_array($namaHari, $d['hari'] ?? HARI_DEFAULT, true);
        $jadwal = self::jadwalTerkini($d, $jadwalFile);
        $owner = self::lookup($d, $tag);

        $res = [
            'rfid' => $tag,
            'panjang' => strlen($tag),
            'tanggal' => date('Y-m-d', $ts),
            'jam' => $jam,
            'hari' => $namaHari,
            'slot' => $slot,
            'slot_jam' => $slot ? $ranges[$slot]['mulai'] . '–' . $ranges[$slot]['selesai'] : null,
            'terdaftar' => $owner !== null,
            'pemilik' => $owner,
            'punya_jadwal' => (bool)$jadwalFile,
            'diizinkan' => false,
            'alasan' => '',
            'sesi_saat_ini' => [],
            'jadwal' => [],
        ];

        if (!$owner) {
            $res['alasan'] = 'RFID tidak terdaftar pada peralatan maupun inventaris ruang dataset ini.';
            return $res;
        }

        $isAlat = $owner['jenis'] === 'alat';
        $res['jadwal'] = $isAlat ? self::jadwalAlat($d, $jadwal, $owner['alat']) : self::jadwalAlat($d, $jadwal, null, $owner['ruang']);

        if (!$jadwalFile) { $res['alasan'] = 'Dataset ini belum memiliki jadwal.'; return $res; }
        if (!$hariAktif) { $res['alasan'] = "Hari {$namaHari} bukan hari praktikum."; return $res; }
        if (!$slot) {
            $res['alasan'] = "Jam {$jam} di luar jam praktikum (" . reset($ranges)['mulai'] . '–' . end($ranges)['selesai'] . ').';
            return $res;
        }

        $now = array_values(array_filter($res['jadwal'], fn($s) => $s['hari'] === $namaHari && $s['slot'] === $slot));
        $res['sesi_saat_ini'] = $now;
        if ($now) {
            $res['diizinkan'] = true;
            $res['alasan'] = $isAlat
                ? "Alat dijadwalkan untuk {$now[0]['mata_kuliah']} ({$now[0]['kelas']}) di {$now[0]['ruang_lab']}."
                : "Ruang {$owner['ruang']} sedang dipakai {$now[0]['mata_kuliah']} ({$now[0]['kelas']}); aset tetap boleh digunakan di dalam ruang.";
            if (!$isAlat && $owner['kondisi'] !== 'Baik') {
                $res['diizinkan'] = false;
                $res['alasan'] = "Aset berstatus \"{$owner['kondisi']}\" sehingga tidak boleh digunakan.";
            }
        } else {
            $res['alasan'] = $isAlat
                ? "Tidak ada sesi yang memakai {$owner['alat']} pada {$namaHari} slot {$slot}."
                : "Tidak ada sesi di {$owner['ruang']} pada {$namaHari} slot {$slot}.";
        }
        return $res;
    }
}
