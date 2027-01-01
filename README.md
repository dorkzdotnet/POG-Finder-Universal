# POG Finder Universal

Developed by Brennan Burrington.

An independent, browser-based planogram lookup tool. The application processes the PDFs that users select entirely on their own device. No planogram PDFs, product indexes, or store data are included in this repository.

The Android edition is maintained separately.

Web edition: beta; physical iPhone/iPad camera and browser testing is pending.

## Universal v1.23 — Dual-polarity scanning (beta)
- Settings → Camera → **Toggle dual-polarity scanning (beta)** is off by default. Enable it to try white/light bars on a dark background automatically, only if the ordinary decode does not produce a barcode in the imported indexes. The camera preview, flashlight, and normal scan behavior stay unchanged; every accepted reading still passes the existing index gate.

## Universal v1.22 — Interactive home orbit
- Drag the home planogram sheets left or right, flick to launch them faster in either direction, or grab them again to stop their momentum. Speed gradually settles to the usual 16-second orbit in the latest direction. Mouse and touch inputs share the same interaction.
- The carousel keeps its existing neon colors, perspective, and depth. Vertical gestures, scanning controls and PDF viewer gestures are unaffected. Disabling RGB motion or using reduced motion permits manual rotation without automatic spinning or inertia.

## Universal v1.21 — POG WARS difficulty overhaul
- Slower starting laser, capped fire rate, diminishing power gain, escalating upgrade prices per stat, one purchase per stat per shop, maximum four shield charges and five lives, one shield charge restored after each boss, shorter power-ups, and rare extra lives.
- Longer enemy waves with reduced coin drops per enemy and a guaranteed affordable upgrade after each boss. Scouts, tanks, gunners, elites, formations, telegraphed multi-phase boss attacks and enhanced fifth bosses. Wave 10 introduces a guaranteed armoured, reversing homing Blitz Hunter. Existing browser high score is preserved.

## Universal v1.20 — POG WARS
- Tap the title or developer credit five times in 2.4 seconds with both real PDFs imported. Offline vertical shooter with thumbnails from local PDF files, automatic lasers, temporary power-ups, coin drops, bosses, upgrades, sound toggle and browser-local high score. Exit returns to the unchanged scanner workflow.
- The Pages build embeds the shared game engine and hook into the self-contained app using `python3 game/embed-pog-wars.py index.html _site/index.html`. No additional service, account or network connection is required to play.

## Universal v1.19

- Simplified live camera: removed the Scan photo action and photo picker to make automatic scanning unambiguous. The flashlight is the only control beneath a working live camera on torch-capable devices; camera retry and manual UPC entry remain available.

## Universal v1.18

- Hybrid is the default spotlight mode for fresh preferences. Combined ambient and edge shadow is 10% lighter than v1.17; the same gradient and intense neon spotlight/ring remain. Existing saved preferences and price retrieval are unchanged.

## Universal v1.17

- Portrait-first single-column layout in all viewports. Installed/standalone and native fullscreen sessions request portrait orientation where supported; in ordinary browser tabs where the platform refuses orientation locking, the app stays vertically stacked and scrollable in short landscape viewports.
- Hybrid ambient shadow opacity reduced from 63% to 31.5%, with the outer edge gradient preserved and neon spotlight and ring unchanged. Classic, Negative, and Neon modes are unchanged.
- Live Canadian price lookup and security allowlist remain unchanged.

## Universal v1.16

- Fix live price retrieval by explicitly allowing the existing anonymous relay in the app’s Content Security Policy. Add a regression check against the policy in the shipped HTML. No changes to the price freshness checks or local planogram processing.

## Universal v1.15

- Live PetSmart.ca online Canadian prices via the anonymous, account-free cors.dev relay, using the exact selected SKU from the Canadian product endpoint. The app does not maintain a price database or reuse a price across scans. Only responses marked no-store with a consistent one-time purchase price are shown. The sale price is shown where applicable, not Autoship or conditional multi-buy pricing. Tap a price to refresh, or disable lookups in Settings.
- Lookups run in the background, never send a POG PDF, product index, raw UPC or account credentials, and display Price unavailable on a failed or unverified lookup. The relay processes the public SKU URL and network information. Relay availability and returned price accuracy are best-effort; online prices may differ in store.
- [Relay diagnostic](https://dorkzdotnet.github.io/POG-Finder-Universal/price-test.html) remains available independently.

## Universal v1.14

- Hybrid spotlight keeps the original product images dimmed behind an intense RGB lamp and ring, with dark gradient edges.
- Home orbit is independent of the spotlight preference. The orbit rests when RGB motion is disabled and yields to the scan/import controls on short screens.
- Live camera and photo scanning accept only a barcode present in the local index; unmatched scans stay in the camera view.
- Successful PDF imports report whether the full PDF was saved on the device.
- Page mode includes **Barcodes**, exporting a local US Letter PDF with a Code 128 barcode, product name, SKU and location for each distinct placement on the current PDF page. Multiple homes are printed separately.
- Best-effort online price uses only the public PetSmart.ca SKU permalink. A live, unambiguous CAD price for that exact SKU is required; blocked cross-origin, offline or unverified prices show “Price unavailable”. The link remains usable and scanning is not delayed. No planograms or UPC indexes are sent with the price request.

Regression checks: `node tests/v114-unit.cjs` and `node tests/v115-price.cjs`. Optional browser smoke test: install Playwright and Chromium, then run `CHROMIUM=/path/to/chromium python tests/v114-smoke.py`.

### Universal v1.24 — optional local store floorplan (beta)
Settings → Store floorplan: import a store-specific version-1 JSON aisle profile once, then choose the original searchable one-page floorplan PDF each month. The profile maps stable fixture IDs to aisle numbers, independently of POGs. Both stay in a separate local IndexedDB record; online planogram updates never include the floorplan. A matching selected POG shows its aisle and opens a pinch/drag/fit spotlight map. Explicit segment ranges and vector notches are used when unambiguous; a whole POG placement is shown otherwise. Old map dates are marked against the selected POG month. Unknown, repeated, or unmatched positions never invent an aisle. A failed import preserves the previous map. Removing only the map retains the profile. The release includes no real store profile or floorplan.

### Universal v1.25 — automatic floorplan updates
The existing planograms release can include `floorplan.pdf` and `aisle-profile-1518.json`. Pages publishes verified metadata and the optional assets; the manifest remains version 1 for older clients. Universal automatically checks the pair at launch and with the regular online POG update command. Both must pass validation, integrity checks and map indexing before replacing the cached pair. Unchanged pairs are not downloaded again; unavailable, invalid, older or other-store maps leave the saved copy intact. Settings can pause automatic floorplan downloads or still import manually. Removing the map pauses automatic downloads; no planogram updates are affected.

### Universal v1.28 — POG Wars mechanics preview

- Uses the indexed portrait diagram crops as enemy artwork; whole landscape planogram thumbnails are reserved for bosses.
- Automatic one-second death sequence, unscored screen clear (boss health preserved), and two-second invulnerable respawn. Enemy kills cause damaging chain-reaction shockwaves.
- Shield ranks 1–4 mean 1–4 hits per life; full recharge on new waves and respawn. Shield upgrades cost 16/36/81 coins. Laser damage upgrade coefficient 1.36 (was 1.25).
- Beat the level 10 boss to unlock the 40-coin permanent triple-shot upgrade; temporary multishot then fires five lasers. Hunter kills guarantee an extra-life pickup.
- Preview runs have their own local personal best and do not submit ranked scores. Existing ranked scores, queued original-mechanics submissions, online preferences and Android are unchanged. The existing leaderboard is viewable during testing.

### Universal v1.29 — ranked gameplay
The tested v1.28 mechanics are now ranked with Android on the same ruleset. Hunter HP is 25% of its previous value, rounded up, with speed, movement and life drop unchanged. The previous leaderboard is retained in the Previous tab; the v1.28 test score remains separate.

### Universal v1.30 — nightmare balance
Power caps at 10 and rate at 8; boss coin rewards no longer guarantee an affordable upgrade. Hunters start at 35 HP at level 10 with faster health growth. New boss patterns: curtains with safe gaps, finite homing missiles, mines, vortex bursts, double sweeps, paired attacks from level 15, and harder boss health scaling after level 10. Three leaderboard rulesets remain separate; new games are balanced-v3.

### Universal v1.31 — floorplan segment direction
An initial correction reversed the arrow-based segment direction. Superseded by the customer-facing geometry in v1.32.

### Universal v1.32 — customer-facing floorplan segment order
Segment 1 is the leftmost section when standing in the aisle and facing the shelf. The physical side of the matched aisle/fixture label determines order for horizontal and vertical shelves, not the printed arrow. The original PDF is reindexed locally on upgrade with the saved aisle profile; old numbered-fixture caches can already resolve segment order using saved marker coordinates. When orientation or notches are uncertain, highlight the whole POG rather than claim an exact segment. The December 27 regression tests cover DTPL aisle 5 segment 7 and CG3Z aisle 16 segment 1.

### Universal v1.33 — estimated floorplan segments
If the segment count is known and the fixture-facing side is established, select the segment within the POG footprint even if notches are incomplete. Complete printed boundaries still take priority. Otherwise divide the local segment range evenly, interpolating between uniquely matched nearby notches where possible. Mark the result “Estimated segment”; if facing direction is unknown, retain whole-POG fallback. Existing local indexes work immediately without re-import or downloads.

### Universal v1.34 — manual SKU lookup

- Type a seven-digit SKU and press Go/Enter to search the exact SKU across saved inline and planner PDFs, including all matching locations.
- Full UPC, camera and OCR scan handling remain unchanged; no reimport is needed.

### Universal v1.35 — iPhone manual entry

- Type opens a dedicated numeric SKU/UPC dialog with a visible Go button and synchronous focus rather than changing the hardware-scanner field.
- Enter/Go searches immediately. On iOS, the keyboard Done/checkmark (blur or observed keyboard dismissal) submits a valid code; partial input stays editable and Cancel dismisses without searching.
- The camera and hardware-scanner field/lookup remain unchanged.

### Universal v1.36 — floorplan flip

- Flip turns the entire floorplan and location spotlight 180° without changing aisle numbering or segment geometry. Zoom and the viewport centre are retained. Orientation is saved on the device and Fit preserves it.

## Store 1518 associate placement requests (Universal 1.37)
An unmatched full UPC can be submitted from the result screen or camera by explicitly choosing a floorplan segment and an existing indexed product location, or by finding an existing shelf UPC/SKU. Optional new product SKU; no images or PDF contents are uploaded. The official PDF index always wins. An approved placement points to an existing product's current diagram anchor; ambiguous or missing anchors are suppressed. Approved requests refresh from the existing Supabase project, with a short-lived online snapshot (official PDF lookups still work offline). The administrator dashboard is `placements-admin.html`; only the allowlisted authenticated administrator can read pending requests and approve, reject, edit or retire them. Bulk retirement is scoped by aisle/POG/segment. The additive schema is documented in `supabase/placement_schema.sql`; administrator allowlist is configured separately on the server.
