/**
 * page-editor.js — Editor Jadwal (drag & drop) dengan deteksi bentrok real-time.
 * Diadaptasi dari web_schedule_editor, ditambah: tray "belum terjadwal",
 * pratinjau sel bentrok saat drag, undo, filter/sorot sumber daya, daftar bentrok.
 */
(async () => {
    const $ = s => document.querySelector(s);
    const root = $("#editorRoot");
    const st = {
        hari: [], sph: 10, sesi: [], byId: {}, jadwal: [], meta: null, inv: {},
        undo: [], search: "", fltType: "", fltVal: "", colorBy: "mk", focus: null,
    };
    const id = window.APP.dataset;
    $("#btnExpJson").href = `api.php?action=jadwal_export&id=${encodeURIComponent(id)}&format=json`;
    $("#btnExpCsv").href = `api.php?action=jadwal_export&id=${encodeURIComponent(id)}&format=csv`;

    const setDirty = v => { window.APP.dirty = v; $("#btnSave").classList.toggle("btn-accent", false); $("#btnSave").innerHTML = Core.icon("save") + (v ? " Simpan*" : " Simpan"); };

    async function load() {
        try {
            const r = await Core.api("jadwal_get", { id });
            st.hari = r.hari; st.sph = r.slot_per_hari; st.jam = r.slot_jam || {}; st.sesi = r.sesi; st.meta = r.meta; st.inv = r.inventaris_lab || {};
            st.byId = Object.fromEntries(st.sesi.map(s => [s.id_sesi, s]));
            st.undo = [];
            if (!r.jadwal) { renderEmpty(); return; }
            // gabungkan: atribut sesi selalu diambil dari dataset terbaru
            const seen = new Set();
            let dropped = 0;
            st.jadwal = [];
            r.jadwal.forEach(j => {
                const s = st.byId[j.id_sesi];
                if (!s || seen.has(j.id_sesi)) { dropped++; return; }
                seen.add(j.id_sesi);
                const valid = st.hari.includes(j.hari) && j.slot >= 1 && j.slot <= st.sph;
                st.jadwal.push(row(s, valid ? j.hari : null, valid ? +j.slot : null, j.warna_graph));
            });
            st.sesi.forEach(s => { if (!seen.has(s.id_sesi)) st.jadwal.push(row(s, null, null, null)); });
            setDirty(false);
            renderLayout();
            const unsch = st.jadwal.filter(j => !j.hari).length;
            if (dropped || unsch) Core.toast(`${unsch} sesi belum terjadwal${dropped ? `, ${dropped} entri usang dibuang` : ""}. Seret dari panel kanan ke grid.`, "warn", 5000);
        } catch (e) { Core.toast(e.message, "err"); root.innerHTML = `<div class="card"><div class="empty-state">${Core.esc(e.message)}</div></div>`; }
    }

    function row(s, hari, slot, warna) {
        return {
            id_sesi: s.id_sesi, mata_kuliah: s.mata_kuliah, kelas: s.kelas, dosen: s.dosen,
            asisten: s.asisten || [], ruang_lab: s.ruang_lab, peralatan_lab: s.peralatan_lab || [],
            inventaris_ruang_lab: st.inv[s.ruang_lab] || [], hari, slot, warna_graph: warna ?? null,
        };
    }

    function renderEmpty() {
        root.innerHTML = `<div class="card"><div class="empty-state">${Core.icon("calendar")}
            <h3>Dataset ini belum memiliki jadwal</h3>
            <p>Bangkitkan jadwal dengan algoritma graph coloring terlebih dahulu.</p>
            <div class="row" style="justify-content:center">
              <a class="btn" href="index.php?p=coloring">${Core.icon("graph")} Buka Graph Coloring</a>
              <button class="btn btn-primary" id="btnQuick">${Core.icon("wand")} Generate cepat (DSATUR)</button>
            </div></div></div>`;
        $("#btnQuick").addEventListener("click", quickGenerate);
    }

    async function quickGenerate() {
        try {
            const r = await Core.api("run", { id, algo: "dsatur", mode: "full" });
            await Core.api("jadwal_save", { id }, { jadwal: r.jadwal, algoritma: "DSATUR", mode: "full", jumlah_warna: r.n_colors, baru: true });
            Core.toast(`Jadwal dibuat: ${r.n_colors} warna, ${r.pelanggaran} bentrok`);
            const ds = window.APP.datasets.find(d => d.id === id); if (ds) ds.punya_jadwal = true;
            load();
        } catch (e) { Core.toast(e.message, "err"); }
    }

    function renderLayout() {
        root.innerHTML = `
        <div class="editor-layout">
          <div class="card">
            <div class="card-head">
              <h3>${Core.icon("calendar")} Grid jadwal</h3>
              <span class="tag tag-teal" id="metaAlgo"></span>
              <span class="spacer"></span>
              <span class="small muted"><span class="badge-dot" style="background:var(--danger)"></span>sel bergaris merah = bentrok sumber daya</span>
            </div>
            <div class="sched-wrap"><table class="sched" id="grid"></table></div>
          </div>
          <div class="side-stack">
            <div class="card"><div class="card-head"><h3>${Core.icon("chart")} Ringkasan</h3></div><div class="card-body"><div class="kv" id="summary"></div></div></div>
            <div class="card"><div class="card-head"><h3>${Core.icon("alert")} Bentrok</h3><span class="spacer"></span><span class="tag" id="confCount">0</span></div><div class="card-body" style="padding-top:8px"><div class="conf-list" id="confList"></div></div></div>
            <div class="card"><div class="card-head"><h3>${Core.icon("list")} Belum terjadwal</h3><span class="spacer"></span><span class="tag" id="trayCount">0</span></div><div class="tray" id="tray"></div></div>
            <div class="card no-print"><div class="card-body"><button class="btn btn-danger btn-sm" id="btnDelJ" style="width:100%">${Core.icon("trash")} Hapus jadwal dataset ini</button></div></div>
          </div>
        </div>`;
        const tray = $("#tray");
        attachDrop(tray, null, null);
        $("#btnDelJ").addEventListener("click", async () => {
            if (!await Core.confirm(`Hapus jadwal dataset <b>${Core.esc(id)}</b>? Salinan tetap disimpan di data/backup.`, { danger: true, ok: "Hapus" })) return;
            await Core.api("jadwal_delete", { id }, {});
            const ds = window.APP.datasets.find(d => d.id === id); if (ds) ds.punya_jadwal = false;
            setDirty(false); Core.toast("Jadwal dihapus"); load();
        });
        render();
    }

    /* ---------------- render ---------------- */
    function cardColor(s) {
        if (st.colorBy === "graph") return Core.color(s.warna_graph ?? -1);
        if (st.colorBy === "ruang") return Core.hashColor(s.ruang_lab || "");
        return Core.hashColor(s.mata_kuliah || "");
    }

    function matches(s) {
        const q = st.search.trim().toLowerCase();
        if (q) {
            const hay = [s.id_sesi, s.mata_kuliah, s.kelas, s.dosen, s.ruang_lab, ...(s.asisten || []), ...(s.peralatan_lab || [])].join(" ").toLowerCase();
            if (!hay.includes(q)) return false;
        }
        if (st.fltType && st.fltVal) {
            const v = s[st.fltType];
            if (Array.isArray(v) ? !v.includes(st.fltVal) : v !== st.fltVal) return false;
        }
        return true;
    }

    function computeConflicts() {
        const by = {};
        st.jadwal.forEach(s => { if (s.hari) (by[s.hari + "|" + s.slot] = by[s.hari + "|" + s.slot] || []).push(s); });
        const pairs = [], badIds = new Set(), badCells = new Set();
        Object.entries(by).forEach(([k, list]) => {
            for (let i = 0; i < list.length; i++)
                for (let j = i + 1; j < list.length; j++) {
                    const r = Coloring.alasanKonflik(list[i], list[j]);
                    if (r.length) { pairs.push([list[i], list[j], r, k]); badIds.add(list[i].id_sesi); badIds.add(list[j].id_sesi); badCells.add(k); }
                }
        });
        return { by, pairs, badIds, badCells };
    }

    function render() {
        const { by, pairs, badIds, badCells } = computeConflicts();
        const grid = $("#grid");
        let html = `<thead><tr><th class="corner">Slot</th>${st.hari.map(h => `<th>${Core.esc(h)}</th>`).join("")}</tr></thead><tbody>`;
        for (let sl = 1; sl <= st.sph; sl++) {
            html += `<tr><td class="slot-label">Slot ${sl}${st.jam[sl] ? `<small>${st.jam[sl].mulai}–${st.jam[sl].selesai}</small>` : ""}</td>`;
            st.hari.forEach(h => {
                const k = h + "|" + sl;
                html += `<td class="cell${badCells.has(k) ? " has-conflict" : ""}" data-h="${Core.esc(h)}" data-s="${sl}">`;
                (by[k] || []).forEach(s => { html += cardHtml(s, badIds.has(s.id_sesi)); });
                html += `</td>`;
            });
            html += `</tr>`;
        }
        grid.innerHTML = html + "</tbody>";
        grid.querySelectorAll("td.cell").forEach(td => attachDrop(td, td.dataset.h, +td.dataset.s));

        const unsch = st.jadwal.filter(s => !s.hari);
        $("#tray").innerHTML = unsch.length ? unsch.map(s => cardHtml(s, false)).join("") : `<div class="muted small" style="text-align:center;padding:24px 0">Semua sesi sudah terjadwal.<br>Seret kartu ke sini untuk melepasnya dari grid.</div>`;
        $("#trayCount").textContent = unsch.length;
        document.querySelectorAll(".s-card").forEach(bindCard);

        // ringkasan
        const placed = st.jadwal.filter(s => s.hari);
        const filled = new Set(placed.map(s => s.hari + "|" + s.slot)).size;
        const total = st.hari.length * st.sph;
        const m = st.meta || {};
        $("#metaAlgo").textContent = `${m.algoritma || "manual"}${m.mode && m.mode !== "-" ? " · " + (m.mode === "full" ? "distribusi penuh" : m.mode === "compact" ? "padat" : m.mode) : ""}`;
        $("#summary").innerHTML = `
            <span>Sesi terjadwal</span><b>${placed.length} / ${st.jadwal.length}</b>
            <span>Slot terisi</span><b>${filled} / ${total}</b>
            <span>Pasangan bentrok</span><b style="color:${pairs.length ? "var(--danger)" : "var(--ok)"}">${pairs.length}</b>
            <span>Jumlah warna awal</span><b>${m.jumlah_warna ?? "–"}</b>
            <span>Dibuat</span><b class="small">${Core.esc(m.dibuat || "–")}</b>
            <span>Diubah</span><b class="small">${Core.esc(m.diubah || "–")}</b>`;
        $("#confCount").textContent = pairs.length;
        $("#confCount").className = "tag " + (pairs.length ? "tag-red" : "tag-green");
        const lbl = { dosen: "dosen", ruang: "ruang", asisten: "asisten", alat: "alat" };
        $("#confList").innerHTML = pairs.length ? pairs.slice(0, 200).map(([a, b, r, k]) =>
            `<div data-a="${Core.esc(a.id_sesi)}" data-b="${Core.esc(b.id_sesi)}"><b>${Core.esc(k.replace("|", " · Slot "))}</b><br>${Core.esc(a.id_sesi)} ↔ ${Core.esc(b.id_sesi)} <span class="tag tag-red">${r.map(x => lbl[x]).join(", ")}</span></div>`).join("")
            : `<span class="muted small">Tidak ada bentrok. ${Core.icon("check")}</span>`;
        $("#confList").querySelectorAll("div[data-a]").forEach(d => d.addEventListener("click", () => focusCard(d.dataset.a, d.dataset.b)));
        $("#btnUndo").disabled = !st.undo.length;
    }

    function cardHtml(s, bad) {
        const dim = !matches(s);
        const focus = st.focus && st.focus.includes(s.id_sesi);
        return `<div class="s-card${bad ? " conflict" : ""}${dim ? " dim" : ""}${focus ? " focus" : ""}" draggable="true" data-id="${Core.esc(s.id_sesi)}" style="--c:${cardColor(s)}" title="${Core.esc(s.id_sesi)} · ${Core.esc(s.mata_kuliah)} (${Core.esc(s.kelas)})">
            <span class="t">${Core.esc(s.mata_kuliah)} <span class="muted">${Core.esc(s.kelas)}</span></span>
            <span class="s">${Core.esc(s.ruang_lab)} · ${Core.esc((s.dosen || "").replace(/^Dr\.\s*/, "").replace(/\s*\(.*\)$/, ""))}</span></div>`;
    }

    function focusCard(a, b) {
        st.focus = [a, b];
        render();
        const el = document.querySelector(`.s-card[data-id="${CSS.escape(a)}"]`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
        setTimeout(() => { st.focus = null; document.querySelectorAll(".s-card.focus").forEach(e => e.classList.remove("focus")); }, 2500);
    }

    /* ---------------- drag & drop ---------------- */
    let dragId = null;
    function bindCard(card) {
        card.addEventListener("dragstart", e => {
            dragId = card.dataset.id;
            card.classList.add("dragging");
            e.dataTransfer.setData("text/plain", dragId);
            e.dataTransfer.effectAllowed = "move";
            previewTargets(dragId);
        });
        card.addEventListener("dragend", () => {
            card.classList.remove("dragging");
            document.querySelectorAll("td.cell.drop-bad").forEach(td => td.classList.remove("drop-bad"));
            dragId = null;
        });
        card.addEventListener("click", () => showDetail(card.dataset.id));
    }

    /** Tandai sel yang akan menimbulkan bentrok bila sesi dijatuhkan di sana. */
    function previewTargets(sid) {
        const s = st.jadwal.find(x => x.id_sesi === sid);
        const bad = new Set();
        st.jadwal.forEach(o => {
            if (o.id_sesi !== sid && o.hari && Coloring.konflik(s, o)) bad.add(o.hari + "|" + o.slot);
        });
        document.querySelectorAll("td.cell").forEach(td => td.classList.toggle("drop-bad", bad.has(td.dataset.h + "|" + td.dataset.s)));
    }

    function attachDrop(el, hari, slot) {
        el.addEventListener("dragover", e => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; el.classList.add("drag-over"); });
        el.addEventListener("dragleave", () => el.classList.remove("drag-over"));
        el.addEventListener("drop", e => {
            e.preventDefault();
            el.classList.remove("drag-over");
            const sid = e.dataTransfer.getData("text/plain");
            move(sid, hari, slot);
        });
    }

    function move(sid, hari, slot) {
        const s = st.jadwal.find(x => x.id_sesi === sid);
        if (!s || (s.hari === hari && s.slot === slot)) return;
        st.undo.push([sid, s.hari, s.slot]);
        if (st.undo.length > 100) st.undo.shift();
        s.hari = hari; s.slot = slot;
        setDirty(true);
        render();
    }

    /* ---------------- detail ---------------- */
    function showDetail(sid) {
        const s = st.jadwal.find(x => x.id_sesi === sid);
        const confl = st.jadwal.filter(o => o.id_sesi !== sid && o.hari && o.hari === s.hari && o.slot === s.slot && Coloring.konflik(s, o));
        const opts = `<option value="">— belum terjadwal —</option>` + st.hari.map(h =>
            `<optgroup label="${Core.esc(h)}">` + Array.from({ length: st.sph }, (_, i) => {
                const v = h + "|" + (i + 1);
                const clash = st.jadwal.some(o => o.id_sesi !== sid && o.hari === h && o.slot === i + 1 && Coloring.konflik(s, o));
                return `<option value="${Core.esc(v)}" ${s.hari === h && s.slot === i + 1 ? "selected" : ""}>${Core.esc(h)} · Slot ${i + 1}${clash ? "  ⚠ bentrok" : ""}</option>`;
            }).join("") + `</optgroup>`).join("");
        const inv = s.inventaris_ruang_lab || [];
        Core.modal({
            title: `${s.mata_kuliah} (${s.kelas})`,
            wide: inv.length > 0,
            body: `<div class="detail-grid">
                <span>ID Sesi</span><b class="mono">${Core.esc(s.id_sesi)}</b>
                <span>Dosen</span><span>${Core.esc(s.dosen)}</span>
                <span>Asisten</span><span>${(s.asisten || []).map(a => `<span class="tag tag-blue">${Core.esc(a)}</span>`).join(" ")}</span>
                <span>Ruang Lab</span><span><span class="tag tag-teal">${Core.esc(s.ruang_lab)}</span></span>
                <span>Peralatan (portable)</span><span>${(s.peralatan_lab || []).map(a => `<span class="tag tag-amber">${Core.esc(a)}</span>`).join(" ")}</span>
                <span>Warna graph</span><span>${s.warna_graph ?? "–"}</span>
                <span>Pindahkan ke</span><select class="input" id="mvSel">${opts}</select>
              </div>
              ${confl.length ? `<div class="callout danger mt">${Core.icon("alert")}<div>Bentrok dengan: ${confl.map(o => `<b>${Core.esc(o.id_sesi)}</b> (${Coloring.alasanKonflik(s, o).join(", ")})`).join(", ")}</div></div>` : ""}
              ${inv.length ? `<h4 style="margin:18px 0 8px">Inventaris tetap ruang (RFID)</h4><div class="table-wrap"><table class="tbl"><thead><tr><th>Nama alat</th><th>RFID</th><th>Kondisi</th></tr></thead><tbody>${inv.map(a => `<tr><td>${Core.esc(a.nama_alat)}</td><td class="mono">${Core.esc(a.rfid)}</td><td><span class="tag ${a.kondisi === "Baik" ? "tag-green" : "tag-amber"}">${Core.esc(a.kondisi)}</span></td></tr>`).join("")}</tbody></table></div>` : ""}`,
            buttons: [
                { label: "Tutup" },
                {
                    label: Core.icon("check") + " Terapkan", cls: "btn-primary", onClick: () => {
                        const v = document.getElementById("mvSel").value;
                        if (!v) move(sid, null, null);
                        else { const [h, sl] = v.split("|"); move(sid, h, +sl); }
                    },
                },
            ],
        });
    }

    /* ---------------- toolbar ---------------- */
    $("#q").addEventListener("input", Core.debounce(e => { st.search = e.target.value; render(); }, 150));
    $("#fltType").addEventListener("change", e => {
        st.fltType = e.target.value; st.fltVal = "";
        const sel = $("#fltVal");
        if (!st.fltType) { sel.classList.add("hidden"); render(); return; }
        const vals = new Set();
        st.sesi.forEach(s => { const v = s[st.fltType]; (Array.isArray(v) ? v : [v]).forEach(x => x && vals.add(x)); });
        sel.innerHTML = `<option value="">— pilih —</option>` + [...vals].sort((a, b) => a.localeCompare(b, "id", { numeric: true })).map(v => `<option>${Core.esc(v)}</option>`).join("");
        sel.classList.remove("hidden");
        render();
    });
    $("#fltVal").addEventListener("change", e => { st.fltVal = e.target.value; render(); });
    $("#colorBy").addEventListener("change", e => { st.colorBy = e.target.value; render(); });
    $("#btnUndo").addEventListener("click", undo);
    document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.target.closest("input,textarea")) { e.preventDefault(); undo(); } });
    function undo() {
        const u = st.undo.pop(); if (!u) return;
        const s = st.jadwal.find(x => x.id_sesi === u[0]);
        if (s) { s.hari = u[1]; s.slot = u[2]; }
        setDirty(st.undo.length > 0);
        render();
    }
    $("#btnReload").addEventListener("click", async () => {
        if (window.APP.dirty && !await Core.confirm("Perubahan belum disimpan akan hilang. Muat ulang?")) return;
        load();
    });
    $("#btnSave").addEventListener("click", async () => {
        if (!st.meta && !st.jadwal.length) return;
        const placed = st.jadwal.filter(s => s.hari);
        const unsch = st.jadwal.length - placed.length;
        if (unsch && !await Core.confirm(`${unsch} sesi belum terjadwal dan tidak akan masuk file jadwal. Tetap simpan?`)) return;
        try {
            const r = await Core.api("jadwal_save", { id }, { jadwal: placed });
            setDirty(false);
            st.undo = [];
            const m = await Core.api("jadwal_get", { id });
            st.meta = m.meta;
            render();
            Core.toast(r.message, r.pelanggaran ? "warn" : "ok");
        } catch (e) { Core.toast(e.message, "err"); }
    });

    load();
})();
