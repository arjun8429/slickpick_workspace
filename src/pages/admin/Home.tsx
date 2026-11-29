import { ProductStockDashboard } from '../../components/ProductStockDashboard'
import { AdminDashboardPage } from './AdminDashboardPage'

export default function AdminHome({ initialTab }: { initialTab?: 'rate' | 'stock' }) {
  if (!initialTab) return <AdminDashboardPage />
  return <ProductStockDashboard admin initialTab={initialTab} />
}
