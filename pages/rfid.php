<?php
require_once __DIR__ . '/../lib/Rfid.php';
$pageScripts = ['rfid.js', 'page-rfid.js'];
$dsd = read_json(dataset_path($active));
$simTags = [];
foreach ((array)($dsd['sumber_daya']['rfid_alat'] ?? []) as $a => $t) $simTags[] = ['tag' => $t, 'label' => "Alat · {$a}"];
foreach ((array)($dsd['sumber_daya']['inventaris_lab'] ?? []) as $r => $items)
    foreach ((array)$items as $it) $simTags[] = ['tag' => $it['rfid'], 'label' => "Inventaris · {$r} · {$it['nama_alat']}"];
?>
<script>
window.RFIDCFG = <?= json_encode([
    'hari' => $dsd['hari'] ?? HARI_DEFAULT,
    'slot' => Rfid::slotRanges($dsd),
    'durasi' => (int)($dsd['durasi_slot_menit'] ?? 60),
    'sim' => $simTags,
    'jumlahRfidAlat' => count((array)($dsd['sumber_daya']['rfid_alat'] ?? [])),
    'jumlahAlat' => count($dsd['sumber_daya']['peralatan_lab'] ?? []),
    'punyaJadwal' => file_exists(jadwal_path($active)),
], JSON_UNESCAPED_UNICODE) ?>;
</script>

<div class="rfid-layout">
    <div class="side-col">
        <div class="card">
            <div class="card-head"><h3><?= icon('clock', 16) ?> Waktu peminjaman</h3></div>
            <div class="card-body">
                <div class="seg" id="segWaktu" style="margin-bottom:14px">
                    <button data-v="now" class="on">Waktu sekarang</button>
                    <button data-v="manual">Pilih tanggal & jam</button>
                </div>
                <div class="form-grid">
                    <div class="field"><label for="tgl">Tanggal</label><input type="date" class="input" id="tgl"></div>
                    <div class="field"><label for="jam">Jam</label><input type="time" class="input" id="jam"></div>
                </div>
                <div class="when-box" id="whenBox"></div>
                <details class="small muted" style="margin-top:10px">
                    <summary style="cursor:pointer">Tabel jam slot</summary>
                    <div class="slot-table" id="slotTable"></div>
                    <div style="margin-top:6px">Ubah jam mulai & durasi slot di menu <a href="index.php?p=dataset">Dataset</a> → pengaturan.</div>
                </details>
            </div>
        </div>

        <div class="card mt">
            <div class="card-head"><h3><?= icon('scan', 16) ?> Uji tanpa scanner</h3></div>
            <div class="card-body">
                <div class="field">
                    <label>Ketik nomor RFID</label>
                    <div class="row" style="flex-wrap:nowrap"><input class="input mono" id="manualTag" placeholder="RFID-XXXXXXXXXXXX"><button class="btn" id="btnManual">Scan</button></div>
                </div>
                <div class="field" style="margin:0">
                    <label>Simulasi tag terdaftar</label>
                    <select class="input" id="simSel"><option value="">— pilih tag —</option></select>
                </div>
            </div>
        </div>
    </div>

    <div class="main-col">
        <div class="scan-zone" id="scanZone" title="Klik untuk mengaktifkan pembaca">
            <div class="scan-ic"><?= icon('rfid', 40) ?></div>
            <div>
                <b id="scanTitle">Siap menerima scan</b>
                <span id="scanSub">Tempelkan kartu / tag RFID ke USB scanner. Kolom input tersembunyi menangkap ketikan scanner secara otomatis.</span>
            </div>
            <span class="scan-state" id="scanState"><i></i> <span>aktif</span></span>
        </div>

        <div id="resultBox" class="mt"></div>

        <div class="card mt">
            <div class="card-head">
                <h3><?= icon('list', 16) ?> Riwayat scan</h3>
                <span class="spacer"></span>
                <button class="btn btn-sm btn-ghost" id="btnClearLog"><?= icon('trash', 14) ?> Bersihkan</button>
            </div>
            <div class="card-body flush table-wrap" style="max-height:300px"><table class="tbl" id="logTbl"></table></div>
        </div>
    </div>
</div>
