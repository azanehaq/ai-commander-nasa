// Daily Star: one seeded run per UTC day, same star and curve sequence for every player.
import type { DailyState } from './save'

const DAY_MS = 86_400_000

/** Dev only: localStorage 'ph-dev-day-offset' = N shifts "today" by N days, to test streaks. */
function devOffset(): number {
  if (!import.meta.env.DEV) return 0
  try { return Number(localStorage.getItem('ph-dev-day-offset') ?? 0) || 0 } catch { return 0 }
}

const now = () => Date.now() + devOffset() * DAY_MS
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10) // YYYY-MM-DD in UTC
export const today = () => dayOf(now())
const prevDay = (day: string) => dayOf(Date.parse(`${day}T00:00:00Z`) - DAY_MS)
export const msToNextDay = () => DAY_MS - (now() % DAY_MS)

/** ISO week of a UTC day, like 2027-W05: weeks start on Monday and belong to the year of their Thursday. */
export function weekId(day = today()): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7))
  const week = Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / DAY_MS + 1) / 7)
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}
export const daysToNextWeek = () => 7 - ((new Date(now()).getUTCDay() + 6) % 7)

export function daySeed(day: string): number {
  let h = 2166136261
  for (const ch of `daily-star:${day}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h >>> 0
}

export const playedToday = (d: DailyState) => d.lastPlayed === today()
/** Streak as it stands now: kept if the last play was today or yesterday, otherwise broken. */
export const liveStreak = (d: DailyState) => (d.lastPlayed === today() || d.lastPlayed === prevDay(today()) ? d.streak : 0)
/** Streak after playing today. */
export const nextStreak = (d: DailyState) => (d.lastPlayed === prevDay(today()) ? d.streak + 1 : d.lastPlayed === today() ? d.streak : 1)
