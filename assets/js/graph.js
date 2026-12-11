/**
 * graph.js
 * ========
 * Visualisasi conflict graph berbasis SVG murni (tanpa library):
 *  - layout force-directed (Fruchterman–Reingold) dengan seed tetap,
 *    setara nx.spring_layout(seed=7) pada versi Python
 *  - zoom (scroll), geser (drag latar), drag node, hover sorot tetangga
 *  - pewarnaan node per langkah algoritma (animasi)
 */
const GraphLayout = {
    /** Hitung posisi node; hasil dinormalisasi ke [0..1]. */
    compute(G, iterations = 320, seed = 7) {
        let s = seed;
        const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
        const n = G.n;
        const pos = Array.from({ length: n }, () => ({ x: rnd(), y: rnd() }));
        if (n <= 1) { pos.forEach(p => { p.x = .5; p.y = .5; }); return pos; }
        const k = Math.sqrt(1 / n) * 0.9;
        let t = 0.1;
        const dt = t / (iterations + 1);
        const disp = Array.from({ length: n }, () => ({ x: 0, y: 0 }));
        for (let it = 0; it < iterations; it++) {
            for (let i = 0; i < n; i++) { disp[i].x = 0; disp[i].y = 0; }
            // gaya tolak antar semua pasangan
            for (let i = 0; i < n; i++) {
                for (let j = i + 1; j < n; j++) {
                    let dx = pos[i].x - pos[j].x, dy = pos[i].y - pos[j].y;
                    let d2 = dx * dx + dy * dy;
                    if (d2 < 1e-6) { dx = rnd() * 1e-3; dy = rnd() * 1e-3; d2 = 1e-6; }
                    const f = (k * k) / d2;
                    disp[i].x += dx * f; disp[i].y += dy * f;
                    disp[j].x -= dx * f; disp[j].y -= dy * f;
                }
            }
            // gaya tarik sepanjang edge
            for (const [a, b] of G.edges) {
                const dx = pos[a].x - pos[b].x, dy = pos[a].y - pos[b].y;
                const d = Math.sqrt(dx * dx + dy * dy) || 1e-3;
                const f = d / k;
                disp[a].x -= dx * f; disp[a].y -= dy * f;
                disp[b].x += dx * f; disp[b].y += dy * f;
            }
            // gravitasi ringan ke pusat agar komponen terpisah tidak menjauh
            for (let i = 0; i < n; i++) {
                disp[i].x += (0.5 - pos[i].x) * 0.6;
                disp[i].y += (0.5 - pos[i].y) * 0.6;
                const l = Math.sqrt(disp[i].x ** 2 + disp[i].y ** 2) || 1e-6;
                const m = Math.min(l, t);
                pos[i].x += disp[i].x / l * m;
                pos[i].y += disp[i].y / l * m;
            }
            t -= dt;
        }
        // normalisasi
        const xs = pos.map(p => p.x), ys = pos.map(p => p.y);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const sx = (maxX - minX) || 1, sy = (maxY - minY) || 1;
        return pos.map(p => ({ x: (p.x - minX) / sx, y: (p.y - minY) / sy }));
    },
};

class GraphView {
    /**
     * @param {HTMLElement} box  container (.graph-box)
     * @param {object} G         graph dari Coloring.buildConflictGraph
     * @param {Array} layout     posisi ternormalisasi (dibagi antar view)
     * @param {object} opts      { hari, sph, onNodeMove }
     */
    constructor(box, G, layout, opts = {}) {
        this.box = box; this.G = G; this.layout = layout; this.opts = opts;
        this.color = new Array(G.n).fill(-1);
        this.current = -1;
        this.view = { x: 0, y: 0, k: 1 };
        this.W = 760; this.H = 560;
        this.deg = G.adj.map(a => a.length);
        const maxDeg = Math.max(1, ...this.deg);
        this.r = this.deg.map(d => 6 + 8 * Math.sqrt(d / maxDeg));
        this.build();
    }

    px(i) { return 30 + this.layout[i].x * (this.W - 60); }
    py(i) { return 30 + this.layout[i].y * (this.H - 60); }

    build() {
        const NS = "http://www.w3.org/2000/svg";
        this.box.querySelectorAll("svg, .graph-tip, .graph-tools").forEach(e => e.remove());
        const svg = document.createElementNS(NS, "svg");
        svg.setAttribute("viewBox", `0 0 ${this.W} ${this.H}`);
        svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
        const vp = document.createElementNS(NS, "g");
        const gE = document.createElementNS(NS, "g");
        const gN = document.createElementNS(NS, "g");
        vp.append(gE, gN); svg.appendChild(vp);
        this.svg = svg; this.vp = vp;

        this.edgeEls = this.G.edges.map(([a, b]) => {
            const l = document.createElementNS(NS, "line");
            l.setAttribute("class", "g-edge");
            gE.appendChild(l);
            return l;
        });
        this.nodeEls = this.G.ids.map((id, i) => {
            const g = document.createElementNS(NS, "g");
            g.setAttribute("class", "g-node uncolored");
            const c = document.createElementNS(NS, "circle");
            c.setAttribute("r", this.r[i]);
            const t = document.createElementNS(NS, "text");
            t.setAttribute("dy", 3);
            const short = String(id).split("-").pop();
            t.textContent = short;
            g.append(c, t);
            g.dataset.i = i;
            gN.appendChild(g);
            return g;
        });
        this.box.appendChild(svg);

        this.tip = document.createElement("div");
        this.tip.className = "graph-tip hidden";
        this.box.appendChild(this.tip);

        const tools = document.createElement("div");
        tools.className = "graph-tools";
        tools.innerHTML = `<button class="icon-btn" data-z="in" title="Perbesar">+</button><button class="icon-btn" data-z="out" title="Perkecil">−</button><button class="icon-btn" data-z="fit" title="Reset tampilan">⤢</button><button class="icon-btn" data-z="lbl" title="Tampilkan/sembunyikan label">ab</button>`;
        this.box.appendChild(tools);
        tools.addEventListener("click", e => {
            const z = e.target.closest("button"); if (!z) return;
            if (z.dataset.z === "in") this.zoomAt(this.W / 2, this.H / 2, 1.25);
            if (z.dataset.z === "out") this.zoomAt(this.W / 2, this.H / 2, 0.8);
            if (z.dataset.z === "fit") { this.view = { x: 0, y: 0, k: 1 }; this.applyView(); }
            if (z.dataset.z === "lbl") this.svg.classList.toggle("nolabel");
        });

        this.positions();
        this.bindEvents();
        this.applyView();
        if (this.G.n > 70) this.svg.classList.add("nolabel");
        const st = document.createElementNS(NS, "style");
        st.textContent = ".nolabel text{display:none}";
        svg.appendChild(st);
    }

    positions() {
        this.G.edges.forEach(([a, b], k) => {
            const l = this.edgeEls[k];
            l.setAttribute("x1", this.px(a)); l.setAttribute("y1", this.py(a));
            l.setAttribute("x2", this.px(b)); l.setAttribute("y2", this.py(b));
        });
        this.nodeEls.forEach((g, i) => g.setAttribute("transform", `translate(${this.px(i)},${this.py(i)})`));
    }

    applyView() {
        this.vp.setAttribute("transform", `translate(${this.view.x},${this.view.y}) scale(${this.view.k})`);
    }

    toSvg(evt) {
        const r = this.svg.getBoundingClientRect();
        const scale = Math.min(r.width / this.W, r.height / this.H);
        const offX = (r.width - this.W * scale) / 2, offY = (r.height - this.H * scale) / 2;
        return { x: (evt.clientX - r.left - offX) / scale, y: (evt.clientY - r.top - offY) / scale };
    }

    zoomAt(x, y, f) {
        const k = Math.max(0.3, Math.min(6, this.view.k * f));
        f = k / this.view.k;
        this.view.x = x - (x - this.view.x) * f;
        this.view.y = y - (y - this.view.y) * f;
        this.view.k = k;
        this.applyView();
    }

    bindEvents() {
        let drag = null;
        this.svg.addEventListener("wheel", e => {
            e.preventDefault();
            const p = this.toSvg(e);
            this.zoomAt(p.x, p.y, e.deltaY < 0 ? 1.12 : 0.89);
        }, { passive: false });

        this.svg.addEventListener("pointerdown", e => {
            const node = e.target.closest(".g-node");
            const p = this.toSvg(e);
            drag = node ? { type: "node", i: +node.dataset.i } : { type: "pan", sx: p.x, sy: p.y, vx: this.view.x, vy: this.view.y };
            this.svg.setPointerCapture(e.pointerId);
        });
        this.svg.addEventListener("pointermove", e => {
            const p = this.toSvg(e);
            if (drag && drag.type === "pan") {
                this.view.x = drag.vx + (p.x - drag.sx);
                this.view.y = drag.vy + (p.y - drag.sy);
                this.applyView();
            } else if (drag && drag.type === "node") {
                const gx = (p.x - this.view.x) / this.view.k, gy = (p.y - this.view.y) / this.view.k;
                this.layout[drag.i].x = Math.max(0, Math.min(1, (gx - 30) / (this.W - 60)));
                this.layout[drag.i].y = Math.max(0, Math.min(1, (gy - 30) / (this.H - 60)));
                this.positions();
                if (this.opts.onNodeMove) this.opts.onNodeMove(this);
            } else {
                const node = e.target.closest(".g-node");
                if (node) this.hover(+node.dataset.i, e); else this.unhover();
            }
        });
        const end = () => { drag = null; };
        this.svg.addEventListener("pointerup", end);
        this.svg.addEventListener("pointercancel", end);
        this.svg.addEventListener("pointerleave", () => { if (!drag) this.unhover(); });
    }

    hover(i, e) {
        if (this.hoverI === i) { this.moveTip(e); return; }
        this.hoverI = i;
        const nb = new Set(this.G.adj[i]); nb.add(i);
        this.nodeEls.forEach((g, j) => g.classList.toggle("dim", !nb.has(j)));
        this.G.edges.forEach(([a, b], k) => {
            const on = a === i || b === i;
            this.edgeEls[k].classList.toggle("hl", on);
            this.edgeEls[k].classList.toggle("dim", !on);
        });
        const s = this.G.sesi[i];
        const c = this.color[i];
        const { hari, sph } = this.opts;
        this.tip.innerHTML = `<b>${Core.esc(s.id_sesi)}</b> · ${Core.esc(s.mata_kuliah)} (${Core.esc(s.kelas)})<br>
            ${Core.esc(s.dosen)}<br>${Core.esc(s.ruang_lab)} · ${Core.esc((s.peralatan_lab || []).join(", "))}<br>
            Asisten: ${Core.esc((s.asisten || []).join(", "))}<br>
            Derajat: <b>${this.deg[i]}</b> · Warna: <b>${c >= 0 ? c : "–"}</b>${c >= 0 && hari && this.opts.compact ? " → " + Core.esc(Core.slotLabel(c, hari, sph)) : ""}`;
        this.tip.classList.remove("hidden");
        this.moveTip(e);
    }
    moveTip(e) {
        const r = this.box.getBoundingClientRect();
        let x = e.clientX - r.left + 14, y = e.clientY - r.top + 14;
        if (x + 290 > r.width) x -= 300;
        if (y + 120 > r.height) y -= 130;
        this.tip.style.left = x + "px"; this.tip.style.top = y + "px";
    }
    unhover() {
        if (this.hoverI === undefined) return;
        this.hoverI = undefined;
        this.tip.classList.add("hidden");
        this.nodeEls.forEach(g => g.classList.remove("dim"));
        this.edgeEls.forEach(l => l.classList.remove("hl", "dim"));
        if (this.focusColor !== undefined) this.highlightColor(this.focusColor);
    }

    /** Terapkan array warna (-1 = belum diwarnai) dan node yang sedang diproses. */
    setColors(color, current = -1) {
        this.color = color;
        this.nodeEls.forEach((g, i) => {
            const c = color[i];
            g.classList.toggle("uncolored", c < 0);
            g.classList.toggle("current", i === current);
            g.firstChild.style.fill = c >= 0 ? Core.color(c) : "";
        });
    }

    highlightColor(c) {
        this.focusColor = c;
        this.nodeEls.forEach((g, i) => g.classList.toggle("dim", c !== undefined && this.color[i] !== c));
        this.edgeEls.forEach(l => l.classList.toggle("dim", c !== undefined));
    }
}
