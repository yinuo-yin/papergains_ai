import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { VaultRoot } from './vault/VaultRoot.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* VaultRoot remounts App (key) after a restore so every hook re-reads storage */}
    <VaultRoot>{dataVersion => <App key={dataVersion} />}</VaultRoot>
  </StrictMode>,
)
