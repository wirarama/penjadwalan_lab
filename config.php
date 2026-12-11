<?php
/**
 * config.php
 * ==========
 * Konfigurasi & helper bersama aplikasi Penjadwalan Lab.
 * Seluruh data disimpan sebagai file JSON (tanpa database), dengan format
 * yang sama persis seperti versi Python (coloring_graph_python):
 *   data/datasets/<id>.json  -> data mentah (sumber daya + sesi praktikum)
 *   data/jadwal/<id>.json    -> jadwal hasil coloring / hasil editor
 *   data/backup/             -> salinan otomatis sebelum file ditimpa
 */

// Zona waktu lokal untuk log scan & cap waktu (php.ini XAMPP default Europe/Berlin).
// Komputer ini UTC+8 -> WITA. Ganti ke 'Asia/Jakarta' (WIB) atau 'Asia/Jayapura' (WIT) bila perlu.
date_default_timezone_set('Asia/Makassar');
define('APP_NAME', 'LabSched');
define('APP_TITLE', 'Sistem Penjadwalan Praktikum Laboratorium');
define('DATA_DIR', __DIR__ . '/data');
define('DATASET_DIR', DATA_DIR . '/datasets');
define('JADWAL_DIR', DATA_DIR . '/jadwal');
define('BACKUP_DIR', DATA_DIR . '/backup');
define('HARI_DEFAULT', ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat']);

foreach ([DATASET_DIR, JADWAL_DIR, BACKUP_DIR] as $d) {
    if (!is_dir($d)) @mkdir($d, 0775, true);
}

/** Validasi id dataset (nama file tanpa .json). */
function valid_id($id): bool
{
    return is_string($id) && preg_match('/^[A-Za-z0-9_\-]{1,60}$/', $id) === 1;
}

function dataset_path(string $id): string { return DATASET_DIR . "/{$id}.json"; }
function jadwal_path(string $id): string { return JADWAL_DIR . "/{$id}.json"; }

function read_json(string $path)
{
    if (!file_exists($path)) return null;
    $raw = file_get_contents($path);
    // buang BOM jika ada
    if (substr($raw, 0, 3) === "\xEF\xBB\xBF") $raw = substr($raw, 3);
    return json_decode($raw, true);
}

function write_json(string $path, $data, bool $backup = true): void
{
    if ($backup && file_exists($path)) {
        $stamp = date('Ymd_His');
        $base = basename($path, '.json');
        $sub = basename(dirname($path));
        @copy($path, BACKUP_DIR . "/{$sub}_{$base}_{$stamp}.json");
        prune_backups("{$sub}_{$base}_", 15);
    }
    file_put_contents(
        $path,
        json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
        LOCK_EX
    );
}

/** Simpan hanya N backup terbaru per file agar folder tidak membengkak. */
function prune_backups(string $prefix, int $keep): void
{
    $files = glob(BACKUP_DIR . '/' . $prefix . '*.json') ?: [];
    if (count($files) <= $keep) return;
    sort($files);
    foreach (array_slice($files, 0, count($files) - $keep) as $f) @unlink($f);
}

/** Daftar dataset beserta ringkasannya. */
function list_datasets(): array
{
    $out = [];
    foreach (glob(DATASET_DIR . '/*.json') ?: [] as $f) {
        $id = basename($f, '.json');
        if (!valid_id($id)) continue;
        $d = read_json($f);
        if (!is_array($d)) continue;
        $sd = $d['sumber_daya'] ?? [];
        $out[] = [
            'id' => $id,
            'nama' => $d['nama_dataset'] ?? ($d['level'] ?? null ? "Level " . $d['level'] : $id),
            'deskripsi' => $d['deskripsi_level'] ?? '',
            'level' => $d['level'] ?? null,
            'jumlah_sesi' => count($d['sesi_praktikum'] ?? []),
            'jumlah_dosen' => count($sd['dosen'] ?? []),
            'jumlah_asisten' => count($sd['asisten'] ?? []),
            'jumlah_ruang' => count($sd['ruang_lab'] ?? []),
            'jumlah_alat' => count($sd['peralatan_lab'] ?? []),
            'hari' => $d['hari'] ?? HARI_DEFAULT,
            'slot_per_hari' => $d['slot_per_hari'] ?? 10,
            'punya_jadwal' => file_exists(jadwal_path($id)),
            'diubah' => date('Y-m-d H:i', filemtime($f)),
        ];
    }
    usort($out, fn($a, $b) => strnatcasecmp($a['id'], $b['id']));
    return $out;
}

/** Dataset aktif disimpan di cookie agar konsisten di semua halaman. */
function active_dataset(): ?string
{
    $id = $_COOKIE['lab_dataset'] ?? '';
    if (valid_id($id) && file_exists(dataset_path($id))) return $id;
    $all = list_datasets();
    return $all[0]['id'] ?? null;
}

function h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

/** Ikon SVG inline (gaya garis) supaya tidak bergantung CDN/internet. */
function icon(string $name, int $size = 18): string
{
    $p = [
        'dashboard' => '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
        'flask' => '<path d="M9 3h6"/><path d="M10 3v6.5L4.6 18.2A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.8L14 9.5V3"/><path d="M7.5 15h9"/>',
        'database' => '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
        'user' => '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
        'users' => '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.8"/><path d="M16 14.2a5 5 0 0 1 6 4.8"/>',
        'door' => '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="15" cy="12" r="1"/>',
        'tool' => '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
        'list' => '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
        'graph' => '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><circle cx="12" cy="10" r="2"/><path d="M7 7.2l3.3 2M17 7.2l-3.3 2M12 12v3.5M6.3 8.2l4.6 7.8M17.7 8.2l-4.6 7.8"/>',
        'calendar' => '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M3 9.5h18M8 3v3M16 3v3"/><path d="M7.5 13.5h2M11 13.5h2M14.5 13.5h2M7.5 17h2M11 17h2"/>',
        'chart' => '<path d="M3 21h18"/><rect x="5" y="11" width="3" height="7" rx=".5"/><rect x="10.5" y="6" width="3" height="12" rx=".5"/><rect x="16" y="13" width="3" height="5" rx=".5"/>',
        'plus' => '<path d="M12 5v14M5 12h14"/>',
        'edit' => '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
        'trash' => '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
        'save' => '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M7 21v-7h10v7"/>',
        'refresh' => '<path d="M20 11a8 8 0 0 0-14.6-4.5L3 9"/><path d="M3 4v5h5"/><path d="M4 13a8 8 0 0 0 14.6 4.5L21 15"/><path d="M21 20v-5h-5"/>',
        'play' => '<path d="M7 4.5v15l12-7.5z"/>',
        'pause' => '<path d="M8 5v14M16 5v14"/>',
        'step' => '<path d="M6 4.5v15l9-7.5z"/><path d="M18 5v14"/>',
        'download' => '<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>',
        'upload' => '<path d="M12 20V9M7 14l5-5 5 5M4 4h16"/>',
        'copy' => '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
        'check' => '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
        'x' => '<path d="M6 6l12 12M18 6L6 18"/>',
        'search' => '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
        'alert' => '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.5"/>',
        'info' => '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
        'atom' => '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(120 12 12)"/>',
        'chip' => '<rect x="6" y="6" width="12" height="12" rx="1.5"/><rect x="9.5" y="9.5" width="5" height="5"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
        'menu' => '<path d="M4 6h16M4 12h16M4 18h16"/>',
        'wand' => '<path d="M15 4V2M15 10V8M11 6h2M17 6h2"/><path d="M3 21l11-11 2 2L5 23z" transform="translate(0 -2)"/>',
        'undo' => '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
        'filter' => '<path d="M3 5h18l-7 8.5V20l-4-2v-4.5z"/>',
        'shuffle' => '<path d="M3 7h3c4 0 6 10 10 10h5M18 14l3 3-3 3M3 17h3c1.6 0 2.8-1.5 3.9-3.3M14 7.8C14.8 7.3 15.4 7 16 7h5M18 4l3 3-3 3"/>',
        'rfid' => '<rect x="2.5" y="6" width="13" height="12" rx="2"/><path d="M6 10h4M6 13h6"/><path d="M18.5 8.5a5 5 0 0 1 0 7M21 6a8.5 8.5 0 0 1 0 12"/>',
        'scan' => '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M7 12h10"/>',
        'clock' => '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        'printer' => '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="1.5"/><path d="M7 14h10v7H7z"/>',
    ];
    $d = $p[$name] ?? $p['info'];
    return '<svg class="ic" width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' . $d . '</svg>';
}
