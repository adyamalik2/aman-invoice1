import { APP_NAME, BACKUP_VERSION } from '../constants/app'
import type { BackupDataCounts, BackupIntegrity, BackupPayload } from '../types'
import { createBackupIntegrity, getBackupCounts, normalizeBackupData } from './backup'

export interface CloudBackupUser {
  displayName: string | null
  email: string | null
  photoURL: string | null
  uid: string
}

export interface CloudBackupSummary {
  customersCount: number
  documentsCount: number
  itemsCount: number
  paymentsCount: number
}

export interface CloudBackupDocument {
  appName: typeof APP_NAME
  appVersion: string
  backupVersion: typeof BACKUP_VERSION
  createdAt: string
  data: BackupPayload['data']
  integrity: BackupIntegrity
  localBackupExportedAt: string
  updatedAt: string
  user: CloudBackupUser
}

export interface CloudBackupHistoryDocument {
  appName: typeof APP_NAME
  appVersion: string
  backupVersion: typeof BACKUP_VERSION
  createdAt: string
  data: BackupPayload['data']
  id: string
  integrity: BackupIntegrity
  localBackupExportedAt: string
  summary: CloudBackupSummary
  updatedAt: string
  user: CloudBackupUser
}

export interface CloudRestoreSummary {
  counts: BackupDataCounts
  updatedAt: string
}

type CloudRestorableBackup = CloudBackupDocument | CloudBackupHistoryDocument

export const buildCloudBackupSummary = (data: BackupPayload['data']): CloudBackupSummary => {
  const counts = getBackupCounts(data)

  return {
    customersCount: counts.customers,
    documentsCount: counts.documents,
    itemsCount: counts.items,
    paymentsCount: counts.payments,
  }
}

export const buildCloudBackupHistoryId = (createdAt = new Date().toISOString()): string => {
  const timestamp = createdAt.replace(/\D/g, '').padEnd(17, '0')
  const baseId = `backup_${timestamp.slice(0, 8)}_${timestamp.slice(8, 14)}`
  const millisecondSuffix = timestamp.slice(14, 17)

  return millisecondSuffix === '000' ? baseId : `${baseId}_${millisecondSuffix}`
}

export const buildCloudBackupHistoryIdWithSuffix = (
  createdAt = new Date().toISOString(),
  suffix = '',
): string => {
  const baseId = buildCloudBackupHistoryId(createdAt)
  const safeSuffix = suffix.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8)

  return safeSuffix ? `${baseId}_${safeSuffix}` : baseId
}

export const createCloudBackupHistoryIdSuffix = (): string => {
  if (globalThis.crypto?.getRandomValues) {
    const values = new Uint32Array(1)
    globalThis.crypto.getRandomValues(values)
    return values[0].toString(36).padStart(7, '0').slice(-7)
  }

  return Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(7, '0')
    .slice(-7)
}

export const buildCloudBackupDocument = (
  backupPayload: BackupPayload,
  user: CloudBackupUser,
  appVersion: string,
  createdAt = new Date().toISOString(),
  updatedAt = new Date().toISOString(),
): CloudBackupDocument => ({
  appName: APP_NAME,
  appVersion,
  backupVersion: BACKUP_VERSION,
  createdAt,
  data: backupPayload.data,
  integrity: backupPayload.integrity || createBackupIntegrity(backupPayload.data),
  localBackupExportedAt: backupPayload.exportedAt,
  updatedAt,
  user,
})

export const buildCloudBackupHistoryDocument = (
  backupPayload: BackupPayload,
  user: CloudBackupUser,
  appVersion: string,
  createdAt = new Date().toISOString(),
  idSuffix = '',
): CloudBackupHistoryDocument => ({
  appName: APP_NAME,
  appVersion,
  backupVersion: BACKUP_VERSION,
  createdAt,
  data: backupPayload.data,
  id: buildCloudBackupHistoryIdWithSuffix(createdAt, idSuffix),
  integrity: backupPayload.integrity || createBackupIntegrity(backupPayload.data),
  localBackupExportedAt: backupPayload.exportedAt,
  summary: buildCloudBackupSummary(backupPayload.data),
  updatedAt: createdAt,
  user,
})

export const buildBackupPayloadFromCloudDocument = (
  cloudBackup: CloudRestorableBackup,
): BackupPayload => {
  const data = normalizeBackupData(cloudBackup.data)

  return {
    version: cloudBackup.backupVersion,
    exportedAt: cloudBackup.updatedAt || cloudBackup.createdAt,
    integrity: createBackupIntegrity(data),
    data,
  }
}

export const getCloudRestoreSummary = (cloudBackup: CloudRestorableBackup): CloudRestoreSummary => ({
  counts: getBackupCounts(normalizeBackupData(cloudBackup.data)),
  updatedAt: cloudBackup.updatedAt || cloudBackup.createdAt,
})

export const isCloudBackupDocument = (value: unknown): value is CloudBackupDocument => {
  const candidate = value as Partial<CloudBackupDocument> | null

  return Boolean(
    candidate &&
      candidate.appName === APP_NAME &&
      candidate.backupVersion === BACKUP_VERSION &&
      candidate.data &&
      candidate.data.businessProfile &&
      Array.isArray(candidate.data.customers) &&
      Array.isArray(candidate.data.items) &&
      Array.isArray(candidate.data.documents) &&
      Array.isArray(candidate.data.payments),
  )
}

export const isCloudBackupHistoryDocument = (value: unknown): value is CloudBackupHistoryDocument => {
  const candidate = value as Partial<CloudBackupHistoryDocument> | null

  if (!candidate || !isCloudBackupDocument(value)) return false

  const summary = candidate.summary

  return Boolean(
    typeof candidate.id === 'string' &&
      summary &&
      typeof summary.customersCount === 'number' &&
      typeof summary.itemsCount === 'number' &&
      typeof summary.documentsCount === 'number' &&
      typeof summary.paymentsCount === 'number',
  )
}
