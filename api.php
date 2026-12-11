<?php
/**
 * api.php
 * =======
 * Backend JSON untuk seluruh aplikasi. Semua lewat ?action=...
 *
 *  Dataset (data mentah, format = data_level{n}.json versi Python)
 *    GET  datasets                         daftar dataset + ringkasan
 *    GET  dataset_get&id=ID                isi lengkap dataset
 *    POST dataset_save&id=ID   (body JSON) timpa dataset (backup otomatis)
 *    POST dataset_create       (body JSON) {id,nama,mode:empty|generate|copy,source,level,cfg,seed}
 *    POST dataset_delete&id=ID             hapus dataset (+jadwal), disalin ke backup
 *    POST dataset_import&id=ID (multipart file) impor file JSON
 *    GET  dataset_export&id=ID             unduh JSON
 *
 *  Algoritma (sisi server, port scheduler.py)
 *    GET  run&id=ID&algo=greedy|dsatur&mode=full|compact
 *    GET  evaluate                         bandingkan Greedy vs DSATUR semua dataset
 *
 *  Jadwal (hasil coloring / editor)
 *    GET  jadwal_get&id=ID
 *    POST jadwal_save&id=ID    (body JSON) {algoritma, mode, jadwal:[...]}
 *    POST jadwal_delete&id=ID
 *    GET  jadwal_export&id=ID&format=json|csv
 *
 *  RFID (peminjaman alat)
 *    GET  rfid_scan&id=ID&rfid=TAG&tanggal=YYYY-MM-DD&jam=HH:MM   cek izin pinjam + jadwal alat
 *    POST rfid_assign&id=ID   (body JSON) {alat, rfid, force}       rekam/hapus RFID sebuah alat
 *    GET  rfid_lookup&id=ID&rfid=TAG                                cari pemilik tag
 *    GET  rfid_log  |  POST rfid_log_clear                          riwayat scan
 */
require_once __DIR__ . '/config.php';
require_once __DIR__ . '/lib/GraphColoring.php';
require_once __DIR__ . '/lib/DataGenerator.php';
require_once __DIR__ . '/lib/Rfid.php';

function out($arr, int $code = 200): void
{
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($arr, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['ok' => false, 'error' => $msg], $code); }
function body_json()
{
    $raw = file_get_contents('php://input');
    $d = json_decode($raw, true);
    if ($d === null && trim($raw) !== 'null') fail('Body bukan JSON yang valid');
    return $d;
}
function need_post(): void { if ($_SERVER['REQUEST_METHOD'] !== 'POST') fail('Method harus POST', 405); }
function need_id(): string
{
    $id = $_GET['id'] ?? '';
    if (!valid_id($id)) fail('ID dataset tidak valid (huruf, angka, _ atau -)');
    return $id;
}
function load_dataset(string $id): array
{
    $d = read_json(dataset_path($id));
    if (!is_array($d)) fail("Dataset '{$id}' tidak ditemukan", 404);
    return $d;
}

/** Normalisasi & validasi struktur dataset sebelum disimpan. */
function normalize_dataset(array $d): array
{
    $d['hari'] = array_values(array_filter(array_map('trim', $d['hari'] ?? HARI_DEFAULT), 'strlen'));
    if (!$d['hari']) fail('Daftar hari tidak boleh kosong');
    $d['slot_per_hari'] = max(1, min(30, (int)($d['slot_per_hari'] ?? 10)));
    $jm = (string)($d['jam_mulai'] ?? '07:00');
    $d['jam_mulai'] = preg_match('/^\d{1,2}:\d{2}$/', $jm) ? Rfid::fmt(Rfid::toMin($jm)) : '07:00';
    $d['durasi_slot_menit'] = max(5, min(240, (int)($d['durasi_slot_menit'] ?? 60)));
    $d['total_slot_tersedia'] = count($d['hari']) * $d['slot_per_hari'];
    $sd = $d['sumber_daya'] ?? [];
    foreach (['dosen', 'asisten', 'ruang_lab', 'peralatan_lab'] as $k) {
        $sd[$k] = array_values(array_unique(array_filter(array_map('strval', $sd[$k] ?? []), 'strlen')));
    }
    $sd['inventaris_lab'] = is_array($sd['inventaris_lab'] ?? null) ? $sd['inventaris_lab'] : [];
    // RFID alat portable: hanya untuk alat yang masih ada, tag dinormalisasi
    $ra = [];
    foreach ((array)($sd['rfid_alat'] ?? []) as $alat => $tag) {
        $tag = Rfid::normTag((string)$tag);
        if ($tag !== '' && in_array($alat, $sd['peralatan_lab'], true)) $ra[$alat] = $tag;
    }
    $sd['rfid_alat'] = $ra ?: (object)[];
    if (array_is_list($sd['inventaris_lab'])) $sd['inventaris_lab'] = (object)[];
    $d['sumber_daya'] = $sd;

    $seen = [];
    $sesi = [];
    foreach ($d['sesi_praktikum'] ?? [] as $i => $s) {
        $id = trim((string)($s['id_sesi'] ?? ''));
        if ($id === '') fail("Sesi ke-" . ($i + 1) . " tidak memiliki id_sesi");
        if (isset($seen[$id])) fail("id_sesi '{$id}' duplikat");
        $seen[$id] = true;
        $sesi[] = [
            'id_sesi' => $id,
            'mata_kuliah' => (string)($s['mata_kuliah'] ?? ''),
            'kelas' => (string)($s['kelas'] ?? ''),
            'dosen' => (string)($s['dosen'] ?? ''),
            'asisten' => array_values(array_map('strval', (array)($s['asisten'] ?? []))),
            'ruang_lab' => (string)($s['ruang_lab'] ?? ''),
            'peralatan_lab' => array_values(array_map('strval', (array)($s['peralatan_lab'] ?? []))),
            'durasi_slot' => max(1, (int)($s['durasi_slot'] ?? 1)),
        ];
    }
    $d['sesi_praktikum'] = $sesi;
    return $d;
}

if (!function_exists('array_is_list')) {
    function array_is_list(array $a): bool { return $a === [] || array_keys($a) === range(0, count($a) - 1); }
}

$action = $_GET['action'] ?? '';

switch ($action) {

    case 'datasets':
        out(['ok' => true, 'datasets' => list_datasets(), 'active' => active_dataset()]);

    case 'dataset_get': {
        $id = need_id();
        out(['ok' => true, 'id' => $id, 'data' => load_dataset($id)]);
    }

    case 'dataset_save': {
        need_post();
        $id = need_id();
        if (!file_exists(dataset_path($id))) fail('Dataset tidak ditemukan', 404);
        $d = body_json();
        if (!is_array($d)) fail('Body harus objek dataset');
        $d = normalize_dataset($d);
        write_json(dataset_path($id), $d);
        out(['ok' => true, 'message' => 'Dataset tersimpan', 'data' => $d]);
    }

    case 'dataset_create': {
        need_post();
        $b = body_json() ?: [];
        $id = $b['id'] ?? '';
        if (!valid_id($id)) fail('ID dataset tidak valid (huruf, angka, _ atau -)');
        if (file_exists(dataset_path($id))) fail("Dataset '{$id}' sudah ada");
        $mode = $b['mode'] ?? 'empty';
        if ($mode === 'copy') {
            $src = $b['source'] ?? '';
            if (!valid_id($src)) fail('Sumber tidak valid');
            $d = load_dataset($src);
        } elseif ($mode === 'generate') {
            $lv = (int)($b['level'] ?? 0);
            $cfg = DataGenerator::LEVEL_CONFIG[$lv] ?? null;
            $c = $b['cfg'] ?? [];
            $cfg = [
                'n_sesi' => max(1, min(500, (int)($c['n_sesi'] ?? $cfg['n_sesi'] ?? 50))),
                'n_dosen' => max(1, min(200, (int)($c['n_dosen'] ?? $cfg['n_dosen'] ?? 14))),
                'n_asisten' => max(2, min(200, (int)($c['n_asisten'] ?? $cfg['n_asisten'] ?? 20))),
                'n_ruang' => max(1, min(60, (int)($c['n_ruang'] ?? $cfg['n_ruang'] ?? 8))),
                'n_alat' => max(3, min(200, (int)($c['n_alat'] ?? $cfg['n_alat'] ?? 14))),
            ];
            $seed = isset($b['seed']) && $b['seed'] !== '' ? (int)$b['seed'] : null;
            $prefix = preg_replace('/[^A-Za-z0-9]/', '', $b['prefix'] ?? '') ?: ($lv ? "L{$lv}" : 'S');
            $d = DataGenerator::generate($cfg, $seed, $prefix, $lv ?: null, DataGenerator::DESKRIPSI[$lv] ?? 'Data acak kustom');
        } else {
            $d = [
                'level' => null, 'deskripsi_level' => '', 'hari' => HARI_DEFAULT, 'slot_per_hari' => 10,
                'sumber_daya' => ['dosen' => [], 'asisten' => [], 'ruang_lab' => [], 'peralatan_lab' => [], 'inventaris_lab' => []],
                'sesi_praktikum' => [],
            ];
        }
        if (!empty($b['nama'])) $d['nama_dataset'] = (string)$b['nama'];
        if (isset($b['deskripsi']) && $b['deskripsi'] !== '') $d['deskripsi_level'] = (string)$b['deskripsi'];
        $d = normalize_dataset($d);
        write_json(dataset_path($id), $d, false);
        out(['ok' => true, 'id' => $id, 'message' => "Dataset '{$id}' dibuat"]);
    }

    case 'dataset_delete': {
        need_post();
        $id = need_id();
        $stamp = date('Ymd_His');
        foreach (['datasets' => dataset_path($id), 'jadwal' => jadwal_path($id)] as $sub => $p) {
            if (file_exists($p)) {
                copy($p, BACKUP_DIR . "/deleted_{$sub}_{$id}_{$stamp}.json");
                unlink($p);
            }
        }
        out(['ok' => true, 'message' => "Dataset '{$id}' dihapus (salinan ada di data/backup)"]);
    }

    case 'dataset_import': {
        need_post();
        $id = need_id();
        if (empty($_FILES['file']['tmp_name'])) fail('File tidak diunggah');
        $raw = file_get_contents($_FILES['file']['tmp_name']);
        if (substr($raw, 0, 3) === "\xEF\xBB\xBF") $raw = substr($raw, 3);
        $d = json_decode($raw, true);
        if (!is_array($d) || !isset($d['sesi_praktikum'])) fail('File bukan dataset yang valid (butuh field sesi_praktikum)');
        $exists = file_exists(dataset_path($id));
        if ($exists && empty($_POST['overwrite'])) fail("Dataset '{$id}' sudah ada. Centang 'timpa' untuk menimpa.");
        $d = normalize_dataset($d);
        write_json(dataset_path($id), $d);
        out(['ok' => true, 'id' => $id, 'message' => "Dataset '{$id}' diimpor (" . count($d['sesi_praktikum']) . " sesi)"]);
    }

    case 'dataset_export': {
        $id = need_id();
        $p = dataset_path($id);
        if (!file_exists($p)) fail('Tidak ditemukan', 404);
        header('Content-Type: application/json; charset=utf-8');
        header("Content-Disposition: attachment; filename=\"{$id}.json\"");
        readfile($p);
        exit;
    }

    case 'run': {
        $id = need_id();
        $algo = $_GET['algo'] ?? 'dsatur';
        $mode = $_GET['mode'] ?? 'full';
        $d = load_dataset($id);
        $G = GraphColoring::buildConflictGraph($d);
        $r = $algo === 'greedy' ? GraphColoring::greedy($G) : GraphColoring::dsatur($G);
        [$jadwal, $feasible] = $mode === 'compact'
            ? GraphColoring::mapColorsToSchedule($r['color_of'], $d)
            : GraphColoring::distributeFullSchedule($r['color_of'], $d);
        out([
            'ok' => true,
            'algo' => $algo,
            'mode' => $mode,
            'node' => count($G['nodes']),
            'edge' => count($G['edges']),
            'n_colors' => $r['n_colors'],
            'time_ms' => round($r['time_ms'], 4),
            'order' => $r['order'],
            'color_of' => $r['color_of'],
            'feasible' => $feasible,
            'pelanggaran' => GraphColoring::validateSchedule($jadwal),
            'jadwal' => $jadwal,
        ]);
    }

    case 'evaluate': {
        $rows = [];
        foreach (list_datasets() as $ds) {
            $d = read_json(dataset_path($ds['id']));
            if (!$d || empty($d['sesi_praktikum'])) continue;
            $e = GraphColoring::evaluate($d);
            $e['id'] = $ds['id'];
            $e['nama'] = $ds['nama'];
            $rows[] = $e;
        }
        out(['ok' => true, 'rows' => $rows]);
    }

    case 'jadwal_get': {
        $id = need_id();
        $d = load_dataset($id);
        $j = read_json(jadwal_path($id));
        // dukung format lama (array polos hasil Python) maupun format baru (objek + meta)
        if (is_array($j) && array_is_list($j)) $j = ['algoritma' => 'impor', 'mode' => '-', 'jadwal' => $j];
        out([
            'ok' => true,
            'id' => $id,
            'hari' => $d['hari'] ?? HARI_DEFAULT,
            'slot_per_hari' => (int)($d['slot_per_hari'] ?? 10),
            'slot_jam' => Rfid::slotRanges($d),
            'sesi' => $d['sesi_praktikum'] ?? [],
            'inventaris_lab' => $d['sumber_daya']['inventaris_lab'] ?? [],
            'meta' => $j ? array_diff_key($j, ['jadwal' => 1]) : null,
            'jadwal' => $j['jadwal'] ?? null,
        ]);
    }

    case 'jadwal_save': {
        need_post();
        $id = need_id();
        load_dataset($id);
        $b = body_json();
        $jadwal = $b['jadwal'] ?? null;
        if (!is_array($jadwal)) fail('Field jadwal harus array');
        foreach ($jadwal as $i => $s) {
            if (!isset($s['id_sesi'], $s['hari'], $s['slot'])) fail("Baris {$i} tidak memiliki id_sesi/hari/slot");
        }
        $old = read_json(jadwal_path($id));
        $meta = [
            'dataset' => $id,
            'algoritma' => $b['algoritma'] ?? ($old['algoritma'] ?? 'manual'),
            'mode' => $b['mode'] ?? ($old['mode'] ?? '-'),
            'jumlah_warna' => $b['jumlah_warna'] ?? ($old['jumlah_warna'] ?? null),
            'dibuat' => (!empty($b['baru']) || empty($old['dibuat'])) ? date('Y-m-d H:i:s') : $old['dibuat'],
            'diubah' => date('Y-m-d H:i:s'),
            'pelanggaran' => GraphColoring::validateSchedule($jadwal),
            'jadwal' => array_values($jadwal),
        ];
        write_json(jadwal_path($id), $meta);
        out(['ok' => true, 'message' => 'Jadwal tersimpan (' . count($jadwal) . ' sesi, ' . $meta['pelanggaran'] . ' bentrok)', 'pelanggaran' => $meta['pelanggaran']]);
    }

    case 'jadwal_delete': {
        need_post();
        $id = need_id();
        if (file_exists(jadwal_path($id))) {
            copy(jadwal_path($id), BACKUP_DIR . "/deleted_jadwal_{$id}_" . date('Ymd_His') . '.json');
            unlink(jadwal_path($id));
        }
        out(['ok' => true, 'message' => 'Jadwal dihapus']);
    }

    case 'jadwal_export': {
        $id = need_id();
        $j = read_json(jadwal_path($id));
        if (!$j) fail('Jadwal belum ada', 404);
        $rows = array_is_list($j) ? $j : ($j['jadwal'] ?? []);
        if (($_GET['format'] ?? 'json') === 'csv') {
            header('Content-Type: text/csv; charset=utf-8');
            header("Content-Disposition: attachment; filename=\"jadwal_{$id}.csv\"");
            $fh = fopen('php://output', 'w');
            fwrite($fh, "\xEF\xBB\xBF");
            $cols = ['id_sesi', 'mata_kuliah', 'kelas', 'dosen', 'asisten', 'ruang_lab', 'peralatan_lab', 'hari', 'slot', 'warna_graph'];
            fputcsv($fh, $cols);
            foreach ($rows as $r) {
                fputcsv($fh, array_map(fn($c) => is_array($r[$c] ?? '') ? implode('; ', $r[$c]) : ($r[$c] ?? ''), $cols));
            }
            fclose($fh);
        } else {
            header('Content-Type: application/json; charset=utf-8');
            header("Content-Disposition: attachment; filename=\"jadwal_{$id}.json\"");
            // ekspor sebagai array polos, kompatibel dengan output Python
            echo json_encode($rows, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        }
        exit;
    }

    case 'rfid_scan': {
        $id = need_id();
        $d = load_dataset($id);
        $tag = trim((string)($_GET['rfid'] ?? ''));
        if ($tag === '') fail('RFID kosong');
        $tgl = preg_match('/^\d{4}-\d{2}-\d{2}$/', $_GET['tanggal'] ?? '') ? $_GET['tanggal'] : date('Y-m-d');
        $jam = preg_match('/^\d{1,2}:\d{2}$/', $_GET['jam'] ?? '') ? $_GET['jam'] : date('H:i');
        $r = Rfid::scan($d, read_json(jadwal_path($id)), $tag, $tgl, $jam);
        // log riwayat scan (maks 500 terakhir)
        $logPath = DATA_DIR . '/rfid_log.json';
        $log = read_json($logPath) ?: [];
        array_unshift($log, [
            'waktu_scan' => date('Y-m-d H:i:s'), 'dataset' => $id, 'rfid' => $r['rfid'],
            'tanggal' => $r['tanggal'], 'jam' => $r['jam'], 'hari' => $r['hari'], 'slot' => $r['slot'],
            'objek' => $r['pemilik'] ? ($r['pemilik']['alat'] ?? ($r['pemilik']['nama_alat'] . ' @ ' . $r['pemilik']['ruang'])) : null,
            'diizinkan' => $r['diizinkan'], 'alasan' => $r['alasan'],
        ]);
        write_json($logPath, array_slice($log, 0, 500), false);
        out(['ok' => true] + $r);
    }

    case 'rfid_lookup': {
        $id = need_id();
        $d = load_dataset($id);
        $tag = Rfid::normTag((string)($_GET['rfid'] ?? ''));
        out(['ok' => true, 'rfid' => $tag, 'pemilik' => Rfid::lookup($d, $tag)]);
    }

    case 'rfid_assign': {
        need_post();
        $id = need_id();
        $d = load_dataset($id);
        $b = body_json() ?: [];
        $alat = (string)($b['alat'] ?? '');
        if (!in_array($alat, $d['sumber_daya']['peralatan_lab'] ?? [], true)) fail('Alat tidak ditemukan');
        $tag = Rfid::normTag((string)($b['rfid'] ?? ''));
        $ra = (array)($d['sumber_daya']['rfid_alat'] ?? []);
        if ($tag === '') {
            unset($ra[$alat]);
        } else {
            $own = Rfid::lookup($d, $tag);
            if ($own && !($own['jenis'] === 'alat' && $own['alat'] === $alat)) {
                $desc = $own['jenis'] === 'alat' ? "alat {$own['alat']}" : "inventaris {$own['nama_alat']} di {$own['ruang']}";
                if ($own['jenis'] !== 'alat' || empty($b['force'])) {
                    out(['ok' => false, 'error' => "RFID {$tag} sudah dipakai oleh {$desc}", 'conflict' => $own], 409);
                }
                unset($ra[$own['alat']]); // pindahkan tag dari alat lain
            }
            $ra[$alat] = $tag;
        }
        $d['sumber_daya']['rfid_alat'] = $ra;
        $d = normalize_dataset($d);
        write_json(dataset_path($id), $d);
        out(['ok' => true, 'message' => $tag ? "RFID {$tag} direkam untuk {$alat}" : "RFID {$alat} dihapus", 'data' => $d]);
    }

    case 'jadwal_alat': {
        $id = need_id();
        $d = load_dataset($id);
        $alat = (string)($_GET['alat'] ?? '');
        $jadwal = Rfid::jadwalTerkini($d, read_json(jadwal_path($id)));
        out(['ok' => true, 'alat' => $alat, 'rfid' => $d['sumber_daya']['rfid_alat'][$alat] ?? null,
            'hari' => $d['hari'] ?? HARI_DEFAULT, 'slot_jam' => Rfid::slotRanges($d),
            'jadwal' => Rfid::jadwalAlat($d, $jadwal, $alat)]);
    }

    case 'rfid_log': {
        $log = read_json(DATA_DIR . '/rfid_log.json') ?: [];
        $id = $_GET['id'] ?? '';
        if (valid_id($id)) $log = array_values(array_filter($log, fn($l) => $l['dataset'] === $id));
        out(['ok' => true, 'log' => array_slice($log, 0, (int)($_GET['limit'] ?? 50))]);
    }

    case 'rfid_log_clear': {
        need_post();
        write_json(DATA_DIR . '/rfid_log.json', [], false);
        out(['ok' => true, 'message' => 'Riwayat scan dibersihkan']);
    }

    default:
        fail('Action tidak dikenal');
}
