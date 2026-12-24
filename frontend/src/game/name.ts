// The commander's name: random default and a basic filter. Shown with the title "Commander" in front.
export const NAME_MAX = 16
const WORDS = ['Nova', 'Orion', 'Vega', 'Comet', 'Lyra', 'Pulsar', 'Quasar', 'Rigel', 'Halo', 'Zenith', 'Astra', 'Cosmo']
const URL_LIKE = /:\/\/|www\.|\.(com|net|org|io|gg|co|app|dev|xyz|info|me|tv|ru|cn|de|uk|pk|in)\b/i

export const randomName = () => `${WORDS[Math.floor(Math.random() * WORDS.length)]}-${10 + Math.floor(Math.random() * 90)}`

/** The name to keep, or null if there is nothing usable (empty, or looks like a link). */
export function cleanName(raw: string): string | null {
  const s = raw.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim().replace(/^commander /i, '')
  if (URL_LIKE.test(s)) return null
  return [...s].slice(0, NAME_MAX).join('').trim() || null
}
