import { Capacitor } from '@capacitor/core'
import { initializeApp, getApps, type FirebaseApp, type FirebaseOptions } from 'firebase/app'
import { getAuth, indexedDBLocalPersistence, initializeAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'

const readEnvValue = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const firebaseEnv = {
  apiKey: readEnvValue(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: readEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: readEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: readEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: readEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: readEnvValue(import.meta.env.VITE_FIREBASE_APP_ID),
  measurementId: readEnvValue(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID),
}

const requiredFirebaseEnvKeys = [
  'apiKey',
  'authDomain',
  'projectId',
  'storageBucket',
  'messagingSenderId',
  'appId',
] as const

export const firebaseMissingEnvKeys = requiredFirebaseEnvKeys.filter((key) => !firebaseEnv[key])
export const isFirebaseConfigured = firebaseMissingEnvKeys.length === 0

const firebaseConfig: FirebaseOptions | null = isFirebaseConfigured
  ? {
      apiKey: firebaseEnv.apiKey,
      appId: firebaseEnv.appId,
      authDomain: firebaseEnv.authDomain,
      messagingSenderId: firebaseEnv.messagingSenderId,
      projectId: firebaseEnv.projectId,
      storageBucket: firebaseEnv.storageBucket,
      ...(firebaseEnv.measurementId ? { measurementId: firebaseEnv.measurementId } : {}),
    }
  : null

const firebaseApp: FirebaseApp | null = firebaseConfig
  ? getApps()[0] || initializeApp(firebaseConfig)
  : null

const createFirebaseAuth = (app: FirebaseApp): Auth => {
  if (Capacitor.isNativePlatform()) {
    try {
      return initializeAuth(app, {
        persistence: indexedDBLocalPersistence,
      })
    } catch {
      return getAuth(app)
    }
  }

  return getAuth(app)
}

export const firebaseAuth: Auth | null = firebaseApp ? createFirebaseAuth(firebaseApp) : null
export const firebaseDb: Firestore | null = firebaseApp ? getFirestore(firebaseApp) : null
