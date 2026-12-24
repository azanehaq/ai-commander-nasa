# CrazyGames submission checklist

Checked on 2026-12-25 against docs.crazygames.com (requirements, SDK, covers, app and FAQ pages).
**Basic** = needed for the first submission. **Full** = needed when CrazyGames invites the game to Full Launch.
"Manual" = only you can check it, on a real device or in the portal's preview tool.

## Technical

| Requirement | Level | Status | Evidence |
|---|---|---|---|
| Initial download 50 MB or less (20 MB for the mobile homepage) | Basic | Pass | 0.5 MB unpacked, 159 KB zip |
| Total size 250 MB or less, at most 1500 files | Basic | Pass | 0.5 MB, 3 files; `npm run release` checks this |
| Relative paths only | Basic | Pass | Unzipped build played from `/games/planet/v1/` |
| Works on Chrome | Basic | Pass | First run, results and hangar played in Chrome, no console errors |
| Works on Edge | Basic | Manual | Same engine as Chrome, not run separately |
| Works on Safari and iOS | Basic | Manual | Not testable on this Windows PC. If it works badly, CrazyGames only switches the game off there |
| Smooth on a 4 GB Chromebook | Basic | Manual | 60 fps on this PC; no Chromebook to test |
| Mouse, keyboard and touch | Basic | Pass | One tap, click or Space plays the game; slow motion has a button and the S key |
| No text selection or magnifier on touch | Basic | Pass | `user-select: none` on `body` |
| Sound returns after an iOS interruption | Basic | Pass in code, manual on iPhone | Audio resumes on the next tap, also from the `interrupted` state (fixed now) |
| Safe areas in the CrazyGames app | Basic | Pass in code, manual in the app | All screens now use the SDK's `--safe-area-inset-*` variables (fixed now) |
| `gameplayStart` when play begins | Basic with SDK | Pass | Sent when OBSERVE starts; `gameplayStop` on pause, ads and run end; tested |
| SDK installed, `init()` awaited | Full | Pass | Official v3 script; the game also runs if it is blocked or fails |
| Follows the `muteAudio` setting | Full | Pass | Overrides the in-game sound button; tested |
| Load start/stop, happytime | Optional | Pass | Used sparingly: promotions, album milestones, 3-star runs |
| Sitelock | Optional | None | Nothing to whitelist |

## Gameplay

| Requirement | Level | Status | Evidence |
|---|---|---|---|
| Readable at every listed frame size, text at least 11 px | Basic | Pass | All 10 listed sizes plus 390x844 and 360x640, on 7 screens: no smaller text, nothing cut off sideways |
| Same speed on 60, 144 and 165 Hz | Basic | Pass by design | Only 60 Hz was run. The game advances by elapsed time, and taps use the input's own timestamp |
| English | Basic | Pass | English only |
| Intuitive controls | Basic | Pass | 20-second practice at the start of the first run, with on-screen hints and no lives lost |
| No crashes or errors | Basic | Pass | Automated tests and full play-through |
| Original name, art and content | Basic | Pass, see manual item 5 | Graphics and sounds are made in code |
| No custom fullscreen button | Basic | Pass | None |
| No cross-promotion, no outside links | Basic | Pass | The game contains no links |
| PEGI 12 | Basic | Pass | No violence, gambling, bad language, chat or user content |
| New players land in gameplay, at most 1 click | Full | Pass | 0 clicks. First launch shortened from about 7 s to under 4 s, and a tap skips it (fixed now) |

## Quality guidelines (not mandatory)

| Guideline | Status | Note |
|---|---|---|
| Avoid Escape as a game key | Partly | Esc also leaves fullscreen. P does the same job, and Esc only pauses, so no harm is done |
| Skippable onboarding, clear labels, no delayed buttons | Pass | The practice part itself runs 20 s and cannot be skipped |
| Unique name | Manual | Search CrazyGames for "Planet Hunter" before you submit |

## Ads

| Requirement | Level | Status | Evidence |
|---|---|---|---|
| Runs smoothly with ads disabled, no dead ad buttons | Basic | Pass | Played with `adsDisabled`: no ad button ever appears, coin revive still works |
| Ads only through the SDK | Full | Pass | `src/platform/crazygames.ts` |
| No ads during play or on menu and shop buttons | Full | Pass | The midgame request happens only between runs |
| Game paused and muted during an ad, muted only once it starts | Full | Pass | Pausing and blocking input tested; muting is in the code, so listen once in the preview tool |
| No reward on `adError` | Full | Pass | Tested for every error code |
| Out-of-lives ad not offered every time | Full | Pass | Once per run, and at least 3 minutes apart |
| An alternative to watching an ad | Full | Pass | Revive for coins: 30, 45, 60, 80 or 110 by sector (new) |
| Continue button the same size and style as the ad button | Full | Pass | All three revive buttons share one style, none delayed |
| Ad button marked as an ad | Full | Pass | Video icon and "WATCH AD" (icon new on revive) |
| Never a midgame ad and a revive ad between the same two runs | Full | Pass | An ad revive offer cancels the next midgame ad |
| Playable with an ad blocker | Full | Pass | Ad buttons are hidden, everything else works |

## Accounts and progress

| Requirement | Level | Status | Evidence |
|---|---|---|---|
| No external login | Basic | Pass | None |
| CrazyGames name and avatar, automatic login | Full | Pass | Shown in the hangar and results |
| Guests can play, login never forced | Full | Pass | One "Log in with CrazyGames" button, in Settings only |
| Progress linked to the account | Full | Pass | Data module; the save is under 10 KB of the 1 MB limit |
| Moves an existing local save over once | Full | Pass | Tested, and it never overwrites cloud progress |
| Privacy notice if extra personal data is collected | Basic | Not needed | The game has no server. A typed name stays in the player's save |
| Multiplayer, chat, in-game purchases | - | Not applicable | None |

## Covers and videos

| Requirement | Status | Evidence |
|---|---|---|
| Landscape 1920x1080, portrait 800x1200, square 800x800 | Pass | Two variants of each |
| Only the title on the cover, no borders, icons or logos | Pass | "AI Commander" and "Planet Hunter", so the title field must hold both |
| Landscape 1080p 16:9 and portrait 1080p 2:3 video | Pass | 1920x1080 and 1080x1620. The docs give only "1080p, 2:3", so 1080x1620 is my reading |
| 15 to 20 s, at most 50 MB, no sound | Pass | 17.9 s, under 7 MB, no audio track |
| No cursor, black bars, logo intro or "Play now" | Pass | Real gameplay at real speed, played by a bot |
| Opens on the static cover | Pass | Cover A for half a second |

## Portal fields

The docs do not publish the form, so field names may differ. Values to choose:

| Field | Value |
|---|---|
| Game title | AI Commander: Planet Hunter |
| Engine / type | HTML5, uploaded files (not an iframe link) |
| Game file | `release/planet-hunter-crazygames.zip` |
| Description, controls, category, tags | From `listing.md` |
| Mobile support | Yes, phones and tablets |
| Orientation | Both landscape and portrait |
| Controls / input | Mouse, keyboard, touch |
| Progress Save | **Yes, using the Data Module from the CrazyGames SDK** (without this, cloud saves are switched off) |
| Uses the CrazyGames SDK | Yes, HTML5 v3 |
| Ads in the game | Midgame and rewarded, no banners |
| Multiplayer / online | No, single player |
| In-game purchases | No |
| External login or own accounts | No |
| Language | English |
| Age / content | Suitable for PEGI 12, no sensitive content |
| App store links | Leave empty |
| Covers and videos | Files listed at the end of `listing.md` |

## What you must check yourself

1. In the portal's preview tool: play one run, reload, and see that coins and level are kept.
2. In the preview tool: mute and unmute the site sound, and check that no console errors appear.
3. On a real phone: play one run in portrait and one in landscape, with sound. On an iPhone too, if you can.
4. Search CrazyGames for a game with a similar name.
5. You must hold the rights to publish. The project began as a team entry (Doppler Dancers), so get your teammates' agreement in writing first.
