import type {
  BusinessProfile,
  DocumentStatus,
  DocumentTemplate,
  DocumentType,
  PaymentMethod,
  QuoteApprovalStatus,
  QuoteFollowUpStatus,
  QuoteProcurementType,
} from '../types'

export const APP_NAME = 'AMAN Invoice'
export const APP_TAGLINE = 'Penawaran, Tagihan, dan Kwitansi Jadi Lebih Mudah'
export const ANDROID_PACKAGE_ID = 'id.web.amandigital.amaninvoice'
export const BUSINESS_PROFILE_ID = 'business_profile'
export const BACKUP_VERSION = 'aman-invoice-v1'
export const DEFAULT_REMINDER_LEAD_DAYS = 7
export const DEFAULT_REMINDER_MESSAGE_TEMPLATE =
  'Halo {customer}, kami ingin mengingatkan invoice {number} {dueText}. Sisa tagihan: {remaining}. Mohon abaikan pesan ini jika pembayaran sudah dilakukan. Terima kasih.'
export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [
  'simple-green',
  'professional-white',
  'modern-business',
]
export const DEFAULT_DOCUMENT_TEMPLATE: DocumentTemplate = 'simple-green'

export const isDocumentTemplate = (value: unknown): value is DocumentTemplate =>
  typeof value === 'string' && DOCUMENT_TEMPLATES.includes(value as DocumentTemplate)

export const createEmptyBusinessProfile = (): BusinessProfile => {
  const now = new Date().toISOString()

  return {
    id: BUSINESS_PROFILE_ID,
    name: '',
    ownerName: '',
    phone: '',
    email: '',
    address: '',
    logoUrl: '',
    bankAccounts: [],
    paymentNotes: '',
    currency: 'IDR',
    documentTemplate: DEFAULT_DOCUMENT_TEMPLATE,
    reminderLeadDays: DEFAULT_REMINDER_LEAD_DAYS,
    reminderMessageTemplate: DEFAULT_REMINDER_MESSAGE_TEMPLATE,
    cloudProviderName: '',
    cloudBackupFolder: '',
    cloudSyncEnabled: false,
    createdAt: now,
    updatedAt: now,
  }
}

export const normalizeBusinessProfile = (profile: Partial<BusinessProfile>): BusinessProfile => {
  const emptyProfile = createEmptyBusinessProfile()

  return {
    ...emptyProfile,
    ...profile,
    id: profile.id || BUSINESS_PROFILE_ID,
    bankAccounts: Array.isArray(profile.bankAccounts) ? profile.bankAccounts : [],
    currency: 'IDR',
    documentTemplate: isDocumentTemplate(profile.documentTemplate)
      ? profile.documentTemplate
      : DEFAULT_DOCUMENT_TEMPLATE,
    reminderLeadDays: Math.min(
      30,
      Math.max(1, Number(profile.reminderLeadDays || DEFAULT_REMINDER_LEAD_DAYS)),
    ),
    reminderMessageTemplate:
      profile.reminderMessageTemplate || DEFAULT_REMINDER_MESSAGE_TEMPLATE,
    cloudProviderName: profile.cloudProviderName || '',
    cloudBackupFolder: profile.cloudBackupFolder || '',
    cloudSyncEnabled: Boolean(profile.cloudSyncEnabled),
    createdAt: profile.createdAt || emptyProfile.createdAt,
    updatedAt: profile.updatedAt || emptyProfile.updatedAt,
  }
}

export const DOCUMENT_TEMPLATE_LABEL: Record<DocumentTemplate, string> = {
  'simple-green': 'Simple Green',
  'professional-white': 'Professional White',
  'modern-business': 'Modern Business',
}

export const DOCUMENT_LABEL: Record<DocumentType, string> = {
  quote: 'Penawaran',
  invoice: 'Invoice',
  receipt: 'Kwitansi',
}

export const DOCUMENT_PREFIX: Record<DocumentType, string> = {
  quote: 'QUO',
  invoice: 'INV',
  receipt: 'RCP',
}

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  accepted: 'Diterima',
  cancelled: 'Dibatalkan',
  converted: 'Jadi Invoice',
  draft: 'Draft',
  issued: 'Dibuat',
  overdue: 'Jatuh Tempo',
  paid: 'Lunas',
  partial: 'Sebagian',
  rejected: 'Ditolak',
  sent: 'Terkirim',
  unpaid: 'Belum Lunas',
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash: 'Cash',
  transfer: 'Transfer',
  qris: 'QRIS',
  other: 'Lainnya',
}

export const QUOTE_PROCUREMENT_LABEL: Record<QuoteProcurementType, string> = {
  goods: 'Pengadaan Barang',
  services: 'Pengadaan Jasa',
  mixed: 'Barang & Jasa',
}

export const QUOTE_APPROVAL_STATUS_LABEL: Record<QuoteApprovalStatus, string> = {
  pending: 'Menunggu TTD',
  approved: 'Sudah TTD',
  rejected: 'Ditolak',
}

export const QUOTE_FOLLOW_UP_STATUS_LABEL: Record<QuoteFollowUpStatus, string> = {
  open: 'Open',
  scheduled: 'Terjadwal',
  done: 'Selesai',
  lost: 'Tidak Lanjut',
}
