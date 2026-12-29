# AI Commander: Planet Hunter

An arcade space game for the browser. Watch a star's light curve scroll past and tap the moment a planet dims it.
Real planets are mixed with look-alike traps: eclipsing stars, starspots, flares and glitches.

**Play:** https://ai-commander-nasa.vercel.app

## The game

**Hangar → Launch → Observe → Results**, in runs of 90 seconds (boss stars: 120).

- **Hangar:** spend coins on a telescope, camera, solar panels, antenna, rocket and orbit. Each part changes how a run plays.
- **Observe:** tap (or press Space) when a planet dip reaches the line. `S` starts slow motion, `P` or `Esc` pauses.
- **Star map:** 35 stars in 5 sectors, each with its own twist and a boss star at the end. Every run has 3 missions.
- **Rhythm:** planets return on a fixed orbit. Learn the beat and tap a transit hidden in a data gap for a PREDICTED bonus.
- **Commander level:** 1 to 50, with XP from every run. Levels give coins, spacecraft paints and extra slow-motion charges.
- **Album:** 41 planets to collect, with their real catalog values. The drawings are imagined.
- **Mission Control:** 3 daily missions that open a chest, and 40 achievements.
- **Daily Star and Weekly Star:** one scored run per day, and a harder star each week. Same sky for every player.
- **AI Scientist:** hints from a small neural network, computed in advance for each real curve. It is sometimes wrong.

## Run and build

Needs Node.js 22.12 or newer.

```bash
cd frontend
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # fairness, save and platform tests
npm run simulate # level and economy tables from simulated players
npm run build    # static site in frontend/dist
npm run release  # CrazyGames build, zipped to release/planet-hunter-crazygames.zip
```

The game is fully static: no backend and no environment variables. Paths are relative, so the build runs from any folder.

| Path | Contents |
|---|---|
| `frontend/src/game/` | Rules, economy, save. All tuning numbers are in `tuning.ts` |
| `frontend/src/screens/` | Mission Control, star map, shop, launch, observe, results, album, achievements |
| `frontend/src/platform/` | CrazyGames SDK wrapper. Does nothing outside CrazyGames |
| `frontend/src/data/curves.json` | The real dip shapes with catalog values and AI scores |
| `tools/store/` | Draws the store covers and records the preview videos |
| `release/store/` | Store covers, listing text and submission checklist for CrazyGames |
| `tools/` | `export_curves.py`, which made `curves.json`, and its contact sheet |

`tools/export_curves.py` is only needed to rebuild `curves.json`. It uses the trained model, data and Python code of the
original game, which now live only in the tag. Restore them first with `git restore --source=space-apps-2026 -- backend`,
then install `backend/requirements.txt` and Pillow (Python 3.12).

## Data credit

Planet and eclipse shapes are real data from the Kepler mission, via the
[NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/) and [MAST](https://archive.stsci.edu/missions-and-data/kepler).
Timing, glitches, starspots, flares and extra noise are simulated. Not affiliated with or endorsed by NASA.

## History

Started as a NASA Space Apps Challenge 2026 project, rebuilt as an arcade game. The original version is preserved in the git tag [`space-apps-2026`](https://github.com/aiexpert-Azan/ai-commander-nasa/tree/space-apps-2026).

## License

All rights reserved. See [LICENSE](LICENSE).
