export const visitTypes = ['New outlet', 'Follow-up', 'Existing customer'] as const
export const shopCategories = [
  'Kirana store', 'General store', 'Supermarket', 'Dry fruit shop', 'Wholesaler', 'Distributor', 'Other',
] as const
export const makhanaSellingOptions = ['Branded', 'Loose', 'Both', 'Not selling'] as const
export const monthlySalesOptions = ['Below 5 kg', '5–10 kg', '10–25 kg', '25–50 kg', 'Above 50 kg', 'Not known'] as const
export const looseMakhanaOption = 'Loose raw makhana'
export const packetSizeOptions = ['100 g', '200 g', '250 g', looseMakhanaOption, 'Not decided'] as const
export const visitOutcomes = [
  'Order received', 'Interested', 'Sample requested', 'Sample provided', 'Not interested', 'Owner unavailable', 'Shop closed',
] as const
export const noOrderReasons = [
  'Price too high', 'Low retailer margin', 'Existing supplier', 'Low demand', 'Credit required',
  'Quality concern', 'New brand', 'Existing stock available', 'Needs time', 'Other',
] as const

export type VisitOutcome = (typeof visitOutcomes)[number]

const activeLeads: readonly VisitOutcome[] = ['Interested', 'Sample requested', 'Sample provided']

export function visitOutcomeRules(outcome: VisitOutcome | '') {
  const activeLead = outcome !== '' && activeLeads.includes(outcome)
  return {
    packetSizes: outcome === 'Order received' || activeLead,
    noOrderReason: activeLead || outcome === 'Not interested',
    followUpDate: activeLead || outcome === 'Owner unavailable' || outcome === 'Shop closed',
  }
}
