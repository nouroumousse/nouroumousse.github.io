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

// Pixel trail: small accent-colored squares are stamped along the pointer path,
// then dissolve individually. The native cursor and all page interactions remain intact.
(() => {
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!finePointer.matches || reducedMotion.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "pixel-cursor-trail";
  canvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) { canvas.remove(); return; }

  const life = 520;
  const maxPixels = 260;
  const pixels = [];
  let frame = 0;
  let lastX = null;
  let lastY = null;
  let lastStampX = null;
  let lastStampY = null;
  let pixelColor = "212, 255, 63";
  let dpr = 1;

  function readThemeColor() {
    const value = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    const probe = document.createElement("span");
    probe.style.color = value || "#d4ff3f";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const color = getComputedStyle(probe).color;
    probe.remove();
    const match = color.match(/[\d.]+/g);
    if (match && match.length >= 3) pixelColor = match.slice(0, 3).map(Number).join(", ");
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stamp(x, y, now) {
    // A compact, irregular cluster gives the path its deliberately pixelated edge.
    const count = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      const size = 2.5 + Math.random() * 4.5;
      pixels.push({
        x: x + (Math.random() - .5) * 17,
        y: y + (Math.random() - .5) * 17,
        size,
        born: now,
        alpha: .45 + Math.random() * .5
      });
    }
    if (pixels.length > maxPixels) pixels.splice(0, pixels.length - maxPixels);
  }

  function draw() {
    const now = performance.now();
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    let alive = 0;

    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      const progress = (now - p.born) / life;
      if (progress >= 1) continue;
      const fade = 1 - progress;
      const flicker = .88 + Math.sin(progress * 22 + p.x) * .12;
      ctx.fillStyle = `rgba(${pixelColor}, ${(p.alpha * fade * flicker).toFixed(3)})`;
      const size = p.size * (.72 + fade * .28);
      ctx.fillRect(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2, size, size);
      pixels[alive++] = p;
    }
    pixels.length = alive;
    if (pixels.length) frame = requestAnimationFrame(draw);
    else frame = 0;
  }

  function onPointerMove(event) {
    if (event.pointerType !== "mouse") return;
    const x = event.clientX;
    const y = event.clientY;
    const now = performance.now();

    if (lastX === null) {
      stamp(x, y, now);
    } else {
      const dx = x - lastX;
      const dy = y - lastY;
      const distance = Math.hypot(dx, dy);
      const spacing = 7;
      const steps = Math.max(1, Math.floor(distance / spacing));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const sx = lastX + dx * t;
        const sy = lastY + dy * t;
        if (lastStampX === null || Math.hypot(sx - lastStampX, sy - lastStampY) >= spacing) {
          stamp(sx, sy, now);
          lastStampX = sx;
          lastStampY = sy;
        }
      }
    }

    lastX = x;
    lastY = y;
    if (!frame) frame = requestAnimationFrame(draw);
  }

  readThemeColor();
  resize();
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener("blur", () => {
    lastX = lastY = lastStampX = lastStampY = null;
  });
  const themeObserver = new MutationObserver(readThemeColor);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      pixels.length = 0;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      canvas.remove();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("resize", resize);
      themeObserver.disconnect();
    }
  });
})();
