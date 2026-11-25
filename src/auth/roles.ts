export const roles = {
  admin: { label: 'Admin', home: '/admin' },
  sales_executive: { label: 'Sales Executive', home: '/sales' },
} as const

export type Role = keyof typeof roles

export function isRole(value: string): value is Role {
  return value === 'admin' || value === 'sales_executive'
}
