/**
 * page-sesi.js — CRUD sesi praktikum (node pada conflict graph).
 */
(async () => {
    const $ = s => document.querySelector(s);
    const MK_DEFAULT = ["Algoritma & Pemrograman", "Basis Data", "Jaringan Komputer", "Sistem Operasi", "Kecerdasan Buatan",
        "Pemrograman Web", "Struktur Data", "Sistem Digital", "Mikrokontroler", "IoT", "Machine Learning", "Grafika Komputer",
        "Keamanan Jaringan", "Sistem Tertanam", "Rekayasa Perangkat Lunak", "Data Mining", "Pemrograman Mobile", "Robotika",
        "Komputasi Awan", "Multimedia"];
    let data, deg = {}, sort = { k: null, dir: 1 };
    const sel = new Set();
    const f = { q: "", dosen: "", ruang: "" };

    try { data = await Core.loadDataset(); } catch (e) { Core.toast(e.message, "err"); return; }

    function recompute() {
        const G = Coloring.buildConflictGraph(data.sesi_praktikum);
        deg = {};
        G.ids.forEach((id, i) => { deg[id] = G.adj[i].length; });
        const sd = data.sumber_daya;
        $("#fDosen").innerHTML = `<option value="">Semua dosen</option>` + sd.dosen.map(d => `<option ${d === f.dosen ? "selected" : ""}>${Core.esc(d)}</option>`).join("");
        $("#fRuang").innerHTML = `<option value="">Semua ruang</option>` + sd.ruang_lab.map(d => `<option ${d === f.ruang ? "selected" : ""}>${Core.esc(d)}</option>`).join("");
    }

    async function persist(msg) {
        data = await Core.saveDataset(data);
        recompute(); render();
        if (msg) Core.toast(msg);
    }

    function render() {
        const q = f.q.toLowerCase();
        let rows = data.sesi_praktikum.filter(s => {
            if (f.dosen && s.dosen !== f.dosen) return false;
            if (f.ruang && s.ruang_lab !== f.ruang) return false;
            if (!q) return true;
            return [s.id_sesi, s.mata_kuliah, s.kelas, s.dosen, s.ruang_lab, ...s.asisten, ...s.peralatan_lab].join(" ").toLowerCase().includes(q);
        });
        if (sort.k) rows = [...rows].sort((a, b) => {
            const va = sort.k === "deg" ? deg[a.id_sesi] : String(a[sort.k]), vb = sort.k === "deg" ? deg[b.id_sesi] : String(b[sort.k]);
            return (typeof va === "number" ? va - vb : va.localeCompare(vb, "id", { numeric: true })) * sort.dir;
        });
        $("#countLbl").textContent = `${rows.length} dari ${data.sesi_praktikum.length} sesi`;
        $("#btnDelSel").classList.toggle("hidden", !sel.size);
        $("#btnDelSel").innerHTML = Core.icon("trash") + ` Hapus ${sel.size} terpilih`;
        const maxDeg = Math.max(1, ...Object.values(deg));
        const th = (k, l, cls = "") => `<th class="${cls}" data-sort="${k}" style="cursor:pointer">${l}${sort.k === k ? (sort.dir > 0 ? " ▲" : " ▼") : ""}</th>`;
        if (!data.sesi_praktikum.length) {
            $("#tbl").innerHTML = `<tbody><tr><td><div class="empty-state">${Core.icon("list")}<h3>Belum ada sesi</h3><p>Pastikan dosen, asisten, ruang dan peralatan sudah diisi, lalu tambahkan sesi.</p></div></td></tr></tbody>`;
            return;
        }
        $("#tbl").innerHTML = `<thead><tr><th style="width:34px"><input type="checkbox" id="chkAll"></th>${th("id_sesi", "ID")}${th("mata_kuliah", "Mata kuliah")}${th("dosen", "Dosen")}<th>Asisten</th>${th("ruang_lab", "Ruang")}<th>Peralatan</th>${th("deg", "Konflik", "num")}<th class="num">Aksi</th></tr></thead><tbody>` +
            rows.map(s => `<tr>
              <td><input type="checkbox" data-chk="${Core.esc(s.id_sesi)}" ${sel.has(s.id_sesi) ? "checked" : ""}></td>
              <td class="mono">${Core.esc(s.id_sesi)}</td>
              <td><b>${Core.esc(s.mata_kuliah)}</b> <span class="tag">${Core.esc(s.kelas)}</span></td>
              <td>${s.dosen ? Core.esc(s.dosen) : '<span class="tag tag-red">kosong</span>'}</td>
              <td><div class="tag-list">${s.asisten.map(a => `<span class="tag tag-blue">${Core.esc(a)}</span>`).join("")}</div></td>
              <td>${s.ruang_lab ? `<span class="tag tag-teal">${Core.esc(s.ruang_lab)}</span>` : '<span class="tag tag-red">kosong</span>'}</td>
              <td><div class="tag-list">${s.peralatan_lab.map(a => `<span class="tag tag-amber">${Core.esc(a)}</span>`).join("")}</div></td>
              <td class="num"><div style="display:flex;align-items:center;gap:6px;justify-content:flex-end"><div style="width:46px;height:6px;background:#edf2f5;border-radius:4px;overflow:hidden"><i style="display:block;height:100%;width:${deg[s.id_sesi] / maxDeg * 100}%;background:linear-gradient(90deg,#14b8a6,#f97316)"></i></div>${deg[s.id_sesi]}</div></td>
              <td class="act"><button class="icon-btn" data-dup="${Core.esc(s.id_sesi)}" title="Duplikat">${Core.icon("copy")}</button><button class="icon-btn" data-edit="${Core.esc(s.id_sesi)}" title="Ubah">${Core.icon("edit")}</button><button class="icon-btn danger" data-del="${Core.esc(s.id_sesi)}" title="Hapus">${Core.icon("trash")}</button></td></tr>`).join("") + "</tbody>";
        const tbl = $("#tbl");
        tbl.querySelectorAll("[data-sort]").forEach(h => h.addEventListener("click", () => {
            sort.dir = sort.k === h.dataset.sort ? -sort.dir : 1; sort.k = h.dataset.sort; render();
        }));
        tbl.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => edit(b.dataset.edit)));
        tbl.querySelectorAll("[data-dup]").forEach(b => b.addEventListener("click", () => edit(b.dataset.dup, true)));
        tbl.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => del([b.dataset.del])));
        tbl.querySelectorAll("[data-chk]").forEach(c => c.addEventListener("change", () => { c.checked ? sel.add(c.dataset.chk) : sel.delete(c.dataset.chk); render(); }));
        $("#chkAll").checked = rows.length > 0 && rows.every(r => sel.has(r.id_sesi));
        $("#chkAll").addEventListener("change", e => { rows.forEach(r => e.target.checked ? sel.add(r.id_sesi) : sel.delete(r.id_sesi)); render(); });
    }

    function nextId() {
        const ids = data.sesi_praktikum.map(s => s.id_sesi);
        let prefix = "S", max = 0, width = 3;
        ids.forEach(id => {
            const m = id.match(/^(.*?)(\d+)$/);
            if (m && +m[2] >= max) { prefix = m[1]; max = +m[2]; width = m[2].length; }
        });
        let n = max + 1, id;
        do { id = prefix + String(n++).padStart(width, "0"); } while (ids.includes(id));
        return id;
    }

    function edit(sid, dup = false) {
        const sd = data.sumber_daya;
        const isNew = !sid || dup;
        const src = sid ? data.sesi_praktikum.find(s => s.id_sesi === sid) : null;
        const s = src ? JSON.parse(JSON.stringify(src)) : { id_sesi: "", mata_kuliah: "", kelas: "A", dosen: "", asisten: [], ruang_lab: "", peralatan_lab: [], durasi_slot: 1 };
        if (isNew) s.id_sesi = nextId();
        const mks = [...new Set([...data.sesi_praktikum.map(x => x.mata_kuliah), ...MK_DEFAULT])].sort();
        const opt = (arr, v) => `<option value="">— pilih —</option>` + arr.map(x => `<option ${x === v ? "selected" : ""}>${Core.esc(x)}</option>`).join("");
        const chips = (name, arr, vals) => arr.length ? `<div class="multi" id="m_${name}">${arr.map(x => `<label><input type="checkbox" value="${Core.esc(x)}" ${vals.includes(x) ? "checked" : ""}>${Core.esc(x)}</label>`).join("")}</div>` : `<div class="muted small">Belum ada data — tambahkan di menu master.</div>`;
        Core.modal({
            title: isNew ? (dup ? "Duplikat sesi" : "Tambah sesi praktikum") : `Ubah sesi ${sid}`,
            wide: true,
            body: `<div class="form-grid">
                <div class="field"><label>ID sesi</label><input class="input mono" id="fId" value="${Core.esc(s.id_sesi)}"></div>
                <div class="field"><label>Kelas</label><input class="input" id="fKelas" value="${Core.esc(s.kelas)}"></div>
                <div class="field full"><label>Mata kuliah</label><input class="input" id="fMk" list="mkList" value="${Core.esc(s.mata_kuliah)}"><datalist id="mkList">${mks.map(m => `<option value="${Core.esc(m)}">`).join("")}</datalist></div>
                <div class="field"><label>Dosen pengampu</label><select class="input" id="fDosenSel">${opt(sd.dosen, s.dosen)}</select></div>
                <div class="field"><label>Ruang lab</label><select class="input" id="fRuangSel">${opt(sd.ruang_lab, s.ruang_lab)}</select></div>
                <div class="field full"><label>Asisten (1–2 disarankan)</label>${chips("asisten", sd.asisten, s.asisten)}</div>
                <div class="field full"><label>Peralatan lab portable (1–3 disarankan)</label>${chips("alat", sd.peralatan_lab, s.peralatan_lab)}</div>
                <div class="field"><label>Durasi (slot)</label><input type="number" min="1" class="input" id="fDur" value="${s.durasi_slot || 1}"><span class="hint">Model saat ini: 1 sesi = 1 slot (sesuai versi Python).</span></div>
                <div class="field"><label>Perkiraan konflik</label><div class="input" id="fConf" style="display:flex;align-items:center">–</div></div>
              </div>`,
            onOpen: body => {
                const upd = () => {
                    const t = collect();
                    const n = data.sesi_praktikum.filter(o => o.id_sesi !== (isNew ? null : sid) && Coloring.konflik(t, o)).length;
                    body.querySelector("#fConf").innerHTML = `<b>${n}</b>&nbsp;sesi lain bentrok (edge)`;
                };
                body.addEventListener("change", upd); upd();
            },
            buttons: [{ label: "Batal" }, {
                label: Core.icon("save") + " Simpan", cls: "btn-primary", onClick: async () => {
                    const t = collect();
                    if (!t.id_sesi) { Core.toast("ID sesi wajib diisi", "err"); return false; }
                    if (!t.mata_kuliah) { Core.toast("Mata kuliah wajib diisi", "err"); return false; }
                    if (data.sesi_praktikum.some(o => o.id_sesi === t.id_sesi && (isNew || o.id_sesi !== sid))) { Core.toast("ID sesi sudah dipakai", "err"); return false; }
                    if (!t.dosen || !t.ruang_lab) { Core.toast("Dosen dan ruang lab wajib dipilih", "err"); return false; }
                    if (isNew) data.sesi_praktikum.push(t);
                    else data.sesi_praktikum[data.sesi_praktikum.findIndex(o => o.id_sesi === sid)] = t;
                    await persist(isNew ? "Sesi ditambahkan" : "Sesi diperbarui");
                },
            }],
        });
        function collect() {
            const g = id => document.getElementById(id);
            const checked = name => [...document.querySelectorAll(`#m_${name} input:checked`)].map(i => i.value);
            return {
                id_sesi: g("fId").value.trim(), mata_kuliah: g("fMk").value.trim(), kelas: g("fKelas").value.trim(),
                dosen: g("fDosenSel").value, asisten: checked("asisten"), ruang_lab: g("fRuangSel").value,
                peralatan_lab: checked("alat"), durasi_slot: Math.max(1, +g("fDur").value || 1),
            };
        }
    }

    async function del(ids) {
        if (!await Core.confirm(ids.length > 1 ? `Hapus <b>${ids.length}</b> sesi terpilih?` : `Hapus sesi <b>${Core.esc(ids[0])}</b>?`, { danger: true, ok: "Hapus" })) return;
        const s = new Set(ids);
        data.sesi_praktikum = data.sesi_praktikum.filter(x => !s.has(x.id_sesi));
        ids.forEach(i => sel.delete(i));
        await persist(`${ids.length} sesi dihapus`);
    }

    $("#btnAdd").addEventListener("click", () => edit());
    $("#btnDelSel").addEventListener("click", () => del([...sel]));
    $("#q").addEventListener("input", Core.debounce(e => { f.q = e.target.value; render(); }, 120));
    $("#fDosen").addEventListener("change", e => { f.dosen = e.target.value; render(); });
    $("#fRuang").addEventListener("change", e => { f.ruang = e.target.value; render(); });
    recompute(); render();
})();
