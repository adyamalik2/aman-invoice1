import { Capacitor } from '@capacitor/core'
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth'
import { firebaseAuth, isFirebaseConfigured } from '../lib/firebase'
import type { CloudBackupUser } from '../utils/cloudBackup'

const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ prompt: 'select_account' })

export const mapFirebaseUser = (user: User): CloudBackupUser => ({
  displayName: user.displayName,
  email: user.email,
  photoURL: user.photoURL,
  uid: user.uid,
})

export const listenCloudAuthState = (
  callback: (user: CloudBackupUser | null) => void,
): (() => void) => {
  if (!isFirebaseConfigured || !firebaseAuth) {
    callback(null)
    return () => undefined
  }

  return onAuthStateChanged(firebaseAuth, (user) => callback(user ? mapFirebaseUser(user) : null))
}

export const completeGoogleRedirectLogin = async (): Promise<CloudBackupUser | null> => {
  if (!isFirebaseConfigured || !firebaseAuth) return null

  const result = await getRedirectResult(firebaseAuth)
  return result?.user ? mapFirebaseUser(result.user) : null
}

export const loginWithGoogle = async (): Promise<CloudBackupUser | null> => {
  if (!isFirebaseConfigured || !firebaseAuth) {
    throw new Error('Firebase Web config belum lengkap. Isi .env.local lalu build ulang aplikasi.')
  }

  if (Capacitor.getPlatform() === 'android') {
    await signInWithRedirect(firebaseAuth, googleProvider)
    return null
  }

  try {
    const result = await signInWithPopup(firebaseAuth, googleProvider)
    return mapFirebaseUser(result.user)
  } catch (error) {
    const code = (error as { code?: string }).code || ''
    if (code.includes('popup') || code.includes('operation-not-supported')) {
      await signInWithRedirect(firebaseAuth, googleProvider)
      return null
    }

    throw error
  }
}

export const logoutGoogle = async (): Promise<void> => {
  if (!isFirebaseConfigured || !firebaseAuth) return
  await signOut(firebaseAuth)
}

export const getFriendlyAuthError = (error: unknown): string => {
  const code = (error as { code?: string }).code || ''

  if (code.includes('popup-closed-by-user')) return 'Login Google dibatalkan.'
  if (code.includes('api-key-not-valid')) return 'Firebase API key tidak valid. Periksa konfigurasi Firebase Web lalu restart dev server.'
  if (code.includes('unauthorized-domain')) return 'Domain aplikasi belum diizinkan di Firebase Auth.'
  if (code.includes('network')) return 'Login Google gagal. Periksa koneksi internet.'

  return error instanceof Error ? error.message : 'Login Google gagal.'
}
