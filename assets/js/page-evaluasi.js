/**
 * page-evaluasi.js — perbandingan Greedy vs DSATUR di semua dataset (evaluate.py versi web).
 */
(() => {
    const $ = s => document.querySelector(s);
    const C_G = "#f59e0b", C_D = "#0d9488";
    let rows = [];

    async function run() {
        $("#tbl").innerHTML = `<tbody><tr><td class="muted">Menjalankan algoritma…</td></tr></tbody>`;
        try {
            rows = (await Core.api("evaluate")).rows;
            render();
        } catch (e) { Core.toast(e.message, "err"); }
    }

    function barChart(el, key, unit) {
        const W = 560, H = 260, pl = 44, pb = 46, pt = 24, pr = 12;
        const max = Math.max(1e-9, ...rows.flatMap(r => [r.greedy[key], r.dsatur[key]])) * 1.15;
        const cw = (W - pl - pr) / Math.max(1, rows.length), bw = Math.min(28, cw / 3);
        const y = v => pt + (H - pt - pb) * (1 - v / max);
        let s = `<svg viewBox="0 0 ${W} ${H}" width="100%">`;
        for (let i = 0; i <= 4; i++) {
            const v = max / 4 * i, yy = y(v);
            s += `<line x1="${pl}" x2="${W - pr}" y1="${yy}" y2="${yy}" stroke="#e8eef2"/><text x="${pl - 6}" y="${yy + 4}" text-anchor="end">${key === "warna" ? Math.round(v) : v.toFixed(2)}</text>`;
        }
        rows.forEach((r, i) => {
            const cx = pl + cw * i + cw / 2;
            [[r.greedy[key], C_G, -1], [r.dsatur[key], C_D, 1]].forEach(([v, c, side]) => {
                const x = cx + (side < 0 ? -bw - 2 : 2);
                s += `<rect x="${x}" y="${y(v)}" width="${bw}" height="${H - pb - y(v)}" rx="4" fill="${c}"><title>${v}${unit}</title></rect>`;
                s += `<text x="${x + bw / 2}" y="${y(v) - 5}" text-anchor="middle" style="font-weight:600">${key === "warna" ? v : v.toFixed(2)}</text>`;
            });
            const lbl = r.nama.length > 14 ? r.nama.slice(0, 13) + "…" : r.nama;
            s += `<text x="${cx}" y="${H - pb + 16}" text-anchor="middle">${Core.esc(lbl)}</text><text x="${cx}" y="${H - pb + 30}" text-anchor="middle" style="fill:#94a3b8">${r.node} sesi</text>`;
        });
        s += `<g transform="translate(${W - pr - 190},6)"><rect width="10" height="10" rx="2" fill="${C_G}"/><text x="15" y="9">Sequential Greedy</text><rect x="118" width="10" height="10" rx="2" fill="${C_D}"/><text x="133" y="9">DSATUR</text></g>`;
        el.innerHTML = s + "</svg>";
    }

    function render() {
        if (!rows.length) { $("#tbl").innerHTML = `<tbody><tr><td class="muted">Tidak ada dataset berisi sesi.</td></tr></tbody>`; return; }
        barChart($("#chColors"), "warna", " warna");
        barChart($("#chTime"), "waktu_ms", " ms");
        $("#tbl").innerHTML = `<thead><tr><th>Dataset</th><th class="num">Node</th><th class="num">Edge</th><th class="num">Densitas</th>
            <th class="num">Greedy warna</th><th class="num">Greedy ms</th><th class="num">Greedy slot</th><th class="num">Greedy bentrok</th>
            <th class="num">DSATUR warna</th><th class="num">DSATUR ms</th><th class="num">DSATUR slot</th><th class="num">DSATUR bentrok</th><th class="num">Efisiensi DSATUR</th></tr></thead><tbody>` +
            rows.map(r => `<tr><td><b>${Core.esc(r.nama)}</b><div class="small muted mono">${Core.esc(r.id)}</div></td>
              <td class="num">${r.node}</td><td class="num">${r.edge}</td><td class="num">${r.densitas.toFixed(3)}</td>
              <td class="num"><b>${r.greedy.warna}</b></td><td class="num">${r.greedy.waktu_ms}</td><td class="num">${r.greedy.slot_terisi}/${r.total_slot}</td><td class="num">${badge(r.greedy.pelanggaran)}</td>
              <td class="num"><b>${r.dsatur.warna}</b></td><td class="num">${r.dsatur.waktu_ms}</td><td class="num">${r.dsatur.slot_terisi}/${r.total_slot}</td><td class="num">${badge(r.dsatur.pelanggaran)}</td>
              <td class="num"><span class="tag ${r.efisiensi_dsatur > 0 ? "tag-green" : r.efisiensi_dsatur < 0 ? "tag-red" : ""}">${r.efisiensi_dsatur}%</span></td></tr>`).join("") + "</tbody>";
    }
    const badge = v => `<span class="tag ${v ? "tag-red" : "tag-green"}">${v}</span>`;

    $("#btnRun").addEventListener("click", run);
    $("#btnCsv").addEventListener("click", () => {
        const head = ["Dataset", "Jumlah Sesi (Node)", "Jumlah Konflik (Edge)", "Densitas Graph", "Greedy - Warna Minimum", "Greedy - Waktu (ms)", "Greedy - Slot Terisi", "Greedy - Pelanggaran",
            "DSATUR - Warna Minimum", "DSATUR - Waktu (ms)", "DSATUR - Slot Terisi", "DSATUR - Pelanggaran", "Efisiensi DSATUR (%)"];
        const lines = [head.join(",")].concat(rows.map(r => [r.id, r.node, r.edge, r.densitas, r.greedy.warna, r.greedy.waktu_ms, `${r.greedy.slot_terisi}/${r.total_slot}`, r.greedy.pelanggaran,
            r.dsatur.warna, r.dsatur.waktu_ms, `${r.dsatur.slot_terisi}/${r.total_slot}`, r.dsatur.pelanggaran, r.efisiensi_dsatur].join(",")));
        Core.download("tabel_evaluasi.csv", "﻿" + lines.join("\n"), "text/csv");
    });
    run();
})();
