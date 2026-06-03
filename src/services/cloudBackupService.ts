import { doc, getDoc, setDoc } from 'firebase/firestore'
import { firebaseDb, isFirebaseConfigured } from '../lib/firebase'
import type { BackupPayload } from '../types'
import {
  buildCloudBackupDocument,
  isCloudBackupDocument,
  type CloudBackupDocument,
  type CloudBackupUser,
} from '../utils/cloudBackup'

const getCloudBackupRef = (uid: string) => {
  if (!firebaseDb) throw new Error('Firebase belum siap.')
  return doc(firebaseDb, 'owners', uid, 'backups', 'main')
}

export const getCloudBackup = async (user: CloudBackupUser): Promise<CloudBackupDocument | null> => {
  if (!isFirebaseConfigured || !firebaseDb) {
    throw new Error('Firebase Web config belum lengkap. Isi .env.local lalu build ulang aplikasi.')
  }

  const snapshot = await getDoc(getCloudBackupRef(user.uid))
  if (!snapshot.exists()) return null

  const data = snapshot.data()
  if (!isCloudBackupDocument(data)) {
    throw new Error('Format backup cloud tidak dikenali.')
  }

  return data
}

export const saveCloudBackup = async (
  backupPayload: BackupPayload,
  user: CloudBackupUser,
  appVersion: string,
): Promise<CloudBackupDocument> => {
  if (!isFirebaseConfigured || !firebaseDb) {
    throw new Error('Firebase Web config belum lengkap. Isi .env.local lalu build ulang aplikasi.')
  }

  const backupRef = getCloudBackupRef(user.uid)
  const existingSnapshot = await getDoc(backupRef)
  const existingBackup = existingSnapshot.exists() && isCloudBackupDocument(existingSnapshot.data())
    ? existingSnapshot.data()
    : null
  const now = new Date().toISOString()
  const cloudBackup = buildCloudBackupDocument(
    backupPayload,
    user,
    appVersion,
    existingBackup?.createdAt || now,
    now,
  )

  await setDoc(backupRef, cloudBackup)
  return cloudBackup
}

export const getFriendlyCloudError = (error: unknown): string => {
  const code = (error as { code?: string }).code || ''

  if (code.includes('permission-denied')) {
    return 'Akses cloud ditolak. Pastikan rules Firestore mengizinkan data owner ini.'
  }

  if (code.includes('unauthenticated')) return 'Silakan login Google dulu.'
  if (code.includes('unavailable')) return 'Cloud belum tersedia. Periksa koneksi internet.'

  return error instanceof Error ? error.message : 'Operasi cloud gagal.'
}
