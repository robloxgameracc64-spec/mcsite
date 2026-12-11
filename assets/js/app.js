/* ============================================================
   mcsite launcher
   ============================================================ */

(() => {
  "use strict";

  const VERSIONS = {
    "1.12": {
      label: "1.12",
      edition: "world of color",
      file: "games/1.12.html",
      cover: "assets/covers/1.12.webp",
      size: "22 mb",
      accent: "#62c8ff",
    },
    "26.2": {
      label: "26.2",
      edition: "tiny takeover",
      file: "games/26.2.html",
      cover: "assets/covers/26.2.webp",
      size: "73 mb",
      accent: "#ffa86b",
    },
    "26.3": {
      label: "26.3",
      edition: "wilderness bound",
      file: "games/26.3.html",
      cover: "assets/covers/26.3.webp",
      size: "75 mb",
      accent: "#9fe870",
    },
  };

  const ORDER = ["1.12", "26.2", "26.3"];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isFile = window.location.protocol === "file:";

  // Optional hook for hosts that cannot serve games/ directly (e.g. a Google
  // Sites embed fetching builds from GitHub). Returns a URL the iframe can use.
  const gameResolver =
    typeof window.MCSITE_RESOLVE_GAME === "function" ? window.MCSITE_RESOLVE_GAME : null;
  let loadSeq = 0;

  const overlay = document.getElementById("gameOverlay");
  const frame = document.getElementById("gameFrame");
  const loader = document.getElementById("gameLoader");
  const loaderKicker = document.getElementById("loaderKicker");
  const loaderNote = document.getElementById("loaderNote");
  const gameThumb = document.getElementById("gameThumb");
  const gameTitle = document.getElementById("gameTitle");
  const gameEdition = document.getElementById("gameEdition");
  const openGameLink = document.getElementById("openGame");
  const pageFsButton = document.getElementById("pageFullscreen");
  const overlayFsButton = document.getElementById("overlayFullscreen");
  const closeButton = document.getElementById("closeGame");
  const randomButton = document.getElementById("randomBuild");
  const toast = document.getElementById("toast");
  const protocolBanner = document.getElementById("protocolBanner");

  let current = null;
  let lastFocus = null;
  let closeTimer = null;
  let loadTimer = null;
  let toastTimer = null;

  /* ---------- helpers ---------- */

  function centerOf(element) {
    const rect = element.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height * 0.4 };
  }

  function showToast(message) {
    if (!toast) return;
    window.clearTimeout(toastTimer);
    toast.textContent = message;
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3000);
  }

  function burst(x, y, accent) {
    if (reduceMotion) return;
    const colors = [accent || "#62c8ff", "#ffffff", "#9fe870", "#62c8ff", "#ffa86b"];
    for (let i = 0; i < 14; i += 1) {
      const pixel = document.createElement("span");
      const angle = Math.random() * Math.PI * 2;
      const distance = 26 + Math.random() * 68;
      pixel.className = "pixel-burst";
      pixel.style.left = `${x}px`;
      pixel.style.top = `${y}px`;
      pixel.style.setProperty("--bx", `${Math.cos(angle) * distance}px`);
      pixel.style.setProperty("--by", `${Math.sin(angle) * distance + 24}px`);
      pixel.style.setProperty("--br", `${Math.random() * 220 - 110}deg`);
      pixel.style.setProperty("--burst-color", colors[i % colors.length]);
      document.body.appendChild(pixel);
      window.setTimeout(() => pixel.remove(), 950);
    }
  }

  function setLoaderVisible(visible) {
    loader.classList.toggle("is-hidden", !visible);
    if (visible) {
      loader.removeAttribute("aria-hidden");
    } else {
      loader.setAttribute("aria-hidden", "true");
    }
  }

  function showLoader(version, copy) {
    loaderKicker.textContent = copy || `launching ${version.label}`;
    loaderNote.textContent = `first load pulls about ${version.size}, then it caches.`;
    setLoaderVisible(true);
    window.clearTimeout(loadTimer);
    loadTimer = window.setTimeout(() => {
      if (current && !overlay.hidden) {
        loaderNote.textContent = "still building terrain — big builds can take a moment.";
      }
    }, 9000);
  }

  function hideLoader() {
    window.clearTimeout(loadTimer);
    setLoaderVisible(false);
  }

  function setOverlayOpen(open) {
    if (open) {
      overlay.hidden = false;
      overlay.setAttribute("aria-hidden", "false");
      document.body.classList.add("is-locked");
      // Force the display change to flush before starting the transition.
      void overlay.offsetWidth;
      overlay.classList.add("is-open");
    } else {
      overlay.classList.remove("is-open");
      overlay.setAttribute("aria-hidden", "true");
    }
  }

  /* ---------- launch / close ---------- */

  async function openGame(id, point) {
    const version = VERSIONS[id];
    if (!version) return;

    if (isFile) {
      showToast("opened in a new tab — run start.bat for saves and in-page play.");
      window.open(version.file, "_blank", "noopener");
      return;
    }

    current = id;
    lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    gameThumb.src = version.cover;
    gameThumb.alt = "";
    gameTitle.textContent = version.label;
    gameEdition.textContent = version.edition;
    openGameLink.title = `Open ${version.label} in a new tab`;

    window.clearTimeout(closeTimer);
    showLoader(version);
    setOverlayOpen(true);

    const seq = ++loadSeq;

    if (gameResolver) {
      try {
        const resolved = await gameResolver(version);
        if (seq !== loadSeq || current !== id) return;
        openGameLink.href = resolved;
        frame.src = resolved;
      } catch {
        if (seq === loadSeq) {
          loaderNote.textContent = "could not fetch the build — github may be blocked on this network.";
        }
        return;
      }
    } else {
      openGameLink.href = version.file;
      frame.src = version.file;
    }

    const p = point || centerOf(document.querySelector(`[data-launch="${id}"]`) || overlay);
    burst(p.x, p.y, version.accent);

    try {
      history.replaceState(null, "", `#play-${encodeURIComponent(id)}`);
    } catch {
      /* history can be fussy in locked-down contexts; the launcher still works. */
    }

    window.setTimeout(() => closeButton.focus({ preventScroll: true }), 80);
  }

  function closeGame() {
    if (!current && overlay.hidden) return;

    loadSeq += 1;

    if (document.fullscreenElement === overlay) {
      document.exitFullscreen().catch(() => {});
    }

    window.clearTimeout(closeTimer);
    window.clearTimeout(loadTimer);
    setOverlayOpen(false);

    closeTimer = window.setTimeout(() => {
      overlay.hidden = true;
      frame.src = "about:blank";
      document.body.classList.remove("is-locked");
      setLoaderVisible(true);
      current = null;
      if (lastFocus && document.contains(lastFocus)) {
        lastFocus.focus({ preventScroll: true });
      }
      lastFocus = null;
    }, 260);

    try {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch {
      /* ignore */
    }
  }

  async function openInNewTab(id) {
    const version = VERSIONS[id];
    if (!version) return;

    if (gameResolver) {
      try {
        const resolved = await gameResolver(version);
        const win = window.open(resolved, "_blank", "noopener");
        if (!win) showToast("popup blocked by the browser.");
      } catch {
        showToast("could not fetch the build.");
      }
      return;
    }

    window.open(version.file, "_blank", "noopener");
  }

  /* ---------- fullscreen ---------- */

  function fullscreenSupported() {
    return Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);
  }

  async function togglePageFullscreen() {
    if (!fullscreenSupported()) {
      showToast("fullscreen is not available in this browser.");
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      showToast("fullscreen was blocked by the browser.");
    }
  }

  async function toggleOverlayFullscreen() {
    if (!fullscreenSupported()) {
      showToast("fullscreen is not available in this browser.");
      return;
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await overlay.requestFullscreen();
      }
    } catch {
      showToast("fullscreen was blocked by the browser.");
    }
  }

  function syncFullscreenUi() {
    const pageOn = document.fullscreenElement === document.documentElement;
    pageFsButton.classList.toggle("is-fullscreen", pageOn);
    pageFsButton.setAttribute("aria-pressed", String(pageOn));

    const overlayOn = document.fullscreenElement === overlay;
    overlayFsButton.classList.toggle("is-fullscreen", overlayOn);
    overlayFsButton.setAttribute("aria-pressed", String(overlayOn));
  }

  if (!fullscreenSupported()) {
    pageFsButton.hidden = true;
    overlayFsButton.hidden = true;
  }

  /* ---------- events ---------- */

  document.addEventListener("click", (event) => {
    const launch = event.target.closest("[data-launch]");
    if (launch) {
      event.preventDefault();
      const point = event.clientX || event.clientY
        ? { x: event.clientX, y: event.clientY }
        : centerOf(launch);
      openGame(launch.dataset.launch, point);
      return;
    }

    const launchNew = event.target.closest("[data-launch-new]");
    if (launchNew) {
      event.preventDefault();
      openInNewTab(launchNew.dataset.launchNew);
    }
  });

  pageFsButton.addEventListener("click", togglePageFullscreen);
  overlayFsButton.addEventListener("click", toggleOverlayFullscreen);
  closeButton.addEventListener("click", closeGame);
  document.addEventListener("fullscreenchange", syncFullscreenUi);

  document.getElementById("reloadGame").addEventListener("click", () => {
    if (!current) return;
    const version = VERSIONS[current];
    showLoader(version, `reloading ${version.label}`);
    try {
      frame.contentWindow.location.reload();
    } catch {
      // blob: documents cannot always be told to reload cross-context.
      if (gameResolver && frame.src) frame.src = frame.src;
      else if (!gameResolver) frame.src = `${version.file}?reload=${Date.now()}`;
      else hideLoader();
    }
  });

  document.getElementById("loadOpenTab").addEventListener("click", () => {
    if (current) openInNewTab(current);
  });

  randomButton.addEventListener("click", (event) => {
    const choices = ORDER.filter((id) => id !== current);
    const id = choices[Math.floor(Math.random() * choices.length)];
    showToast(`random pick — ${id}, ${VERSIONS[id].edition}`);
    const point = event.clientX || event.clientY
      ? { x: event.clientX, y: event.clientY }
      : centerOf(randomButton);
    openGame(id, point);
  });

  frame.addEventListener("load", () => {
    const src = frame.getAttribute("src") || "";
    if (!current || overlay.hidden || !src || src === "about:blank") return;
    hideLoader();
  });

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;

    const active = document.activeElement;
    const typing =
      active &&
      (active.tagName === "INPUT" ||
        active.tagName === "TEXTAREA" ||
        active.tagName === "SELECT" ||
        active.isContentEditable);
    if (typing) return;

    const key = event.key.toLowerCase();
    const overlayOpen = !overlay.hidden;

    if (overlayOpen) {
      if (key === "escape" && !document.fullscreenElement) {
        event.preventDefault();
        closeGame();
      } else if (key === "f") {
        event.preventDefault();
        toggleOverlayFullscreen();
      }
      return;
    }

    if (key === "f") {
      event.preventDefault();
      togglePageFullscreen();
      return;
    }

    const slot = Number(event.key);
    if (slot >= 1 && slot <= 3) {
      event.preventDefault();
      openGame(ORDER[slot - 1], { x: window.innerWidth / 2, y: window.innerHeight * 0.35 });
    }
  });

  if (protocolBanner) {
    if (isFile) {
      protocolBanner.hidden = false;
      document.getElementById("dismissBanner").addEventListener("click", () => {
        protocolBanner.hidden = true;
      });
    }
  }

  /* ---------- hover glow + reveal ---------- */

  if (window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".game-card").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--px", `${event.clientX - rect.left}px`);
        card.style.setProperty("--py", `${event.clientY - rect.top}px`);
      });
    });
  }

  const revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !reduceMotion) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    revealItems.forEach((item) => observer.observe(item));
  } else {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  }

  syncFullscreenUi();

  // Deep link support: /#play-26.3 opens that build straight away.
  if (!isFile) {
    const match = window.location.hash.match(/^#play-(.+)$/);
    if (match) {
      const requested = decodeURIComponent(match[1]);
      if (VERSIONS[requested]) {
        window.setTimeout(() => openGame(requested, { x: 0, y: 0 }), 300);
      }
    }
  }
})();
