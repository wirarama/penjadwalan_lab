<?php
/**
 * lib/GraphColoring.php
 * =====================
 * Port PHP dari scheduler.py (coloring_graph_python).
 *
 * Model masalah:
 *  - Node  = sesi praktikum
 *  - Edge  = dua sesi berbagi sumber daya (dosen / asisten / ruang lab /
 *            peralatan lab) -> tidak boleh berada di slot waktu yang sama
 *  - Warna = slot waktu (hari x slot)
 *
 * Algoritma:
 *  1. Sequential Greedy Coloring  - urutan alami (insertion order)
 *  2. DSATUR (Brelaz, 1979)       - saturasi tertinggi, tie-break derajat
 *
 * Field "inventaris_lab" SENGAJA tidak dipakai untuk membangun edge;
 * hanya ditempelkan ke baris jadwal akhir sebagai informasi aset ruang.
 */
class GraphColoring
{
    /** Cek apakah dua sesi bentrok sumber daya. */
    public static function konflik(array $a, array $b): bool
    {
        if (($a['dosen'] ?? null) !== null && ($a['dosen'] ?? '') === ($b['dosen'] ?? '')) return true;
        if (($a['ruang_lab'] ?? null) !== null && ($a['ruang_lab'] ?? '') === ($b['ruang_lab'] ?? '')) return true;
        if (array_intersect($a['asisten'] ?? [], $b['asisten'] ?? [])) return true;
        if (array_intersect($a['peralatan_lab'] ?? [], $b['peralatan_lab'] ?? [])) return true;
        return false;
    }

    /**
     * Bangun conflict graph.
     * @return array ['nodes'=>[id...], 'adj'=>[id=>[id...]], 'edges'=>[[a,b,[alasan]]...]]
     */
    public static function buildConflictGraph(array $data): array
    {
        $sesi = $data['sesi_praktikum'] ?? [];
        $nodes = [];
        $adj = [];
        foreach ($sesi as $s) {
            $nodes[] = $s['id_sesi'];
            $adj[$s['id_sesi']] = [];
        }
        $edges = [];
        $n = count($sesi);
        for ($i = 0; $i < $n; $i++) {
            for ($j = $i + 1; $j < $n; $j++) {
                $a = $sesi[$i];
                $b = $sesi[$j];
                $alasan = self::alasanKonflik($a, $b);
                if ($alasan) {
                    $adj[$a['id_sesi']][] = $b['id_sesi'];
                    $adj[$b['id_sesi']][] = $a['id_sesi'];
                    $edges[] = [$a['id_sesi'], $b['id_sesi'], $alasan];
                }
            }
        }
        return ['nodes' => $nodes, 'adj' => $adj, 'edges' => $edges];
    }

    public static function alasanKonflik(array $a, array $b): array
    {
        $r = [];
        if (($a['dosen'] ?? '') !== '' && ($a['dosen'] ?? '') === ($b['dosen'] ?? '')) $r[] = 'dosen';
        if (($a['ruang_lab'] ?? '') !== '' && ($a['ruang_lab'] ?? '') === ($b['ruang_lab'] ?? '')) $r[] = 'ruang';
        if (array_intersect($a['asisten'] ?? [], $b['asisten'] ?? [])) $r[] = 'asisten';
        if (array_intersect($a['peralatan_lab'] ?? [], $b['peralatan_lab'] ?? [])) $r[] = 'alat';
        return $r;
    }

    private static function smallestFreeColor(array $used): int
    {
        $c = 0;
        while (isset($used[$c])) $c++;
        return $c;
    }

    /** Sequential Greedy Coloring: urutan alami, warna terkecil yang bebas. */
    public static function greedy(array $G): array
    {
        $t0 = hrtime(true);
        $color = [];
        $order = [];
        foreach ($G['nodes'] as $node) {
            $used = [];
            foreach ($G['adj'][$node] as $nb) {
                if (isset($color[$nb])) $used[$color[$nb]] = true;
            }
            $color[$node] = self::smallestFreeColor($used);
            $order[] = $node;
        }
        $elapsed = (hrtime(true) - $t0) / 1e6; // ms
        return [
            'color_of' => $color,
            'n_colors' => count(array_unique($color)),
            'time_ms' => $elapsed,
            'order' => $order,
        ];
    }

    /** DSATUR: pilih node belum berwarna dengan saturasi tertinggi (tie: degree). */
    public static function dsatur(array $G): array
    {
        $t0 = hrtime(true);
        $color = [];
        $order = [];
        $degree = [];
        $sat = [];
        $uncolored = [];
        foreach ($G['nodes'] as $n) {
            $degree[$n] = count($G['adj'][$n]);
            $sat[$n] = [];
            $uncolored[$n] = true;
        }
        while ($uncolored) {
            $best = null;
            $bestKey = [-1, -1];
            foreach ($uncolored as $n => $_) {
                $k = [count($sat[$n]), $degree[$n]];
                if ($k[0] > $bestKey[0] || ($k[0] === $bestKey[0] && $k[1] > $bestKey[1])) {
                    $best = $n;
                    $bestKey = $k;
                }
            }
            $used = [];
            foreach ($G['adj'][$best] as $nb) {
                if (isset($color[$nb])) $used[$color[$nb]] = true;
            }
            $c = self::smallestFreeColor($used);
            $color[$best] = $c;
            $order[] = $best;
            unset($uncolored[$best]);
            foreach ($G['adj'][$best] as $nb) {
                if (isset($uncolored[$nb])) $sat[$nb][$c] = true;
            }
        }
        $elapsed = (hrtime(true) - $t0) / 1e6;
        return [
            'color_of' => $color,
            'n_colors' => count(array_unique($color)),
            'time_ms' => $elapsed,
            'order' => $order,
        ];
    }

    private static function inventarisRuang(array $data, string $ruang): array
    {
        return $data['sumber_daya']['inventaris_lab'][$ruang] ?? [];
    }

    private static function barisJadwal(array $sesi, array $data, string $hari, int $slot, int $color): array
    {
        return [
            'id_sesi' => $sesi['id_sesi'],
            'mata_kuliah' => $sesi['mata_kuliah'] ?? '',
            'kelas' => $sesi['kelas'] ?? '',
            'dosen' => $sesi['dosen'] ?? '',
            'asisten' => $sesi['asisten'] ?? [],
            'ruang_lab' => $sesi['ruang_lab'] ?? '',
            'peralatan_lab' => $sesi['peralatan_lab'] ?? [],
            'inventaris_ruang_lab' => self::inventarisRuang($data, $sesi['ruang_lab'] ?? ''),
            'hari' => $hari,
            'slot' => $slot,
            'warna_graph' => $color,
        ];
    }

    private static function sortJadwal(array &$jadwal, array $hari): void
    {
        usort($jadwal, function ($a, $b) use ($hari) {
            $ia = array_search($a['hari'], $hari, true);
            $ib = array_search($b['hari'], $hari, true);
            $ia = $ia === false ? 99 : $ia;
            $ib = $ib === false ? 99 : $ib;
            return [$ia, $a['slot']] <=> [$ib, $b['slot']];
        });
    }

    /** Pemetaan langsung warna -> slot (jadwal dipadatkan). */
    public static function mapColorsToSchedule(array $colorOf, array $data): array
    {
        $hari = $data['hari'] ?? HARI_DEFAULT;
        $sph = (int)($data['slot_per_hari'] ?? 10);
        $total = count($hari) * $sph;
        $byId = [];
        foreach ($data['sesi_praktikum'] as $s) $byId[$s['id_sesi']] = $s;
        $jadwal = [];
        $feasible = true;
        foreach ($colorOf as $id => $c) {
            if ($c >= $total) {
                $feasible = false;
                $h = 'TIDAK MUAT';
                $sl = -1;
            } else {
                $h = $hari[intdiv($c, $sph)];
                $sl = ($c % $sph) + 1;
            }
            $jadwal[] = self::barisJadwal($byId[$id], $data, $h, $sl, $c);
        }
        self::sortJadwal($jadwal, $hari);
        return [$jadwal, $feasible];
    }

    /**
     * Distribusi PENUH ke seluruh slot (Senin-Jumat penuh), proporsional
     * per kelompok warna (largest remainder). Aman secara constraint karena
     * sesi satu warna = independent set, dan warna berbeda tak pernah digabung.
     */
    public static function distributeFullSchedule(array $colorOf, array $data): array
    {
        $hari = $data['hari'] ?? HARI_DEFAULT;
        $sph = (int)($data['slot_per_hari'] ?? 10);
        $total = count($hari) * $sph;

        $groups = [];
        foreach ($colorOf as $id => $c) $groups[$c][] = $id;
        ksort($groups);
        $colors = array_keys($groups);
        $k = count($colors);
        $n = count($colorOf);
        if ($k === 0) return [[], true];
        if ($k > $total) return self::mapColorsToSchedule($colorOf, $data);

        $sizes = array_map(fn($c) => count($groups[$c]), $colors);
        $alloc = [];
        for ($i = 0; $i < $k; $i++) {
            $exact = $sizes[$i] / $n * $total;
            $alloc[$i] = min($sizes[$i], max(1, (int)$exact));
        }
        $remaining = $total - array_sum($alloc);
        $guard = 0;
        // bila total sesi < total slot, berhenti saat semua grup penuh
        $cap = array_sum($sizes);
        while ($remaining > 0 && array_sum($alloc) < $cap && $guard < 100000) {
            $idx = $guard % $k;
            if ($alloc[$idx] < $sizes[$idx]) {
                $alloc[$idx]++;
                $remaining--;
            }
            $guard++;
        }
        // jika alokasi melebihi total (k kecil tapi min 1), pangkas dari grup terbesar
        while (array_sum($alloc) > $total) {
            $mx = array_keys($alloc, max($alloc))[0];
            $alloc[$mx]--;
        }

        $byId = [];
        foreach ($data['sesi_praktikum'] as $s) $byId[$s['id_sesi']] = $s;
        $jadwal = [];
        $cursor = 0;
        foreach ($colors as $gi => $c) {
            $nslot = max(1, $alloc[$gi]);
            $targets = range($cursor, $cursor + $nslot - 1);
            $cursor += $nslot;
            foreach ($groups[$c] as $idx => $id) {
                $si = $targets[$idx % count($targets)];
                $jadwal[] = self::barisJadwal($byId[$id], $data, $hari[intdiv($si, $sph)], ($si % $sph) + 1, $c);
            }
        }
        self::sortJadwal($jadwal, $hari);
        return [$jadwal, true];
    }

    /** Hitung pelanggaran (pasangan sesi bentrok di hari+slot yang sama). */
    public static function validateSchedule(array $jadwal): int
    {
        $by = [];
        foreach ($jadwal as $s) $by[$s['hari'] . '|' . $s['slot']][] = $s;
        $v = 0;
        foreach ($by as $list) {
            $m = count($list);
            for ($i = 0; $i < $m; $i++)
                for ($j = $i + 1; $j < $m; $j++)
                    if (self::konflik($list[$i], $list[$j])) $v++;
        }
        return $v;
    }

    /** Jalankan kedua algoritma + metrik, seperti evaluate.py. */
    public static function evaluate(array $data): array
    {
        $G = self::buildConflictGraph($data);
        $n = count($G['nodes']);
        $e = count($G['edges']);
        $maxE = $n * ($n - 1) / 2;
        $total = count($data['hari'] ?? HARI_DEFAULT) * (int)($data['slot_per_hari'] ?? 10);
        $degs = array_map('count', $G['adj']);

        $res = ['greedy' => self::greedy($G), 'dsatur' => self::dsatur($G)];
        $out = [
            'node' => $n,
            'edge' => $e,
            'densitas' => $maxE > 0 ? round($e / $maxE, 4) : 0,
            'derajat_max' => $degs ? max($degs) : 0,
            'derajat_rata' => $degs ? round(array_sum($degs) / count($degs), 2) : 0,
            'total_slot' => $total,
        ];
        foreach ($res as $algo => $r) {
            [$jadwal] = self::distributeFullSchedule($r['color_of'], $data);
            $terisi = count(array_unique(array_map(fn($s) => $s['hari'] . '|' . $s['slot'], $jadwal)));
            $out[$algo] = [
                'warna' => $r['n_colors'],
                'waktu_ms' => round($r['time_ms'], 4),
                'slot_terisi' => $terisi,
                'feasible' => $r['n_colors'] <= $total,
                'pelanggaran' => self::validateSchedule($jadwal),
            ];
        }
        $g = $out['greedy']['warna'];
        $out['efisiensi_dsatur'] = $g > 0 ? round(($g - $out['dsatur']['warna']) / $g * 100, 2) : 0;
        return $out;
    }
}
