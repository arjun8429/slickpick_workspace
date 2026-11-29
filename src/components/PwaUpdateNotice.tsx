import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from './Button'

export function PwaUpdateNotice() {
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW()
  if (!needRefresh) return null

  return (
    <aside aria-label="App update" className="fixed inset-x-3 bottom-3 z-50 rounded-2xl border border-border bg-white p-4 shadow-xl sm:right-5 sm:left-auto sm:max-w-sm print:hidden">
      <p role="status" className="text-sm font-semibold">An update is ready. Save your work before reloading.</p>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => setNeedRefresh(false)}>Later</Button>
        <Button onClick={() => void updateServiceWorker()}>Reload to update</Button>
      </div>
    </aside>
  )
}
