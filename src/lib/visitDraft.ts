import { z } from 'zod'
import { makhanaSellingOptions, monthlySalesOptions, noOrderReasons, packetSizeOptions, shopCategories, visitOutcomes, visitTypes } from './visitFields'

export const visitFieldLimits = {
  shopName: 120,
  ownerContact: 120,
  locality: 180,
  townCity: 120,
  district: 120,
  remarks: 2000,
}

const blank = z.literal('')
const draftSchema = z.object({
  id: z.uuid(),
  outletId: z.uuid().nullable(),
  visitType: z.enum(visitTypes),
  shopName: z.string().max(visitFieldLimits.shopName),
  ownerContact: z.string().max(visitFieldLimits.ownerContact),
  mobile: z.string().max(10),
  shopCategory: z.union([blank, z.enum(shopCategories)]),
  locality: z.string().max(visitFieldLimits.locality),
  townCity: z.string().max(visitFieldLimits.townCity),
  district: z.string().max(visitFieldLimits.district),
  sellingMakhana: z.union([blank, z.enum(makhanaSellingOptions)]),
  monthlySales: z.union([blank, z.enum(monthlySalesOptions)]),
  packetSizes: z.array(z.enum(packetSizeOptions)),
  looseOrderKg: z.string().max(16).default(''),
  outcome: z.union([blank, z.enum(visitOutcomes)]),
  noOrderReason: z.union([blank, z.enum(noOrderReasons)]),
  remarks: z.string().max(visitFieldLimits.remarks),
  followUpDate: z.union([blank, z.iso.date()]),
})

export type VisitDraft = z.infer<typeof draftSchema>

export function emptyVisitDraft(id: string = crypto.randomUUID()): VisitDraft {
  return {
    id, outletId: null, visitType: 'New outlet', shopName: '', ownerContact: '', mobile: '',
    shopCategory: '', locality: '', townCity: '', district: '', sellingMakhana: '', monthlySales: '',
    packetSizes: [], looseOrderKg: '', outcome: '', noOrderReason: '', followUpDate: '', remarks: '',
  }
}

function draftKey(userId: string) {
  return `drishti.visit-draft.v3.${userId}`
}

export function loadVisitDraft(userId: string): VisitDraft {
  try {
    const saved = localStorage.getItem(draftKey(userId))
    if (saved) {
      const draft = draftSchema.safeParse(JSON.parse(saved))
      if (draft.success) return draft.data
    }
  } catch {
    // The form can also be used with browser storage disabled.
  }
  return emptyVisitDraft()
}

export function storeVisitDraft(userId: string, draft: VisitDraft | null) {
  try {
    if (draft) localStorage.setItem(draftKey(userId), JSON.stringify(draft))
    else localStorage.removeItem(draftKey(userId))
  } catch {
    // The open form retains its values in memory.
  }
}
