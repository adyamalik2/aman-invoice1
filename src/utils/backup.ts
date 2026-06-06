import { BACKUP_VERSION, normalizeBusinessProfile } from '../constants/app'
import type {
  BackupDataCounts,
  BackupIntegrity,
  BackupPayload,
  BusinessDocument,
  BusinessProfile,
  CatalogItem,
  Customer,
  Payment,
  ReminderLog,
} from '../types'

type BackupData = BackupPayload['data']
type BackupDataInput = Partial<Omit<BackupData, 'businessProfile'>> & {
  businessProfile?: Partial<BusinessProfile>
}

const stableStringify = (value: unknown): string => {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value)
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`
  }

  const record = value as Record<string, unknown>

  return `{${Object.keys(record)
    .sort()
    .filter((key) => record[key] !== undefined)
    .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
    .join(',')}}`
}

const countRows = (rows: unknown): number => (Array.isArray(rows) ? rows.length : 0)

export const normalizeBackupData = (data: BackupDataInput): BackupData => ({
  businessProfile: normalizeBusinessProfile(data.businessProfile || {}),
  customers: Array.isArray(data.customers) ? data.customers : [],
  documents: Array.isArray(data.documents) ? data.documents : [],
  items: Array.isArray(data.items) ? data.items : [],
  payments: Array.isArray(data.payments) ? data.payments : [],
  reminderLogs: Array.isArray(data.reminderLogs) ? data.reminderLogs : [],
})

export const getBackupCounts = (data: BackupDataInput): BackupDataCounts => ({
  customers: countRows(data.customers),
  documents: countRows(data.documents),
  items: countRows(data.items),
  payments: countRows(data.payments),
  reminderLogs: countRows(data.reminderLogs),
})

export const getBackupChecksum = (data: BackupDataInput): string => {
  const content = stableStringify(normalizeBackupData(data))
  let hash = 0x811c9dc5

  for (let index = 0; index < content.length; index += 1) {
    hash = Math.imul(hash ^ content.charCodeAt(index), 0x01000193) >>> 0
  }

  return hash.toString(16).padStart(8, '0')
}

export const createBackupIntegrity = (data: BackupDataInput): BackupIntegrity => ({
  checksum: getBackupChecksum(data),
  counts: getBackupCounts(data),
})

export const createBackupPayload = (
  businessProfile: BusinessProfile,
  customers: Customer[],
  items: CatalogItem[],
  documents: BusinessDocument[],
  payments: Payment[],
  reminderLogs: ReminderLog[] = [],
): BackupPayload => {
  const data = {
    businessProfile,
    customers,
    items,
    documents,
    payments,
    reminderLogs,
  }

  return {
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    integrity: createBackupIntegrity(data),
    data,
  }
}

export const parseBackupPayload = (content: string): BackupPayload => {
  let payload: Partial<BackupPayload>

  try {
    payload = JSON.parse(content) as Partial<BackupPayload>
  } catch {
    throw new Error('File backup bukan JSON valid.')
  }

  if (payload.version !== BACKUP_VERSION) {
    throw new Error('Versi backup tidak dikenali.')
  }

  if (!payload.data || !payload.data.businessProfile) {
    throw new Error('File backup tidak memiliki data profil usaha.')
  }

  const requiredArrays = ['customers', 'items', 'documents', 'payments'] as const

  for (const key of requiredArrays) {
    if (!Array.isArray(payload.data[key])) {
      throw new Error(`File backup tidak valid: ${key} harus berupa daftar.`)
    }
  }

  const data = payload.data

  const normalizedData = normalizeBackupData(data)
  const integrity = createBackupIntegrity(normalizedData)

  if (payload.integrity?.checksum && payload.integrity.checksum !== integrity.checksum) {
    throw new Error('File backup tidak lolos pemeriksaan checksum.')
  }

  return {
    ...payload,
    exportedAt: payload.exportedAt || new Date(0).toISOString(),
    integrity,
    data: normalizedData,
  } as BackupPayload
}
