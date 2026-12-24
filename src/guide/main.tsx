import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist/index.css'
import { Guide } from './Guide.tsx'
import './guide.css'

createRoot(document.getElementById('guide')!).render(
  <StrictMode>
    <Guide />
  </StrictMode>,
)
