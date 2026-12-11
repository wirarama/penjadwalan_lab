/**
 * page-rfid.js — halaman Scan RFID: cek izin pinjam alat sesuai jadwal.
 */
(() => {
    const $ = s => document.querySelector(s);
    const CFG = window.RFIDCFG;
    const id = window.APP.dataset;
    const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    let mode = "now", clock = null, lastTag = null;

    const pad = n => String(n).padStart(2, "0");
    const toMin = hm => { const [h, m] = hm.split(":").map(Number); return h * 60 + (m || 0); };

    function setNow() {
        const d = new Date();
        $("#tgl").value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        $("#jam").value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
        updateWhen();
    }

    function slotAt(jam) {
        const t = toMin(jam);
        for (const [s, r] of Object.entries(CFG.slot)) if (t >= toMin(r.mulai) && t < toMin(r.mulai) + CFG.durasi) return +s;
        return null;
    }

    function updateWhen() {
        const tgl = $("#tgl").value, jam = $("#jam").value;
        if (!tgl || !jam) { $("#whenBox").innerHTML = ""; return; }
        const hari = NAMA_HARI[new Date(tgl + "T00:00:00").getDay()];
        const slot = slotAt(jam);
        const aktif = CFG.hari.includes(hari);
        $("#whenBox").innerHTML = `
            <div><span class="muted small">Hari</span><b>${Core.esc(hari)}</b>${aktif ? "" : '<span class="tag tag-amber">bukan hari praktikum</span>'}</div>
            <div><span class="muted small">Slot</span><b>${slot ? `Slot ${slot}` : "–"}</b><span class="small muted">${slot ? `${CFG.slot[slot].mulai}–${CFG.slot[slot].selesai}` : "di luar jam praktikum"}</span></div>`;
        document.querySelectorAll("#slotTable .st").forEach(e => e.classList.toggle("on", aktif && +e.dataset.s === slot));
    }

    // tabel jam slot
    $("#slotTable").innerHTML = Object.entries(CFG.slot).map(([s, r]) => `<span class="st" data-s="${s}">Slot ${s}<b>${r.mulai}–${r.selesai}</b></span>`).join("");

    // mode waktu
    document.querySelectorAll("#segWaktu button").forEach(b => b.addEventListener("click", () => {
        document.querySelectorAll("#segWaktu button").forEach(o => o.classList.toggle("on", o === b));
        mode = b.dataset.v;
        clearInterval(clock);
        $("#tgl").disabled = $("#jam").disabled = mode === "now";
        if (mode === "now") { setNow(); clock = setInterval(setNow, 15000); }
    }));
    ["#tgl", "#jam"].forEach(s => $(s).addEventListener("change", () => { updateWhen(); if (lastTag) scan(lastTag, false); }));
    $("#tgl").disabled = $("#jam").disabled = true;
    setNow();
    clock = setInterval(setNow, 15000);

    // simulasi
    $("#simSel").innerHTML += CFG.sim.map(s => `<option value="${Core.esc(s.tag)}">${Core.esc(s.label)} — ${Core.esc(s.tag)}</option>`).join("");
    $("#simSel").addEventListener("change", e => { if (e.target.value) { scan(e.target.value); e.target.value = ""; } });
    $("#btnManual").addEventListener("click", () => { const v = $("#manualTag").value.trim(); if (v) { scan(v); $("#manualTag").value = ""; } });
    $("#manualTag").addEventListener("keydown", e => { if (e.key === "Enter") $("#btnManual").click(); });

    // pembaca scanner (textbox tersembunyi)
    RfidReader.push(tag => scan(tag));
    RfidReader.onStatus(on => {
        $("#scanZone").classList.toggle("paused", !on);
        $("#scanState span").textContent = on ? "aktif" : "jeda — klik di sini";
        $("#scanTitle").textContent = on ? "Siap menerima scan" : "Pembaca dijeda";
    });
    $("#scanZone").addEventListener("click", () => RfidReader.focus());

    if (!CFG.punyaJadwal) $("#resultBox").innerHTML = `<div class="callout warn">${Core.icon("alert")}<div>Dataset ini belum punya jadwal, sehingga semua peminjaman akan ditolak. Buat jadwal di <a href="index.php?p=coloring">Graph Coloring</a>.</div></div>`;
    else if (!CFG.jumlahRfidAlat) $("#resultBox").innerHTML = `<div class="callout">${Core.icon("info")}<div>Belum ada peralatan yang punya RFID. Rekam tag lewat menu <a href="index.php?p=alat">Peralatan Lab</a> (tombol scan pada tiap alat). Tag inventaris ruang tetap bisa diuji.</div></div>`;

    function tagFormat(t) {
        const raw = t.replace(/^RFID-/i, "");
        if (/^\d+$/.test(raw)) return `Desimal (${raw.length} digit)`;
        if (/^[0-9A-F]+$/i.test(raw)) return `Heksadesimal (${raw.length} karakter, ${raw.length * 4} bit)`;
        return "Teks bebas";
    }

    async function scan(tag, flash = true) {
        lastTag = tag;
        const zone = $("#scanZone");
        if (flash) { zone.classList.remove("flash"); void zone.offsetWidth; zone.classList.add("flash"); }
        $("#scanSub").textContent = `Terakhir: ${tag}`;
        try {
            const r = await Core.api("rfid_scan", { id, rfid: tag, tanggal: $("#tgl").value, jam: $("#jam").value });
            renderResult(r);
            loadLog();
            if (flash) beep(r.diizinkan);
        } catch (e) { Core.toast(e.message, "err"); }
    }

    function beep(ok) {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator(), g = ctx.createGain();
            o.frequency.value = ok ? 880 : 220; o.type = "sine";
            g.gain.value = 0.06;
            o.connect(g); g.connect(ctx.destination);
            o.start(); o.stop(ctx.currentTime + (ok ? 0.12 : 0.3));
        } catch (e) { /* abaikan */ }
    }

    function renderResult(r) {
        const p = r.pemilik;
        const st = !r.terdaftar ? "unknown" : r.diizinkan ? "ok" : "bad";
        const title = !r.terdaftar ? "RFID tidak terdaftar" : r.diizinkan ? (p.jenis === "alat" ? "Diizinkan meminjam" : "Diizinkan menggunakan") : "Tidak diizinkan";
        const objek = !p ? "–" : p.jenis === "alat" ? `<span class="tag tag-amber">${Core.esc(p.alat)}</span> peralatan portable`
            : `<b>${Core.esc(p.nama_alat)}</b> · inventaris tetap <span class="tag tag-teal">${Core.esc(p.ruang)}</span>`;

        let html = `<div class="verdict ${st}">
            <div class="v-ic">${Core.icon(st === "ok" ? "check" : st === "bad" ? "x" : "alert")}</div>
            <div><div class="v-title">${title}</div><div class="v-reason">${Core.esc(r.alasan)}</div></div>
          </div>
          <div class="grid grid-2 mt">
            <div class="card"><div class="card-head"><h3>${Core.icon("rfid")} Informasi RFID</h3></div><div class="card-body">
              <div class="tag-big mono">${Core.esc(r.rfid)}</div>
              <div class="kv" style="margin-top:12px">
                <span>Format</span><b>${Core.esc(tagFormat(r.rfid))}</b>
                <span>Status</span><b>${r.terdaftar ? '<span class="tag tag-green">terdaftar</span>' : '<span class="tag tag-amber">tidak terdaftar</span>'}</b>
                <span>Objek</span><b style="text-align:right">${objek}</b>
                ${p && p.jenis === "inventaris" ? `<span>Kondisi</span><b><span class="tag ${p.kondisi === "Baik" ? "tag-green" : "tag-amber"}">${Core.esc(p.kondisi)}</span></b>` : ""}
                <span>Dataset</span><b class="mono small">${Core.esc(id)}</b>
              </div>
              ${!r.terdaftar ? `<button class="btn btn-sm btn-primary mt" id="btnAssign">${Core.icon("plus")} Rekam RFID ini ke peralatan…</button>` : ""}
            </div></div>
            <div class="card"><div class="card-head"><h3>${Core.icon("clock")} Waktu pemeriksaan</h3></div><div class="card-body">
              <div class="kv">
                <span>Tanggal</span><b>${Core.esc(r.tanggal)}</b>
                <span>Hari</span><b>${Core.esc(r.hari)}</b>
                <span>Jam</span><b>${Core.esc(r.jam)}</b>
                <span>Slot</span><b>${r.slot ? `Slot ${r.slot} (${Core.esc(r.slot_jam)})` : "di luar jam praktikum"}</b>
              </div>
              ${r.sesi_saat_ini.length ? `<h4 style="margin:14px 0 6px;font-size:13px">Sesi pada slot ini</h4>` + r.sesi_saat_ini.map(s => `
                <div class="sesi-now"><b>${Core.esc(s.mata_kuliah)} (${Core.esc(s.kelas)})</b> <span class="mono small muted">${Core.esc(s.id_sesi)}</span>
                <div class="small">${Core.esc(s.dosen)} · <span class="tag tag-teal">${Core.esc(s.ruang_lab)}</span></div>
                <div class="small muted">Asisten: ${Core.esc((s.asisten || []).join(", "))} · Alat: ${Core.esc((s.peralatan_lab || []).join(", "))}</div></div>`).join("") : ""}
            </div></div>
          </div>`;

        if (r.terdaftar) html += jadwalHtml(r);
        $("#resultBox").innerHTML = html;
        const ba = $("#btnAssign");
        if (ba) ba.addEventListener("click", () => assignDialog(r.rfid));
    }

    function jadwalHtml(r) {
        const p = r.pemilik;
        const label = p.jenis === "alat" ? `Jadwal alat ${p.alat}` : `Jadwal ruang ${p.ruang}`;
        const cnt = {};
        r.jadwal.forEach(s => { const k = s.hari + "|" + s.slot; (cnt[k] = cnt[k] || []).push(s); });
        const slots = Object.keys(CFG.slot).map(Number);
        let grid = `<table class="mini-week"><thead><tr><th></th>${CFG.hari.map(h => `<th>${Core.esc(h.slice(0, 3))}</th>`).join("")}</tr></thead><tbody>`;
        slots.forEach(sl => {
            grid += `<tr><th>${sl}<small>${CFG.slot[sl].mulai}</small></th>`;
            CFG.hari.forEach(h => {
                const list = cnt[h + "|" + sl] || [];
                const now = h === r.hari && sl === r.slot;
                grid += `<td class="${list.length ? "busy" : ""}${now ? " now" : ""}" title="${Core.esc(list.map(s => s.mata_kuliah + " (" + s.kelas + ")").join(", "))}">${list.length ? Core.esc(list[0].mata_kuliah.split(" ").map(w => w[0]).join("").slice(0, 3)) : ""}</td>`;
            });
            grid += `</tr>`;
        });
        grid += `</tbody></table>`;
        return `<div class="card mt"><div class="card-head"><h3>${Core.icon("calendar")} ${Core.esc(label)}</h3><span class="tag">${r.jadwal.length} sesi / minggu</span>
              <span class="spacer"></span><span class="small muted"><span class="badge-dot" style="background:#0d9488"></span>terjadwal <span class="badge-dot" style="background:#f59e0b;margin-left:8px"></span>waktu dipilih</span></div>
            <div class="card-body" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(400px,1fr));gap:18px;align-items:start">
              <div>${grid}</div>
              <div class="table-wrap" style="max-height:420px">${r.jadwal.length ? `<table class="tbl"><thead><tr><th>Hari</th><th>Slot</th><th>Mata kuliah</th><th>Dosen</th><th>Ruang</th></tr></thead><tbody>${r.jadwal.map(s => `
                <tr class="${s.hari === r.hari && s.slot === r.slot ? "row-now" : ""}"><td>${Core.esc(s.hari)}</td><td class="mono small">${s.slot} · ${Core.esc(s.jam)}</td><td><b>${Core.esc(s.mata_kuliah)}</b> <span class="tag">${Core.esc(s.kelas)}</span></td><td class="small">${Core.esc(s.dosen)}</td><td><span class="tag tag-teal">${Core.esc(s.ruang_lab)}</span></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Tidak ada sesi terjadwal.</p>`}</div>
            </div></div>`;
    }

    async function assignDialog(tag) {
        let data;
        try { data = await Core.loadDataset(); } catch (e) { return Core.toast(e.message, "err"); }
        const ra = data.sumber_daya.rfid_alat || {};
        const opts = data.sumber_daya.peralatan_lab.map(a => `<option value="${Core.esc(a)}">${Core.esc(a)}${ra[a] ? " (ganti " + Core.esc(ra[a]) + ")" : " — belum ada RFID"}</option>`).join("");
        Core.modal({
            title: "Rekam RFID ke peralatan",
            body: `<p style="margin-top:0">Tag <b class="mono">${Core.esc(tag)}</b> akan dipasangkan ke:</p><select class="input" id="aSel">${opts}</select>`,
            buttons: [{ label: "Batal" }, {
                label: Core.icon("save") + " Rekam", cls: "btn-primary", onClick: async () => {
                    const alat = document.getElementById("aSel").value;
                    const r = await Core.api("rfid_assign", { id }, { alat, rfid: tag });
                    Core.toast(r.message);
                    CFG.sim.push({ tag, label: "Alat · " + alat });
                    scan(tag, false);
                },
            }],
        });
    }

    async function loadLog() {
        try {
            const r = await Core.api("rfid_log", { id, limit: 30 });
            $("#logTbl").innerHTML = r.log.length ? `<thead><tr><th>Waktu scan</th><th>RFID</th><th>Objek</th><th>Untuk</th><th>Hasil</th></tr></thead><tbody>` +
                r.log.map(l => `<tr><td class="small">${Core.esc(l.waktu_scan)}</td><td class="mono small">${Core.esc(l.rfid)}</td><td class="small">${l.objek ? Core.esc(l.objek) : '<span class="tag tag-amber">tidak terdaftar</span>'}</td>
                  <td class="small">${Core.esc(l.hari)} ${Core.esc(l.jam)}${l.slot ? " · slot " + l.slot : ""}</td>
                  <td><span class="tag ${l.diizinkan ? "tag-green" : "tag-red"}" title="${Core.esc(l.alasan)}">${l.diizinkan ? "diizinkan" : "ditolak"}</span></td></tr>`).join("") + "</tbody>"
                : `<tbody><tr><td class="muted">Belum ada scan.</td></tr></tbody>`;
        } catch (e) { /* abaikan */ }
    }
    $("#btnClearLog").addEventListener("click", async () => {
        if (!await Core.confirm("Bersihkan seluruh riwayat scan?", { danger: true, ok: "Bersihkan" })) return;
        await Core.api("rfid_log_clear", {}, {});
        loadLog();
    });
    loadLog();
})();
