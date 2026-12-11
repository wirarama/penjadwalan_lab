<?php $pageScripts = ['coloring.js', 'page-sesi.js']; ?>
<div class="toolbar">
    <div class="search-box"><?= icon('search', 16) ?><input class="input" id="q" placeholder="Cari ID, mata kuliah, dosen, ruang…"></div>
    <select class="input" id="fDosen" style="width:auto;max-width:220px"><option value="">Semua dosen</option></select>
    <select class="input" id="fRuang" style="width:auto"><option value="">Semua ruang</option></select>
    <span class="muted small" id="countLbl"></span>
    <span class="spacer"></span>
    <button class="btn btn-danger hidden" id="btnDelSel"><?= icon('trash', 16) ?> Hapus terpilih</button>
    <button class="btn btn-primary" id="btnAdd"><?= icon('plus', 16) ?> Tambah sesi</button>
</div>
<div class="card">
    <div class="card-head">
        <h3><?= icon('list', 16) ?> Sesi praktikum</h3>
        <span class="spacer"></span>
        <span class="small muted">Kolom <b>Konflik</b> = derajat node pada conflict graph</span>
    </div>
    <div class="card-body flush table-wrap" style="max-height:calc(100vh - 250px)"><table class="tbl" id="tbl"></table></div>
</div>
