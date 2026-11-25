import { Layout } from './Layout'

export function LoadingState({ message }: { message: string }) {
  return (
    <Layout>
      <p className="flex items-center gap-3 font-medium" role="status">
        <span
          aria-hidden="true"
          className="size-5 rounded-full border-2 border-border border-t-brand motion-safe:animate-spin"
        />
        {message}
      </p>
    </Layout>
  )
}
