import { APP_NAME, BACKUP_VERSION } from '../constants/app'
import type { BackupDataCounts, BackupIntegrity, BackupPayload } from '../types'
import { createBackupIntegrity, getBackupCounts } from './backup'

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
  const timestamp = createdAt.replace(/\D/g, '').slice(0, 14).padEnd(14, '0')
  return `backup_${timestamp.slice(0, 8)}_${timestamp.slice(8, 14)}`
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
): CloudBackupHistoryDocument => ({
  appName: APP_NAME,
  appVersion,
  backupVersion: BACKUP_VERSION,
  createdAt,
  data: backupPayload.data,
  id: buildCloudBackupHistoryId(createdAt),
  integrity: backupPayload.integrity || createBackupIntegrity(backupPayload.data),
  localBackupExportedAt: backupPayload.exportedAt,
  summary: buildCloudBackupSummary(backupPayload.data),
  updatedAt: createdAt,
  user,
})

export const buildBackupPayloadFromCloudDocument = (
  cloudBackup: CloudRestorableBackup,
): BackupPayload => ({
  version: cloudBackup.backupVersion,
  exportedAt: cloudBackup.updatedAt || cloudBackup.createdAt,
  integrity: cloudBackup.integrity || createBackupIntegrity(cloudBackup.data),
  data: cloudBackup.data,
})

export const getCloudRestoreSummary = (cloudBackup: CloudRestorableBackup): CloudRestoreSummary => ({
  counts: getBackupCounts(cloudBackup.data),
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
