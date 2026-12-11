/**
 * page-resource.js — CRUD master sumber daya (dosen, asisten, ruang lab, peralatan).
 * Data disimpan di sumber_daya.<kunci> pada file dataset JSON aktif.
 * Ganti nama otomatis diterapkan ke seluruh sesi yang memakainya.
 */
(async () => {
    const $ = s => document.querySelector(s);
    const page = window.APP.page;
    const CFG = {
        dosen: { key: "dosen", label: "Dosen", multi: false, ph: "Dr. Nama Gelar (D01)" },
        asisten: { key: "asisten", label: "Asisten", multi: true, ph: "Nama (A01)" },
        alat: { key: "peralatan_lab", label: "Peralatan", multi: true, ph: "Alat-01" },
        ruang: { key: "ruang_lab", label: "Ruang Lab", multi: false, ph: "Lab-A" },
    }[page];
    const isRuang = page === "ruang";
    const isAlat = page === "alat";
    const rfidMap = () => {
        if (!data.sumber_daya.rfid_alat || Array.isArray(data.sumber_daya.rfid_alat)) data.sumber_daya.rfid_alat = {};
        return data.sumber_daya.rfid_alat;
    };
    const KONDISI = ["Baik", "Perlu Perbaikan", "Dalam Perawatan", "Rusak"];
    let data, search = "";

    try { data = await Core.loadDataset(); } catch (e) { Core.toast(e.message, "err"); return; }

    const list = () => data.sumber_daya[CFG.key];
    const usage = name => data.sesi_praktikum.filter(s => CFG.multi ? (s[CFG.key] || []).includes(name) : s[CFG.key] === name);
    const inv = () => {
        if (!data.sumber_daya.inventaris_lab || Array.isArray(data.sumber_daya.inventaris_lab)) data.sumber_daya.inventaris_lab = {};
        return data.sumber_daya.inventaris_lab;
    };

    async function persist(msg) {
        data = await Core.saveDataset(data);
        render();
        if (msg) Core.toast(msg);
    }

    function render() {
        const items = list().map((name, i) => ({ name, i, used: usage(name).length }))
            .filter(x => !search || x.name.toLowerCase().includes(search));
        $("#countLbl").textContent = `${list().length} ${CFG.label.toLowerCase()}`;
        const tbl = $("#tbl");
        if (!list().length) {
            tbl.innerHTML = `<tbody><tr><td><div class="empty-state">${Core.icon("plus")}<h3>Belum ada data</h3><p>Klik <b>Tambah</b> untuk menambahkan ${CFG.label.toLowerCase()}.</p></div></td></tr></tbody>`;
            return;
        }
        tbl.innerHTML = `<thead><tr><th style="width:56px">#</th><th>Nama</th>${isRuang ? "<th>Inventaris tetap (RFID)</th>" : ""}${isAlat ? "<th>Tag RFID</th>" : ""}<th class="num">Dipakai sesi</th><th class="num">Aksi</th></tr></thead><tbody>` +
            items.map(x => {
                let invCell = "";
                if (isRuang) {
                    const it = inv()[x.name] || [];
                    const bad = it.filter(a => a.kondisi !== "Baik").length;
                    invCell = `<td>${it.length ? `<span class="tag tag-teal">${it.length} aset</span> ${bad ? `<span class="tag tag-amber">${bad} perlu perhatian</span>` : ""}<div class="small muted" style="margin-top:3px">${Core.esc(it.slice(0, 4).map(a => a.nama_alat).join(", "))}${it.length > 4 ? "…" : ""}</div>` : `<span class="muted small">—</span>`}</td>`;
                }
                if (isAlat) {
                    const t = rfidMap()[x.name];
                    invCell = `<td>${t ? `<span class="rfid-cell"><span class="tag tag-violet mono">${Core.esc(t)}</span><button class="icon-btn" data-rfidclear="${x.i}" title="Hapus RFID">${Core.icon("x")}</button></span>` : `<span class="muted small">belum direkam</span>`}</td>`;
                }
                return `<tr data-row="${Core.esc(x.name)}"><td class="muted">${x.i + 1}</td><td><b>${Core.esc(x.name)}</b></td>${invCell}
                <td class="num">${x.used ? `<span class="tag tag-blue">${x.used}</span>` : `<span class="muted">0</span>`}</td>
                <td class="act">${isAlat ? `<button class="btn btn-sm" data-scan="${x.i}" title="Rekam RFID dengan scanner">${Core.icon("rfid")} Scan</button><button class="icon-btn" data-jadwal="${x.i}" title="Jadwal alat">${Core.icon("calendar")}</button>` : ""}${isRuang ? `<button class="icon-btn" data-inv="${x.i}" title="Kelola inventaris">${Core.icon("tool")}</button>` : ""}
                  <button class="icon-btn" data-edit="${x.i}" title="Ubah">${Core.icon("edit")}</button>
                  <button class="icon-btn danger" data-del="${x.i}" title="Hapus">${Core.icon("trash")}</button></td></tr>`;
            }).join("") + "</tbody>";
        tbl.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => edit(+b.dataset.edit)));
        tbl.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => del(+b.dataset.del)));
        tbl.querySelectorAll("[data-inv]").forEach(b => b.addEventListener("click", () => editInv(+b.dataset.inv)));
        tbl.querySelectorAll("[data-scan]").forEach(b => b.addEventListener("click", () => scanAssign(list()[+b.dataset.scan])));
        tbl.querySelectorAll("[data-jadwal]").forEach(b => b.addEventListener("click", () => showJadwal(list()[+b.dataset.jadwal])));
        tbl.querySelectorAll("[data-rfidclear]").forEach(b => b.addEventListener("click", async () => {
            const a = list()[+b.dataset.rfidclear];
            if (!await Core.confirm(`Hapus RFID dari <b>${Core.esc(a)}</b>?`, { danger: true, ok: "Hapus" })) return;
            const r = await Core.api("rfid_assign", { id: window.APP.dataset }, { alat: a, rfid: "" });
            data = r.data; render(); Core.toast(r.message);
        }));
    }

    function edit(i) {
        const isNew = i === undefined;
        const old = isNew ? "" : list()[i];
        Core.modal({
            title: isNew ? `Tambah ${CFG.label}` : `Ubah ${CFG.label}`,
            body: `<div class="field"><label>Nama</label><input class="input" id="fName" value="${Core.esc(old)}" placeholder="${Core.esc(CFG.ph)}"></div>
                ${!isNew && usage(old).length ? `<div class="callout">${Core.icon("info")}<div>Perubahan nama akan diterapkan ke <b>${usage(old).length}</b> sesi yang memakai data ini.</div></div>` : ""}`,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("save") + " Simpan", cls: "btn-primary", onClick: async () => {
                    const name = document.getElementById("fName").value.trim();
                    if (!name) { Core.toast("Nama wajib diisi", "err"); return false; }
                    if (name !== old && list().includes(name)) { Core.toast("Nama sudah ada", "err"); return false; }
                    if (isNew) list().push(name);
                    else if (name !== old) {
                        list()[i] = name;
                        data.sesi_praktikum.forEach(s => {
                            if (CFG.multi) s[CFG.key] = (s[CFG.key] || []).map(v => v === old ? name : v);
                            else if (s[CFG.key] === old) s[CFG.key] = name;
                        });
                        if (isRuang && inv()[old]) { inv()[name] = inv()[old]; delete inv()[old]; }
                        if (isAlat && rfidMap()[old]) { rfidMap()[name] = rfidMap()[old]; delete rfidMap()[old]; }
                    }
                    await persist(isNew ? `${CFG.label} ditambahkan` : `${CFG.label} diperbarui`);
                },
            }],
        });
        setTimeout(() => {
            const f = document.getElementById("fName");
            f && f.addEventListener("keydown", e => { if (e.key === "Enter") document.querySelector("#modalFoot .btn-primary").click(); });
        }, 60);
    }

    async function del(i) {
        const name = list()[i];
        const u = usage(name);
        const msg = u.length
            ? `<b>${Core.esc(name)}</b> dipakai oleh <b>${u.length}</b> sesi. Jika dihapus, referensinya juga dilepas dari sesi tersebut${CFG.multi ? "" : " (kolom menjadi kosong)"}. Lanjutkan?`
            : `Hapus <b>${Core.esc(name)}</b>?`;
        if (!await Core.confirm(msg, { danger: true, ok: "Hapus" })) return;
        list().splice(i, 1);
        data.sesi_praktikum.forEach(s => {
            if (CFG.multi) s[CFG.key] = (s[CFG.key] || []).filter(v => v !== name);
            else if (s[CFG.key] === name) s[CFG.key] = "";
        });
        if (isRuang) delete inv()[name];
        if (isAlat) delete rfidMap()[name];
        await persist(`${CFG.label} dihapus`);
    }

    function bulk() {
        Core.modal({
            title: `Tambah ${CFG.label} massal`,
            body: `<div class="field"><label>Satu nama per baris</label><textarea class="input" id="fBulk" rows="10" placeholder="${Core.esc(CFG.ph)}"></textarea><span class="hint">Nama yang sudah ada akan dilewati.</span></div>`,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("plus") + " Tambahkan", cls: "btn-primary", onClick: async () => {
                    const names = document.getElementById("fBulk").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
                    let added = 0;
                    names.forEach(n => { if (!list().includes(n)) { list().push(n); added++; } });
                    if (!added) { Core.toast("Tidak ada nama baru", "warn"); return false; }
                    await persist(`${added} ${CFG.label.toLowerCase()} ditambahkan`);
                },
            }],
        });
    }

    /* ---------- inventaris ruang (RFID) ---------- */
    function rfid() {
        const h = "0123456789ABCDEF"; let s = "RFID-";
        for (let i = 0; i < 12; i++) s += h[Math.floor(Math.random() * 16)];
        return s;
    }
    function editInv(i) {
        const ruang = list()[i];
        let rows = JSON.parse(JSON.stringify(inv()[ruang] || []));
        const body = document.createElement("div");
        const draw = () => {
            body.innerHTML = `<p class="muted small" style="margin-top:0">Aset tetap ruang <b>${Core.esc(ruang)}</b>. Tidak dipakai untuk membangun conflict graph, hanya ditampilkan pada detail jadwal.</p>
            <div class="table-wrap"><table class="tbl"><thead><tr><th>Nama alat</th><th>RFID</th><th>Kondisi</th><th></th></tr></thead><tbody>
            ${rows.map((r, k) => `<tr>
              <td><input class="input input-sm" data-k="${k}" data-f="nama_alat" value="${Core.esc(r.nama_alat)}"></td>
              <td><div class="row" style="flex-wrap:nowrap;gap:4px"><input class="input input-sm mono" data-k="${k}" data-f="rfid" value="${Core.esc(r.rfid)}"><button class="icon-btn" data-gen="${k}" title="Buat RFID acak">${Core.icon("refresh")}</button></div></td>
              <td><select class="input input-sm" data-k="${k}" data-f="kondisi">${KONDISI.map(o => `<option ${o === r.kondisi ? "selected" : ""}>${o}</option>`).join("")}</select></td>
              <td><button class="icon-btn danger" data-rm="${k}">${Core.icon("trash")}</button></td></tr>`).join("") || `<tr><td colspan="4" class="muted">Belum ada aset.</td></tr>`}
            </tbody></table></div>
            <button class="btn btn-sm mt" id="invAdd">${Core.icon("plus")} Tambah aset</button>`;
            body.querySelectorAll("[data-f]").forEach(inp => inp.addEventListener("input", () => { rows[+inp.dataset.k][inp.dataset.f] = inp.value; }));
            body.querySelectorAll("[data-gen]").forEach(b => b.addEventListener("click", () => { rows[+b.dataset.gen].rfid = rfid(); draw(); }));
            body.querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", () => { rows.splice(+b.dataset.rm, 1); draw(); }));
            body.querySelector("#invAdd").addEventListener("click", () => { rows.push({ nama_alat: "", rfid: rfid(), kondisi: "Baik" }); draw(); });
        };
        draw();
        Core.modal({
            title: `Inventaris ${ruang}`, wide: true, body,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("save") + " Simpan inventaris", cls: "btn-primary", onClick: async () => {
                    rows = rows.filter(r => r.nama_alat.trim());
                    inv()[ruang] = rows.map(r => ({ nama_alat: r.nama_alat.trim(), rfid: r.rfid.trim(), kondisi: r.kondisi }));
                    await persist("Inventaris disimpan");
                },
            }],
        });
    }

    /* ---------- RFID peralatan ---------- */
    async function scanAssign(alat) {
        const cur = rfidMap()[alat];
        const tag = await scanRfidModal(`Rekam RFID — ${alat}`, cur ? `RFID saat ini: <b class="mono">${Core.esc(cur)}</b>. Scan tag baru untuk menggantinya.` : "Tag yang terbaca akan disimpan sebagai identitas alat ini.");
        if (!tag) return;
        const id = window.APP.dataset;
        try {
            const r = await Core.api("rfid_assign", { id }, { alat, rfid: tag });
            data = r.data; render(); Core.toast(r.message); flashRow(alat);
        } catch (e) {
            if (/sudah dipakai oleh alat/.test(e.message) && await Core.confirm(`${Core.esc(e.message)}. Pindahkan tag ini ke <b>${Core.esc(alat)}</b>?`, { ok: "Pindahkan" })) {
                const r = await Core.api("rfid_assign", { id }, { alat, rfid: tag, force: true });
                data = r.data; render(); Core.toast(r.message); flashRow(alat);
            } else if (!/sudah dipakai oleh alat/.test(e.message)) Core.toast(e.message, "err");
        }
    }

    function flashRow(alat) {
        const tr = document.querySelector(`tr[data-row="${CSS.escape(alat)}"]`);
        if (tr) { tr.scrollIntoView({ block: "center", behavior: "smooth" }); tr.classList.add("flash-row"); }
    }

    async function showJadwal(alat) {
        try {
            const r = await Core.api("jadwal_alat", { id: window.APP.dataset, alat });
            const cnt = {};
            r.jadwal.forEach(s => { (cnt[s.hari + "|" + s.slot] = cnt[s.hari + "|" + s.slot] || []).push(s); });
            let grid = `<table class="mini-week"><thead><tr><th></th>${r.hari.map(h => `<th>${Core.esc(h.slice(0, 3))}</th>`).join("")}</tr></thead><tbody>`;
            Object.entries(r.slot_jam).forEach(([sl, j]) => {
                grid += `<tr><th>${sl}<small>${j.mulai}</small></th>` + r.hari.map(h => {
                    const l = cnt[h + "|" + sl] || [];
                    return `<td class="${l.length ? "busy" : ""}" title="${Core.esc(l.map(s => s.mata_kuliah).join(", "))}">${l.length ? Core.esc(l[0].mata_kuliah.split(" ").map(w => w[0]).join("").slice(0, 3)) : ""}</td>`;
                }).join("") + `</tr>`;
            });
            grid += "</tbody></table>";
            Core.modal({
                title: `Jadwal ${alat}`, wide: true,
                body: `<div class="row" style="margin-bottom:12px">${r.rfid ? `<span class="tag tag-violet mono">${Core.esc(r.rfid)}</span>` : '<span class="tag">belum ada RFID</span>'}<span class="tag">${r.jadwal.length} sesi / minggu</span></div>
                  <div style="display:grid;grid-template-columns:280px 1fr;gap:16px;align-items:start">${grid}
                  <div class="table-wrap" style="max-height:380px">${r.jadwal.length ? `<table class="tbl"><thead><tr><th>Hari</th><th>Slot</th><th>Mata kuliah</th><th>Ruang</th></tr></thead><tbody>${r.jadwal.map(s => `<tr><td>${Core.esc(s.hari)}</td><td class="small mono">${s.slot} · ${Core.esc(s.jam)}</td><td><b>${Core.esc(s.mata_kuliah)}</b> <span class="tag">${Core.esc(s.kelas)}</span><div class="small muted">${Core.esc(s.dosen)}</div></td><td><span class="tag tag-teal">${Core.esc(s.ruang_lab)}</span></td></tr>`).join("")}</tbody></table>` : '<p class="muted">Belum ada sesi terjadwal yang memakai alat ini (atau jadwal belum dibuat).</p>'}</div></div>`,
                buttons: [{ label: "Tutup" }, { label: Core.icon("rfid") + " Buka Scan RFID", cls: "btn-primary", onClick: () => { location.href = "index.php?p=rfid"; } }],
            });
        } catch (e) { Core.toast(e.message, "err"); }
    }

    if (isAlat) {
        $("#btnFindRfid").addEventListener("click", async () => {
            const tag = await scanRfidModal("Scan untuk mencari alat");
            if (!tag) return;
            const r = await Core.api("rfid_lookup", { id: window.APP.dataset, rfid: tag });
            if (r.pemilik && r.pemilik.jenis === "alat") { flashRow(r.pemilik.alat); showJadwal(r.pemilik.alat); }
            else if (r.pemilik) Core.toast(`${r.rfid} adalah inventaris ${r.pemilik.nama_alat} di ${r.pemilik.ruang}`, "info", 5000);
            else Core.toast(`RFID ${r.rfid} belum terdaftar pada alat mana pun`, "warn", 5000);
        });
        $("#btnRandRfid").addEventListener("click", async () => {
            const empty = list().filter(a => !rfidMap()[a]);
            if (!empty.length) return Core.toast("Semua alat sudah punya RFID", "info");
            if (!await Core.confirm(`Isi RFID acak untuk <b>${empty.length}</b> alat yang belum punya tag? Berguna untuk simulasi tanpa tag fisik.`, { ok: "Isi acak" })) return;
            const h = "0123456789ABCDEF";
            empty.forEach(a => { let t = "RFID-"; for (let i = 0; i < 12; i++) t += h[Math.floor(Math.random() * 16)]; rfidMap()[a] = t; });
            await persist(`${empty.length} RFID acak dibuat`);
        });
    }

    $("#btnAdd").addEventListener("click", () => edit());
    $("#btnBulk").addEventListener("click", bulk);
    $("#q").addEventListener("input", e => { search = e.target.value.trim().toLowerCase(); render(); });
    render();
})();
