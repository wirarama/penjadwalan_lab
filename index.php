<?php
/**
 * index.php
 * =========
 * Router + layout utama (sidebar navigasi). Halaman ada di folder pages/,
 * dipanggil lewat index.php?p=<nama>.
 */
require_once __DIR__ . '/config.php';

$menu = [
    'Ikhtisar' => [
        'dashboard' => ['Dashboard', 'dashboard'],
    ],
    'Manajemen Data' => [
        'dataset' => ['Dataset', 'database'],
        'dosen' => ['Dosen', 'user'],
        'asisten' => ['Asisten', 'users'],
        'ruang' => ['Ruang Lab', 'door'],
        'alat' => ['Peralatan Lab', 'tool'],
        'sesi' => ['Sesi Praktikum', 'list'],
    ],
    'Penjadwalan' => [
        'coloring' => ['Graph Coloring', 'graph'],
        'editor' => ['Editor Jadwal', 'calendar'],
        'evaluasi' => ['Evaluasi Algoritma', 'chart'],
    ],
    'Peminjaman Alat' => [
        'rfid' => ['Scan RFID', 'rfid'],
    ],
];
$pageFile = [
    'dashboard' => 'dashboard', 'dataset' => 'dataset', 'dosen' => 'sumber_daya', 'asisten' => 'sumber_daya',
    'ruang' => 'ruang', 'alat' => 'sumber_daya', 'sesi' => 'sesi', 'coloring' => 'coloring',
    'editor' => 'editor', 'evaluasi' => 'evaluasi', 'rfid' => 'rfid',
];

$p = $_GET['p'] ?? 'dashboard';
if (!isset($pageFile[$p])) $p = 'dashboard';
$title = 'Dashboard';
foreach ($menu as $items) if (isset($items[$p])) $title = $items[$p][0];

$datasets = list_datasets();
$active = active_dataset();
$activeInfo = null;
foreach ($datasets as $d) if ($d['id'] === $active) $activeInfo = $d;
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title><?= h($title) ?> · <?= h(APP_NAME) ?></title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%230d9488' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M9 3h6'/><path d='M10 3v6.5L4.6 18.2A2 2 0 0 0 6.3 21h11.4a2 2 0 0 0 1.7-2.8L14 9.5V3'/></svg>">
<link rel="stylesheet" href="assets/css/app.css?v=<?= filemtime(__DIR__ . '/assets/css/app.css') ?>">
</head>
<body class="page-<?= h($p) ?>">
<aside class="sidebar" id="sidebar">
    <a class="brand" href="index.php">
        <span class="brand-logo"><?= icon('flask', 22) ?></span>
        <span class="brand-text">
            <strong><?= h(APP_NAME) ?></strong>
            <small>Penjadwalan Praktikum</small>
        </span>
    </a>

    <div class="ds-switch">
        <label for="dsSelect">Dataset aktif</label>
        <select id="dsSelect">
            <?php foreach ($datasets as $d): ?>
                <option value="<?= h($d['id']) ?>" <?= $d['id'] === $active ? 'selected' : '' ?>>
                    <?= h($d['nama']) ?> · <?= $d['jumlah_sesi'] ?> sesi
                </option>
            <?php endforeach; ?>
            <?php if (!$datasets): ?><option value="">(belum ada dataset)</option><?php endif; ?>
        </select>
    </div>

    <nav class="nav">
        <?php foreach ($menu as $group => $items): ?>
            <div class="nav-group"><?= h($group) ?></div>
            <?php foreach ($items as $key => [$label, $ic]): ?>
                <a class="nav-link <?= $key === $p ? 'active' : '' ?>" href="index.php?p=<?= $key ?>">
                    <?= icon($ic) ?><span><?= h($label) ?></span>
                </a>
            <?php endforeach; ?>
        <?php endforeach; ?>
    </nav>

    <div class="sidebar-foot">
        <span class="pulse"></span> Penyimpanan JSON · tanpa database
    </div>
</aside>

<div class="sidebar-backdrop" id="sidebarBackdrop"></div>

<main class="main">
    <header class="topbar">
        <button class="icon-btn menu-btn" id="menuBtn" title="Menu"><?= icon('menu') ?></button>
        <div class="topbar-title">
            <div class="crumb"><?= h(APP_TITLE) ?></div>
            <h1><?= h($title) ?></h1>
        </div>
        <div class="topbar-right">
            <?php if ($activeInfo): ?>
                <span class="chip chip-ds" title="Dataset aktif"><?= icon('database', 14) ?> <?= h($activeInfo['id']) ?></span>
                <span class="chip"><?= count($activeInfo['hari']) ?> hari × <?= (int)$activeInfo['slot_per_hari'] ?> slot</span>
            <?php endif; ?>
        </div>
    </header>

    <section class="content" id="content">
        <?php if (!$active && !in_array($p, ['dataset', 'dashboard'])): ?>
            <div class="empty-state">
                <?= icon('database', 40) ?>
                <h3>Belum ada dataset</h3>
                <p>Buat atau impor dataset terlebih dahulu.</p>
                <a class="btn btn-primary" href="index.php?p=dataset"><?= icon('plus') ?> Kelola Dataset</a>
            </div>
        <?php else: include __DIR__ . '/pages/' . $pageFile[$p] . '.php'; endif; ?>
    </section>
</main>

<div class="toast-wrap" id="toastWrap"></div>

<div class="modal-overlay hidden" id="modal">
    <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-head">
            <h3 id="modalTitle">Judul</h3>
            <button class="icon-btn" data-close-modal title="Tutup"><?= icon('x') ?></button>
        </div>
        <div class="modal-body" id="modalBody"></div>
        <div class="modal-foot" id="modalFoot"></div>
    </div>
</div>

<script>
window.APP = {
    dataset: <?= json_encode($active) ?>,
    page: <?= json_encode($p) ?>,
    datasets: <?= json_encode($datasets, JSON_UNESCAPED_UNICODE) ?>,
    icons: <?= json_encode(array_combine(
        $ics = ['edit', 'trash', 'plus', 'x', 'check', 'alert', 'info', 'save', 'copy', 'download', 'search', 'calendar', 'graph', 'door', 'user', 'users', 'tool', 'flask', 'chart', 'atom', 'database', 'refresh', 'list', 'wand', 'undo', 'filter', 'printer', 'upload', 'rfid', 'scan', 'clock'],
        array_map(fn($i) => icon($i, 16), $ics)
    )) ?>
};
</script>
<script src="assets/js/core.js?v=<?= filemtime(__DIR__ . '/assets/js/core.js') ?>"></script>
<?php foreach ($pageScripts ?? [] as $s): ?>
<script src="assets/js/<?= $s ?>?v=<?= @filemtime(__DIR__ . '/assets/js/' . $s) ?>"></script>
<?php endforeach; ?>
</body>
</html>
