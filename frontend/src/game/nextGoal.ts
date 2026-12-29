// Honest near-miss feedback and single highlighted "next goal" CTA for the Results screen.
import { PLANETS } from './album'
import { chosenNode, NODE_BY_ID, nodeStars } from './campaign'
import { dailyProgress } from './dailyMissions'
import { playedToday } from './daily'
import { evaluate, SLOT_INFO, price } from './parts'
import type { RunReport } from './progress'
import type { Save } from './save'
import { ALBUM_MILESTONES, CHEST_COINS, CHEST_XP, NODE_CLEAR_SECONDS, NODE_MODS, SLOTS, RUN_SECONDS, BOSS_SECONDS, STAR_ACCURACY, STAR_COMBO, type Slot } from './tuning'

export interface NearMiss {
  text: string
  tone: 'amber' | 'cyan' | 'emerald'
}

export interface NextGoal {
  title: string
  detail: string
  actionLabel: string
  kind: 'upgrade' | 'daily' | 'chest' | 'node' | 'replay'
  slot?: Slot
}

/** Finds up to 2 genuinely close misses from the run. Never exaggerates or invents numbers. */
export function computeNearMisses(report: RunReport, save: Save): NearMiss[] {
  const out: NearMiss[] = []
  const { stats, reward } = report

  // 0. Out of lives close to the end
  const node = report.node ? NODE_BY_ID.get(report.node) : undefined
  const event = report.mode === 'weekly'
  const first = (event || (!!node && !node.boss)) && (stats.seconds ?? 0) < NODE_CLEAR_SECONDS
  const left = Math.ceil((first ? NODE_CLEAR_SECONDS : node?.boss ? BOSS_SECONDS : RUN_SECONDS) - (stats.seconds ?? 0))
  if (!stats.survived && !(first && report.reward.starsWhy[0]) && stats.seconds && left > 0 && left <= 15) out.push({ text: `Only ${left} second${left === 1 ? '' : 's'} from ${first ? 'the first star' : 'the end'}!`, tone: 'amber' })

  // 1. Score just short of the best on this star
  if ((report.mode === 'normal' || event) && !report.isBest && report.prevBestScore > 0) {
    const gap = report.prevBestScore - stats.score
    if (gap > 0 && gap <= Math.max(500, report.prevBestScore * 0.2)) {
      out.push({ text: `Only ${gap.toLocaleString()} pts from your best!`, tone: 'amber' })
    }
  }

  // 2. Mission missed by 1-2 units
  for (const mp of report.missions) {
    if (mp.status === 'done' || mp.mission.hold) continue
    const left = mp.target - mp.current
    if (left > 0 && left <= 2) {
      const unit = mp.mission.kind === 'hits' ? `planet${left === 1 ? '' : 's'}`
        : mp.mission.kind === 'perfects' ? `PERFECT${left === 1 ? '' : 's'}`
        : mp.mission.kind === 'combo' ? `more in a row`
        : mp.mission.kind === 'predict' ? `predicted transit${left === 1 ? '' : 's'}`
        : `more`
      out.push({ text: `${left} ${unit} short of "${mp.mission.short}"`, tone: 'cyan' })
      break
    }
  }

  // 3. Star threshold narrowly missed
  if (!reward.starsWhy[1] && stats.planetsSeen >= 5 && (stats.survived || (!node && !event))) {
    const pct = Math.round(stats.accuracy * 100)
    const need = Math.round(STAR_ACCURACY * 100) - pct
    if (need > 0 && need <= 10) out.push({ text: `Only ${need}% accuracy from the 2nd star!`, tone: 'amber' })
  } else if (!node && !event && !reward.starsWhy[2]) {
    const need = STAR_COMBO - stats.bestCombo
    if (need > 0 && need <= 3) out.push({ text: `Only ${need} more in a row for the Combo ${STAR_COMBO} star!`, tone: 'amber' })
  }

  // 4. Album milestone very close
  const nextMilestone = ALBUM_MILESTONES[save.milestones]
  if (nextMilestone) {
    const needed = Math.ceil(nextMilestone.share * PLANETS.length)
    const short = needed - Object.keys(save.album).length
    if (short > 0 && short <= 2) {
      out.push({ text: `${short} card${short === 1 ? '' : 's'} away from ${Math.round(nextMilestone.share * 100)}% album bonus (+${nextMilestone.coins} coins)!`, tone: 'emerald' })
    }
  }

  return out.slice(0, 2)
}

/** Picks the single clearest, most actionable next goal after a run. */
export function computeNextGoal(report: RunReport, save: Save): NextGoal {
  // Priority 1: First run finished & Telescope Mk 2 affordable
  if (report.firstRun && save.owned.telescope === 0 && save.coins >= price('telescope', 1)) {
    return {
      title: `Upgrade ${SLOT_INFO.telescope.short[1]}`,
      detail: 'See incoming dips sooner — you have enough coins!',
      actionLabel: 'UPGRADE NOW',
      kind: 'upgrade',
      slot: 'telescope',
    }
  }

  if (dailyProgress(save).ready) {
    return { title: 'Daily missions complete!', detail: `Your chest is waiting: +${CHEST_COINS} coins, +${CHEST_XP} XP`, actionLabel: 'GET YOUR CHEST', kind: 'chest' }
  }

  // Priority 2: Cheapest affordable upgrade (prefer Rocket if close to next sector)
  const affordable = SLOTS
    .map((slot) => ({ slot, tier: save.owned[slot] + 1, cost: price(slot, save.owned[slot] + 1) }))
    // Only parts that still fly with the rest of the loadout: never send the player to buy a part that blocks the launch
    .filter((o) => o.cost !== undefined && save.coins >= o.cost && evaluate({ ...save.equipped, [o.slot]: o.tier }).ready)
    .sort((a, b) => (a.slot === 'rocket' ? -1 : b.slot === 'rocket' ? 1 : a.cost - b.cost))

  if (affordable.length > 0) {
    const best = affordable[0]
    return {
      title: `${SLOT_INFO[best.slot].label} Mk ${best.tier + 1} ready!`,
      detail: best.slot === 'rocket'
        ? `Unlocks the next sector (${best.cost} coins)`
        : `Install ${SLOT_INFO[best.slot].short[best.tier]} for ${best.cost} coins`,
      actionLabel: `OPEN ${SLOT_INFO[best.slot].label.toUpperCase()}`,
      kind: 'upgrade',
      slot: best.slot,
    }
  }

  // Priority 3: Daily Star not yet played today
  if (!playedToday(save.daily) && report.mode !== 'daily') {
    return {
      title: 'Today’s Daily Star is waiting',
      detail: 'Same sky for everyone — bonus coins & XP!',
      actionLabel: 'PLAY DAILY',
      kind: 'daily',
    }
  }

  // Priority 4: The next star on the map
  const node = chosenNode(save)
  if (nodeStars(save, node.id) === 0) {
    const retry = node.id === report.node
    return {
      title: `${retry ? 'Try again' : 'Next star'}: ${node.name}`,
      detail: `${node.id} · ${NODE_MODS[node.mod].name}. ${NODE_MODS[node.mod].hint}`,
      actionLabel: retry ? 'TRY AGAIN' : 'NEXT STAR',
      kind: 'node',
    }
  }

  // Priority 5: Almost able to afford next upgrade
  const nextUp = SLOTS
    .map((slot) => ({ slot, tier: save.owned[slot] + 1, cost: price(slot, save.owned[slot] + 1) }))
    .filter((o) => o.cost !== undefined)
    .sort((a, b) => a.cost - b.cost)[0]

  if (nextUp) {
    const short = nextUp.cost - save.coins
    return {
      title: `Next: ${SLOT_INFO[nextUp.slot].short[nextUp.tier]}`,
      detail: `${short} coins away — about ${Math.max(1, Math.ceil(short / Math.max(40, report.reward.coins)))} run${short <= Math.max(40, report.reward.coins) ? '' : 's'}!`,
      actionLabel: 'LAUNCH AGAIN',
      kind: 'replay',
    }
  }

  return {
    title: `Next: ${node.name}`,
    detail: `${NODE_MODS[node.mod].name} · ${nodeStars(save, node.id)}/3 stars so far`,
    actionLabel: 'LAUNCH AGAIN',
    kind: 'replay',
  }
}
