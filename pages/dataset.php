<?php $pageScripts = ['page-dataset.js']; ?>
<div class="toolbar">
    <div class="callout" style="flex:1;min-width:300px"><?= icon('info') ?><div>Setiap dataset adalah satu file JSON (format sama dengan <code>data_level{n}.json</code> versi Python) berisi hari, slot, sumber daya, dan sesi praktikum. Jadwal tersimpan terpisah per dataset.</div></div>
</div>
<div class="toolbar">
    <span class="spacer"></span>
    <button class="btn" id="btnImport"><?= icon('upload', 16) ?> Impor JSON</button>
    <button class="btn btn-primary" id="btnNew"><?= icon('plus', 16) ?> Dataset baru</button>
</div>
<div class="card">
    <div class="card-body flush table-wrap"><table class="tbl" id="tbl"></table></div>
</div>
