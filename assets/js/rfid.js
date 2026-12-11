/**
 * rfid.js — pembaca USB RFID scanner (mode keyboard / "keyboard wedge").
 *
 * Scanner semacam ini "mengetik" nomor tag lalu menekan Enter. Komponen ini
 * menaruh <input> tersembunyi yang selalu difokuskan (kecuali pengguna sedang
 * mengisi input lain seperti tanggal/jam), menampung ketikan, lalu memanggil
 * handler saat Enter diterima (atau setelah jeda singkat bila scanner tidak
 * mengirim Enter).
 *
 * Pemakaian:
 *   RfidReader.push(tag => {...})   // handler aktif teratas menerima scan
 *   RfidReader.pop()                // kembali ke handler sebelumnya
 */
const RfidReader = (() => {
    const stack = [];
    const listeners = new Set();
    let input, idleTimer, lastKey = 0, fastCount = 0;

    function ensure() {
        if (input) return;
        input = document.createElement("input");
        input.type = "text";
        input.autocomplete = "off";
        input.setAttribute("aria-hidden", "true");
        input.tabIndex = -1;
        input.id = "rfidHiddenInput";
        Object.assign(input.style, { position: "fixed", left: "-9999px", top: "0", width: "1px", height: "1px", opacity: "0" });
        document.body.appendChild(input);

        input.addEventListener("keydown", e => {
            const now = performance.now();
            fastCount = (now - lastKey < 50) ? fastCount + 1 : 0;
            lastKey = now;
            if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                flush();
            }
        });
        input.addEventListener("input", () => {
            clearTimeout(idleTimer);
            // fallback: scanner tanpa Enter -> anggap selesai setelah jeda 300 ms
            idleTimer = setTimeout(() => { if (input.value.trim().length >= 4 && fastCount >= 3) flush(); }, 300);
        });
        input.addEventListener("focus", () => notify(true));
        input.addEventListener("blur", () => { notify(false); setTimeout(refocus, 150); });
        document.addEventListener("click", () => setTimeout(refocus, 0));
        window.addEventListener("focus", () => setTimeout(refocus, 0));
    }

    function flush() {
        clearTimeout(idleTimer);
        const tag = input.value.trim();
        input.value = "";
        if (!tag) return;
        const h = stack[stack.length - 1];
        if (h) h(tag);
    }

    /** Fokus kembali ke input tersembunyi kecuali pengguna sedang memakai kontrol lain. */
    function refocus() {
        if (!input || !stack.length) return;
        const a = document.activeElement;
        if (a && a !== input && a.matches("input, select, textarea, [contenteditable]")) return;
        input.focus({ preventScroll: true });
    }

    function notify(on) { listeners.forEach(fn => fn(on)); }

    return {
        push(handler) { ensure(); stack.push(handler); setTimeout(refocus, 30); },
        pop() { stack.pop(); },
        /** Panggil fn(true/false) saat status siap-scan berubah. */
        onStatus(fn) { listeners.add(fn); fn(input && document.activeElement === input); },
        focus() { ensure(); if (document.activeElement && document.activeElement !== input) document.activeElement.blur(); input.focus({ preventScroll: true }); },
        /** Simulasikan scan (untuk uji tanpa perangkat). */
        simulate(tag) { const h = stack[stack.length - 1]; if (h) h(String(tag).trim()); },
    };
})();

/** Modal "tempelkan tag" — menunggu satu scan lalu resolve dengan nomor tag. */
function scanRfidModal(title, hint = "") {
    return new Promise(resolve => {
        let done = false;
        const finish = tag => {
            if (done) return;
            done = true;
            RfidReader.pop();
            document.getElementById("modal").classList.add("hidden");
            resolve(tag);
        };
        Core.modal({
            title,
            body: `<div class="scan-zone small-zone" id="mScanZone">
                    <div class="scan-ic">${Core.icon("rfid")}</div>
                    <b>Tempelkan tag RFID ke scanner…</b>
                    <span class="muted small" id="mScanStat">menunggu scan</span>
                  </div>
                  ${hint ? `<p class="small muted">${hint}</p>` : ""}
                  <div class="field" style="margin-top:12px"><label>Atau ketik manual</label>
                    <div class="row" style="flex-wrap:nowrap"><input class="input mono" id="mScanManual" placeholder="RFID-XXXXXXXXXXXX"><button class="btn" id="mScanOk">Pakai</button></div></div>`,
            buttons: [{ label: "Batal", onClick: () => finish(null) }],
            onOpen: b => {
                b.querySelector("#mScanOk").addEventListener("click", () => {
                    const v = b.querySelector("#mScanManual").value.trim();
                    if (v) finish(v);
                });
                b.querySelector("#mScanManual").addEventListener("keydown", e => { if (e.key === "Enter") b.querySelector("#mScanOk").click(); });
                b.querySelector("#mScanZone").addEventListener("click", () => RfidReader.focus());
            },
        });
        RfidReader.push(finish);
        setTimeout(() => RfidReader.focus(), 80);
        const ov = document.getElementById("modal");
        const obs = new MutationObserver(() => {
            if (ov.classList.contains("hidden")) { obs.disconnect(); if (!done) { done = true; RfidReader.pop(); resolve(null); } }
        });
        obs.observe(ov, { attributes: true });
    });
}
