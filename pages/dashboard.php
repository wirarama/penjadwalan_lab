<?php
require_once __DIR__ . '/../lib/GraphColoring.php';
$d = $active ? read_json(dataset_path($active)) : null;
$ev = ($d && !empty($d['sesi_praktikum'])) ? GraphColoring::evaluate($d) : null;
$jad = $active ? read_json(jadwal_path($active)) : null;
if (is_array($jad) && isset($jad[0])) $jad = ['algoritma' => 'impor', 'jadwal' => $jad];

$beban = function ($key) use ($d) {
    $c = [];
    foreach ($d['sesi_praktikum'] ?? [] as $s) foreach ((array)$s[$key] as $v) if ($v !== '') $c[$v] = ($c[$v] ?? 0) + 1;
    arsort($c);
    return $c;
};
?>
<div class="hero">
    <div class="hero-art"><?= icon('atom', 170) ?></div>
    <h2>Penjadwalan praktikum dengan Graph Coloring</h2>
    <p>Sesi praktikum dimodelkan sebagai node, bentrok sumber daya (dosen, asisten, ruang, alat) sebagai edge, dan slot waktu sebagai warna.
        Bandingkan <b>Sequential Greedy</b> dan <b>DSATUR</b>, lalu rapikan hasilnya di editor jadwal.</p>
    <div class="row">
        <a class="btn btn-primary" href="index.php?p=coloring"><?= icon('graph', 16) ?> Jalankan algoritma</a>
        <a class="btn" href="index.php?p=editor"><?= icon('calendar', 16) ?> Editor jadwal</a>
        <a class="btn" href="index.php?p=dataset"><?= icon('database', 16) ?> Kelola dataset</a>
    </div>
</div>

<?php if (!$d): ?>
    <div class="card mt"><div class="empty-state"><?= icon('database', 40) ?><h3>Belum ada dataset</h3><p>Mulai dengan membuat dataset baru.</p><a class="btn btn-primary" href="index.php?p=dataset"><?= icon('plus') ?> Dataset baru</a></div></div>
<?php else:
    $sd = $d['sumber_daya'];
    $tiles = [
        ['list', count($d['sesi_praktikum']), 'Sesi praktikum', '', 'sesi'],
        ['user', count($sd['dosen']), 'Dosen', 'c3', 'dosen'],
        ['users', count($sd['asisten']), 'Asisten', 'c2', 'asisten'],
        ['door', count($sd['ruang_lab']), 'Ruang lab', 'c4', 'ruang'],
        ['tool', count($sd['peralatan_lab']), 'Peralatan', 'c5', 'alat'],
    ];
?>
    <div class="grid mt" style="grid-template-columns:repeat(5,minmax(0,1fr))">
        <?php foreach ($tiles as [$ic, $v, $l, $c, $href]): ?>
            <a class="card stat" href="index.php?p=<?= $href ?>" style="color:inherit">
                <div class="stat-ic <?= $c ?>"><?= icon($ic, 20) ?></div>
                <div><div class="stat-val"><?= $v ?></div><div class="stat-lbl"><?= $l ?></div></div>
            </a>
        <?php endforeach; ?>
    </div>

    <div class="grid grid-3 mt">
        <div class="card">
            <div class="card-head"><h3><?= icon('graph', 16) ?> Conflict graph</h3></div>
            <div class="card-body">
                <?php if ($ev): ?>
                    <div class="kv">
                        <span>Node (sesi)</span><b><?= $ev['node'] ?></b>
                        <span>Edge (konflik)</span><b><?= $ev['edge'] ?></b>
                        <span>Densitas</span><b><?= number_format($ev['densitas'], 3) ?></b>
                        <span>Derajat maks / rata-rata</span><b><?= $ev['derajat_max'] ?> / <?= $ev['derajat_rata'] ?></b>
                        <span>Kapasitas slot</span><b><?= $ev['total_slot'] ?></b>
                    </div>
                <?php else: ?><p class="muted">Belum ada sesi.</p><?php endif; ?>
            </div>
        </div>
        <div class="card">
            <div class="card-head"><h3><?= icon('chart', 16) ?> Greedy vs DSATUR</h3><span class="spacer"></span><a class="small" href="index.php?p=evaluasi">Detail →</a></div>
            <div class="card-body">
                <?php if ($ev):
                    $mx = max($ev['greedy']['warna'], $ev['dsatur']['warna'], 1); ?>
                    <?php foreach (['greedy' => 'Seq. Greedy', 'dsatur' => 'DSATUR'] as $k => $nm): ?>
                        <div class="bar-row"><span><?= $nm ?></span><div class="bar"><i style="width:<?= $ev[$k]['warna'] / $mx * 100 ?>%;<?= $k === 'greedy' ? 'background:linear-gradient(90deg,#f59e0b,#f97316)' : '' ?>"></i></div><b><?= $ev[$k]['warna'] ?></b></div>
                    <?php endforeach; ?>
                    <p class="small muted" style="margin:10px 0 0">Jumlah warna = slot unik minimum. DSATUR <b><?= $ev['efisiensi_dsatur'] >= 0 ? 'lebih hemat ' . $ev['efisiensi_dsatur'] . '%' : 'lebih boros ' . abs($ev['efisiensi_dsatur']) . '%' ?></b>
                        · waktu <?= $ev['greedy']['waktu_ms'] ?> ms vs <?= $ev['dsatur']['waktu_ms'] ?> ms (PHP).</p>
                <?php endif; ?>
            </div>
        </div>
        <div class="card">
            <div class="card-head"><h3><?= icon('calendar', 16) ?> Status jadwal</h3></div>
            <div class="card-body">
                <?php if ($jad):
                    $rows = $jad['jadwal'] ?? [];
                    $viol = GraphColoring::validateSchedule($rows);
                    $filled = count(array_unique(array_map(fn($s) => $s['hari'] . '|' . $s['slot'], $rows))); ?>
                    <div class="kv">
                        <span>Algoritma</span><b><?= h($jad['algoritma'] ?? '-') ?></b>
                        <span>Sesi terjadwal</span><b><?= count($rows) ?> / <?= count($d['sesi_praktikum']) ?></b>
                        <span>Slot terisi</span><b><?= $filled ?> / <?= $ev['total_slot'] ?? '-' ?></b>
                        <span>Bentrok</span><b style="color:<?= $viol ? 'var(--danger)' : 'var(--ok)' ?>"><?= $viol ?></b>
                        <span>Diubah</span><b class="small"><?= h($jad['diubah'] ?? '-') ?></b>
                    </div>
                    <a class="btn btn-sm mt" href="index.php?p=editor"><?= icon('calendar', 14) ?> Buka editor</a>
                <?php else: ?>
                    <p class="muted" style="margin-top:0">Dataset ini belum memiliki jadwal.</p>
                    <a class="btn btn-primary btn-sm" href="index.php?p=coloring"><?= icon('wand', 14) ?> Buat jadwal</a>
                <?php endif; ?>
            </div>
        </div>
    </div>

    <div class="grid grid-3 mt">
        <?php foreach (['dosen' => ['Beban dosen', 'user'], 'ruang_lab' => ['Pemakaian ruang lab', 'door'], 'peralatan_lab' => ['Permintaan peralatan', 'tool']] as $k => [$t, $ic]):
            $b = array_slice($beban($k), 0, 8, true);
            $mx = max($b ?: [1]); ?>
            <div class="card">
                <div class="card-head"><h3><?= icon($ic, 16) ?> <?= $t ?></h3><span class="spacer"></span><span class="small muted">jumlah sesi</span></div>
                <div class="card-body">
                    <?php foreach ($b as $name => $v): ?>
                        <div class="bar-row" title="<?= h($name) ?>"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><?= h(preg_replace('/^Dr\.\s*/', '', $name)) ?></span><div class="bar"><i style="width:<?= $v / $mx * 100 ?>%"></i></div><b><?= $v ?></b></div>
                    <?php endforeach; ?>
                    <?php if (!$b): ?><p class="muted">Belum ada data.</p><?php endif; ?>
                </div>
            </div>
        <?php endforeach; ?>
    </div>

    <div class="card mt">
        <div class="card-head"><h3><?= icon('flask', 16) ?> Alur kerja</h3></div>
        <div class="card-body">
            <ol class="steps grid grid-4" style="gap:6px 18px">
                <li><strong>Siapkan dataset</strong><span>Buat dari generator acak, salin, atau impor JSON versi Python.</span></li>
                <li><strong>Isi data master & sesi</strong><span>Dosen, asisten, ruang lab (+inventaris RFID), peralatan, lalu sesi praktikum.</span></li>
                <li><strong>Jalankan graph coloring</strong><span>Animasikan Greedy vs DSATUR, simpan hasil terbaik sebagai jadwal.</span></li>
                <li><strong>Rapikan di editor</strong><span>Geser sesi dengan drag & drop, bentrok ditandai otomatis, lalu ekspor.</span></li>
            </ol>
        </div>
    </div>
<?php endif; ?>
