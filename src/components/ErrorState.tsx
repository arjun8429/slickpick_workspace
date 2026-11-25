import type { ReactNode } from 'react'
import { Button } from './Button'
import { Layout } from './Layout'

export function ErrorState({
  title,
  message,
  retry,
  children,
}: {
  title: string
  message: string
  retry?: () => void
  children?: ReactNode
}) {
  return (
    <Layout>
      <div role="alert">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-muted">{message}</p>
      </div>
      {(retry || children) && (
        <div className="mt-5 flex flex-wrap gap-3">
          {retry && <Button onClick={retry}>Try again</Button>}
          {children}
        </div>
      )}
    </Layout>
  )
}
