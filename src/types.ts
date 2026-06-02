export type DocumentType = 'quote' | 'invoice' | 'receipt'

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'converted'
export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'unpaid'
  | 'partial'
  | 'paid'
  | 'overdue'
  | 'cancelled'
export type ReceiptStatus = 'issued' | 'sent' | 'cancelled'
export type DocumentStatus = QuoteStatus | InvoiceStatus | ReceiptStatus

export type PaymentMethod = 'cash' | 'transfer' | 'qris' | 'other'
export type ItemType = 'product' | 'service'
export type DocumentTemplate = 'simple-green' | 'professional-white' | 'modern-business'
export type ReminderChannel = 'copy' | 'whatsapp' | 'notification' | 'manual'
export type QuoteProcurementType = 'goods' | 'services' | 'mixed'
export type QuoteApprovalStatus = 'pending' | 'approved' | 'rejected'
export type QuoteFollowUpStatus = 'open' | 'scheduled' | 'done' | 'lost'

export interface QuoteApproval {
  approvedAt: string
  approverName: string
  approverRole: string
  note: string
  status: QuoteApprovalStatus
}

export interface QuoteFollowUp {
  dueDate: string
  lastContactAt: string
  nextAction: string
  note: string
  ownerName: string
  status: QuoteFollowUpStatus
}

export interface BusinessProfile {
  id: string
  name: string
  ownerName: string
  phone: string
  email: string
  address: string
  logoUrl: string
  bankAccounts: string[]
  paymentNotes: string
  currency: 'IDR'
  documentTemplate: DocumentTemplate
  reminderLeadDays: number
  reminderMessageTemplate: string
  cloudProviderName: string
  cloudBackupFolder: string
  cloudSyncEnabled: boolean
  createdAt: string
  updatedAt: string
}

export interface Customer {
  id: string
  name: string
  companyName: string
  phone: string
  email: string
  address: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface CatalogItem {
  id: string
  name: string
  type: ItemType
  unit: string
  defaultPrice: number
  description: string
  createdAt: string
  updatedAt: string
}

export interface DocumentLineItem {
  id: string
  itemId?: string
  name: string
  description: string
  qty: number
  unit: string
  price: number
  discount: number
  total: number
}

export interface BusinessDocument {
  id: string
  type: DocumentType
  number: string
  customerId: string
  manualPayerName?: string
  date: string
  dueDate: string
  validUntil: string
  status: DocumentStatus
  items: DocumentLineItem[]
  subtotal: number
  discountTotal: number
  taxRate: number
  taxTotal: number
  grandTotal: number
  paidAmount: number
  remainingAmount: number
  notes: string
  paymentMethod?: PaymentMethod
  sourceQuoteId: string | null
  paymentId: string | null
  quoteApproval?: QuoteApproval
  quoteFollowUp?: QuoteFollowUp
  quoteProcurementType?: QuoteProcurementType
  archivedAt?: string
  createdAt: string
  updatedAt: string
}

export interface Payment {
  id: string
  documentId: string
  date: string
  amount: number
  method: PaymentMethod
  notes: string
  createdAt: string
  updatedAt?: string
}

export interface ReminderLog {
  id: string
  documentId: string
  customerId: string
  channel: ReminderChannel
  message: string
  createdAt: string
}

export interface BackupDataCounts {
  customers: number
  items: number
  documents: number
  payments: number
  reminderLogs: number
}

export interface BackupIntegrity {
  checksum: string
  counts: BackupDataCounts
}

export interface BackupPayload {
  version: 'aman-invoice-v1'
  exportedAt: string
  integrity?: BackupIntegrity
  data: {
    businessProfile: BusinessProfile
    customers: Customer[]
    items: CatalogItem[]
    documents: BusinessDocument[]
    payments: Payment[]
    reminderLogs: ReminderLog[]
  }
}
