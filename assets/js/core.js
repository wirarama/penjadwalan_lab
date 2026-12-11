/**
 * core.js — utilitas bersama: API, toast, modal, palet warna, dataset aktif.
 */
const API = "api.php";

const Core = {
    esc(s) {
        if (s === null || s === undefined) return "";
        return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    },
    icon(name) { return (window.APP.icons || {})[name] || ""; },

    async api(action, params = {}, body) {
        const qs = new URLSearchParams({ action, ...params }).toString();
        const opt = body === undefined ? {} : {
            method: "POST",
            headers: body instanceof FormData ? {} : { "Content-Type": "application/json" },
            body: body instanceof FormData ? body : JSON.stringify(body),
        };
        let res, data;
        try {
            res = await fetch(`${API}?${qs}`, opt);
            data = await res.json();
        } catch (e) {
            throw new Error("Gagal menghubungi server (" + (res ? res.status : "jaringan") + ")");
        }
        if (!data.ok) throw new Error(data.error || "Terjadi kesalahan");
        return data;
    },

    toast(msg, kind = "ok", ms = 3200) {
        const wrap = document.getElementById("toastWrap");
        const t = document.createElement("div");
        t.className = "toast " + kind;
        const ic = kind === "err" ? "alert" : kind === "warn" ? "alert" : kind === "info" ? "info" : "check";
        t.innerHTML = Core.icon(ic) + `<div>${Core.esc(msg)}</div>`;
        wrap.appendChild(t);
        setTimeout(() => { t.style.opacity = "0"; t.style.transition = "opacity .3s"; }, ms);
        setTimeout(() => t.remove(), ms + 350);
    },

    /** Modal generik. buttons: [{label, cls, onClick(close) -> bool|Promise}] */
    modal({ title, body, buttons = [], wide = false, onOpen }) {
        const ov = document.getElementById("modal");
        ov.querySelector(".modal").classList.toggle("wide", !!wide);
        document.getElementById("modalTitle").textContent = title;
        const b = document.getElementById("modalBody");
        if (typeof body === "string") b.innerHTML = body; else { b.innerHTML = ""; b.appendChild(body); }
        const foot = document.getElementById("modalFoot");
        foot.innerHTML = "";
        const close = () => ov.classList.add("hidden");
        buttons.forEach(btn => {
            const el = document.createElement("button");
            el.className = "btn " + (btn.cls || "");
            el.innerHTML = btn.label;
            el.addEventListener("click", async () => {
                if (!btn.onClick) return close();
                el.disabled = true;
                try {
                    const r = await btn.onClick(close);
                    if (r !== false) close();
                } catch (e) { Core.toast(e.message, "err"); }
                el.disabled = false;
            });
            foot.appendChild(el);
        });
        ov.classList.remove("hidden");
        if (onOpen) onOpen(b);
        const first = b.querySelector("input:not([type=hidden]):not([type=checkbox]), select, textarea");
        if (first) setTimeout(() => first.focus(), 50);
        return { close, body: b };
    },

    confirm(msg, { title = "Konfirmasi", ok = "Ya, lanjutkan", danger = false } = {}) {
        return new Promise(resolve => {
            let done = false;
            Core.modal({
                title,
                body: `<p style="margin:0">${msg}</p>`,
                buttons: [
                    { label: "Batal", onClick: () => { done = true; resolve(false); } },
                    { label: ok, cls: danger ? "btn-danger" : "btn-primary", onClick: () => { done = true; resolve(true); } },
                ],
            });
            const ov = document.getElementById("modal");
            const obs = new MutationObserver(() => {
                if (ov.classList.contains("hidden")) { obs.disconnect(); if (!done) resolve(false); }
            });
            obs.observe(ov, { attributes: true });
        });
    },

    /** Palet warna untuk "warna" graph (slot). 20 warna kurasi, lalu golden-angle. */
    PALETTE: ["#14b8a6", "#f97316", "#6366f1", "#eab308", "#ec4899", "#22c55e", "#0ea5e9", "#ef4444",
        "#a855f7", "#84cc16", "#06b6d4", "#f43f5e", "#8b5cf6", "#f59e0b", "#10b981", "#3b82f6",
        "#d946ef", "#65a30d", "#0891b2", "#e11d48"],
    color(i) {
        if (i === null || i === undefined || i < 0) return "#cbd5e1";
        if (i < Core.PALETTE.length) return Core.PALETTE[i];
        const h = (i * 137.508) % 360;
        return `hsl(${h.toFixed(0)}, 62%, ${i % 2 ? 52 : 44}%)`;
    },
    /** Warna konsisten per string (mis. mata kuliah). */
    hashColor(str) {
        let h = 0;
        for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
        return `hsl(${h % 360}, 58%, 46%)`;
    },

    slotLabel(color, hari, sph) {
        if (color >= hari.length * sph) return "di luar kapasitas";
        return `${hari[Math.floor(color / sph)]} · Slot ${(color % sph) + 1}`;
    },

    setActiveDataset(id) {
        document.cookie = `lab_dataset=${encodeURIComponent(id)}; path=/; max-age=31536000; SameSite=Lax`;
    },

    async loadDataset(id = window.APP.dataset) {
        const r = await Core.api("dataset_get", { id });
        return r.data;
    },
    async saveDataset(data, id = window.APP.dataset) {
        const r = await Core.api("dataset_save", { id }, data);
        return r.data;
    },

    download(filename, text, type = "application/json") {
        const blob = new Blob([text], { type });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },

    debounce(fn, ms = 200) {
        let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
    },
};

/* ---------- wiring global ---------- */
document.addEventListener("click", e => {
    if (e.target.closest("[data-close-modal]")) document.getElementById("modal").classList.add("hidden");
});
document.getElementById("modal").addEventListener("mousedown", e => {
    if (e.target.id === "modal") e.currentTarget.classList.add("hidden");
});
document.addEventListener("keydown", e => {
    if (e.key === "Escape") document.getElementById("modal").classList.add("hidden");
});

const dsSelect = document.getElementById("dsSelect");
if (dsSelect) dsSelect.addEventListener("change", () => {
    if (window.APP.dirty && !confirm("Ada perubahan belum disimpan. Ganti dataset dan buang perubahan?")) {
        dsSelect.value = window.APP.dataset;
        return;
    }
    window.APP.dirty = false;
    Core.setActiveDataset(dsSelect.value);
    location.reload();
});

document.getElementById("menuBtn").addEventListener("click", () => document.body.classList.toggle("sb-open"));
document.getElementById("sidebarBackdrop").addEventListener("click", () => document.body.classList.remove("sb-open"));

window.addEventListener("beforeunload", e => {
    if (window.APP.dirty) { e.preventDefault(); e.returnValue = ""; }
});

// pastikan cookie dataset aktif terset (kunjungan pertama)
if (window.APP.dataset && !document.cookie.includes("lab_dataset=")) Core.setActiveDataset(window.APP.dataset);
