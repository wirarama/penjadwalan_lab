/**
 * page-dataset.js — kelola file dataset: buat (kosong / generator acak / salin),
 * impor, ekspor, ubah pengaturan hari & slot, aktifkan, hapus.
 */
(async () => {
    const $ = s => document.querySelector(s);
    const LEVELS = {
        1: [50, 14, 20, 8, 14], 2: [65, 15, 22, 8, 15], 3: [80, 16, 24, 9, 16], 4: [95, 17, 26, 9, 17], 5: [110, 18, 28, 10, 18],
    };
    let list = window.APP.datasets;

    async function refresh() {
        const r = await Core.api("datasets");
        list = r.datasets; window.APP.datasets = list;
        render();
    }

    function render() {
        if (!list.length) {
            $("#tbl").innerHTML = `<tbody><tr><td><div class="empty-state">${Core.icon("database")}<h3>Belum ada dataset</h3><p>Buat dataset baru atau impor file JSON dari versi Python.</p></div></td></tr></tbody>`;
            return;
        }
        $("#tbl").innerHTML = `<thead><tr><th>Dataset</th><th class="num">Sesi</th><th class="num">Dosen</th><th class="num">Asisten</th><th class="num">Ruang</th><th class="num">Alat</th><th>Waktu</th><th>Jadwal</th><th>Diubah</th><th class="num">Aksi</th></tr></thead><tbody>` +
            list.map(d => `<tr>
              <td><div class="row" style="gap:8px">${d.id === window.APP.dataset ? '<span class="tag tag-teal">aktif</span>' : ""}<div><b>${Core.esc(d.nama)}</b><div class="small muted mono">${Core.esc(d.id)}.json</div>${d.deskripsi ? `<div class="small muted">${Core.esc(d.deskripsi)}</div>` : ""}</div></div></td>
              <td class="num"><b>${d.jumlah_sesi}</b></td><td class="num">${d.jumlah_dosen}</td><td class="num">${d.jumlah_asisten}</td><td class="num">${d.jumlah_ruang}</td><td class="num">${d.jumlah_alat}</td>
              <td class="small">${d.hari.length} hari × ${d.slot_per_hari} slot</td>
              <td>${d.punya_jadwal ? '<span class="tag tag-green">ada</span>' : '<span class="tag">belum</span>'}</td>
              <td class="small muted">${Core.esc(d.diubah)}</td>
              <td class="act">
                ${d.id !== window.APP.dataset ? `<button class="btn btn-sm" data-act="use" data-id="${Core.esc(d.id)}">Aktifkan</button>` : ""}
                <button class="icon-btn" data-act="meta" data-id="${Core.esc(d.id)}" title="Pengaturan">${Core.icon("edit")}</button>
                <button class="icon-btn" data-act="dup" data-id="${Core.esc(d.id)}" title="Duplikat">${Core.icon("copy")}</button>
                <a class="icon-btn" href="api.php?action=dataset_export&id=${encodeURIComponent(d.id)}" title="Unduh JSON">${Core.icon("download")}</a>
                <button class="icon-btn danger" data-act="del" data-id="${Core.esc(d.id)}" title="Hapus">${Core.icon("trash")}</button>
              </td></tr>`).join("") + "</tbody>";
        $("#tbl").querySelectorAll("[data-act]").forEach(b => b.addEventListener("click", () => act(b.dataset.act, b.dataset.id)));
    }

    function use(id) { Core.setActiveDataset(id); location.reload(); }

    async function act(a, id) {
        if (a === "use") return use(id);
        if (a === "del") {
            if (!await Core.confirm(`Hapus dataset <b>${Core.esc(id)}</b> beserta jadwalnya? Salinan disimpan di <code>data/backup</code>.`, { danger: true, ok: "Hapus dataset" })) return;
            try {
                await Core.api("dataset_delete", { id }, {});
                Core.toast("Dataset dihapus");
                if (id === window.APP.dataset) { document.cookie = "lab_dataset=; path=/; max-age=0"; location.reload(); return; }
                refresh();
            } catch (e) { Core.toast(e.message, "err"); }
        }
        if (a === "dup") newDataset("copy", id);
        if (a === "meta") editMeta(id);
    }

    async function editMeta(id) {
        let data;
        try { data = await Core.loadDataset(id); } catch (e) { return Core.toast(e.message, "err"); }
        Core.modal({
            title: `Pengaturan ${id}`,
            body: `<div class="form-grid">
                <div class="field full"><label>Nama tampilan</label><input class="input" id="mNama" value="${Core.esc(data.nama_dataset || (data.level ? "Level " + data.level : id))}"></div>
                <div class="field full"><label>Deskripsi</label><input class="input" id="mDesk" value="${Core.esc(data.deskripsi_level || "")}"></div>
                <div class="field"><label>Hari (pisahkan dengan koma)</label><input class="input" id="mHari" value="${Core.esc(data.hari.join(", "))}"></div>
                <div class="field"><label>Slot per hari</label><input type="number" min="1" max="30" class="input" id="mSlot" value="${data.slot_per_hari}"></div>
                <div class="field"><label>Jam mulai slot 1</label><input type="time" class="input" id="mJam" value="${Core.esc(data.jam_mulai || "07:00")}"></div>
                <div class="field"><label>Durasi per slot (menit)</label><input type="number" min="5" max="240" class="input" id="mDur" value="${data.durasi_slot_menit || 60}"><span class="hint">Dipakai halaman Scan RFID untuk menentukan slot dari jam.</span></div>
              </div>
              <div class="callout warn">${Core.icon("alert")}<div>Mengubah hari/slot dapat membuat sebagian sesi pada jadwal lama berada di luar grid; sesi tersebut akan muncul di panel <b>Belum terjadwal</b> pada Editor.</div></div>`,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("save") + " Simpan", cls: "btn-primary", onClick: async () => {
                    data.nama_dataset = document.getElementById("mNama").value.trim();
                    data.deskripsi_level = document.getElementById("mDesk").value.trim();
                    data.hari = document.getElementById("mHari").value.split(",").map(s => s.trim()).filter(Boolean);
                    data.slot_per_hari = +document.getElementById("mSlot").value || 10;
                    data.jam_mulai = document.getElementById("mJam").value || "07:00";
                    data.durasi_slot_menit = +document.getElementById("mDur").value || 60;
                    await Core.saveDataset(data, id);
                    Core.toast("Pengaturan disimpan");
                    if (id === window.APP.dataset) location.reload(); else refresh();
                },
            }],
        });
    }

    function newDataset(mode = "generate", source = "") {
        const body = document.createElement("div");
        body.innerHTML = `
          <div class="field"><label>Sumber data</label>
            <div class="seg" id="nMode">
              <button data-v="generate">Generator acak</button>
              <button data-v="empty">Kosong</button>
              <button data-v="copy">Salin dataset</button>
            </div></div>
          <div class="form-grid">
            <div class="field"><label>ID / nama file</label><input class="input mono" id="nId" placeholder="mis. semester_ganjil_2026"><span class="hint">Huruf, angka, _ atau -</span></div>
            <div class="field"><label>Nama tampilan</label><input class="input" id="nNama" placeholder="Semester Ganjil 2026"></div>
          </div>
          <div id="pGen">
            <div class="form-grid">
              <div class="field"><label>Preset level (seperti data_generator.py)</label>
                <select class="input" id="nLevel"><option value="0">Kustom</option>${Object.keys(LEVELS).map(l => `<option value="${l}" ${l == 3 ? "selected" : ""}>Level ${l} — ${LEVELS[l][0]} sesi</option>`).join("")}</select></div>
              <div class="field"><label>Seed acak (opsional)</label><input class="input" id="nSeed" placeholder="mis. 45 → hasil dapat diulang"></div>
            </div>
            <div class="grid" style="grid-template-columns:repeat(5,1fr);gap:10px">
              ${["Sesi", "Dosen", "Asisten", "Ruang", "Alat"].map((l, i) => `<div class="field"><label>${l}</label><input type="number" min="1" class="input" id="nC${i}"></div>`).join("")}
            </div>
          </div>
          <div id="pCopy" class="field"><label>Salin dari</label><select class="input" id="nSrc">${list.map(d => `<option value="${Core.esc(d.id)}" ${d.id === source ? "selected" : ""}>${Core.esc(d.nama)} (${Core.esc(d.id)})</option>`).join("")}</select><span class="hint">Seluruh sumber daya & sesi disalin, jadwal tidak ikut.</span></div>`;
        let cur = mode;
        const setMode = m => {
            cur = m;
            body.querySelectorAll("#nMode button").forEach(b => b.classList.toggle("on", b.dataset.v === m));
            body.querySelector("#pGen").classList.toggle("hidden", m !== "generate");
            body.querySelector("#pCopy").classList.toggle("hidden", m !== "copy");
        };
        const fillLevel = () => {
            const l = body.querySelector("#nLevel").value;
            if (LEVELS[l]) LEVELS[l].forEach((v, i) => body.querySelector("#nC" + i).value = v);
        };
        body.querySelectorAll("#nMode button").forEach(b => b.addEventListener("click", () => setMode(b.dataset.v)));
        body.querySelector("#nLevel").addEventListener("change", fillLevel);
        body.querySelectorAll("[id^=nC]").forEach(i => i.addEventListener("input", () => body.querySelector("#nLevel").value = "0"));
        setMode(mode); fillLevel();
        if (source) body.querySelector("#nId").value = source + "_salinan";

        Core.modal({
            title: "Dataset baru", wide: true, body,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("plus") + " Buat dataset", cls: "btn-primary", onClick: async () => {
                    const g = id => body.querySelector(id).value;
                    const payload = { id: g("#nId").trim(), nama: g("#nNama").trim(), mode: cur };
                    if (cur === "copy") payload.source = g("#nSrc");
                    if (cur === "generate") {
                        payload.level = +g("#nLevel");
                        payload.seed = g("#nSeed").trim();
                        const c = [0, 1, 2, 3, 4].map(i => +g("#nC" + i));
                        payload.cfg = { n_sesi: c[0], n_dosen: c[1], n_asisten: c[2], n_ruang: c[3], n_alat: c[4] };
                    }
                    const r = await Core.api("dataset_create", {}, payload);
                    Core.toast(r.message);
                    const ok = await Core.confirm(`Aktifkan dataset <b>${Core.esc(r.id)}</b> sekarang?`, { ok: "Aktifkan" });
                    if (ok) use(r.id); else refresh();
                },
            }],
        });
    }

    function importDialog() {
        Core.modal({
            title: "Impor dataset JSON",
            body: `<div class="field"><label>File JSON</label><input type="file" class="input" id="iFile" accept=".json,application/json" style="padding-top:6px"><span class="hint">Format data_level{n}.json dari coloring_graph_python (wajib ada field <code>sesi_praktikum</code>).</span></div>
                   <div class="field"><label>ID dataset</label><input class="input mono" id="iId" placeholder="otomatis dari nama file"></div>
                   <label class="row small"><input type="checkbox" id="iOver"> Timpa jika ID sudah ada</label>`,
            onOpen: b => b.querySelector("#iFile").addEventListener("change", e => {
                const f = e.target.files[0];
                if (f && !b.querySelector("#iId").value) b.querySelector("#iId").value = f.name.replace(/\.json$/i, "").replace(/[^A-Za-z0-9_-]/g, "_");
            }),
            buttons: [{ label: "Batal" }, {
                label: Core.icon("upload") + " Impor", cls: "btn-primary", onClick: async () => {
                    const f = document.getElementById("iFile").files[0];
                    const id = document.getElementById("iId").value.trim();
                    if (!f) { Core.toast("Pilih file terlebih dahulu", "err"); return false; }
                    const fd = new FormData();
                    fd.append("file", f);
                    if (document.getElementById("iOver").checked) fd.append("overwrite", "1");
                    const r = await Core.api("dataset_import", { id }, fd);
                    Core.toast(r.message);
                    refresh();
                },
            }],
        });
    }

    $("#btnNew").addEventListener("click", () => newDataset());
    $("#btnImport").addEventListener("click", importDialog);
    render();
})();
