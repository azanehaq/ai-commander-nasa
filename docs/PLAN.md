# AI Commander: Planet Hunter — Retention & Depth Plan

## 0. Progress checklist (update after every phase)

Work happens on `main`; every finished phase is committed and pushed (Vercel deploys it).

- [x] **Phase A** run missions, near-miss feedback, next goal (save v4)
- [x] **Phase B** transit rhythm, data gaps, PREDICTED bonus, two-planet stars, orbits on the star view (save v5)
- [x] **Phase C** star map campaign, bosses, boss paints (save v6)
- [x] **Phase D** achievements, daily missions, weekly star, Mission Control (save v7)
- [x] **Phase E** polish, accessibility, first-session audit

Decisions that differ from the plan below (the code and tests are the truth):

- **Two planets orbit in a 3:2 resonance, a quarter period apart** (`RHYTHM_RESONANCE`). They can never transit together, so no transit is ever dropped.
- **Missions are rolled from a forecast of the run** (`game/forecast.ts`), so none can be impossible.
- **A badly timed tap inside a data gap costs the combo, never a life.** The PREDICTED bonus is +100 x multiplier.
- **Never change `xpToNext`:** saves store XP, so a steeper curve takes levels from live players. Tune the XP that runs give instead.
- **First star of a map node = last 60 s** (`NODE_CLEAR_SECONDS`), a boss must be survived. With "survive 90 s" casual players needed 28 runs for sector 1; now 14.
- **A star keeps the same sky until it is cleared;** replays after that get a new one, so runs stay fresh and the album can be completed.
- **Bosses give a paint and coins** instead of a foil badge. Boss wins are read from `nodes`, there is no separate `bossesBeaten` field.
- **40 achievements** that read their progress from the save (`game/achievements.ts`). `App.update` pays them, so nothing else may change the save directly.
- **Daily missions store the counters at the start of the day.** A chest that is ready but not opened waits, also overnight.
- **Weekly star: unlimited tries**, first clear of the week pays; paints for 1 and 4 cleared weeks. No `cosmetics` field, paints are derived from the save.
- **The first flight always clears star 1-1**, so nobody has to repeat it. The other two stars are still earned.
- **Results keep their main action in a bar that is always in view.**
- **Open:** `tools/store/video.mjs` was written for the old hangar (it picks sector seeds and expects the shop and album on the first screen). Update it before recording new store videos; `npm run release` does not use it. Store covers, videos and `release/store/listing.md` do not show the star map yet.
- **Every save version bump** adds a sample to `OLD_SAVES` in `tests/migration.test.ts`.

## 1. Diagnosis of the Current Loop

### What keeps players right now
- **Fast first minute:** New visitors skip the hangar straight into a short launch and a 20-second safe practice run with guided hints.
- **Strong audiovisual feel:** Real Kepler light-curve shapes, synchronized star-disc transit animation, pitch-climbing Web Audio feedback, and crisp hit juice.
- **Tactile meta shell:** Results screen with stars, coin count-up, XP level bar, and card flips; 6 upgrade slots (4 tiers each) with mass/power engineering checks; 41 collectible real-data planet cards; Daily Star with UTC streaks; Commander levels 1–50 with paints.

### Where players drop off

| Time window | Player experience | Problem |
|---|---|---|
| **0:00 – 1:30 (Run 1)** | Novelty! Taps dips, learns traps in safe practice, earns welcome bonus, hits Level 2, flips 2–4 album cards. | Strong hook, ends on a high note. |
| **1:30 – 3:00 (Hangar + Run 2)** | Buys Telescope Mk 2, sees Sector 1 again, taps dips. | No specific objective for the run. Feels identical to Run 1. |
| **3:00 – 6:00 (Runs 2–3)** | Recognizes traps quickly; gameplay collapses into reacting whenever a dip reaches the scan line ("Chrome Dino" syndrome). | Little anticipation, no rhythm mastery, no spatial journey. |
| **6:00 – 10:00 (Runs 4+)** | Rocket Mk 2 costs 250 coins. Between upgrades, no node unlocks, no boss looming, no checklist to finish. | **2–3 run quit point.** |
| **Day 1 – Day 3** | Daily Star exists, album has 41 cards. | No Daily Missions chest, no Weekly Event Star, no Achievements tracker, no unfinished map path pulling players back. |

### Core Design Goal
Transform the loop from *"tap dips until coins buy a part"* into **"anticipate real orbital rhythms, clear star-map nodes toward bosses, and chase run/daily/weekly goals"** — without making the first 60 seconds any harder.

---

## 2. Phased Feature Plan

### Phase A — Purpose in Every Run
Make every single launch feel distinct, goal-driven, and rewarding even when a player doesn't hit a new high score.

1. **A1. Run Missions (`game/missions.ts`)**
   - 3 missions per run, deterministically rolled from the run seed and scaled to sector/difficulty.
   - Mission pool:
     - Find `N` planets
     - Find `N` planets of a specific roster category (Hot Jupiter / Neptune-like / Super-Earth) — guaranteed achievable from the run's roster
     - Reach combo `X`
     - Get `N` PERFECT hits
     - Avoid tapping any flare / starspot / glitch (`avoidTrap`)
     - Finish with ≥ `N` lives left
     - Survive the full run
     - Beat the AI at least once (only when `aiHints` is active)
     - Use no slow-mo (`noSlow`)
     - Predict `N` transits inside a data gap (added in Phase B)
   - **First run:** 3 very easy guaranteed-feeling missions (`Find 5 planets`, `Get 1 PERFECT`, `Survive the run`).
   - **Rewards:** Small coin + XP reward per completed mission (`MISSION_COINS = [12, 18, 25, 35, 45]` by sector, `MISSION_XP = 15`), plus a bonus line on Results.
   - **UI Placement:**
     - **Launch screen:** compact 3-mission briefing card below the ship/rocket animation.
     - **Observe HUD:** compact top-right stack below the mute button (`label + progress`), ticking emerald with a subtle chime when completed. Never overlaps the curve or star view.
     - **Results screen:** checklist panel showing each mission's status and payout.

2. **A2. Honest Near-Miss Feedback (`game/nextGoal.ts`)**
   - Displayed on Results when genuinely close (never fabricated):
     - Score within 20% (or 500 pts) of best: *"Only 120 pts from your best!"*
     - Run mission missed by 1–2 units (hits, perfects, combo): *"1 more planet for 'Find 12 planets'!"*
     - Star accuracy or combo threshold missed narrowly: *"Only 3% accuracy from 2nd star!"*
     - Album milestone within 2 cards: *"Only 1 card from 25% album bonus!"*

3. **A3. Highlighted Next Goal on Results**
   - Single prominent goal strip with one-tap CTA button, prioritized by:
     1. First run complete & Telescope Mk 2 affordable → *Upgrade Telescope*
     2. Upgrade affordable → *Buy [Part]*
     3. Daily Star unplayed → *Play Daily Star*
     4. Next Star Map node ready (Phase C) → *Next: [Node]*
     5. Beat best score / replay

---

### Phase B — Skill Depth (Orbital Rhythm & Data Gaps)
Break the "Chrome Dino" reflex loop with genuine exoplanet transit anticipation.

1. **B1. Transit Rhythm (`game/engine.ts`, `game/signal.ts`)**
   - Stars can host a **periodic planet track** with fixed orbital period `P` (in `u`, e.g., `4.4–6.2 u`) and consistent curve/depth.
   - Fairness invariant: scheduling depends ONLY on seed, node/sector config, and roster — never on taps, lives, slow-mo, or real time.
   - After 2 transits of a periodic track have passed (`transitIndex >= 2`), draw subtle **rhythm tick marks** on the curve timeline at that track's upcoming true transit centers.
   - Non-periodic traps (eclipsing binaries, starspots, spikes, flares, flat noise) still weave between transits, so players must combine *timing* with *shape recognition*.

2. **B2. Data Gaps / Cloud Cover**
   - Scheduled visibility gap windows `[start, end]` where the curve line ahead of the scan line is obscured by drawn cloud/static hatching (labeled `DATA GAP`).
   - **Never in the first run (`!teach`).** Introduced gently on Sector 1 mid-nodes / Sector 2+.
   - **Hard fairness rule:** Traps NEVER spawn inside data gaps. Only periodic planets whose track has already been seen ≥ 2 times appear inside gaps.
   - **Reward & Mercy:**
     - Hitting a planet inside a data gap → **`PREDICTED!`** popup + `+150 × multiplier` bonus points + harmonic chime + counts toward `predicted` stat/missions/achievements.
     - Missing a planet inside a data gap → breaks combo, **no life lost**.
   - **First-time hint:** Once per save (`!gapHintSeen`), show a short in-play banner when the first gap approaches: *"DATA GAP: follow the rhythm ticks!"*.

3. **B3. Multi-Planet Stars**
   - Available on later sectors, Twin Worlds modifier nodes, and Boss stars.
   - Two distinct periodic planet tracks (`trackId: 0` cyan, `trackId: 1` amber) with different periods and dip depths.
   - Deterministic collision guard ensures scheduled transits never overlap (`halfA + halfB + MIN_EVENT_GAP`), and tick marks always reflect true scheduled centers.

4. **B4. Synchronized Star View (`game/renderer.ts`)**
   - Draw subtle orbital rings around the observed star for each active periodic planet track.
   - Each planet dot orbits smoothly in exact phase with its transit period, crossing the star disc at the exact moment its dip hits the scan line — even when the light curve is obscured by a data gap.

5. **B5. Balance & Bot Verification**
   - Extend `tests/progression.test.ts` with two bots:
     - `ReactOnly` (never taps inside data gaps)
     - `RhythmBot` (tracks periodic rhythm and predicts gap transits)
   - Verify casual players comfortably complete Sector 1 while rhythm mastery provides a meaningful score/star advantage.

---

### Phase C — Visible Journey (Star Map Campaign & Bosses)
Give every sector a sense of forward motion and a memorable finale.

1. **C1. Star Map Campaign (`game/campaign.ts`, `screens/StarMap.tsx`)**
   - 5 sectors × **7 star nodes per sector** = **35 campaign nodes** (6 regular + 1 Boss).
   - Winding constellation path per sector with fixed seeds, star names, modifiers, best score, and 0–3 stars.
   - Modifiers: `Calm`, `Noisy Star`, `Binary Field`, `Flare Storm`, `Rhythm Star`, `Data Gaps`, `Spotted Giant`, `Twin Worlds`, `Boss`.
   - Sequential unlocking: completing a node with `≥ 1 star` unlocks the next node.
   - **Node stars:** 1–3 stars tied cleanly to run performance/missions (Star 1 = Survived, Star 2 = 2+ missions or 80%+ acc, Star 3 = All 3 missions).
   - **Quick Launch:** one-tap button launching the player's next uncleared node (or a random node in the highest unlocked sector).

2. **C2. Boss Stars**
   - Node 7 of every sector: longer run (`120 s`), unique nebula/pulsar corona visual, multi-planet rhythm + data gaps, unique boss intro banner & sound.
   - Big rewards: hefty coins (`[120, 180, 260, 360, 500]`), bonus XP (`80`), and an exclusive **Boss Foil** card badge / unlockable boss paint per sector boss beaten.

3. **C3. Rocket Tier Gating**
   - `MAX_SECTOR = [1, 2, 4, 5]` still gates higher sectors, keeping the hangar shop essential.

4. **C4. Existing Player Migration**
   - Players who already cleared sector `s` (`best[s].stars >= 1`) have nodes `s-1..s-6` marked cleared (with their best score/stars on `s-1`) and boss `s-7` ready. Every sector `<= unlockedSectors` has node `1` unlocked.

---

### Phase D — Coming Back (Retention Hub)
Give players reasons to return tomorrow and next week.

1. **D1. Achievements (`game/achievements.ts`, `screens/Achievements.tsx`)**
   - 36 lifetime achievements across Discovery, Skill & Rhythm, Campaign, and Dedication.
   - Progress bars, coin rewards paid once, animated non-blocking toast notifications (throttled sounds).

2. **D2. Daily Missions Board (`game/dailyMissions.ts`)**
   - 3 daily missions (UTC reset, deterministic per day, separate from per-run missions).
   - Reuse the Daily Star countdown (`msToNextDay`).
   - Completing all 3 unlocks a claimable **Daily Chest** (coins + XP + sparkle/fanfare).

3. **D3. Weekly Event Star (`game/weekly.ts`)**
   - One special node per ISO week (`weeklySeed(isoWeek)` identical worldwide regardless of player/save).
   - Rotating extreme modifier combo + coin/XP bonus + unlockable weekly cosmetic paint/emblem.

4. **D4. Hangar "Mission Control" Hub (`screens/Hangar.tsx`)**
   - Clean tabbed hub (`Mission Control` / `Star Map` / `Ship Shop`) so phone portrait (`390×844`) and phone landscape (`844×390`) stay uncluttered while desktop (`1280×720`) feels rich and alive.
   - One-tap **PLAY / CONTINUE** hero button, Daily Star, Daily Missions chest, Weekly Event, Next Upgrade teaser, Album %, Achievements count.

---

### Phase E — Polish, Accessibility & First-Session Flow
1. **First 3 minutes audit:** Practice run → 3 easy missions ticked → Results near-miss & upgrade CTA → Telescope Mk 2 highlight → Star Map Node 1-2 unlocked.
2. **Juice & audio:** Mission tick chime, node unlock ping, boss intro swell, predicted sparkle, chest open & achievement fanfare — all Web Audio synthesized, with cooldowns to prevent spam.
3. **Accessibility:** Every font ≥ 11 px (DOM & Canvas); **color + shape** differentiation for every signal type; full `prefers-reduced-motion` support across all new UI and canvas visuals.

---

## 3. Save Schema & Migration Plan

Every schema bump increments `SAVE_VERSION` and migrates cleanly from ALL prior versions (`v1`, `v2`, `v3`, ...), covered by automated tests in `tests/`.

| Version | Phase | Additions | Migration rule from older versions |
|---|---|---|---|
| `v3` | Current | `xp`, `levelRewarded`, `name`, `nameAsked`, `paint` | (Existing) |
| `v4` | Phase A | `missionsCompleted: number` | Defaults to `0`. Preserves all `v1–v3` fields. |
| `v5` | Phase B | `gapHintSeen: boolean`, `predictedTotal: number` | Defaults to `false`, `0`. |
| `v6` | Phase C | `nodes: Record<string, { score: number; stars: number }>`, `selectedNode: string \| null`, `bossesBeaten: number[]` | For every sector `s` where `best[s]?.stars >= 1`, unlocks nodes `s-1..s-6` with ≥1 star (preserving `best[s]` on `s-1`) so existing players keep their progress and can challenge the boss right away. |
| `v7` | Phase D | `stats: LifetimeStats`, `achievements: string[]`, `dailyMissions: DailyMissionState`, `weekly: WeeklyState`, `cosmetics: string[]` | Backfills `stats` from existing `runs`, `album`, `best`, `daily`, `nodes`, `missionsCompleted`, `predictedTotal`. Preserves all coins, parts, paints, and progress. |

All saves stay far below the CrazyGames 1 MB cloud data limit (typically < 15 KB).

---

## 4. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| **Balance drift** (mission/boss/daily coins making shop too fast) | Keep all numbers in `tuning.ts`. Re-run `npm run simulate` after every phase and compare runs-to-unlock Sector 2 and parts milestones for casual vs skilled players. |
| **Unfair data gaps / rhythm ticks** | Pure seed-driven scheduling; traps forbidden inside gaps (unit tested!); ticks drawn strictly at true scheduled centers; missing in a gap never costs a life. |
| **Daily/Weekly seed divergence** | Dedicated fairness tests verifying identical event sequences across wildly different players, loadouts, and inputs. |
| **Canvas 60 fps drop on phones** | Prewarm cached sprites; draw cloud gaps and orbital rings with simple fills/arcs (no per-frame gradient allocations or heavy shadows); benchmark OBSERVE FPS under 4× CPU slowdown. |
| **Layout overlap on 390×844 / 844×390** | Compact mission HUD kept out of the curve zone; Mission Control hub tabs prevent tall scrolling; Playwright screenshots inspected after every phase. |
| **Forbidden strings / external calls / brand rules** | Automated grep check on `frontend/dist` after every build for `railway`, `/api/`, and `fetch(`. Zero external assets; factual data credit untouched. |
| **CrazyGames SDK compliance** | No midgame ads during gameplay or menu/shop buttons; rewarded ads optional and gated; `gameplayStart`/`Stop` verified. |

---

## 5. Verification Plan per Phase
For each phase (A → B → C → D → E):
1. Implement cleanly (small files, all tuning values in `tuning.ts`).
2. `npm run typecheck`
3. `npm test` (adding targeted tests for every new system + save migration from every older version)
4. `npm run build` + forbidden-string scan on `frontend/dist`
5. `npm run simulate` and review economy/progression tables
6. Playwright visual inspection at `1280×720`, `390×844`, and `844×390` + OBSERVE FPS check at 4× CPU slowdown
7. Commit with clear message → push to `origin main` → verify live site https://ai-commander-nasa.vercel.app loads with zero console errors.
