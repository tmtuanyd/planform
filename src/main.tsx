import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startEditor } from './store/persistence.ts'
import './styles.css'
import { App } from './ui/App.tsx'

const root = document.getElementById('root')
if (!root) throw new Error('The page has no #root element')

await startEditor()
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
