import type { ComponentProps } from 'react'

export function Button({ type = 'button', className = '', ...props }: ComponentProps<'button'>) {
  return (
    <button
      {...props}
      type={type}
      className={`min-h-12 rounded-lg bg-brand px-4 py-2.5 text-base font-semibold text-white hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
    />
  )
}
