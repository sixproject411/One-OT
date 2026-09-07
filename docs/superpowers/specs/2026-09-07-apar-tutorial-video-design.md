# APAR Tutorial Video Design

## Goal

Give field users an embedded, playable Indonesian APAR tutorial on each authenticated public APAR page.

## Source

`JC5p2rNqx9c`, "Tutorial Penggunaan Alat Pemadam Api Ringan (APAR)", Pemadam Jakarta. YouTube oEmbed returns its supported iframe markup.

## Design

Use a dependency-free click-to-play facade. Initial render contains a YouTube thumbnail, video title, source attribution, external YouTube link, and accessible play button. Clicking mounts a responsive `youtube-nocookie.com` iframe with autoplay.

The facade keeps third-party player JavaScript and tracking off initial page load. The QR asset data, route guard, Firestore reads, and scanner are unchanged.

## Failure Handling

External link remains available if thumbnail or iframe cannot load. Video is instructional only; APAR inspection and report actions remain usable.

## Verification

- Contract test asserts stable tutorial ID and watch/embed URLs.
- Run focused test, lint, TypeScript check, build, and browser click QA.
