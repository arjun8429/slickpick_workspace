import { ProductStockDashboard } from '../../components/ProductStockDashboard'
import { SalesHomePage } from './SalesHomePage'

export default function SalesHome({ initialTab }: { initialTab?: 'rate' | 'stock' }) {
  if (!initialTab) {
    return <SalesHomePage />
  }
  return <ProductStockDashboard key={initialTab} admin={false} initialTab={initialTab} />
}
