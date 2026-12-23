# TRANSIT: repo analysis and migration report

Date: 2026-12-17. Based on commit `4bfa1b9`. Numbers were measured from this repo unless marked *(estimate)*.

## Summary

- **The conversion is feasible and small.** Model and data total about 2.5 MB. The game data you need is under 100 KB.
- **Use option (b):** precompute the CNN's answers and ship JSON. No ML at runtime.
- **The repo has no raw light curves.** It has 128-point *phase-folded* windows, each showing one averaged dip. The game must build the scrolling signal from these real dip shapes plus synthetic baseline, noise and starspots.
- **The repo has no planet radius, temperature or orbital period.** Planet cards need a one-time offline download of those columns from the Exoplanet Archive.
- **Only 56 of the 500 catalog candidates have a dip clear enough for a casual player** (signal-to-noise ratio, SNR, of at least 5 and depth under 3%). That is enough for a card collection, but not endless variety.
- **The design is good, but the rule "wrong tap = lose a life" is only fair if the traps look different from planets.** Many real catalog false positives don't.

---

## Part 1: Current project

### 1.1 Frontend

| Item | Value |
|---|---|
| Stack | React 18.3, TypeScript 5.7, Vite 6, Tailwind CSS 4 |
| Libraries | framer-motion (animation), recharts (chart), lucide-react (icons) |
| State | One `useReducer` + Context in `src/game/store.tsx`, saved to localStorage key `ai-commander-save-v1` |
| Routing | None. `state.screen` selects the screen in `App.tsx` |
| Audio | Synthesized with Web Audio in `src/audio/sound.ts`, no audio files |

| Screen | Purpose |
|---|---|
| Welcome | Title, choice of Guided or Commander mode |
| Briefing | Level goal and constraints |
| Design | Pick telescope, instrument, solar, antenna, rocket and orbit within a budget |
| Readiness | Pass/warn/fail engineering checks |
| Launch | Countdown and seeded launch events |
| Exploration | Star grid, light curve, AI consult, planet / false positive decision |
| Results | Score breakdown, rank, share text, next level |

| Endpoint called (`src/api/client.ts`) | Used by |
|---|---|
| `GET /api/health` | `App.tsx` |
| `GET /api/mission/components` | `App.tsx` |
| `POST /api/mission/evaluate` (design only) | `useEvaluation.ts`, `guide.ts` |
| `POST /api/mission/evaluate` (with results) | `Results.tsx` |
| `POST /api/mission/launch` | `Launch.tsx` |
| `GET /api/stars?level&count&seed` | `Exploration.tsx` |
| `GET /api/stars/{id}` | `Exploration.tsx` |
| `POST /api/stars/{id}/decision` | `Exploration.tsx` |
| `POST /api/ai/analyze` | `Exploration.tsx` |

With Railway down, the current game cannot get past its first screens.

### 1.2 Backend

Python 3.12, FastAPI, Keras 3.15 on TensorFlow 2.20. No database.

| Endpoint | Returns |
|---|---|
| `GET /api/health` | Status, star count, model loaded or not, validation info |
| `GET /api/stars` | Seeded, label-balanced star list, without labels |
| `GET /api/stars/{id}` | 128-point signal, phase axis, depth/noise/SNR, provenance |
| `POST /api/stars/{id}/decision` | Correct or not, catalog label, short lesson |
| `POST /api/ai/analyze` | CNN score, threshold, class, lean strength, explanation |
| `GET /api/mission/components` | Parts catalog and levels |
| `POST /api/mission/evaluate` | Resources and checks, or the final score |
| `POST /api/mission/launch` | Seeded launch events and anomalies |

| Folder | Contents |
|---|---|
| `backend/data/` | `kepler_1000_checkpoint.npz` (441 KB), `cnn_split_1000.npz` (9 KB) |
| `backend/models/` | `kepler_cnn_1000.keras` (2.06 MB), `cnn_config_1000.json` |
| `backend/scripts/` | `find_free_port.py`, `stop_backend.ps1`, `verify_assets.py` |

### 1.3 The CNN

| Item | Value |
|---|---|
| Runtime use | **Inference only.** There is no training code in this repo, so there is none to delete |
| Format | `.keras`, 166,849 parameters (about 667 KB as float32) |
| Layers | Conv 32 → BN → Pool → Conv 64 → BN → Pool → Conv 128 → Pool → Dense 64 → Dropout → sigmoid |
| Input | `(1, 128, 1)` |
| Preprocessing at inference | Divide by 77.27, clip to ±5, compare with threshold 0.40 |
| Preprocessing done upstream (not in repo) | Phase-fold, 128 median bins over ±3 transit durations, interpolate gaps, subtract baseline, ×1000 (ppt) |

I ran the model in memory to check it:

| Set | Accuracy | Planets found | False positives wrongly called planets |
|---|---|---|---|
| Test (150) | 71.3% | 71 of 75 | 39 of 75 |
| All (1,000, includes training stars) | 74.3% | 491 of 500 | 248 of 500 |

### 1.4 Kepler data

| Item | Value |
|---|---|
| Source | Bundled, never fetched live. Photometry from MAST, labels from Kepler DR25 (Exoplanet Archive) |
| Amount | 1,000 stars × 128 float32 points; 500 candidates, 500 false positives |
| Currently playable | 150 (test split only) |
| Fields | Signal, label, Kepler ID, KOI name |
| **Missing** | Raw time series, period, radius, temperature, and *why* something is a false positive |

### 1.5 Build output

The existing `frontend/dist` is 2.3 MB. I did not rebuild it.

| File | Size | Gzipped |
|---|---|---|
| JS bundle | 788 KB | 232 KB |
| CSS | 61 KB | 11 KB |
| `presentation.html` | 1,464 KB | not measured |

- The presentation deck is not part of the game but ships with it, because it sits in `public/`. The copy in `dist` is also out of date (source is 362 KB).
- The main library candidates for removal are recharts and framer-motion.

---

## Part 2: Fully browser-based

### 2.1 AI Scientist options

| Option | Added download | Effort | Verdict |
|---|---|---|---|
| a) ONNX Runtime Web or TensorFlow.js | Weights 667 KB, plus a runtime that is far larger than the weights *(estimate)* | Medium: conversion, WASM loading, mobile testing | Unneeded: inputs are fixed, so answers never change |
| **b) Precomputed JSON** | **A few bytes per star** | **Low: one offline script** | **Recommended** |
| c) JS heuristic | About 0 | Low | Not a real AI. Useful only as a build-time check |

**Why (b):** it keeps the claim "a real neural network scored these stars" true, with no load-time cost. If you later generate endless new curves, this CNN is small enough for a hand-written JS forward pass, still without a runtime library.

**Catch:** on clear signals the CNN is almost never wrong.

| Signal group (all 1,000 stars) | Count | CNN correct |
|---|---|---|
| Clear planets (SNR ≥ 5, depth < 3%) | 56 | 55 |
| Deep false positives (SNR ≥ 7, depth ≥ 1%) | 156 | 154 |
| Shallow false positives (SNR ≥ 5, depth < 1%) | 62 | 38 |
| Flat/noisy false positives (SNR < 3) | 233 | **46** |

So the robot's honest personality is *"over-excited: sees planets in noise"*. Its mistakes should come from the flat and shallow groups. If you script extra mistakes, don't describe them as CNN output.

### 2.2 Which curves to ship: 100

| Group | Count | Use |
|---|---|---|
| Clear planets | 56 (all available) | Tap targets and cards |
| Deep false positives | 30 | Eclipsing-binary style traps |
| Flat/noisy false positives | 14 | Noise sections where the robot gets it wrong |

- **Good first planets:** K00201.01, K00127.01, K00131.01, K03689.01, K00195.01, K00412.01.
- **Good deep traps:** K04980.01, K07078.01, K06728.01, K06121.01, K07472.01.
- **Leave out shallow false positives** as life-costing traps, because players often can't tell them from planets. Use them later as no-penalty "mystery signals".
- Only 7 of the 56 clear planets are in the test split, so most CNN answers would be on stars it trained or validated on. That's fine for a game, but don't quote in-game accuracy as a benchmark.

### 2.3 Downsampling and size

Don't downsample. Keep 128 points, scaled to integers (±999) with one multiplier per star.

| Set | JSON | Gzipped |
|---|---|---|
| 80 curves × 64 points | 28 KB | 11 KB |
| 80 curves × 128 points | 50 KB | 19 KB |
| **100 curves × 128 points** | **~62 KB** *(estimate)* | **~24 KB** *(estimate)* |

Suggested record: `{id, koi, type, depth, snr, aiScore, scale, signal[128], radius, teq, period, name}`.

The last four fields need one offline join on KOI name, using the archive columns `koi_prad`, `koi_teq`, `koi_period` and `kepler_name`. Also pull `koi_fpflag_ss` (stellar eclipse) so only real eclipse cases are called "eclipsing binary".

---

## Part 3: The TRANSIT design

### 3.1 Honest opinion

**The core is strong.** It is one button, readable at a glance, has an unusual theme, and works the same on desktop and mobile. Three things could sink it:

1. **Timing and judging compete.** If a player must tap *exactly* at the dip, they have no time to decide if it is a trap. At high speed it becomes guessing.
2. **Fairness.** A catalog label is not a visual rule. Players will blame the game if two identical dips have different answers.
3. **Monotony.** One line and one action gets old fast. CrazyGames says successful titles often see 10+ minutes of average playtime, which is 5 to 10 runs of 1–2 minutes.

### 3.2 Changes I recommend

| Issue | Change |
|---|---|
| Timing vs judging | Show about 2 seconds of curve ahead of a fixed scan line. Judge early, tap on the line. Use Perfect / Good windows, not exact hits |
| Trap fairness | Each trap gets one visible tell (table below) |
| Ignoring everything is safe | A missed planet breaks the combo. A wrong tap costs a life |
| Weak feedback | On a hit, show the planet crossing the star, with a freeze-frame and rising note |
| Monotony | Change the star every 15–20 s: calm, spotted, binary, flare, multi-planet |
| Slow restart | Retry in one tap, under a second |
| Upgrades make it too easy | "Cleaner signal" should unlock harder, better-paying stars |

| Signal | Visible tell | Real or synthetic |
|---|---|---|
| Planet | Small, U-shaped, flat bottom | Real curve |
| Eclipsing binary | Very deep, V-shaped, passes a red "too deep" line | Real curve; check each shape by hand |
| Starspot | Slow, wide wave | Synthetic: none in the data |
| Noise spike | One thin jagged spike | Synthetic |
| Flare (new) | Goes *up* | Synthetic |

Real depths range from under 0.1% to over 45%. Use a compressed vertical scale, and don't normalise each curve separately, or planets and binaries will look the same height.

**Honest label for players:** "Dip shapes from real Kepler data; timing and some effects are simulated."

### 3.3 Retention

| CrazyGames metric | Published guide value | What drives it here |
|---|---|---|
| Conversion (visits with 1+ min of play) | 80%+ for top titles | Open directly in play; first planet within 3 s; first 20 s can't be failed |
| Average playtime | 10+ min | Instant retry, "one more card" progress, a new star type every few runs |
| Day-1 retention | 10–15% for strong games | Daily star with streak, visibly incomplete card album, an upgrade nearly affordable at exit |
| Click-through rate | Top 20% of category | Cover art: a big star, a planet and a heartbeat line |

CrazyGames measures all four for games that start Basic Launch on or after 23 Nov 2026, so cover art matters as much as code.

Further suggestions:
- **Cards:** 56 real planets in sets, with duplicates giving coins. Verify how many habitable-zone planets exist in the 56; there may be **none**, because clear dips favour large planets. You may need to add a few faint famous ones by hand with boosted depth, labelled as such.
- **Stars (1–3):** survive / accuracy / combo, so each star asks for different play.
- **Robot:** introduce it on run 2 or 3. Make it a wager: follow its hint for a bonus, or overrule it for a bigger one if it is wrong.
- **Cut from version 1:** leaderboards, many currencies, long upgrade trees.

---

## Part 4: Migration plan

**First:** work in a new repo or a `transit` branch and tag the current commit, so the Space Apps submission stays intact.

### 4.1 Delete

| Path | Note |
|---|---|
| `backend/` | **Only after** the export script has produced the JSON |
| `setup.bat`, `start-backend.bat`, `stop-backend.bat`, `start-frontend.bat`, `.backend-port` | Backend tooling |
| `docs/` | Replace with a short design doc |
| `frontend/exports/`, `frontend/public/presentation.html` | Presentation files, with NASA branding |
| `frontend/src/api/` | No server |
| `frontend/src/screens/` (all 7) | New flow; keep `Results.tsx` open as a reference |
| `frontend/src/game/guide.ts`, `useEvaluation.ts` | Mission design logic |
| `LightCurveChart`, `StarGrid`, `SpacecraftPreview`, `Tutorial`, `AIScientistCard` in `components/` | Replaced or unused |
| `frontend/vercel.json`, `frontend/.env.example` | Optional: keep `vercel.json` only for a preview site |

### 4.2 Keep and reuse

| Path | Reuse |
|---|---|
| `src/audio/sound.ts` | Nearly as is; add combo pitch, mute during ads, iOS resume on tap |
| `src/components/ui.tsx` | `Button`, `Panel`, `Modal`; drop `TopBar`, `MissionProgress` and mission-specific parts |
| `src/components/Starfield.tsx` | Look only. Move it to canvas: 120 animated DOM nodes plus glow are costly on phones |
| `src/components/TransitDemo.tsx` | Idea and colours for the "planet crosses star" hit effect |
| `src/game/store.tsx` | Reducer + save pattern, with new state |
| `src/index.css` | Theme colours, safe-area helpers |
| `package.json`, `tsconfig.json`, Vite setup | Base tooling |

### 4.3 Create

| Path | Purpose |
|---|---|
| `tools/export_curves.py` | Offline: pick curves, run CNN, join archive columns, write JSON |
| `src/data/curves.json` | About 100 curves with precomputed AI scores |
| `src/game/engine.ts` | Fixed-step loop: scroll, tap judging, lives, combo, speed |
| `src/game/signal.ts` | Builds the endless curve: real dips + baseline + noise + traps |
| `src/game/rng.ts` | Seeded random, also used for the daily star (UTC date) |
| `src/game/renderer.ts` | Canvas 2D drawing |
| `src/game/cards.ts`, `upgrades.ts`, `sidekick.ts` | Collection, economy, robot |
| `src/platform/storage.ts`, `src/platform/crazygames.ts` | Save adapter and SDK wrapper, with a no-op fallback |
| `src/screens/Play.tsx`, `GameOver.tsx`, `Collection.tsx`, `Upgrades.tsx`, `Daily.tsx` | Screens |
| `src/assets/fonts/` | Self-hosted Orbitron and Inter |

### 4.4 Change

| File | Change |
|---|---|
| `frontend/vite.config.ts` | Remove proxy, `.backend-port` and the `VITE_API_URL` build check; add `base: './'` (CrazyGames requires relative paths) |
| `frontend/index.html` | New title and description, remove Google Fonts links, later add the SDK script |
| `frontend/package.json` | Rename; remove recharts, and framer-motion once nothing uses it |
| `src/App.tsx` | Remove health/catalog calls and the offline banner; open on `Play` |
| `src/main.tsx` | Remove the `postMessage` call used by the presentation |
| `src/game/store.tsx` | New save key and state; save at run end, not on every change |
| `src/index.css` | Add `user-select: none`; `touch-action: none` on the canvas; remove recharts rules |
| `README.md`, `.gitignore` | Rewrite for TRANSIT |

### 4.5 Rendering: Canvas 2D

| Option | Verdict |
|---|---|
| **Canvas 2D** | **Recommended.** One line, a few shapes and some particles are easy at 60 fps, with no dependency |
| SVG | Re-building a long path every frame is slow on weak phones |
| PixiJS | Only worthwhile with heavy shaders or thousands of sprites |

- Keep the loop outside React. React draws only menus, and the HUD updates on events.
- Cap device pixel ratio at 2. Avoid `shadowBlur`: draw the line twice (wide and faint, then thin and bright).
- Judge taps by event timestamp and signal time, not by frame.
- Listen for `pointerdown`, plus Space on desktop. Pause when the tab is hidden.

### 4.6 CrazyGames SDK (v3)

Script: `https://sdk.crazygames.com/crazygames-sdk-v3.js`, then `await window.CrazyGames.SDK.init()`.

| Moment | Call |
|---|---|
| Boot | `init()`, `game.loadingStart()`, then `loadingStop()` |
| Run starts, resumes or revives | `game.gameplayStart()` |
| Game over, pause or menu | `game.gameplayStop()` |
| New rare card or 3 stars | `game.happytime()`, sparingly |
| Between runs | `ad.requestAd('midgame', …)`; the platform limits it to one per 3 min |
| Revive once, or double coins | `ad.requestAd('rewarded', …)`; always pass `adError` and give no reward on error |
| Saves | `data.getItem` / `setItem` (1 MB limit); must be declared at submission |
| Sound | Obey `game.settings.muteAudio`; pause and mute during ads |

Platform rules that affect the design:
- **Ads are disabled during Basic Launch**, which lasts 7–21 days. Revenue starts only at Full Launch.
- Initial download must be **20 MB or less for the mobile homepage**, stricter than your 50 MB figure. TRANSIT should stay far below it.
- Without the SDK, the total size limit is 50 MB, not 250 MB.
- Custom fullscreen buttons and links to your other games are not allowed.
- Players should land in gameplay, or at most one click away.

### 4.7 Branding: where "NASA" appears

| Location | Lines | Action |
|---|---|---|
| `frontend/index.html:7` | 1 | Rewrite |
| `src/components/LightCurveChart.tsx:36` | 1 | Deleted with file |
| `src/components/Tutorial.tsx:18` | 1 | Deleted with file |
| `src/game/guide.ts:48` | 1 | Deleted with file |
| `src/screens/Briefing.tsx:23, 57` | 2 | Deleted with file |
| `src/screens/Exploration.tsx:312` | 1 | Deleted with file |
| `src/screens/Results.tsx:38` (share text, `#NASASpaceApps`) | 1 | Deleted with file |
| `src/screens/Welcome.tsx:86` | 1 | Deleted with file |
| `frontend/public/presentation.html`, `exports/` | 23 + 23 + 12, plus the `.pptx` | Delete |
| `README.md` | 17 | Rewrite |
| `docs/nasa_resources.md` | 9, plus the filename | Delete |
| `backend/` (`config.py`, `data_store.py`, `engine.py`, `test_deploy.py`) | 9 | Deleted with folder |
| Repo name, folder and Vercel URL (`ai-commander-nasa`) | – | Rename or use a new project |

Also replace "AI Commander" in `index.html`, `package.json`, `package-lock.json`, `ui.tsx`, `Welcome.tsx`, `store.tsx`, `main.tsx` and `vite.config.ts`.

**Keep one factual credit** on a small Credits screen: *"Uses public data from the Kepler mission, via the NASA Exoplanet Archive and MAST. Not affiliated with or endorsed by NASA."* NASA's guidelines allow factual use that doesn't imply endorsement. Use no NASA logo.

### 4.8 Build order

Effort is my own working time if you have me build it *(estimates)*. Your playtesting and review time comes on top.

| # | Milestone | Done when | Effort |
|---|---|---|---|
| 0 | Tag, branch, export script, `curves.json` | JSON validated, curves checked by eye | ~5 min |
| 1 | **Grey-box prototype:** scroll, tap, traps, lives, combo | Playable on your phone | ~5–10 min |
| – | **Stop and playtest with about 5 people** | They retry without being asked | Your time |
| 2 | Remove backend and old screens, rebrand, relative paths, local fonts | Static zip runs with no server | ~5 min |
| 3 | Juice: hit effect, sounds, particles, star types | Feels good muted and unmuted | ~5–10 min |
| 4 | Cards, coins, upgrades, saves | Progress survives reload | ~5–10 min |
| 5 | Robot, daily star, 1–3 star rating | Same daily star for everyone | ~5 min |
| 6 | SDK wrapper, pause/mute handling | Works with and without SDK | ~5 min |
| 7 | Device testing, cover art, submission | Passes on a real low-end phone, Safari and a 4 GB Chromebook | Mostly your time |

Total: roughly 35–50 minutes of my time, plus tuning rounds after each playtest. Difficulty tuning will be the real schedule driver, not code.

### 4.9 Risks and open questions

| Risk | Mitigation |
|---|---|
| Core loop isn't fun | Milestone 1 playtest before building anything else |
| Planets and traps look alike | Hand-check every shipped curve; one visible tell per trap |
| Few or no habitable-zone planets in the clear set | Check during milestone 0 |
| "Candidate" is not "confirmed planet" | Join `koi_disposition`; call cards "planet" only if CONFIRMED |
| Name "TRANSIT" is generic and hard to search | One web search found no CrazyGames title by that name, but I did not check trademarks. Consider a subtitle, e.g. "Transit: Planet Hunter" |
| No licence file in the repo, team project | Confirm all teammates agree to commercial use |

Questions for you:
1. Is this a new repo, or a branch of this one?
2. Were there teammates on the Space Apps project?
3. Desktop landscape plus mobile portrait, or landscape on both? I suggest supporting both shapes, since the curve adapts easily.
4. Are you comfortable with simulated timing and starspots, as long as the credits say so?

---

## Sources

- CrazyGames: [technical](https://docs.crazygames.com/requirements/technical/), [gameplay](https://docs.crazygames.com/requirements/gameplay/), [ads](https://docs.crazygames.com/requirements/ads/), [launch stages](https://docs.crazygames.com/requirements/intro/), [launch metrics](https://docs.crazygames.com/resources/basic-launch-metrics/), [SDK](https://docs.crazygames.com/sdk/intro/), [data module](https://docs.crazygames.com/sdk/data/)
- [Exoplanet Archive KOI columns](https://exoplanetarchive.ipac.caltech.edu/docs/API_kepcandidate_columns.html)
- [NASA images and media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/)
