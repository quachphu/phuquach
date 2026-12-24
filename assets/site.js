// Pinterest puts the board straight into the page, so it is coloured here to match the site.
const mountBoard = (el, { bg, fg, height = 900 }) => {
  if (el.dataset.ready) return;
  el.dataset.ready = "1";
  el.innerHTML = `<a data-pin-do="embedBoard" data-pin-board-width="1400" data-pin-scale-height="${height}" data-pin-scale-width="200" href="https://www.pinterest.com/quachphuwork/house/">See the board on Pinterest</a>`;
  const paint = () => {
    const root = el.querySelector('span[class*="embed_grid"]');
    if (!root) return false;
    const set = (n, p, v) => n.style.setProperty(p, v, "important");
    set(root, "background", bg); set(root, "max-width", "none"); set(root, "width", "100%"); set(root, "box-shadow", "none"); set(root, "border-radius", "0");
    root.querySelectorAll("span").forEach((s) => {
      if (getComputedStyle(s).backgroundColor === "rgb(255, 255, 255)") set(s, "background-color", bg);
      if (!s.children.length && s.textContent.trim()) set(s, "color", fg);
    });
    return true;
  };
  const watch = new MutationObserver(() => paint() && setTimeout(() => { paint(); watch.disconnect(); }, 600));
  watch.observe(el, { childList: true, subtree: true });
  const s = document.createElement("script");
  s.src = "https://assets.pinterest.com/js/pinit.js"; s.async = true;
  document.body.append(s);
};

// Tabs behave like separate pages: each has its own address and the back button works.
const startTabs = (onShow) => {
  const pages = [...document.querySelectorAll("[data-page]")];
  const show = () => {
    const id = location.hash.slice(1);
    const page = pages.find((p) => p.id === id) || pages[0];
    pages.forEach((p) => (p.hidden = p !== page));
    document.querySelectorAll("nav a").forEach((a) => (a.hash === "#" + page.id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    document.body.dataset.at = page.id;
    document.title = page.id === pages[0].id ? "Phu Quach" : `${page.dataset.page} | Phu Quach`;
    // Browsers misjudge lazy loading inside columns, so fetch a gallery as soon as its tab opens
    page.querySelectorAll(".wall img").forEach((i) => (i.loading = "eager"));
    scrollTo(0, 0);
    onShow?.(page);
  };
  addEventListener("hashchange", show);
  show();
};

// Shared photo viewer: Escape closes it, arrow keys move, focus returns to the photo.
const startViewer = () => {
  const d = document.createElement("dialog");
  d.className = "viewer"; d.setAttribute("aria-label", "Photo viewer");
  d.innerHTML = '<img alt=""><form method="dialog"><button type="button" data-step="-1">Previous</button><button type="button" data-step="1">Next</button><button>Close</button></form>';
  document.body.append(d);
  let list = [], at = 0;
  const go = (i) => { at = (i + list.length) % list.length; const im = d.querySelector("img"); im.src = list[at].dataset.full; im.alt = list[at].querySelector("img").alt; };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-full]");
    if (b) { list = [...b.closest("[data-photos]").querySelectorAll("[data-full]")]; go(list.indexOf(b)); d.showModal(); }
    const step = e.target.closest("[data-step]");
    if (step) go(at + Number(step.dataset.step));
    if (e.target === d) d.close();
  });
  d.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") go(at + 1); if (e.key === "ArrowLeft") go(at - 1); });
};

const startMenu = () => {
  const b = document.querySelector(".menu"), nav = document.querySelector("nav");
  const set = (open) => { b.setAttribute("aria-expanded", open); nav.classList.toggle("open", open); };
  b.onclick = () => set(b.getAttribute("aria-expanded") !== "true");
  nav.addEventListener("click", () => set(false));
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { set(false); b.focus(); } });
};

/* Foam: each tile is a four-sided pyramid lit by one lamp. It rises in a wave, leans away from the pointer,
   and a click sends a ripple through it. Nothing is drawn once it has settled. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const TONES = { orange: [[132, 38, 4], [242, 102, 37], [255, 158, 98]], black: [[0, 0, 0], [10, 10, 10], [84, 80, 77]] };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const soft = (t) => 1 - (1 - clamp(t)) ** 4;
function pyramid(c, x, y, t, ax, ay, [lo, base, hi], shade) {
  for (const [nx, ny, x1, y1, x2, y2] of [[0, -1, x, y, x + t, y], [1, 0, x + t, y, x + t, y + t], [0, 1, x + t, y + t, x, y + t], [-1, 0, x, y + t, x, y]]) {
    const v = clamp(shade(nx, ny), -1, 1);
    c.fillStyle = c.strokeStyle = `rgb(${(v < 0 ? mix(base, lo, -v) : mix(base, hi, v)).map(Math.round)})`; c.lineWidth = .6;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(ax, ay); c.closePath(); c.fill(); c.stroke();
  }
}
class Foam {
  constructor(el) {
    this.el = el; this.cv = el.querySelector("canvas"); this.c = this.cv.getContext("2d");
    this.tones = TONES[el.classList.contains("black") ? "black" : "orange"];
    this.press = 0; this.pressTo = 0; this.waves = []; this.born = 0;
    if (still) return;
    const at = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    el.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; [this.px, this.py] = at(e); this.pressTo = 1; this.lamp(this.px, this.py, .12); });
    el.addEventListener("pointerleave", () => { this.pressTo = 0; this.wake(); });
    el.addEventListener("pointerdown", (e) => { this.waves.push([...at(e), performance.now()]); this.wake(); });
  }
  measure() {
    const r = this.el.getBoundingClientRect(); if (!r.width) return;
    const d = Math.min(devicePixelRatio, 2); this.w = r.width; this.h = r.height; this.t = r.width < 700 ? 40 : 64;
    this.cv.width = this.w * d; this.cv.height = this.h * d; this.c.setTransform(d, 0, 0, d, 0, 0);
    const flats = [...this.el.querySelectorAll("[data-flat]")].map((n) => { const b = n.getBoundingClientRect(); return [b.left - r.left, b.top - r.top, b.right - r.left, b.bottom - r.top]; });
    this.tiles = [];
    for (let y = 0; y < this.h; y += this.t) for (let x = 0; x < this.w; x += this.t) {
      const near = Math.min(...flats.map(([l, t, R, b]) => Math.hypot(Math.max(l - x - this.t, 0, x - R), Math.max(t - y - this.t, 0, y - b))));
      this.tiles.push([x, y, Math.min(near / (this.t * 2.2), 1)]);
    }
    if (this.x === undefined || still) { this.x = this.tx = this.w * .3; this.y = this.ty = this.h * .15; }
    this.draw(performance.now());
  }
  rise() { this.measure(); if (still || !this.tiles) return; this.born = performance.now(); this.x = this.w * 1.15; this.y = -80; this.lamp(this.w * .3, this.h * .15, .04); }
  lamp(x, y, ease) { this.tx = x; this.ty = y; this.ease = ease; this.wake(); }
  wake() {
    if (this.run || !this.tiles) return;
    const step = (now) => {
      this.x += (this.tx - this.x) * this.ease; this.y += (this.ty - this.y) * this.ease;
      this.press += (this.pressTo - this.press) * .14;
      this.waves = this.waves.filter((w) => now - w[2] < 1500);
      this.draw(now);
      const busy = now - this.born < 1700 || this.waves.length || Math.abs(this.pressTo - this.press) > .01 || Math.hypot(this.tx - this.x, this.ty - this.y) > .6;
      this.run = busy && this.el.offsetParent !== null ? requestAnimationFrame(step) : 0;
    };
    this.run = requestAnimationFrame(step);
  }
  draw(now) {
    const { c, t } = this, reach = t * 4;
    for (const [x, y, k] of this.tiles) {
      const mx = x + t / 2, my = y + t / 2; let h = k, lx = 0, ly = 0;
      if (k) {
        h *= soft((now - this.born - (mx + my) / (this.w + this.h) * 800) / 850);
        if (this.press > .01) { const dx = mx - this.px, dy = my - this.py, d = Math.hypot(dx, dy) || 1, f = clamp(1 - d / reach) * this.press * k; h *= 1 - f * .55; lx += dx / d * f * t * .3; ly += dy / d * f * t * .3; }
        for (const [wx, wy, t0] of this.waves) { const age = now - t0, dx = mx - wx, dy = my - wy, d = Math.hypot(dx, dy) || 1, f = Math.exp(-(((d - age * .75) / (t * 1.4)) ** 2)) * (1 - age / 1500) * k; lx += dx / d * f * t * .36; ly += dy / d * f * t * .36; h *= 1 + f * .5; }
      }
      const dx = this.x - mx, dy = this.y - my, len = Math.hypot(dx, dy, 230), fall = 1 / (1 + (len / 900) ** 2);
      pyramid(c, x, y, t, mx + lx, my + ly, this.tones, (nx, ny) => ((nx * dx + ny * dy) * .82 + 69) / len * (.45 + .75 * fall) * h);
    }
  }
}
const foams = [...document.querySelectorAll(".foam")].map((el) => new Foam(el));
/* The film plays only while its tab is open, and the silent loop only while it is on screen */
const film = document.querySelector(".film"), loop = film.querySelector(".loop"), full = film.querySelector(".full"), play = film.querySelector(".play");
if (!still) new IntersectionObserver(([h]) => { h.isIntersecting && full.hidden ? loop.play().catch(() => {}) : loop.pause(); }, { threshold: .1 }).observe(loop);
play.addEventListener("click", () => { full.hidden = false; play.hidden = true; full.classList.add("opening"); full.addEventListener("animationend", () => { full.classList.remove("opening"); loop.pause(); }, { once: true }); full.play().catch(() => {}); full.focus({ preventScroll: true }); full.parentElement.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }); });
full.addEventListener("ended", () => { if (document.fullscreenElement) document.exitFullscreen(); full.hidden = true; play.hidden = false; if (!still) loop.play().catch(() => {}); });
const here = () => foams.filter((f) => page.contains(f.el));
let page, timer;
addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => here().forEach((f) => f.measure()), 120); });

/* Titles press outward from Archivo's narrowest width to its widest, when they sit on one line */
const widen = (h) => {
  const box = h.closest("[data-flat]"); if (still || h.classList.contains("widen") || h.offsetHeight > parseFloat(getComputedStyle(h).fontSize) * 1.5) return;
  box.style.minWidth = box.offsetWidth + "px"; h.classList.add("widen");
  h.addEventListener("animationend", () => { h.classList.remove("widen"); box.style.minWidth = ""; }, { once: true });
};
/* Photographs open tile by tile, once, the first time they are seen */
const opened = new WeakSet();
const open = (img, wait = 0) => { if (still || opened.has(img)) return img.classList.remove("waiting"); opened.add(img); img.style.setProperty("--wait", wait + "ms"); img.classList.remove("waiting"); img.classList.add("opening"); img.addEventListener("animationend", () => img.classList.remove("opening"), { once: true }); };
const seen = new IntersectionObserver((hits) => {
  const now = hits.filter((h) => h.isIntersecting).sort((a, b) => a.boundingClientRect.left - b.boundingClientRect.left);
  now.forEach((h, i) => { seen.unobserve(h.target); if (h.target.matches(".foam")) return foams.find((f) => f.el === h.target).rise(); const go = () => open(h.target, Math.min(i, 5) * 60); h.target.complete ? go() : (h.target.onload = h.target.onerror = go); });
}, { threshold: .12 });
if (!still) {
  document.querySelectorAll(".wall img, .set img, .club img").forEach((i) => { i.classList.add("waiting"); seen.observe(i); });
  seen.observe(document.querySelector(".next"));
  document.querySelectorAll(".yc details").forEach((d) => d.addEventListener("toggle", () => { const i = d.querySelector("img"); if (d.open && i && page?.id === "projects") { opened.delete(i); open(i, 80); } }));
}
/* The summary lights up word by word as it is read */
const summary = document.querySelector(".black-block p");
summary.innerHTML = summary.textContent.split(" ").map((w) => `<span>${w}</span>`).join(" ");
const words = [...document.querySelectorAll(".black-block span")];
const light = () => { if (still || page?.id !== "intro") return; const b = words[0].parentElement.getBoundingClientRect(), t = clamp((innerHeight * .92 - b.top) / (innerHeight * .5)) * (words.length + 6); words.forEach((w, i) => w.style.setProperty("--lit", clamp((t - i) / 6))); };
addEventListener("scroll", light, { passive: true });

/* Changing tabs: foam closes over the page corner to corner, then opens on the next one */
let going = null;
const cover = (next) => {
  const hash = next; if (going) { going.hash = hash; return; }
  going = { hash }; const cv = document.createElement("canvas"); cv.id = "cover"; cv.setAttribute("aria-hidden", "true"); document.body.append(cv);
  const c = cv.getContext("2d"), W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio, 2), t = W < 700 ? 56 : 96;
  cv.width = W * d; cv.height = H * d; c.scale(d, d);
  const tones = TONES[/spirit|entrepreneurs/.test(hash) ? "black" : "orange"], IN = 380, OUT = 460; let start = performance.now(), leaving = false;
  const step = (now) => {
    const age = now - start; c.clearRect(0, 0, W, H);
    for (let y = 0; y < H; y += t) for (let x = 0; x < W; x += t) {
      const lag = (x + y) / (W + H) * .55, k = clamp((age / (leaving ? OUT : IN) - lag) / .45), z = leaving ? 1 - k * k : soft(k); if (z <= 0) continue;
      const w = t * z + (z === 1 ? .5 : 0), o = (t - w) / 2; pyramid(c, x + o, y + o, w, x + t / 2, y + t / 2, tones, (nx, ny) => (nx * .5 - ny * .62) + .12);
    }
    if (cv.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  // Timers, not frames, decide when the page changes, so a slow device still gets there
  setTimeout(() => { location.hash = going.hash; leaving = true; start = performance.now() + 40; }, IN + 20);
  setTimeout(() => { cv.remove(); const last = going.hash; going = null; if (last !== location.hash) location.hash = last; }, IN + OUT + 60);
};
document.addEventListener("click", (e) => {
  const a = e.target.closest('header a[href^="#"]');
  if (!a || still || e.metaKey || e.ctrlKey || e.shiftKey || a.hash === (location.hash || "#intro")) return;
  e.preventDefault(); cover(a.hash);
});

const jobs = [...document.querySelectorAll(".job")], jump = [...document.querySelectorAll("[data-job]")];
jump.forEach((b) => b.addEventListener("click", () => jobs[b.dataset.job].scrollIntoView({ behavior: still ? "auto" : "smooth" })));
const mark = () => { if (!page || page.id !== "experience") return; let i = jobs.findLastIndex((j) => j.getBoundingClientRect().top < 200); if (innerHeight + scrollY >= document.body.scrollHeight - 4) i = jobs.length - 1; jump.forEach((b, n) => n === Math.max(i, 0) ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current")); };
addEventListener("scroll", mark, { passive: true });

const enter = () => { here().forEach((f) => f.el.matches(".next") ? f.measure() : f.rise()); light(); page.querySelectorAll(".foam h1").forEach(widen); const i = page.querySelector(".hero img"); if (i) open(i, 150); };
startMenu(); startViewer();
document.fonts.load("780 40px Archivo").catch(() => {}).then(() => startTabs((p) => { page = p; if (p.id !== "communities") full.pause(); enter(); mark(); if (p.id === "spirit") mountBoard(p.querySelector(".board"), { bg: "#000", fg: "#fff" }); }));
