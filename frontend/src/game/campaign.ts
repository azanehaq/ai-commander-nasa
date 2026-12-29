// The star map: 5 sectors of 7 stars (6 regular ones and a boss). A star is unlocked by clearing the one before it;
// a sector by its rocket.
import { hash } from './album'
import type { RunSetup } from './run'
import type { Save } from './save'
import { BOSS_SECONDS, MAX_SECTOR, NODE_MODS, SECTORS, type ModifierId } from './tuning'

export interface StarNode { id: string; sector: number; index: number; name: string; mod: ModifierId; boss: boolean; seed: number }

// Invented names, so no real star is credited with planets it does not have.
const SECTOR_NODES: [string, ModifierId][][] = [
  [['Ember', 'calm'], ['Lookalike', 'binary'], ['Metronome', 'rhythm'], ['Freckle', 'spotted'], ['Veil', 'gaps'], ['Firefly', 'flare'], ['The Gatekeeper', 'boss']],
  [['Drifter', 'calm'], ['Crackle', 'noisy'], ['Duet', 'twin'], ['Cloudbank', 'gaps'], ['Mirror', 'binary'], ['Firebrand', 'flare'], ['The Twin Crown', 'boss']],
  [['Harpstring', 'rhythm'], ['Rustspot', 'spotted'], ['Stormglass', 'flare'], ['Whisper', 'noisy'], ['Tandem', 'twin'], ['Shroud', 'gaps'], ['The Conductor', 'boss']],
  [['Hollow', 'calm'], ['Shadowplay', 'binary'], ['Whiteout', 'noisy'], ['Undertow', 'gaps'], ['Cinder', 'flare'], ['Blackthorn', 'spotted'], ['The Devourer', 'boss']],
  [['Farlight', 'rhythm'], ['Maelstrom', 'flare'], ['Murk', 'noisy'], ['Ricochet', 'twin'], ['Masquerade', 'binary'], ['Vanishing Point', 'gaps'], ['The Origin', 'boss']],
]
export const NODES: StarNode[] = SECTOR_NODES.flatMap((list, s) => list.map(([name, mod], i) => {
  const id = `${s + 1}-${i + 1}`
  return { id, sector: s + 1, index: i + 1, name, mod, boss: mod === 'boss', seed: hash(`star:${id}`) }
}))
export const NODES_PER_SECTOR = SECTOR_NODES[0].length
export const NODE_BY_ID = new Map(NODES.map((n) => [n.id, n]))

export const nodeStars = (save: Pick<Save, 'nodes'>, id: string) => save.nodes[id]?.stars ?? 0
export const bossBeaten = (save: Pick<Save, 'nodes'>, sector: number) => nodeStars(save, `${sector}-${NODES_PER_SECTOR}`) > 0
export const starsTotal = (save: Pick<Save, 'nodes'>) => NODES.reduce((a, n) => a + nodeStars(save, n.id), 0)
export const nodeUnlocked = (save: Save, n: StarNode) =>
  n.sector <= save.unlockedSectors && (n.index === 1 || nodeStars(save, `${n.sector}-${n.index - 1}`) > 0)

/** The star a one-tap launch goes to: the next one to clear, or else one with stars left to earn in the hardest sector. */
export function nextNode(save: Save): StarNode {
  const reach = Math.min(save.unlockedSectors, MAX_SECTOR[save.equipped.rocket])
  const open = NODES.filter((n) => n.sector <= reach && nodeUnlocked(save, n))
  const todo = open.find((n) => nodeStars(save, n.id) === 0)
  if (todo) return todo
  const hard = open.filter((n) => n.sector === reach)
  const fewest = Math.min(...hard.map((n) => nodeStars(save, n.id)))
  const pool = hard.filter((n) => nodeStars(save, n.id) === fewest)
  return pool[save.runs % pool.length]
}
/** The star the player picked on the map, or the next one. */
export function chosenNode(save: Save): StarNode {
  const n = save.selectedNode ? NODE_BY_ID.get(save.selectedNode) : undefined
  return n && nodeUnlocked(save, n) ? n : nextNode(save)
}

/** What a star's modifier changes in the run. */
export const nodeMods = (n: StarNode): RunSetup['mods'] => ({
  ...NODE_MODS[n.mod].mods, ...(n.boss ? { boss: true, runSeconds: BOSS_SECONDS } : {}),
})
export const sectorName = (sector: number) => SECTORS[sector - 1].name
