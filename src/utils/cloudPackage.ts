import type { BackupPayload, BusinessProfile } from '../types'

export const CLOUD_PACKAGE_VERSION = 'aman-cloud-package-v1'

export interface CloudPackagePayload {
  backup: BackupPayload
  exportedAt: string
  provider: {
    folder: string
    name: string
    syncEnabled: boolean
  }
  version: typeof CLOUD_PACKAGE_VERSION
}

export const buildCloudPackagePayload = (
  backup: BackupPayload,
  businessProfile: BusinessProfile,
): CloudPackagePayload => ({
  backup,
  exportedAt: new Date().toISOString(),
  provider: {
    folder: businessProfile.cloudBackupFolder.trim(),
    name: businessProfile.cloudProviderName.trim() || 'Manual cloud',
    syncEnabled: businessProfile.cloudSyncEnabled,
  },
  version: CLOUD_PACKAGE_VERSION,
})

export const buildCloudPackageJson = (
  backup: BackupPayload,
  businessProfile: BusinessProfile,
): string => JSON.stringify(buildCloudPackagePayload(backup, businessProfile), null, 2)

export const getCloudPackageFilename = (dateISO: string): string =>
  `aman-invoice-cloud-package-${dateISO}.json`
