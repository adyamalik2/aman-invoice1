import { APP_NAME, BACKUP_VERSION } from '../constants/app'
import type { BackupDataCounts, BackupIntegrity, BackupPayload } from '../types'
import { createBackupIntegrity, getBackupCounts } from './backup'

export interface CloudBackupUser {
  displayName: string | null
  email: string | null
  photoURL: string | null
  uid: string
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

export interface CloudRestoreSummary {
  counts: BackupDataCounts
  updatedAt: string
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

export const buildBackupPayloadFromCloudDocument = (
  cloudBackup: CloudBackupDocument,
): BackupPayload => ({
  version: cloudBackup.backupVersion,
  exportedAt: cloudBackup.updatedAt || cloudBackup.createdAt,
  integrity: cloudBackup.integrity || createBackupIntegrity(cloudBackup.data),
  data: cloudBackup.data,
})

export const getCloudRestoreSummary = (cloudBackup: CloudBackupDocument): CloudRestoreSummary => ({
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
