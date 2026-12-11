/**
 * page-coloring.js — halaman Graph Coloring (Greedy vs DSATUR) + animasi.
 */
(async () => {
    const $ = s => document.querySelector(s);
    const state = { algo: "both", mode: "full", logAlgo: "dsatur", t: 0, playing: false, timer: null };
    let data, G, layout, results = {}, views = {};

    try {
        data = await Core.loadDataset();
    } catch (e) { Core.toast(e.message, "err"); return; }

    if (!data.sesi_praktikum.length) {
        $("#algoGrid").innerHTML = `<div class="card" style="grid-column:1/-1"><div class="empty-state">${Core.icon("list")}<h3>Belum ada sesi praktikum</h3><p>Tambahkan sesi di menu <a href="index.php?p=sesi">Sesi Praktikum</a>.</p></div></div>`;
        return;
    }

    G = Coloring.buildConflictGraph(data.sesi_praktikum);
    const total = data.hari.length * data.slot_per_hari;

    // statistik graph
    const n = G.n, m = G.edges.length, dens = n > 1 ? m / (n * (n - 1) / 2) : 0;
    const degs = G.adj.map(a => a.length);
    const reasonCount = { dosen: 0, asisten: 0, ruang: 0, alat: 0 };
    G.edges.forEach(e => e[2].forEach(r => reasonCount[r]++));
    $("#graphStats").innerHTML = [
        ["graph", n, "Node (sesi praktikum)", ""],
        ["alert", m, "Edge (pasangan konflik)", "c4"],
        ["chart", dens.toFixed(3), "Densitas graph", "c2"],
        ["atom", `${Math.max(0, ...degs)} / ${(degs.reduce((a, b) => a + b, 0) / n).toFixed(1)}`, "Derajat maks / rata-rata", "c3"],
    ].map(([ic, v, l, c]) => `<div class="card stat"><div class="stat-ic ${c}">${Core.icon(ic) || Core.icon("info")}</div><div><div class="stat-val">${v}</div><div class="stat-lbl">${l}</div></div></div>`).join("");
    $("#graphStats").insertAdjacentHTML("afterend",
        `<div class="row mt small muted">Sumber konflik: <span class="tag tag-violet">dosen ${reasonCount.dosen}</span><span class="tag tag-blue">asisten ${reasonCount.asisten}</span><span class="tag tag-teal">ruang ${reasonCount.ruang}</span><span class="tag tag-amber">alat ${reasonCount.alat}</span> · Kapasitas ${data.hari.length} hari × ${data.slot_per_hari} slot = <b>${total}</b> slot</div>`);

    // layout dihitung sekali dan dibagi kedua view (agar bisa dibandingkan)
    layout = GraphLayout.compute(G);
    results.greedy = Coloring.greedy(G);
    results.dsatur = Coloring.dsatur(G);

    document.querySelectorAll(".algo-card").forEach(card => {
        const algo = card.dataset.algo;
        views[algo] = new GraphView(card.querySelector("[data-box]"), G, layout, {
            hari: data.hari, sph: data.slot_per_hari,
            onNodeMove: () => Object.values(views).forEach(v => v.positions()),
        });
    });

    const activeAlgos = () => state.algo === "both" ? ["greedy", "dsatur"] : [state.algo];

    function render() {
        const t = state.t;
        Object.values(views).forEach(v => { v.opts.compact = state.mode === "compact"; });
        activeAlgos().forEach(algo => {
            const r = results[algo];
            const color = new Array(G.n).fill(-1);
            const upto = Math.min(t, r.steps.length);
            for (let i = 0; i < upto; i++) color[r.steps[i].node] = r.steps[i].color;
            const cur = upto > 0 && upto < r.steps.length ? r.steps[upto - 1].node : -1;
            views[algo].setColors(color, cur);
            const card = document.querySelector(`.algo-card[data-algo=${algo}]`);
            const used = new Set(color.filter(c => c >= 0)).size;
            card.querySelector("[data-m=warna]").textContent = upto ? used : "–";
            card.querySelector("[data-m=waktu]").textContent = upto === r.steps.length ? r.time.toFixed(3) + " ms" : "–";
            card.querySelector("[data-m=langkah]").textContent = `${upto}/${r.steps.length}`;
            const done = upto === r.steps.length;
            if (done) {
                const sch = scheduleOf(algo);
                const v = Coloring.validateSchedule(sch.jadwal);
                const el = card.querySelector("[data-m=viol]");
                el.textContent = v;
                el.style.color = v ? "var(--danger)" : "var(--ok)";
            } else card.querySelector("[data-m=viol]").textContent = "–";
            renderLegend(card, algo, color);
            card.querySelector(".btn-use").disabled = !done;
        });
        $("#prog").style.width = (Math.min(t, G.n) / G.n * 100) + "%";
        renderLog();
    }

    function renderLegend(card, algo, color) {
        const lg = card.querySelector("[data-legend]");
        const cnt = {};
        color.forEach(c => { if (c >= 0) cnt[c] = (cnt[c] || 0) + 1; });
        const keys = Object.keys(cnt).map(Number).sort((a, b) => a - b);
        if (!keys.length) { lg.innerHTML = `<span class="muted small">Belum ada node berwarna.</span>`; return; }
        const label = c => state.mode === "compact" ? Core.slotLabel(c, data.hari, data.slot_per_hari) : `Kelompok ${c + 1}`;
        lg.innerHTML = keys.map(c => `<span class="lg" data-c="${c}" title="${cnt[c]} sesi"><i class="sw" style="background:${Core.color(c)}"></i>W${c} · ${Core.esc(label(c))} <b>(${cnt[c]})</b></span>`).join("");
        lg.querySelectorAll(".lg").forEach(el => el.addEventListener("click", () => {
            const c = +el.dataset.c;
            const on = el.classList.toggle("on");
            lg.querySelectorAll(".lg").forEach(o => { if (o !== el) o.classList.remove("on"); });
            views[algo].highlightColor(on ? c : undefined);
        }));
    }

    function renderLog() {
        const r = results[state.logAlgo];
        const upto = Math.min(state.t, r.steps.length);
        const box = $("#logBox");
        if (!upto) { box.innerHTML = `<div class="muted">Belum ada langkah. Klik <b>Langkah</b>, <b>Animasi</b>, atau <b>Jalankan</b>.</div>`; return; }
        const start = Math.max(0, upto - 300);
        let html = start ? `<div class="muted">… ${start} langkah sebelumnya disembunyikan</div>` : "";
        for (let i = start; i < upto; i++) {
            const s = r.steps[i];
            const id = G.ids[s.node];
            const extra = state.logAlgo === "dsatur" ? `sat=${s.saturation} deg=${s.degree}` : `deg=${s.degree}`;
            html += `<div>#${String(i + 1).padStart(3, "0")} <span class="k">${Core.esc(id)}</span> ${extra} tetangga=[${s.used.join(",")}] → <span class="c">warna ${s.color}</span></div>`;
        }
        box.innerHTML = html;
        box.scrollTop = box.scrollHeight;
    }

    function scheduleOf(algo) {
        const color = results[algo].color;
        return state.mode === "compact"
            ? Coloring.mapColorsToSchedule(G, color, data)
            : Coloring.distributeFullSchedule(G, color, data);
    }

    function stop() {
        state.playing = false;
        clearInterval(state.timer);
        $("#btnPlay").innerHTML = `<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 4.5v15l12-7.5z"/></svg> <span>Animasi</span>`;
    }
    function play() {
        if (state.t >= G.n) state.t = 0;
        state.playing = true;
        $("#btnPlay").innerHTML = `<svg class="ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 5v14M16 5v14"/></svg> <span>Jeda</span>`;
        const tick = () => {
            state.t++;
            render();
            if (state.t >= G.n) stop();
        };
        const interval = () => Math.round(1000 / +$("#speed").value);
        state.timer = setInterval(tick, interval());
        $("#speed").oninput = () => { if (state.playing) { clearInterval(state.timer); state.timer = setInterval(tick, interval()); } };
    }

    $("#btnPlay").addEventListener("click", () => state.playing ? stop() : play());
    $("#btnStep").addEventListener("click", () => { stop(); if (state.t < G.n) state.t++; render(); });
    $("#btnReset").addEventListener("click", () => { stop(); state.t = 0; render(); });
    $("#btnRun").addEventListener("click", () => {
        stop();
        // jalankan ulang untuk mengukur waktu eksekusi segar
        results.greedy = Coloring.greedy(G);
        results.dsatur = Coloring.dsatur(G);
        state.t = G.n;
        render();
        const g = results.greedy.nColors, d = results.dsatur.nColors;
        Core.toast(`Greedy: ${g} warna · DSATUR: ${d} warna` + (g > 0 ? ` · efisiensi DSATUR ${((g - d) / g * 100).toFixed(1)}%` : ""));
    });

    function bindSeg(id, key, cb) {
        document.querySelectorAll(`#${id} button`).forEach(b => b.addEventListener("click", () => {
            document.querySelectorAll(`#${id} button`).forEach(o => o.classList.toggle("on", o === b));
            state[key] = b.dataset.v;
            cb && cb();
        }));
    }
    bindSeg("segAlgo", "algo", () => {
        document.querySelectorAll(".algo-card").forEach(c => c.classList.toggle("hidden", state.algo !== "both" && c.dataset.algo !== state.algo));
        $("#algoGrid").classList.toggle("single", state.algo !== "both");
        if (state.algo !== "both") {
            state.logAlgo = state.algo;
            document.querySelectorAll("#segLog button").forEach(o => o.classList.toggle("on", o.dataset.v === state.algo));
        }
        render();
    });
    bindSeg("segMode", "mode", render);
    bindSeg("segLog", "logAlgo", renderLog);

    // Simpan hasil sebagai jadwal
    document.querySelectorAll(".btn-use").forEach(btn => btn.addEventListener("click", async () => {
        const algo = btn.dataset.algo;
        const sch = scheduleOf(algo);
        const ds = window.APP.datasets.find(d => d.id === window.APP.dataset);
        const nama = algo === "dsatur" ? "DSATUR" : "Sequential Greedy";
        if (ds && ds.punya_jadwal) {
            const ok = await Core.confirm(`Dataset <b>${Core.esc(window.APP.dataset)}</b> sudah punya jadwal. Timpa dengan hasil <b>${nama}</b> (${results[algo].nColors} warna, mode ${state.mode === "full" ? "distribusi penuh" : "padat"})?<br><span class="muted small">Jadwal lama otomatis dicadangkan di data/backup.</span>`, { ok: "Timpa jadwal" });
            if (!ok) return;
        }
        if (!sch.feasible) Core.toast("Perhatian: jumlah warna melebihi kapasitas slot, sebagian sesi ditandai TIDAK MUAT.", "warn", 5000);
        try {
            const r = await Core.api("jadwal_save", { id: window.APP.dataset }, {
                jadwal: sch.jadwal, algoritma: nama, mode: state.mode, jumlah_warna: results[algo].nColors, baru: true,
            });
            if (ds) ds.punya_jadwal = true;
            Core.modal({
                title: "Jadwal tersimpan",
                body: `<div class="callout">${Core.icon("check")}<div>${Core.esc(r.message)}. Buka <b>Editor Jadwal</b> untuk melihat dan menggeser sesi secara manual.</div></div>`,
                buttons: [{ label: "Tutup" }, { label: Core.icon("calendar") + " Buka Editor", cls: "btn-primary", onClick: () => { location.href = "index.php?p=editor"; } }],
            });
        } catch (e) { Core.toast(e.message, "err"); }
    }));

    // Verifikasi silang hasil JS vs PHP
    $("#btnVerify").addEventListener("click", async () => {
        try {
            const out = [];
            for (const algo of ["greedy", "dsatur"]) {
                const r = await Core.api("run", { id: window.APP.dataset, algo, mode: state.mode });
                const same = G.ids.every((id, i) => r.color_of[id] === results[algo].color[i]);
                out.push(`<tr><td>${algo === "dsatur" ? "DSATUR" : "Greedy"}</td><td class="num">${results[algo].nColors}</td><td class="num">${r.n_colors}</td><td class="num">${r.time_ms} ms</td><td class="num">${r.pelanggaran}</td><td>${same ? '<span class="tag tag-green">identik</span>' : '<span class="tag tag-red">berbeda</span>'}</td></tr>`);
            }
            Core.modal({
                title: "Verifikasi JavaScript vs PHP",
                body: `<p class="muted" style="margin-top:0">Algoritma yang sama dijalankan di server (lib/GraphColoring.php) lalu dibandingkan warna tiap node dengan hasil di browser.</p>
                <div class="table-wrap"><table class="tbl"><thead><tr><th>Algoritma</th><th class="num">Warna (JS)</th><th class="num">Warna (PHP)</th><th class="num">Waktu PHP</th><th class="num">Bentrok PHP</th><th>Pewarnaan</th></tr></thead><tbody>${out.join("")}</tbody></table></div>`,
                buttons: [{ label: "Tutup" }],
            });
        } catch (e) { Core.toast(e.message, "err"); }
    });

    render();
})();
