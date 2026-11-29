import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import App from './App'
import { ConnectionNotice } from './components/ConnectionNotice'
import { PwaUpdateNotice } from './components/PwaUpdateNotice'
import './index.css'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ConnectionNotice />
      <App />
      {import.meta.env.PROD && <PwaUpdateNotice />}
    </QueryClientProvider>
  </StrictMode>,
)
