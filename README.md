# mcsite

A little browser launcher for three single-file Eaglercraft builds.

**Live:** https://robloxgameracc64-spec.github.io/mcsite/

| build | vibe | size |
| --- | --- | --- |
| **1.12** | world of color — the classic | ~22 MB |
| **26.2** | tiny takeover — new drops, new mobs | ~73 MB |
| **26.3** | wilderness bound — newest build | ~75 MB |

Worlds save to the browser's storage per origin. No accounts, no server.

## Embed in Google Sites

1. In Google Sites: **Insert → Embed → Embed code**.
2. Paste:

```html
<iframe
  src="https://robloxgameracc64-spec.github.io/mcsite/?embed=1"
  width="100%"
  height="640"
  style="border:0;border-radius:16px"
  allow="fullscreen; autoplay; gamepad"
  allowfullscreen
></iframe>
```

3. Size the block around **1000 × 640** for three posters side by side.

Deep links open straight into a build:

```
https://robloxgameracc64-spec.github.io/mcsite/?embed=1#play-1.12
https://robloxgameracc64-spec.github.io/mcsite/?embed=1#play-26.2
https://robloxgameracc64-spec.github.io/mcsite/?embed=1#play-26.3
```

The page's fullscreen button needs `allowfullscreen` on the iframe. If a host strips it, the game still runs windowed.

## Controls

- `1` / `2` / `3` — launch 1.12 / 26.2 / 26.3
- `F` — fullscreen (page, or the game when open)
- `Esc` — leave the game overlay

## Layout

```
index.html          launcher
assets/             css, js, covers, fonts
games/              single-file builds
downloads/          original zip archives
```

This is a static site. GitHub Pages serves it straight from `main`.

## Disclaimer

Personal fan project. Not affiliated with Mojang, Microsoft, or the Eaglercraft project. Builds are third-party releases — use at your own discretion.
