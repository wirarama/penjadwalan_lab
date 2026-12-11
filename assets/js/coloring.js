/**
 * coloring.js
 * ===========
 * Port JavaScript dari scheduler.py (coloring_graph_python), berjalan di
 * browser untuk visualisasi langkah-demi-langkah. Hasilnya identik dengan
 * versi PHP (lib/GraphColoring.php) maupun Python.
 *
 *  - buildConflictGraph(sesi)  : node = sesi, edge = berbagi dosen/asisten/ruang/alat
 *  - greedy(G)                 : Sequential Greedy Coloring (urutan alami)
 *  - dsatur(G)                 : DSATUR (Brelaz 1979) — saturasi tertinggi, tie-break derajat
 *  - mapColorsToSchedule()     : warna -> (hari, slot) langsung / dipadatkan
 *  - distributeFullSchedule()  : sebar kelompok warna ke seluruh slot (Senin–Jumat penuh)
 *  - validateSchedule()        : hitung bentrok pada jadwal akhir (harus 0)
 */
const Coloring = (() => {

    function alasanKonflik(a, b) {
        const r = [];
        if (a.dosen && a.dosen === b.dosen) r.push("dosen");
        if (a.ruang_lab && a.ruang_lab === b.ruang_lab) r.push("ruang");
        const as = new Set(a.asisten || []);
        if ((b.asisten || []).some(x => as.has(x))) r.push("asisten");
        const al = new Set(a.peralatan_lab || []);
        if ((b.peralatan_lab || []).some(x => al.has(x))) r.push("alat");
        return r;
    }
    const konflik = (a, b) => alasanKonflik(a, b).length > 0;

    function buildConflictGraph(sesi) {
        const n = sesi.length;
        const ids = sesi.map(s => s.id_sesi);
        const adj = Array.from({ length: n }, () => []);
        const edges = [];
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                const r = alasanKonflik(sesi[i], sesi[j]);
                if (r.length) {
                    adj[i].push(j); adj[j].push(i);
                    edges.push([i, j, r]);
                }
            }
        }
        return { n, ids, sesi, adj, edges };
    }

    function smallestFree(used) {
        let c = 0;
        while (used.has(c)) c++;
        return c;
    }

    /**
     * Sequential Greedy Coloring: proses node sesuai urutan insersi,
     * beri warna terkecil yang belum dipakai tetangga yang sudah diwarnai.
     */
    function greedy(G) {
        const t0 = performance.now();
        const color = new Array(G.n).fill(-1);
        const steps = [];
        for (let v = 0; v < G.n; v++) {
            const used = new Set();
            for (const u of G.adj[v]) if (color[u] >= 0) used.add(color[u]);
            const c = smallestFree(used);
            color[v] = c;
            steps.push({ node: v, color: c, used: [...used].sort((a, b) => a - b), degree: G.adj[v].length });
        }
        const time = performance.now() - t0;
        return { color, steps, nColors: new Set(color).size, time };
    }

    /**
     * DSATUR: tiap iterasi pilih node belum berwarna dengan saturation degree
     * (jumlah warna berbeda pada tetangga) tertinggi; seri -> derajat tertinggi.
     */
    function dsatur(G) {
        const t0 = performance.now();
        const color = new Array(G.n).fill(-1);
        const degree = G.adj.map(a => a.length);
        const sat = Array.from({ length: G.n }, () => new Set());
        const uncolored = new Set([...Array(G.n).keys()]);
        const steps = [];
        while (uncolored.size) {
            let best = -1, bs = -1, bd = -1;
            for (const v of uncolored) {
                const s = sat[v].size, d = degree[v];
                if (s > bs || (s === bs && d > bd)) { best = v; bs = s; bd = d; }
            }
            const used = new Set();
            for (const u of G.adj[best]) if (color[u] >= 0) used.add(color[u]);
            const c = smallestFree(used);
            color[best] = c;
            uncolored.delete(best);
            for (const u of G.adj[best]) if (uncolored.has(u)) sat[u].add(c);
            steps.push({ node: best, color: c, used: [...used].sort((a, b) => a - b), saturation: bs, degree: bd });
        }
        const time = performance.now() - t0;
        return { color, steps, nColors: new Set(color).size, time };
    }

    function baris(s, data, hari, slot, c) {
        const inv = (data.sumber_daya && data.sumber_daya.inventaris_lab) || {};
        return {
            id_sesi: s.id_sesi, mata_kuliah: s.mata_kuliah, kelas: s.kelas, dosen: s.dosen,
            asisten: s.asisten || [], ruang_lab: s.ruang_lab, peralatan_lab: s.peralatan_lab || [],
            inventaris_ruang_lab: inv[s.ruang_lab] || [],
            hari, slot, warna_graph: c,
        };
    }
    function sortJadwal(j, hari) {
        j.sort((a, b) => {
            const ia = hari.indexOf(a.hari), ib = hari.indexOf(b.hari);
            return ((ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib)) || (a.slot - b.slot);
        });
        return j;
    }

    /** Pemetaan langsung warna k -> slot ke-k (jadwal dipadatkan). */
    function mapColorsToSchedule(G, color, data) {
        const hari = data.hari, sph = data.slot_per_hari, total = hari.length * sph;
        const j = [];
        let feasible = true;
        color.forEach((c, i) => {
            if (c >= total) { feasible = false; j.push(baris(G.sesi[i], data, "TIDAK MUAT", -1, c)); }
            else j.push(baris(G.sesi[i], data, hari[Math.floor(c / sph)], (c % sph) + 1, c));
        });
        return { jadwal: sortJadwal(j, hari), feasible };
    }

    /** Sebar kelompok warna secara proporsional ke seluruh slot (largest remainder). */
    function distributeFullSchedule(G, color, data) {
        const hari = data.hari, sph = data.slot_per_hari, total = hari.length * sph;
        const groups = new Map();
        color.forEach((c, i) => { if (!groups.has(c)) groups.set(c, []); groups.get(c).push(i); });
        const colors = [...groups.keys()].sort((a, b) => a - b);
        const k = colors.length, n = color.length;
        if (!k) return { jadwal: [], feasible: true };
        if (k > total) return mapColorsToSchedule(G, color, data);
        const sizes = colors.map(c => groups.get(c).length);
        const alloc = sizes.map(s => Math.min(s, Math.max(1, Math.floor(s / n * total))));
        let remaining = total - alloc.reduce((a, b) => a + b, 0);
        const cap = sizes.reduce((a, b) => a + b, 0);
        let guard = 0;
        while (remaining > 0 && alloc.reduce((a, b) => a + b, 0) < cap && guard < 100000) {
            const idx = guard % k;
            if (alloc[idx] < sizes[idx]) { alloc[idx]++; remaining--; }
            guard++;
        }
        while (alloc.reduce((a, b) => a + b, 0) > total) {
            const mx = alloc.indexOf(Math.max(...alloc)); alloc[mx]--;
        }
        const j = [];
        let cursor = 0;
        colors.forEach((c, gi) => {
            const ns = Math.max(1, alloc[gi]);
            const targets = Array.from({ length: ns }, (_, x) => cursor + x);
            cursor += ns;
            groups.get(c).forEach((i, idx) => {
                const si = targets[idx % targets.length];
                j.push(baris(G.sesi[i], data, hari[Math.floor(si / sph)], (si % sph) + 1, c));
            });
        });
        return { jadwal: sortJadwal(j, hari), feasible: true };
    }

    /** Hitung pasangan sesi yang bentrok pada hari+slot yang sama. */
    function validateSchedule(jadwal) {
        const by = {};
        jadwal.forEach(s => { (by[s.hari + "|" + s.slot] = by[s.hari + "|" + s.slot] || []).push(s); });
        let v = 0;
        Object.values(by).forEach(list => {
            for (let i = 0; i < list.length; i++)
                for (let j = i + 1; j < list.length; j++)
                    if (konflik(list[i], list[j])) v++;
        });
        return v;
    }

    return { alasanKonflik, konflik, buildConflictGraph, greedy, dsatur, mapColorsToSchedule, distributeFullSchedule, validateSchedule };
})();
