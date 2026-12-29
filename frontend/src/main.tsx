import { MotionConfig } from 'framer-motion'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AdOverlay } from './components/AdOverlay'
import './index.css'
import { initPlatform, loadingDone } from './platform/crazygames'

// The SDK preloads the cloud save, so it must be ready before the first render reads the save.
void initPlatform().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MotionConfig reducedMotion="user">
        <App />
        <AdOverlay />
      </MotionConfig>
    </StrictMode>,
  )
  loadingDone()
})
