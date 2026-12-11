<?php
$pageScripts = $p === 'alat' ? ['rfid.js', 'page-resource.js'] : ['page-resource.js'];
$info = [
    'dosen' => ['Dosen pengampu', 'user', 'Setiap sesi praktikum diampu tepat 1 dosen. Dua sesi dengan dosen sama tidak boleh di slot yang sama.'],
    'asisten' => ['Asisten praktikum', 'users', 'Setiap sesi dibantu 1–2 asisten. Asisten yang sama tidak bisa berada di dua sesi pada slot yang sama.'],
    'alat' => ['Peralatan lab (portable)', 'tool', 'Peralatan portable dipesan per sesi (1–3 unit). Alat yang sama tidak bisa dipakai dua sesi sekaligus. Rekam tag RFID tiap alat dengan USB scanner lewat tombol scan, dipakai untuk peminjaman di menu Scan RFID.'],
    'ruang' => ['Ruang laboratorium', 'door', 'Setiap sesi memakai 1 ruang lab. Inventaris tetap (RFID) hanya informasi aset — tidak memengaruhi konflik.'],
][$p];
?>
<div class="callout" style="margin-bottom:16px"><?= icon('info') ?><div><?= h($info[2]) ?></div></div>
<div class="toolbar">
    <div class="search-box"><?= icon('search', 16) ?><input class="input" id="q" placeholder="Cari…"></div>
    <span class="muted small" id="countLbl"></span>
    <span class="spacer"></span>
    <?php if ($p === 'alat'): ?>
    <button class="btn" id="btnFindRfid" title="Scan tag untuk menemukan alat dan jadwalnya"><?= icon('scan', 16) ?> Scan cari alat</button>
    <button class="btn" id="btnRandRfid" title="Isi RFID acak untuk alat yang belum punya tag (simulasi)"><?= icon('shuffle', 16) ?> RFID acak</button>
    <?php endif; ?>
    <button class="btn" id="btnBulk"><?= icon('list', 16) ?> Tambah massal</button>
    <button class="btn btn-primary" id="btnAdd"><?= icon('plus', 16) ?> Tambah</button>
</div>
<div class="card">
    <div class="card-head"><h3><?= icon($info[1], 16) ?> <?= h($info[0]) ?></h3></div>
    <div class="card-body flush table-wrap"><table class="tbl" id="tbl"></table></div>
</div>
