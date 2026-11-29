import type { ComponentProps } from 'react'

const buttonStyles = {
  primary: 'bg-brand text-white hover:bg-brand-hover disabled:opacity-50',
  secondary: 'border border-brand/25 bg-brand/5 text-brand hover:border-brand/50 hover:bg-brand/10 disabled:border-border disabled:bg-canvas disabled:text-muted',
}

export function Button({
  type = 'button', className = '', variant = 'primary', ...props
}: ComponentProps<'button'> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button
      {...props}
      type={type}
      className={`min-h-12 rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:translate-y-0 ${buttonStyles[variant]} ${className}`}
    />
  )
}
