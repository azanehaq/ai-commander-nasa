import { useSyncExternalStore } from 'react'
import { isAdBusy, watchPlatform } from '../platform/crazygames'

/** Blocks the whole game while an ad is requested or playing. */
export function AdOverlay() {
  const busy = useSyncExternalStore(watchPlatform, isAdBusy)
  if (!busy) return null
  return (
    <div className="ad-overlay" role="status" onPointerDown={(e) => e.stopPropagation()}>Loading…</div>
  )
}
