<?php $pageScripts = ['coloring.js', 'graph.js', 'page-coloring.js']; ?>
<div class="card">
    <div class="card-body">
        <div class="ctrl-panel">
            <div class="field">
                <label>Algoritma</label>
                <div class="seg" id="segAlgo">
                    <button data-v="both" class="on">Bandingkan keduanya</button>
                    <button data-v="greedy">Sequential Greedy</button>
                    <button data-v="dsatur">DSATUR</button>
                </div>
            </div>
            <div class="field">
                <label>Pemetaan warna → slot</label>
                <div class="seg" id="segMode">
                    <button data-v="full" class="on" title="Sebar kelompok warna ke seluruh slot (seperti distribute_full_schedule versi Python)">Distribusi penuh</button>
                    <button data-v="compact" title="Warna ke-k langsung = slot ke-k (map_colors_to_schedule)">Padat</button>
                </div>
            </div>
            <div class="field">
                <label for="speed">Kecepatan animasi</label>
                <input type="range" id="speed" class="speed" min="1" max="60" value="12">
            </div>
            <div class="row" style="margin-left:auto">
                <button class="btn" id="btnReset" title="Reset ke kondisi belum diwarnai"><?= icon('refresh', 16) ?> Reset</button>
                <button class="btn" id="btnStep" title="Satu langkah"><?= icon('step', 16) ?> Langkah</button>
                <button class="btn btn-accent" id="btnPlay"><?= icon('play', 16) ?> <span>Animasi</span></button>
                <button class="btn btn-primary" id="btnRun"><?= icon('wand', 16) ?> Jalankan</button>
            </div>
        </div>
    </div>
    <div class="progress"><i id="prog"></i></div>
</div>

<div class="grid grid-4 mt" id="graphStats"></div>

<div class="algo-grid mt" id="algoGrid">
    <?php foreach (['greedy' => ['Sequential Greedy Coloring', 'tag-amber', 'urutan alami'], 'dsatur' => ['DSATUR', 'tag-teal', 'saturasi tertinggi']] as $k => [$nm, $tg, $sub]): ?>
        <div class="card algo-card" data-algo="<?= $k ?>">
            <div class="card-head">
                <h3><?= icon('graph', 16) ?> <?= $nm ?> <span class="tag <?= $tg ?>" style="font-weight:600"><?= $sub ?></span></h3>
                <span class="spacer"></span>
                <button class="btn btn-sm btn-use" data-algo="<?= $k ?>" title="Simpan hasil ini sebagai jadwal dataset aktif"><?= icon('save', 14) ?> Jadikan jadwal</button>
            </div>
            <div class="metric-row">
                <div><b data-m="warna">–</b><span>Jumlah warna</span></div>
                <div><b data-m="waktu">–</b><span>Waktu</span></div>
                <div><b data-m="langkah">0</b><span>Langkah</span></div>
                <div><b data-m="viol">–</b><span>Bentrok jadwal</span></div>
            </div>
            <div class="graph-box" data-box></div>
            <div class="legend" data-legend><span class="muted small">Jalankan algoritma untuk melihat kelompok warna.</span></div>
        </div>
    <?php endforeach; ?>
</div>

<div class="grid grid-2 mt">
    <div class="card">
        <div class="card-head">
            <h3><?= icon('list', 16) ?> Jejak langkah algoritma</h3>
            <span class="spacer"></span>
            <div class="seg" id="segLog">
                <button data-v="greedy">Greedy</button>
                <button data-v="dsatur" class="on">DSATUR</button>
            </div>
        </div>
        <div class="log-box" id="logBox"><div class="muted">Belum ada langkah.</div></div>
    </div>
    <div class="card">
        <div class="card-head">
            <h3><?= icon('info', 16) ?> Cara kerja</h3>
            <span class="spacer"></span>
            <button class="btn btn-sm" id="btnVerify" title="Jalankan algoritma versi PHP di server dan bandingkan hasilnya"><?= icon('check', 14) ?> Verifikasi dengan PHP</button>
        </div>
        <div class="card-body" style="font-size:13px">
            <p style="margin-top:0"><b>Model graph.</b> Setiap <b>sesi praktikum</b> menjadi node. Dua sesi dihubungkan edge jika berbagi
                <span class="tag tag-violet">dosen</span> <span class="tag tag-blue">asisten</span> <span class="tag tag-teal">ruang lab</span>
                <span class="tag tag-amber">peralatan lab</span> sehingga tidak boleh berada di slot yang sama. <b>Warna</b> = slot waktu.</p>
            <p><b>Sequential Greedy</b> memproses node sesuai urutan data, memberi warna terkecil yang belum dipakai tetangganya.
                Cepat, tetapi hasilnya bergantung pada urutan.</p>
            <p><b>DSATUR</b> setiap iterasi memilih node belum berwarna dengan <i>saturation degree</i> tertinggi (banyaknya warna
                berbeda di tetangga), seri → derajat tertinggi. Node paling "terkekang" didahulukan sehingga umumnya butuh warna lebih sedikit.</p>
            <p style="margin-bottom:0" class="muted">Tips: arahkan kursor ke node untuk melihat tetangga, scroll untuk zoom, seret latar untuk menggeser,
                klik legenda warna untuk menyorot satu kelompok slot.</p>
        </div>
    </div>
</div>
