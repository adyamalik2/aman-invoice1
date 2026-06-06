import { collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc } from 'firebase/firestore'
import { firebaseDb, isFirebaseConfigured } from '../lib/firebase'
import type { BackupPayload } from '../types'
import {
  buildCloudBackupDocument,
  buildCloudBackupHistoryDocument,
  createCloudBackupHistoryIdSuffix,
  isCloudBackupDocument,
  isCloudBackupHistoryDocument,
  type CloudBackupDocument,
  type CloudBackupHistoryDocument,
  type CloudBackupUser,
} from '../utils/cloudBackup'

const getCloudBackupRef = (uid: string) => {
  if (!firebaseDb) throw new Error('Firebase belum siap.')
  return doc(firebaseDb, 'owners', uid, 'backups', 'main')
}

const getCloudBackupHistoryCollection = (uid: string) => {
  if (!firebaseDb) throw new Error('Firebase belum siap.')
  return collection(firebaseDb, 'owners', uid, 'backupHistory')
}

const getCloudBackupHistoryRef = (uid: string, backupId: string) => {
  if (!firebaseDb) throw new Error('Firebase belum siap.')
  return doc(firebaseDb, 'owners', uid, 'backupHistory', backupId)
}

export interface CloudBackupSaveResult {
  historyBackup: CloudBackupHistoryDocument
  mainBackup: CloudBackupDocument
}

const assertFirebaseReady = () => {
  if (!isFirebaseConfigured || !firebaseDb) {
    throw new Error('Firebase Web config belum lengkap. Isi .env.local lalu build ulang aplikasi.')
  }
}

export const getCloudBackup = async (user: CloudBackupUser): Promise<CloudBackupDocument | null> => {
  assertFirebaseReady()

  const snapshot = await getDoc(getCloudBackupRef(user.uid))
  if (!snapshot.exists()) return null

  const data = snapshot.data()
  if (!isCloudBackupDocument(data)) {
    throw new Error('Format backup cloud tidak dikenali.')
  }

  return data
}

export const getCloudBackupHistory = async (
  user: CloudBackupUser,
  maxItems = 5,
): Promise<CloudBackupHistoryDocument[]> => {
  assertFirebaseReady()

  const historyQuery = query(
    getCloudBackupHistoryCollection(user.uid),
    orderBy('updatedAt', 'desc'),
    limit(maxItems),
  )
  const snapshot = await getDocs(historyQuery)

  return snapshot.docs.map((historyDoc) => {
    const data = {
      ...historyDoc.data(),
      id: historyDoc.id,
    }

    if (!isCloudBackupHistoryDocument(data)) {
      throw new Error('Format riwayat backup cloud tidak dikenali.')
    }

    return data
  })
}

export const getCloudBackupHistoryItem = async (
  user: CloudBackupUser,
  backupId: string,
): Promise<CloudBackupHistoryDocument | null> => {
  assertFirebaseReady()

  const snapshot = await getDoc(getCloudBackupHistoryRef(user.uid, backupId))
  if (!snapshot.exists()) return null

  const data = {
    ...snapshot.data(),
    id: snapshot.id,
  }

  if (!isCloudBackupHistoryDocument(data)) {
    throw new Error('Format riwayat backup cloud tidak dikenali.')
  }

  return data
}

export const saveCloudBackup = async (
  backupPayload: BackupPayload,
  user: CloudBackupUser,
  appVersion: string,
): Promise<CloudBackupSaveResult> => {
  assertFirebaseReady()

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
  const historyBackup = buildCloudBackupHistoryDocument(
    backupPayload,
    user,
    appVersion,
    now,
    createCloudBackupHistoryIdSuffix(),
  )

  await setDoc(backupRef, cloudBackup)
  await setDoc(getCloudBackupHistoryRef(user.uid, historyBackup.id), historyBackup)

  return {
    historyBackup,
    mainBackup: cloudBackup,
  }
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
