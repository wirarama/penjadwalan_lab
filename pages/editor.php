<?php $pageScripts = ['coloring.js', 'page-editor.js']; ?>
<div class="toolbar">
    <div class="search-box"><?= icon('search', 16) ?><input class="input" id="q" placeholder="Cari mata kuliah, dosen, ruang, ID…"></div>
    <select class="input" id="fltType" style="width:auto">
        <option value="">Sorot: semua</option>
        <option value="dosen">per Dosen</option>
        <option value="asisten">per Asisten</option>
        <option value="ruang_lab">per Ruang Lab</option>
        <option value="peralatan_lab">per Peralatan</option>
        <option value="mata_kuliah">per Mata Kuliah</option>
    </select>
    <select class="input hidden" id="fltVal" style="width:auto;max-width:240px"></select>
    <select class="input" id="colorBy" style="width:auto" title="Warna kartu">
        <option value="mk">Warna: mata kuliah</option>
        <option value="graph">Warna: warna graph</option>
        <option value="ruang">Warna: ruang lab</option>
    </select>
    <span class="spacer"></span>
    <button class="btn" id="btnUndo" title="Batalkan pemindahan terakhir (Ctrl+Z)" disabled><?= icon('undo', 16) ?> Undo</button>
    <button class="btn" id="btnReload" title="Muat ulang dari file"><?= icon('refresh', 16) ?> Muat ulang</button>
    <div class="row" style="gap:6px">
        <a class="btn" id="btnExpJson" title="Unduh JSON (format Python)"><?= icon('download', 16) ?> JSON</a>
        <a class="btn" id="btnExpCsv" title="Unduh CSV"><?= icon('download', 16) ?> CSV</a>
        <button class="btn" onclick="window.print()" title="Cetak"><?= icon('printer', 16) ?></button>
    </div>
    <button class="btn btn-primary" id="btnSave"><?= icon('save', 16) ?> Simpan</button>
</div>

<div id="editorRoot">
    <div class="card"><div class="empty-state">Memuat jadwal…</div></div>
</div>
