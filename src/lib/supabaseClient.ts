import { createClient } from '@supabase/supabase-js'
import type { CustomerType, QuoteItem } from './quotePricing'
import type { makhanaSellingOptions, monthlySalesOptions, noOrderReasons, packetSizeOptions, shopCategories, visitOutcomes, visitTypes } from './visitFields'

type ProfileRow = {
  id: string
  full_name: string
  role: string
  is_active: boolean
}

export type ProductRow = {
  id: string
  sku: string
  name: string
  unit: 'pack' | 'kg'
  pack_size_g: number | null
  mrp: number
  retailer_rate: number
  distributor_rate: number
  min_rate: number
  description: string | null
  is_active: boolean
  sort_order: number
  created_at: string
  updated_at: string
}

export type SalesQuoteRow = {
  id: string
  quote_number: number
  created_by: string
  salesperson: string
  created_at: string
  valid_until: string
  customer_name: string
  contact_person: string | null
  mobile: string
  customer_type: CustomerType
  area: string | null
  gstin: string | null
  payment_terms: string
  remarks: string | null
  items: QuoteItem[]
  subtotal: number
  discount: number
  delivery: number
  gst: number
  total: number
  search_name: string
}

export type SalesOrderRow = { quote_id: string; order_number: number; created_at: string; created_by: string }
export type BillingSummary = Pick<SalesOrderRow, 'quote_id' | 'order_number' | 'created_at'> & {
  customer_name: string; salesperson: string; converted_by_admin: boolean; total: number
}

type StockRow = {
  product_id: string
  quantity: number
  low_stock_level: number
  updated_at: string
  updated_by: string | null
}

type ShopRow = {
  id: string
  name: string
  owner_name: string | null
  phone: string | null
  area: string
  shop_type: 'kirana' | 'dry_fruit_shop' | 'supermarket' | 'wholesaler'
  lat: number | null
  lng: number | null
  created_by: string
  assigned_to: string | null
  created_at: string
  updated_at: string
}

type VisitRow = {
  id: string
  client_id: string
  user_id: string
  shop_id: string
  visited_at: string
  visit_date: string
  visit_type: 'new' | 'repeat'
  outcome: 'order_taken' | 'interested' | 'not_interested' | 'callback'
  lead_temperature: 'hot' | 'warm' | 'cold' | null
  decision_maker_met: 'owner' | 'staff' | 'none' | null
  payment_terms: 'cash' | 'credit' | null
  credit_days: number | null
  competitor_brand: string | null
  competitor_price: number | null
  loss_reason: 'price_too_high' | 'has_other_brand' | 'no_demand' | 'owner_not_available' | 'other' | null
  notes: string | null
  next_followup_date: string | null
  gps_lat: number | null
  gps_lng: number | null
  gps_accuracy_m: number | null
  created_at: string
}

type VisitItemRow = {
  id: string
  visit_id: string
  kind: 'order' | 'sample'
  product_id: string
  quantity: number
  rate: number | null
  below_min_rate: boolean
  created_at: string
}

type VisitPhotoRow = {
  id: string
  visit_id: string
  user_id: string
  kind: 'shop_front' | 'shelf' | 'competitor' | 'other'
  storage_path: string
  size_bytes: number | null
  created_at: string
}

export type SalesVisitLogRow = {
  id: string
  user_id: string
  visited_at: string
  visit_date: string
  shop_name: string
  shop_address: string
  requirement: string | null
  quote_shared: string | null
  follow_up_date: string | null
  remarks: string | null
  photo_path: string | null
  outlet_id: string | null
  first_outlet_visit: boolean | null
  visit_type: (typeof visitTypes)[number] | null
  owner_contact: string | null
  mobile: string | null
  shop_category: (typeof shopCategories)[number] | null
  market_locality: string | null
  town_city: string | null
  district: string | null
  gps_lat: number | null
  gps_lng: number | null
  gps_accuracy_m: number | null
  no_location_reason: string | null
  selling_makhana: (typeof makhanaSellingOptions)[number] | null
  monthly_makhana_sales: (typeof monthlySalesOptions)[number] | null
  interested_packet_sizes: (typeof packetSizeOptions)[number][] | null
  loose_order_kg: number | null
  visit_outcome: (typeof visitOutcomes)[number] | null
  no_order_reason: (typeof noOrderReasons)[number] | null
}

export type SalesVisitOutlet = Pick<SalesVisitLogRow,
  'user_id' | 'shop_name' | 'owner_contact' | 'mobile' | 'shop_category' | 'market_locality' | 'town_city' | 'district'
> & { outlet_id: string }

export type SalesVisitSummary = {
  id: string
  user_id: string
  visited_at: string
  visit_date: string
  source: 'legacy' | 'log'
  shop_name: string | null
  shop_address: string | null
  outcome: string | null
  follow_up_date: string | null
  below_min_rate: boolean
}

export type AdminVisitSummary = SalesVisitSummary & {
  salesperson_name: string | null
  salesperson_active: boolean
}

export type LegacyVisitDetail = {
  visit: VisitRow
  shop: Pick<ShopRow, 'name' | 'area'> | null
  items: (Pick<VisitItemRow, 'kind' | 'quantity' | 'rate' | 'below_min_rate'> & {
    products: Pick<ProductRow, 'name' | 'unit'> | null
  })[]
  photos: Pick<VisitPhotoRow, 'id' | 'kind' | 'storage_path'>[]
}

export type AdminVisitDetail =
  | { source: 'log'; salesperson: string | null; visit: SalesVisitLogRow }
  | ({ source: 'legacy'; salesperson: string | null } & LegacyVisitDetail)

export type VisitNoteKind = 'ticket' | 'follow_up'

export type VisitAdminNote = {
  id: string
  visit_source: SalesVisitSummary['source']
  visit_id: string
  visit_user_id: string
  kind: VisitNoteKind
  message: string
  author_name: string
  created_at: string
}

export type VisitNoteFlags = Pick<VisitAdminNote, 'visit_user_id' | 'visit_source' | 'visit_id'> & {
  has_ticket: boolean
  has_follow_up: boolean
}

type Database = {
  public: {
    Tables: {
      visit_admin_notes: { Row: VisitAdminNote; Insert: never; Update: never; Relationships: [] }
      sales_quotes: { Row: SalesQuoteRow; Insert: never; Update: never; Relationships: [] }
      sales_orders: { Row: SalesOrderRow; Insert: never; Update: never; Relationships: [] }
      quote_product_gst: {
        Row: { product_id: string; gst_rate: number }
        Insert: { product_id: string; gst_rate: number }
        Update: { gst_rate: number }
        Relationships: []
      }
      profiles: {
        Row: ProfileRow
        Insert: never
        Update: never
        Relationships: []
      }
      products: {
        Row: ProductRow
        Insert: Omit<ProductRow, 'id' | 'created_at' | 'updated_at'>
        Update: Partial<Omit<ProductRow, 'id' | 'created_at' | 'updated_at'>>
        Relationships: []
      }
      stock: {
        Row: StockRow
        Insert: Omit<StockRow, 'updated_at'>
        Update: Partial<Omit<StockRow, 'updated_at'>>
        Relationships: []
      }
      shops: {
        Row: ShopRow
        Insert: {
          name: string
          owner_name?: string | null
          phone?: string | null
          area: string
          shop_type: 'kirana' | 'dry_fruit_shop' | 'supermarket' | 'wholesaler'
          lat?: number | null
          lng?: number | null
        }
        Update: {
          name?: string
          owner_name?: string | null
          phone?: string | null
          area?: string
          shop_type?: 'kirana' | 'dry_fruit_shop' | 'supermarket' | 'wholesaler'
        }
        Relationships: []
      }
      visits: {
        Row: VisitRow
        Insert: never
        Update: never
        Relationships: []
      }
      visit_items: {
        Row: VisitItemRow
        Insert: never
        Update: never
        Relationships: []
      }
      visit_photos: {
        Row: VisitPhotoRow
        Insert: never
        Update: never
        Relationships: []
      }
      sales_visit_logs: {
        Row: SalesVisitLogRow
        Insert: Pick<SalesVisitLogRow, 'id' | 'shop_name' | 'shop_address'> &
          Partial<Omit<SalesVisitLogRow, 'id' | 'shop_name' | 'shop_address' | 'user_id' | 'visited_at' | 'visit_date'>>
        Update: Partial<Omit<SalesVisitLogRow, 'id' | 'user_id' | 'visited_at' | 'visit_date'>>
        Relationships: []
      }
      attendance: {
        Row: {
          id: string
          user_id: string
          work_date: string
          start_time: string
          start_lat: number | null
          start_lng: number | null
          start_accuracy_m: number | null
          end_time: string | null
          end_lat: number | null
          end_lng: number | null
          end_accuracy_m: number | null
          created_at: string
        }
        Insert: {
          start_lat: number | null
          start_lng: number | null
          start_accuracy_m: number | null
        }
        Update: {
          end_lat: number | null
          end_lng: number | null
          end_accuracy_m: number | null
        }
        Relationships: []
      }
    }
    Views: {
      visit_admin_note_flags: { Row: VisitNoteFlags; Relationships: [] }
      sales_visit_history: { Row: SalesVisitSummary; Relationships: [] }
      sales_visit_outlets: { Row: SalesVisitOutlet; Relationships: [] }
    }
    Functions: {
      admin_save_catalogue_stock: {
        Args: { p_product_id: string; p_quantity: number; p_low_stock_level: number }
        Returns: undefined
      }
      admin_save_catalogue_product: {
        Args: {
          p_product_id: string | null
          p_product: Omit<ProductRow, 'id' | 'created_at' | 'updated_at'>
          p_quantity: number | null
          p_low_stock_level: number | null
        }
        Returns: string
      }
      admin_delete_catalogue_product: {
        Args: { p_product_id: string }
        Returns: 'deleted' | 'archived'
      }
      admin_visit_detail: {
        Args: { p_source: SalesVisitSummary['source']; p_visit_id: string; p_visit_user_id: string }
        Returns: AdminVisitDetail | null
      }
      add_visit_admin_note: {
        Args: { p_id: string; p_source: SalesVisitSummary['source']; p_visit_id: string; p_visit_user_id: string; p_kind: VisitNoteKind; p_message: string }
        Returns: string
      }
      admin_visit_history: {
        Args: { p_search: string; p_salesperson_id: string | null; p_offset: number; p_limit: number; p_visit_date?: string }
        Returns: AdminVisitSummary[]
      }
      convert_sales_quote_to_order: {
        Args: { p_quote_id: string }
        Returns: Pick<SalesOrderRow, 'quote_id' | 'order_number' | 'created_at'>
      }
      billing_history: {
        Args: { p_search: string; p_salesperson_id: string | null; p_bill_date: string | null; p_offset: number; p_limit: number }
        Returns: BillingSummary[]
      }
      billing_salespeople: {
        Args: Record<string, never>
        Returns: { id: string; full_name: string }[]
      }
      admin_visit_salespeople: {
        Args: Record<string, never>
        Returns: { id: string; full_name: string }[]
      }
      generate_sales_quote: {
        Args: {
          p_id: string
          p_customer: { name: string; contact: string; mobile: string; type: CustomerType; area: string; gstin: string }
          p_terms: { payment: string; valid_days: number; delivery: number; remarks: string }
          p_items: { product_id: string; quantity: number; discount_pct: number; expected_rate: number; expected_gst: number }[]
        }
        Returns: string
      }
      reset_own_attendance: {
        Args: { p_attendance_id: string }
        Returns: string | null
      }
      submit_visit: {
        Args: {
          p_visit: Record<string, unknown>
          p_items?: Record<string, unknown>[]
          p_photos?: Record<string, unknown>[]
        }
        Returns: string
      }
    }
  }
}

function readProjectUrl(value?: string) {
  if (!value?.trim()) return null
  try {
    const url = new URL(value.trim())
    return ['http:', 'https:'].includes(url.protocol) ? url : null
  } catch {
    return null
  }
}

const projectUrl = readProjectUrl(import.meta.env.VITE_SUPABASE_URL)
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const supabase =
  publishableKey && projectUrl
    ? createClient<Database>(projectUrl.href, publishableKey, {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
      })
    : null

export type AppSupabaseClient = NonNullable<typeof supabase>
