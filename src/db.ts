import Dexie, { type Table } from 'dexie'
import { createEmptyBusinessProfile, normalizeBusinessProfile } from './constants/app'
import type {
  BusinessDocument,
  BusinessProfile,
  CatalogItem,
  Customer,
  Payment,
  ReminderLog,
} from './types'

class AmanInvoiceDatabase extends Dexie {
  businessProfile!: Table<BusinessProfile, string>
  customers!: Table<Customer, string>
  items!: Table<CatalogItem, string>
  documents!: Table<BusinessDocument, string>
  payments!: Table<Payment, string>
  reminderLogs!: Table<ReminderLog, string>

  constructor() {
    super('aman-invoice-v1')

    this.version(1).stores({
      businessProfile: 'id',
      customers: 'id, name, phone, createdAt, updatedAt',
      items: 'id, name, type, createdAt, updatedAt',
      documents: 'id, type, number, customerId, status, date, dueDate, paymentId, createdAt, updatedAt',
      payments: 'id, documentId, date, createdAt',
    })

    this.version(2).stores({
      businessProfile: 'id',
      customers: 'id, name, phone, createdAt, updatedAt',
      items: 'id, name, type, createdAt, updatedAt',
      documents:
        'id, type, number, customerId, status, date, dueDate, paymentId, archivedAt, createdAt, updatedAt',
      payments: 'id, documentId, date, createdAt, updatedAt',
    })

    this.version(3).stores({
      businessProfile: 'id',
      customers: 'id, name, phone, createdAt, updatedAt',
      items: 'id, name, type, createdAt, updatedAt',
      documents:
        'id, type, number, customerId, status, date, dueDate, paymentId, archivedAt, createdAt, updatedAt',
      payments: 'id, documentId, date, createdAt, updatedAt',
      reminderLogs: 'id, documentId, customerId, channel, createdAt',
    })
  }
}

export const db = new AmanInvoiceDatabase()

export const ensureBusinessProfile = async (): Promise<BusinessProfile> => {
  const existing = await db.businessProfile.get('business_profile')

  if (existing) {
    const normalized = normalizeBusinessProfile(existing)
    if (JSON.stringify(existing) !== JSON.stringify(normalized)) {
      await db.businessProfile.put(normalized)
    }
    return normalized
  }

  const emptyProfile = createEmptyBusinessProfile()
  await db.businessProfile.put(emptyProfile)
  return emptyProfile
}

export const createId = (prefix: string): string =>
  `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
