// Nour Oumousse — static portfolio (no build step, vanilla JS)

// Current year in footer
document.getElementById("year").textContent = new Date().getFullYear();

// Copy-email button
const copyBtn = document.getElementById("copy-btn");
if (copyBtn) {
  copyBtn.addEventListener("click", async () => {
    const email = copyBtn.dataset.email;
    try {
      await navigator.clipboard.writeText(email);
    } catch {
      // Fallback for older browsers / non-secure contexts
      const ta = document.createElement("textarea");
      ta.value = email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    const original = copyBtn.textContent;
    copyBtn.textContent = "copied ✓";
    copyBtn.style.borderColor = "var(--accent)";
    copyBtn.style.color = "var(--accent)";
    setTimeout(() => {
      copyBtn.textContent = original;
      copyBtn.style.borderColor = "";
      copyBtn.style.color = "";
    }, 1600);
  });
}

// Reveal-on-scroll animation (progressive enhancement)
const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (!prefersReduced && "IntersectionObserver" in window) {
  const targets = document.querySelectorAll(".card, .timeline li, .section-head, .contact-box");
  targets.forEach((el) => el.classList.add("reveal"));
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("visible");
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  targets.forEach((el) => io.observe(el));
}


// Site-wide music player: the single MP3 stored in the repository's media folder.
// Playback starts only after the visitor presses the music control.
(() => {
  const toggle = document.querySelector(".music-toggle");
  if (!toggle) return;

  const audio = new Audio(encodeURI("media/Tasuta Nimal Fadma ⴼⴰⴹⵎⴰ Karaoke 🎤.mp3"));
  audio.preload = "none";
  audio.loop = true;
  audio.volume = 0.42;

  function updateButton(playing) {
    toggle.setAttribute("aria-pressed", String(playing));
    toggle.setAttribute("aria-label", playing ? "Turn background music off" : "Turn background music on");
    toggle.title = playing ? "Turn background music off" : "Turn background music on";
  }

  toggle.addEventListener("click", async () => {
    if (toggle.disabled) return;
    toggle.disabled = true;
    try {
      if (audio.paused) {
        await audio.play();
        updateButton(true);
      } else {
        audio.pause();
        updateButton(false);
      }
    } catch (error) {
      console.error("Background music could not start:", error);
      updateButton(false);
      toggle.title = "Music could not start — try again";
    } finally {
      toggle.disabled = false;
    }
  });

  audio.addEventListener("ended", () => updateButton(false));
  window.addEventListener("pagehide", () => {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  });
})();


// Persistent site-wide four-theme switch. Dusk is the default for new visitors.
(() => {
  const root = document.documentElement;
  const toggle = document.querySelector(".theme-toggle");
  if (!toggle) return;

  let savedTheme = null;
  try { savedTheme = localStorage.getItem("nour-theme"); } catch {}
  const initialTheme = ["dark", "light", "dusk"].includes(savedTheme) ? savedTheme : "dusk";
  const themes = ["dark", "light", "dusk"];
  const labels = {
    dark: { next: "light", icon: "☾" },
    light: { next: "dusk", icon: "☼" },
    dusk: { next: "dark", icon: "◐" }
  };

  function applyTheme(theme) {
    root.dataset.theme = theme;
    const settings = labels[theme];
    toggle.setAttribute("aria-pressed", String(theme !== "dark"));
    toggle.setAttribute("aria-label", "Switch to " + settings.next + " mode");
    toggle.title = "Switch to " + settings.next + " mode";
    toggle.querySelector("span").textContent = settings.icon;

    // Match the favicon to the active palette, including saved preferences.
    const favicon = document.querySelector('link[rel~="icon"]');
    if (favicon) {
      const palettes = {
        dark: { background: "#0a0a0b", foreground: "#d4ff3f" },
        light: { background: "#f5f5f1", foreground: "#668500" },
        dusk: { background: "#252b33", foreground: "#f0bd72" }
      };
      const colors = palettes[theme];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${colors.background}"/><text x="16" y="22" font-family="monospace" font-size="16" font-weight="700" fill="${colors.foreground}" text-anchor="middle">N</text></svg>`;
      favicon.href = "data:image/svg+xml," + encodeURIComponent(svg);
    }
  }

  applyTheme(initialTheme);
  toggle.addEventListener("click", () => {
    const currentIndex = themes.indexOf(root.dataset.theme);
    const nextTheme = themes[(currentIndex + 1) % themes.length];
    applyTheme(nextTheme);
    try { localStorage.setItem("nour-theme", nextTheme); } catch {}
  });
})();

// Connected pixel ribbon: draw a continuous stepped path behind the pointer,
// then erode it from the tail so it vanishes as one connected line.
(() => {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!finePointer.matches || reducedMotion.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "pixel-cursor-trail";
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed", inset: "0", zIndex: "8",
    width: "100%", height: "100%", pointerEvents: "none"
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) { canvas.remove(); return; }

  // Smaller cells give the trail the finer pixel scale of the reference.
  const cell = 2.5;
  const life = 620;
  const segments = [];
  let lastCell = null;
  let frame = 0;
  let color = "212, 255, 63";
  let dpr = 1;

  function readThemeColor() {
    const probe = document.createElement("span");
    probe.style.color = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#d4ff3f";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color.match(/[\d.]+/g);
    probe.remove();
    if (rgb && rgb.length >= 3) color = rgb.slice(0, 3).map(Number).join(", ");
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addCell(x, y, now) {
    const cx = Math.floor(x / cell) * cell;
    const cy = Math.floor(y / cell) * cell;
    const key = cx + ":" + cy;
    if (segments.length && segments[segments.length - 1].key === key) return;
    segments.push({ x: cx, y: cy, key, born: now });
    if (segments.length > 420) segments.shift();
  }

  // Bresenham's algorithm fills every grid cell between pointer samples,
  // ensuring the trail is a connected pixel line even during fast movement.
  function connect(from, to, now) {
    let x0 = from.x, y0 = from.y;
    const x1 = to.x, y1 = to.y;
    const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
    const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
    let error = dx + dy;
    while (true) {
      addCell(x0 * cell + cell / 2, y0 * cell + cell / 2, now);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * error;
      const stepX = e2 >= dy;
      const stepY = e2 <= dx;

      // When the line crosses a diagonal, fill the side cell as well.
      // This makes every pixel share an edge with the next instead of
      // merely touching at a corner, so fast movements stay visually solid.
      if (stepX && stepY) {
        addCell((x0 + sx) * cell + cell / 2, y0 * cell + cell / 2, now);
        addCell(x0 * cell + cell / 2, (y0 + sy) * cell + cell / 2, now);
      }
      if (stepX) { error += dy; x0 += sx; }
      if (stepY) { error += dx; y0 += sy; }
    }
  }

  function draw() {
    const now = performance.now();
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let firstAlive = 0;
    while (firstAlive < segments.length && now - segments[firstAlive].born >= life) firstAlive++;
    if (firstAlive) segments.splice(0, firstAlive);

    for (let i = 0; i < segments.length; i++) {
      const s = segments[i];
      const age = (now - s.born) / life;
      const tailFade = Math.min(1, (i + 1) / 5);
      const alpha = Math.max(0, (1 - age) * tailFade);
      ctx.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
      ctx.fillRect(s.x, s.y, cell, cell);
    }
    if (segments.length) frame = requestAnimationFrame(draw);
    else frame = 0;
  }

  function onMove(event) {
    if (event.pointerType !== "mouse") return;
    const next = {
      x: Math.floor(event.clientX / cell),
      y: Math.floor(event.clientY / cell)
    };
    const now = performance.now();
    if (lastCell) connect(lastCell, next, now);
    else addCell(event.clientX, event.clientY, now);
    lastCell = next;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  readThemeColor();
  resize();
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("blur", () => { lastCell = null; });
  const themeObserver = new MutationObserver(readThemeColor);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      segments.length = 0;
      canvas.remove();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", resize);
      themeObserver.disconnect();
    }
  });
})();
