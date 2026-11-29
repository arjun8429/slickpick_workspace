import { createElement, type ComponentProps } from 'react'

export function FormSelect({ className = '', children, ...props }: ComponentProps<'select'>) {
  return (
    <select {...props} className={`form-choice ${className}`}>
      <button type="button">{createElement('selectedcontent')}</button>
      {children}
    </select>
  )
}
