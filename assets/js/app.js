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
  const API = "https://mc26.bucknbill-mc.workers.dev";
  const JOIN_FALLBACK = "wss://mc26.bucknbill-mc.workers.dev";
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isFile = window.location.protocol === "file:";

  // Optional hook for hosts that cannot serve games/ directly (e.g. a Google
  // Sites embed fetching builds from GitHub). Receives (version, onProgress)
  // and resolves to a URL the iframe can use.
  const gameResolver =
    typeof window.MCSITE_RESOLVE_GAME === "function" ? window.MCSITE_RESOLVE_GAME : null;
  let loadSeq = 0;

  const overlay = document.getElementById("gameOverlay");
  const stage = document.getElementById("gameStage");
  const frame = document.getElementById("gameFrame");
  const loader = document.getElementById("gameLoader");
  const loaderKicker = document.getElementById("loaderKicker");
  const loaderTitle = document.getElementById("loaderTitle");
  const loaderNote = document.getElementById("loaderNote");
  const loaderBar = document.getElementById("loaderBar");
  const loaderFill = document.getElementById("loaderFill");
  const loaderStats = document.getElementById("loaderStats");
  const loaderBytes = document.getElementById("loaderBytes");
  const loaderSpeed = document.getElementById("loaderSpeed");
  const loaderEta = document.getElementById("loaderEta");
  const gameThumb = document.getElementById("gameThumb");
  const gameTitle = document.getElementById("gameTitle");
  const gameEdition = document.getElementById("gameEdition");
  const openGameLink = document.getElementById("openGame");
  const pageFsButton = document.getElementById("pageFullscreen");
  const overlayFsButton = document.getElementById("overlayFullscreen");
  const fsExit = document.getElementById("fsExit");
  const closeButton = document.getElementById("closeGame");
  const randomButton = document.getElementById("randomBuild");
  const toast = document.getElementById("toast");
  const protocolBanner = document.getElementById("protocolBanner");

  let current = null;
  let lastFocus = null;
  let closeTimer = null;
  let loadTimer = null;
  let toastTimer = null;
  let progressTimer = null;
  let progressSamples = [];
  let progressStarted = 0;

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
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 3200);
  }

  function delay(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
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

  function fmtBytes(n) {
    if (!Number.isFinite(n) || n < 0) return "--";
    if (n >= 1073741824) return `${(n / 1073741824).toFixed(2)} gb`;
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} mb`;
    if (n >= 1024) return `${Math.round(n / 1024)} kb`;
    return `${Math.round(n)} b`;
  }

  function fmtSpeed(bytesPerSecond) {
    if (!Number.isFinite(bytesPerSecond) || bytesPerSecond <= 0) return "--";
    if (bytesPerSecond >= 1048576) return `${(bytesPerSecond / 1048576).toFixed(1)} mb/s`;
    if (bytesPerSecond >= 1024) return `${Math.round(bytesPerSecond / 1024)} kb/s`;
    return `${Math.round(bytesPerSecond)} b/s`;
  }

  function fmtEta(seconds) {
    if (!Number.isFinite(seconds) || seconds <= 0) return "eta --";
    if (seconds < 1) return "almost done";
    if (seconds < 60) return `eta ${Math.ceil(seconds)}s`;
    const mins = Math.floor(seconds / 60);
    const secs = Math.round(seconds % 60);
    return `eta ${mins}m ${secs.toString().padStart(2, "0")}s`;
  }

  /* ---------- loader ---------- */

  function setLoaderVisible(visible) {
    loader.classList.toggle("is-hidden", !visible);
    if (visible) {
      loader.removeAttribute("aria-hidden");
    } else {
      loader.setAttribute("aria-hidden", "true");
    }
  }

  function resetProgress() {
    window.clearInterval(progressTimer);
    progressTimer = null;
    progressSamples = [];
    progressStarted = 0;
    loaderBar.classList.remove("is-determinate");
    loaderFill.style.width = "0%";
    loaderStats.hidden = true;
    loaderBytes.textContent = "--";
    loaderSpeed.textContent = "--";
    loaderEta.textContent = "--";
  }

  function paintProgress(loaded, total) {
    if (!loaded) return;
    const now = performance.now();
    if (!progressStarted) {
      progressStarted = now;
      loaderTitle.textContent = "pulling the build";
      loaderNote.textContent = "streaming the single-file build — stay on this screen.";
    }

    loaderBar.classList.add("is-determinate");
    loaderStats.hidden = false;

    const pct = total ? Math.min(99, (loaded / total) * 100) : 0;
    loaderFill.style.width = `${pct}%`;
    loaderBytes.textContent = total
      ? `${fmtBytes(loaded)} / ${fmtBytes(total)}`
      : `${fmtBytes(loaded)} downloaded`;

    progressSamples.push({ t: now, loaded });
    while (progressSamples.length > 2 && now - progressSamples[0].t > 3000) {
      progressSamples.shift();
    }

    const first = progressSamples[0];
    const seconds = (now - first.t) / 1000;
    const speed = seconds > 0.4 ? (loaded - first.loaded) / seconds : 0;

    if (speed > 0) {
      loaderSpeed.textContent = fmtSpeed(speed);
      loaderEta.textContent = total ? fmtEta((total - loaded) / speed) : "eta --";
    }
  }

  function showLoader(version, copy) {
    loaderKicker.textContent = copy || `launching ${version.label}`;
    loaderTitle.textContent = "building terrain";
    loaderNote.textContent = `first load pulls about ${version.size}, then it caches.`;
    resetProgress();
    setLoaderVisible(true);

    window.clearTimeout(loadTimer);
    loadTimer = window.setTimeout(() => {
      if (current && !overlay.hidden && !progressStarted) {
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

  /* ---------- game focus ---------- */

  function focusGame() {
    if (overlay.hidden) return;
    try {
      stage.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    try {
      frame.focus({ preventScroll: true });
    } catch {
      /* ignore */
    }
    try {
      frame.contentWindow.focus();
    } catch {
      /* cross-origin builds cannot be focused from here; the click itself does it. */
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
    openGameLink.title = `Pop out ${version.label} in a new tab`;

    window.clearTimeout(closeTimer);
    showLoader(version);
    setOverlayOpen(true);

    const seq = ++loadSeq;

    if (gameResolver) {
      try {
        const resolved = await gameResolver(version, (progress) => {
          if (seq !== loadSeq || current !== id) return;
          paintProgress(progress.loaded, progress.total);
        });
        if (seq !== loadSeq || current !== id) return;
        const url = typeof resolved === "string" ? resolved : resolved.url;
        openGameLink.href = url;
        loaderTitle.textContent = "building terrain";
        loaderNote.textContent = "download done — starting the build.";
        if (progressStarted) {
          loaderFill.style.width = "100%";
          loaderSpeed.textContent = "done";
          loaderEta.textContent = "";
        }
        frame.src = url;
      } catch {
        if (seq === loadSeq) {
          loaderNote.textContent = "could not fetch the build — github may be blocked on this network.";
        }
        return;
      }
    } else {
      try {
        const build = await cachedBuild(version, (loaded, total) => {
          if (seq !== loadSeq || current !== id) return;
          paintProgress(loaded, total);
        });
        if (seq !== loadSeq || current !== id) return;
        openGameLink.href = build.url;
        loaderTitle.textContent = "building terrain";
        loaderNote.textContent = "download done — starting the build.";
        if (progressStarted) {
          loaderFill.style.width = "100%";
          loaderSpeed.textContent = "done";
          loaderEta.textContent = "";
        }
        frame.src = build.url;
      } catch {
        if (seq === loadSeq) {
          loaderNote.textContent = "could not load the build — try reloading the page.";
        }
        return;
      }
    }

    const p = point || centerOf(document.querySelector(`[data-launch="${id}"]`) || overlay);
    burst(p.x, p.y, version.accent);

    try {
      history.replaceState(null, "", `#play-${encodeURIComponent(id)}`);
    } catch {
      /* history can be fussy in locked-down contexts; the launcher still works. */
    }

    window.setTimeout(focusGame, 90);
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
      resetProgress();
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

  function popupMarkup(version, message) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${version.label} — mcsite</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
html,body{margin:0;height:100%;background:#060607;color:#f4f4f2;font:13px/1.5 ui-monospace,monospace}
body{display:grid;place-items:center;text-align:center;padding:24px}
.box{display:grid;justify-items:center;gap:12px;max-width:520px}
.bar{width:min(300px,70vw);height:4px;border-radius:99px;background:#ffffff14;overflow:hidden}
.bar i{display:block;width:0%;height:100%;background:linear-gradient(90deg,#2fb7ff,#62c8ff);transition:width .2s linear}
p{margin:0;color:#b9b9bf}
small{color:#85858d}
</style></head><body><div class="box">
<div class="bar"><i id="ppFill"></i></div>
<p id="ppMsg">${message}</p>
<small id="ppStats">starting…</small>
</div></body></html>`;
  }

  function paintPopup(win, loaded, total) {
    try {
      const doc = win.document;
      const fill = doc.getElementById("ppFill");
      const stats = doc.getElementById("ppStats");
      if (fill && total) fill.style.width = `${Math.min(100, (loaded / total) * 100)}%`;
      if (stats) {
        stats.textContent = total
          ? `${fmtBytes(loaded)} / ${fmtBytes(total)}`
          : `${fmtBytes(loaded)} downloaded`;
      }
    } catch {
      /* popup closed or navigated */
    }
  }

  async function fetchBuildBlob(path, onProgress) {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    const total = Number(res.headers.get("content-length")) || 0;

    if (!res.body || !res.body.getReader) {
      const blob = await res.blob();
      onProgress(blob.size, total || blob.size);
      return blob;
    }

    const reader = res.body.getReader();
    const chunks = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.length;
      onProgress(loaded, total);
    }

    const bytes = new Uint8Array(loaded);
    let offset = 0;
    chunks.forEach((chunk) => {
      bytes.set(chunk, offset);
      offset += chunk.length;
    });
    return new Blob([bytes], { type: "text/html" });
  }

  const buildCache = new Map();

  function cachedBuild(version, onProgress) {
    if (buildCache.has(version.file)) return buildCache.get(version.file);
    const promise = fetchBuildBlob(version.file, onProgress).then((blob) => {
      const url = URL.createObjectURL(blob);
      return { blob, url };
    });
    buildCache.set(version.file, promise);
    promise.catch(() => buildCache.delete(version.file));
    return promise;
  }

  async function openInNewTab(id) {
    const version = VERSIONS[id];
    if (!version) return;

    // about:blank first, then write the build into it, so the tab never
    // depends on github.io being reachable and the URL stays about:blank.
    const win = window.open("about:blank", "_blank");
    if (!win) {
      showToast("popup blocked — allow popups for this site.");
      return;
    }

    try {
      win.document.open();
      win.document.write(popupMarkup(version, `fetching ${version.label}…`));
      win.document.close();
    } catch {
      showToast("popup blocked.");
      return;
    }

    const progress = (loaded, total) => paintPopup(win, loaded, total);

    try {
      let html;
      if (gameResolver) {
        const resolved = await gameResolver(version, (p) => progress(p.loaded, p.total));
        const url = typeof resolved === "string" ? resolved : resolved.url;
        const res = await fetch(url);
        html = await res.text();
      } else {
        const build = await cachedBuild(version, progress);
        html = await build.blob.text();
      }

      win.document.open();
      win.document.write(html);
      win.document.close();
    } catch (error) {
      try {
        win.document.open();
        win.document.write(
          popupMarkup(
            version,
            `could not load ${version.label}. the network may block github — try the main site.`
          )
        );
        win.document.close();
      } catch {
        /* popup is gone */
      }
    }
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
        window.setTimeout(focusGame, 150);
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
    if (overlayOn) window.setTimeout(focusGame, 150);
  }

  if (!fullscreenSupported()) {
    pageFsButton.hidden = true;
    overlayFsButton.hidden = true;
  }

  /* ---------- version tabs ---------- */

  const tabButtons = Array.from(document.querySelectorAll("[data-tab]"));
  const tabPanels = {
    builds: document.getElementById("buildsPanel"),
    server: document.getElementById("serverPanel"),
  };

  function selectTab(name) {
    tabButtons.forEach((button) => {
      const active = button.dataset.tab === name;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    });
    Object.entries(tabPanels).forEach(([key, panel]) => {
      if (!panel) return;
      panel.hidden = key !== name;
    });
    if (name === "server") {
      refreshServer();
      startPingLoop();
    } else {
      stopPingLoop();
    }
  }

  tabButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectTab(button.dataset.tab);
      const point = centerOf(button);
      burst(point.x, point.y, "#62c8ff");
    });
  });

  /* ---------- server tab (worker api) ---------- */

  const serverEls = {
    badge: document.getElementById("serverBadge"),
    badgeText: document.getElementById("serverBadgeText"),
    players: document.getElementById("serverPlayers"),
    max: document.getElementById("serverMax"),
    motd: document.getElementById("serverMotd"),
    updated: document.getElementById("serverUpdated"),
    slp: document.getElementById("serverSlp"),
    address: document.getElementById("serverAddress"),
    ping: document.getElementById("serverPing"),
    pingHint: document.getElementById("pingHint"),
    dot: document.getElementById("tabServerDot"),
  };

  let joinTimer = null;
  let pingTimer = null;
  let pingBusy = false;

  function ago(iso) {
    if (!iso) return "--";
    const then = Date.parse(iso);
    if (!Number.isFinite(then)) return "--";
    const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
    if (seconds < 5) return "just now";
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    return `${Math.floor(seconds / 3600)}h ago`;
  }

  function setBadge(state, label) {
    if (!serverEls.badge) return;
    serverEls.badge.dataset.state = state;
    serverEls.badgeText.textContent = label;
    if (serverEls.dot) {
      serverEls.dot.dataset.state = state === "restarting" ? "checking" : state;
    }
  }

  function renderServer(s) {
    const up = Boolean(s && s.up);
    const online = Boolean(s && s.online);
    const serverOnline = Boolean(s && s.serverOnline);

    if (up) setBadge("up", "online");
    else if (online && !serverOnline) setBadge("restarting", "server restarting");
    else setBadge("down", "offline");

    const players = s && s.players != null ? s.players : null;
    serverEls.players.textContent = players == null ? "--" : String(players);
    serverEls.max.textContent = `/ ${s && s.maxPlayers != null ? s.maxPlayers : "--"} players`;
    serverEls.motd.textContent =
      (s && (s.motd || s.version)) || (players == null ? "no status from the relay yet." : "26.2 eaglercraft");
    serverEls.updated.textContent = ago(s && (s.lastStatus || s.updatedAt));
    serverEls.slp.textContent =
      s && s.slpMs != null ? String(Math.round(s.slpMs * 10) / 10) : "--";
    if (s && s.proxyAddress) serverEls.address.textContent = s.proxyAddress;
  }

  function renderServerError() {
    setBadge("down", "unreachable");
    serverEls.motd.textContent = "could not reach the worker — school networks sometimes block it.";
    serverEls.players.textContent = "--";
    serverEls.max.textContent = "/ -- players";
    serverEls.updated.textContent = "--";
    serverEls.slp.textContent = "--";
  }

  async function refreshServer() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${API}/api/join`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(String(res.status));
      renderServer(await res.json());
    } catch {
      renderServerError();
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function measureViewerPing() {
    if (pingBusy) return;
    pingBusy = true;
    const values = [];
    try {
      for (let i = 0; i < 5; i += 1) {
        const started = performance.now();
        const res = await fetch(`${API}/api/ping?n=${Date.now()}-${i}`, { cache: "no-store" });
        await res.json();
        values.push(performance.now() - started);
        await delay(90);
      }
      values.sort((a, b) => a - b);
      const median = Math.round(values[Math.floor(values.length / 2)]);
      serverEls.ping.textContent = String(median);
      const quality = median < 80 ? "good" : median < 160 ? "ok" : "bad";
      serverEls.ping.dataset.quality = quality;
      serverEls.pingHint.textContent =
        quality === "good"
          ? "great — this is close to what you will feel in game."
          : quality === "ok"
            ? "playable. a little lag on busy moments."
            : "high latency — the relay edge is far from you.";
    } catch {
      serverEls.ping.textContent = "--";
      delete serverEls.ping.dataset.quality;
      serverEls.pingHint.textContent = "ping check failed — the worker may be unreachable.";
    } finally {
      pingBusy = false;
    }
  }

  function startPingLoop() {
    if (pingTimer) return;
    measureViewerPing();
    pingTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") measureViewerPing();
    }, 5000);
  }

  function stopPingLoop() {
    window.clearInterval(pingTimer);
    pingTimer = null;
  }

  function startJoinLoop() {
    refreshServer();
    joinTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") refreshServer();
    }, 10000);
  }

  async function copyFrom(element, button) {
    const text = element.textContent.trim();
    if (!text) return;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        copied = document.execCommand("copy");
        area.remove();
      } catch {
        copied = false;
      }
    }

    if (copied) {
      button.classList.add("is-copied");
      const label = button.querySelector("span");
      const previous = label ? label.textContent : null;
      if (label) label.textContent = "copied";
      window.setTimeout(() => {
        button.classList.remove("is-copied");
        if (label && previous) label.textContent = previous;
      }, 1600);
    } else {
      showToast("copy failed — select the address and copy it manually.");
    }
  }

  document.getElementById("copyAddress").addEventListener("click", (event) => {
    copyFrom(serverEls.address, event.currentTarget);
  });

  document.getElementById("pingNow").addEventListener("click", measureViewerPing);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    if (joinTimer) refreshServer();
    if (pingTimer) measureViewerPing();
  });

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
  fsExit.addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  });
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
    window.setTimeout(focusGame, 120);
  });

  document.getElementById("loadOpenTab").addEventListener("click", () => {
    if (current) openInNewTab(current);
  });

  openGameLink.addEventListener("click", (event) => {
    event.preventDefault();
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
    focusGame();
  });

  // Clicking the game should put the keyboard back inside it. The click itself
  // mostly does this, but browser focus can stay on the toolbar after reloads.
  stage.addEventListener("pointerdown", () => {
    if (loader.classList.contains("is-hidden")) focusGame();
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
      // Escape is deliberately ignored: it belongs to the game, pointer lock,
      // and native fullscreen. Leave the build with the close button.
      if (key === "f" && document.activeElement === document.body) {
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
  startJoinLoop();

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
