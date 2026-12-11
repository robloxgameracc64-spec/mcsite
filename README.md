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

Sites can't store HTML files, and `github.io` is blocked on some school
networks. `sites-embed.html` is a self-contained loader: paste its **entire
contents** into **Insert → Embed → Embed code**. It fetches the launcher,
covers, fonts, and game builds from `raw.githubusercontent.com` and mounts them
in-memory — the game iframe is a local `blob:` document, so Google Sites never
sees a relative `games/...` request.

The loader is pinned to a commit (`PIN` in `sites-embed.html`). After changing
`index.html`, `app.js`, or the CSS, bump `PIN` to the new commit SHA and repaste
the embed. If the pinned script lacks the resolver hook, the loader refuses to
boot instead of 404ing.

`?embed=1` still controls the compact layout, and the loader adds it
automatically when it mounts the launcher.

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
