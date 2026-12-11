<?php $pageScripts = ['page-evaluasi.js']; ?>
<div class="toolbar">
    <div class="callout" style="flex:1;min-width:300px"><?= icon('info') ?><div>Kedua algoritma dijalankan di server (PHP) pada <b>seluruh dataset</b>, setara <code>evaluate.py</code>. Jadwal akhir memakai distribusi penuh, lalu divalidasi ulang terhadap bentrok sumber daya.</div></div>
</div>
<div class="toolbar">
    <span class="spacer"></span>
    <button class="btn" id="btnCsv"><?= icon('download', 16) ?> Unduh CSV</button>
    <button class="btn btn-primary" id="btnRun"><?= icon('refresh', 16) ?> Jalankan ulang</button>
</div>
<div class="grid grid-2">
    <div class="card"><div class="card-head"><h3><?= icon('chart', 16) ?> Jumlah warna (slot unik) per dataset</h3></div><div class="chart-box" id="chColors"></div></div>
    <div class="card"><div class="card-head"><h3><?= icon('chart', 16) ?> Waktu eksekusi (ms) per dataset</h3></div><div class="chart-box" id="chTime"></div></div>
</div>
<div class="card mt">
    <div class="card-head"><h3><?= icon('list', 16) ?> Tabel evaluasi</h3></div>
    <div class="card-body flush table-wrap"><table class="tbl" id="tbl"><tbody><tr><td class="muted">Memuat…</td></tr></tbody></table></div>
</div>
