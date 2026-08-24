import {
  Archive,
  ArrowLeft,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clipboard,
  Cloud,
  Copy,
  CreditCard,
  Crown,
  DatabaseBackup,
  Download,
  Edit3,
  FileJson,
  FileText,
  ImageDown,
  ImageIcon,
  ListFilter,
  MessageCircle,
  PackagePlus,
  Palette,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Upload,
  UserPlus,
  Users,
  Wallet,
  Trash2,
  X,
} from 'lucide-react'
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { AppShell } from './components/AppShell'
import type { MainScreen } from './components/navItems'
import { DocumentPreview } from './components/DocumentPreview'
import { EmptyState } from './components/EmptyState'
import { StatusBadge } from './components/StatusBadge'
import { CustomerAvatar } from './components/ui/CustomerAvatar'
import { getStatusAccentColor } from './components/ui/statusStyles'
import {
  getCloudBackup,
  getCloudBackupHistory,
  getCloudBackupHistoryItem,
  getFriendlyCloudError,
  saveCloudBackup,
} from './services/cloudBackupService'
import {
  completeGoogleRedirectLogin,
  getFriendlyAuthError,
  listenCloudAuthState,
  loginWithGoogle,
  logoutGoogle,
} from './services/firebaseAuth'
import {
  ANDROID_PACKAGE_ID,
  DOCUMENT_LABEL,
  DOCUMENT_TEMPLATE_LABEL,
  APP_NAME,
  PAYMENT_METHOD_LABEL,
  QUOTE_APPROVAL_STATUS_LABEL,
  QUOTE_FOLLOW_UP_STATUS_LABEL,
  QUOTE_PROCUREMENT_LABEL,
  STATUS_LABEL,
  createEmptyBusinessProfile,
} from './constants/app'
import { createId } from './db'
import { useAmanData } from './hooks/useAmanData'
import { isFirebaseConfigured } from './lib/firebase'
import type {
  BusinessDocument,
  BackupPayload,
  BusinessProfile,
  CatalogItem,
  Customer,
  DocumentLineItem,
  DocumentStatus,
  DocumentTemplate,
  DocumentType,
  ItemType,
  Payment,
  PaymentMethod,
  QuoteApprovalStatus,
  QuoteFollowUpStatus,
  QuoteProcurementType,
  ReminderChannel,
  ReminderLog,
} from './types'
import { calculateTotals } from './utils/calculations'
import { buildCloudPackageJson, getCloudPackageFilename } from './utils/cloudPackage'
import {
  buildCloudBackupSummary,
  buildBackupPayloadFromCloudDocument,
  getCloudRestoreSummary,
  type CloudBackupDocument,
  type CloudBackupHistoryDocument,
  type CloudBackupSummary,
  type CloudBackupUser,
  type CloudRestoreSummary,
} from './utils/cloudBackup'
import {
  buildCustomerStatementCsv,
  buildCustomerStatementJson,
  buildCustomerStatementMessage,
} from './utils/customerStatement'
import { addDays, formatDate, nowISO, todayISO } from './utils/date'
import {
  buildCustomersCsv,
  buildDocumentExportJson,
  buildDocumentsCsv,
  buildReportCsv,
} from './utils/documentExport'
import { buildDataSafetyReportJson, getDataSafetyReport } from './utils/dataSafety'
import { nextDocumentNumber } from './utils/documentNumber'
import {
  nodeToJpgFile,
  nodeToPdfFile,
  saveOrDownloadFile,
  shareOrDownloadFile,
} from './utils/exportImage'
import type { FileDeliveryResult } from './utils/exportImage'
import { getLaunchReadinessItems, getLaunchReadinessScore } from './utils/launchReadiness'
import { formatPlainNumber, formatRupiah } from './utils/money'
import {
  buildPaymentReminderMessage,
  getInvoiceReminderInfo,
  getReminderInvoices,
} from './utils/reminders'
import {
  buildQuoteFollowUpMessage,
  createDefaultQuoteApproval,
  createDefaultQuoteFollowUp,
  getOutstandingQuotes,
  getQuoteApproval,
  getQuoteFollowUp,
  getQuoteProcurementType,
} from './utils/quotes'
import { createBackupPayload, parseBackupPayload } from './utils/backup'
import { buildDocumentMessage, openWhatsAppMessage } from './utils/whatsapp'

declare const __APP_VERSION__: string

type ViewState =
  | { kind: 'main' }
  | { kind: 'form'; docType: DocumentType; documentId?: string; sourceQuoteId?: string }
  | { kind: 'detail'; documentId: string }

type Toast = { type: 'success' | 'error'; message: string } | null
type BackRequestDetail = { handled: boolean }

const INTERNAL_BACK_REQUEST_EVENT = 'aman-invoice:internal-back-request'

const STATUS_OPTIONS: Record<DocumentType, DocumentStatus[]> = {
  quote: ['draft', 'sent', 'accepted', 'rejected'],
  invoice: ['draft', 'sent', 'unpaid', 'partial', 'paid', 'overdue', 'cancelled'],
  receipt: ['issued', 'sent', 'cancelled'],
}

const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'transfer', 'qris', 'other']
const QUOTE_PROCUREMENT_TYPES: QuoteProcurementType[] = ['services', 'goods', 'mixed']
const QUOTE_APPROVAL_STATUSES: QuoteApprovalStatus[] = ['pending', 'approved', 'rejected']
const QUOTE_FOLLOW_UP_STATUSES: QuoteFollowUpStatus[] = ['open', 'scheduled', 'done', 'lost']
const APP_VERSION = typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : '0.0.0'
const APP_RELEASE_STATUS = 'Beta / Release Candidate'
const SUPPORT_WHATSAPP_PHONE = '082210768038'
const APP_WEBSITE_URL = 'https://amandigital.web.id/aman-invoice1/'
const LAST_CLOUD_BACKUP_KEY = 'amanInvoice:lastCloudBackupAt'
const LAST_CLOUD_RESTORE_KEY = 'amanInvoice:lastCloudRestoreAt'
const SUPPORT_MESSAGES = {
  feedback: 'Halo AMAN Digital, saya ingin memberi feedback untuk AMAN Invoice:\n\n',
  bug: [
    'Halo AMAN Digital, saya menemukan kendala di AMAN Invoice.',
    'Perangkat:',
    'Browser/APK:',
    'Cerita masalah:',
  ].join('\n'),
  help: 'Halo AMAN Digital, saya butuh bantuan menggunakan AMAN Invoice.',
}

const getStatusOptions = (type: DocumentType, currentStatus: DocumentStatus): DocumentStatus[] =>
  type === 'quote' && currentStatus === 'converted'
    ? [...STATUS_OPTIONS.quote, 'converted']
    : STATUS_OPTIONS[type]

const isSystemManagedStatus = (type: DocumentType, status: DocumentStatus): boolean =>
  type === 'quote' && status === 'converted'

const emptyLine = (): DocumentLineItem => ({
  id: createId('line'),
  name: '',
  description: '',
  qty: 1,
  unit: 'unit',
  price: 0,
  discount: 0,
  total: 0,
})

const isInvalidNonNegativeNumber = (value: number): boolean => {
  const parsedValue = Number(value)
  return !Number.isFinite(parsedValue) || parsedValue < 0
}

const normalizeNumberInput = (value: string | number, min?: number): number => {
  const parsedValue = Number(value)
  const safeValue = Number.isFinite(parsedValue) ? parsedValue : 0
  return min === undefined ? safeValue : Math.max(min, safeValue)
}

const formatNumberInputValue = (value: number, min?: number): string =>
  String(normalizeNumberInput(value, min))

const sanitizeNumberDraftValue = (value: string): string => {
  const normalizedValue = value.replace(',', '.')
  if (!normalizedValue) return ''
  if (/^0+\d/.test(normalizedValue)) return normalizedValue.replace(/^0+(?=\d)/, '')
  if (/^0{2,}\./.test(normalizedValue)) return normalizedValue.replace(/^0+(?=\.)/, '0')
  return normalizedValue
}

const readImageAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result || '')))
    reader.addEventListener('error', () => reject(new Error('Logo gagal dibaca.')))
    reader.readAsDataURL(file)
  })

const copyTextToClipboard = async (text: string): Promise<boolean> => {
  const copyWithFallback = () => {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    document.body.appendChild(textarea)
    textarea.select()

    try {
      return document.execCommand('copy')
    } catch {
      return false
    } finally {
      textarea.remove()
    }
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      return copyWithFallback()
    }
  }

  return copyWithFallback()
}

const sendLocalNotification = async (
  title: string,
  body: string,
): Promise<'sent' | 'blocked' | 'unsupported'> => {
  if (!('Notification' in window)) return 'unsupported'

  let permission = Notification.permission
  if (permission === 'default') {
    permission = await Notification.requestPermission()
  }

  if (permission !== 'granted') return 'blocked'

  new Notification(title, {
    body,
    tag: `aman-invoice-${title}`,
  })
  return 'sent'
}

const dispatchInternalBackRequest = (): boolean => {
  const event = new CustomEvent<BackRequestDetail>(INTERNAL_BACK_REQUEST_EVENT, {
    detail: { handled: false },
  })

  window.dispatchEvent(event)
  return event.detail.handled
}

const markBackRequestHandled = (event: Event) => {
  const customEvent = event as CustomEvent<BackRequestDetail>
  if (customEvent.detail) customEvent.detail.handled = true
}

function App() {
  const data = useAmanData()
  const [screen, setScreen] = useState<MainScreen>('home')
  const [view, setView] = useState<ViewState>({ kind: 'main' })
  const [showQuickCreate, setShowQuickCreate] = useState(false)
  const [paymentTarget, setPaymentTarget] = useState<{
    invoice: BusinessDocument
    payment?: Payment
  } | null>(null)
  const [pendingRestore, setPendingRestore] = useState<BackupPayload | null>(null)
  const [toast, setToast] = useState<Toast>(null)
  const [cloudUser, setCloudUser] = useState<CloudBackupUser | null>(null)
  const [cloudAuthReady, setCloudAuthReady] = useState(false)
  const [cloudBusy, setCloudBusy] = useState(false)
  const [cloudBackupSummary, setCloudBackupSummary] = useState<CloudRestoreSummary | null>(null)
  const [cloudBackupHistory, setCloudBackupHistory] = useState<CloudBackupHistoryDocument[]>([])
  const [cloudHistoryLoaded, setCloudHistoryLoaded] = useState(false)
  const [lastBackupAt, setLastBackupAt] = useState(
    () => localStorage.getItem('amanInvoice:lastBackupAt') || '',
  )
  const [lastRestoreAt, setLastRestoreAt] = useState(
    () => localStorage.getItem('amanInvoice:lastRestoreAt') || '',
  )
  const [lastCloudBackupAt, setLastCloudBackupAt] = useState(
    () => localStorage.getItem(LAST_CLOUD_BACKUP_KEY) || '',
  )
  const [lastCloudRestoreAt, setLastCloudRestoreAt] = useState(
    () => localStorage.getItem(LAST_CLOUD_RESTORE_KEY) || '',
  )

  const businessProfile = data.businessProfile || createEmptyBusinessProfile()

  const customersById = useMemo(
    () => new Map(data.customers.map((customer) => [customer.id, customer])),
    [data.customers],
  )
  const selectedDocument =
    view.kind === 'detail' || view.kind === 'form'
      ? data.documents.find((document) => document.id === view.documentId)
      : undefined
  const sourceQuote =
    view.kind === 'form' && view.sourceQuoteId
      ? data.documents.find((document) => document.id === view.sourceQuoteId)
      : undefined
  const activeDocuments = useMemo(
    () => data.documents.filter((document) => !document.archivedAt),
    [data.documents],
  )
  const activeDocumentIds = useMemo(
    () => new Set(activeDocuments.map((document) => document.id)),
    [activeDocuments],
  )
  const activePayments = useMemo(
    () => data.payments.filter((payment) => activeDocumentIds.has(payment.documentId)),
    [activeDocumentIds, data.payments],
  )
  const dataSafetyReport = useMemo(
    () =>
      getDataSafetyReport({
        businessProfile,
        customers: data.customers,
        documents: data.documents,
        items: data.items,
        payments: data.payments,
        reminderLogs: data.reminderLogs,
      }),
    [businessProfile, data.customers, data.documents, data.items, data.payments, data.reminderLogs],
  )

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    window.setTimeout(() => setToast(null), 3200)
  }

  useEffect(() => {
    const unsubscribe = listenCloudAuthState((user) => {
      setCloudUser(user)
      setCloudAuthReady(true)
    })

    void completeGoogleRedirectLogin().catch((error) => {
      setToast({ message: getFriendlyAuthError(error), type: 'error' })
      window.setTimeout(() => setToast(null), 3200)
    })

    return unsubscribe
  }, [])

  const navigate = (target: MainScreen) => {
    setScreen(target)
    setView({ kind: 'main' })
  }

  const openCreateForm = (docType: DocumentType) => {
    setShowQuickCreate(false)
    setView({ kind: 'form', docType })
  }

  const handleAndroidBack = useCallback(() => {
    if (showQuickCreate) {
      setShowQuickCreate(false)
      return true
    }

    if (paymentTarget) {
      setPaymentTarget(null)
      return true
    }

    if (pendingRestore) {
      setPendingRestore(null)
      return true
    }

    if (dispatchInternalBackRequest()) return true

    if (view.kind === 'form') {
      if (view.documentId) {
        setView({ kind: 'detail', documentId: view.documentId })
        return true
      }

      if (view.sourceQuoteId) {
        setView({ kind: 'detail', documentId: view.sourceQuoteId })
        return true
      }

      setView({ kind: 'main' })
      return true
    }

    if (view.kind === 'detail') {
      setView({ kind: 'main' })
      return true
    }

    if (screen !== 'home') {
      setScreen('home')
      setView({ kind: 'main' })
      return true
    }

    return false
  }, [paymentTarget, pendingRestore, screen, showQuickCreate, view])

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return undefined

    let active = true
    let removeListener: (() => void) | undefined

    void CapacitorApp.addListener('backButton', () => {
      handleAndroidBack()
    }).then((listener) => {
      if (active) {
        removeListener = () => {
          void listener.remove()
        }
        return
      }

      void listener.remove()
    })

    return () => {
      active = false
      removeListener?.()
    }
  }, [handleAndroidBack])

  const handleDuplicate = async (document: BusinessDocument) => {
    const duplicate = await data.duplicateDocument(document)
    notify(`${DOCUMENT_LABEL[document.type]} berhasil diduplikasi.`)
    setView({ kind: 'detail', documentId: duplicate.id })
  }

  const createCurrentBackupPayload = (): BackupPayload =>
    createBackupPayload(
      businessProfile,
      data.customers,
      data.items,
      data.documents,
      data.payments,
      data.reminderLogs,
    )

  const localCloudSummary = useMemo(
    () =>
      buildCloudBackupSummary({
        businessProfile,
        customers: data.customers,
        documents: data.documents,
        items: data.items,
        payments: data.payments,
        reminderLogs: data.reminderLogs,
      }),
    [businessProfile, data.customers, data.documents, data.items, data.payments, data.reminderLogs],
  )

  useEffect(() => {
    if (!cloudUser) {
      setCloudBackupSummary(null)
      setCloudBackupHistory([])
      setCloudHistoryLoaded(false)
      return
    }

    let cancelled = false

    const loadCloudBackupState = async () => {
      try {
        setCloudHistoryLoaded(false)
        const [mainBackup, history] = await Promise.all([
          getCloudBackup(cloudUser),
          getCloudBackupHistory(cloudUser),
        ])

        if (cancelled) return

        setCloudBackupSummary(mainBackup ? getCloudRestoreSummary(mainBackup) : null)
        setCloudBackupHistory(history)
        setCloudHistoryLoaded(true)

        if (mainBackup) {
          localStorage.setItem(LAST_CLOUD_BACKUP_KEY, mainBackup.updatedAt)
          setLastCloudBackupAt(mainBackup.updatedAt)
        } else {
          localStorage.removeItem(LAST_CLOUD_BACKUP_KEY)
          setLastCloudBackupAt('')
        }
      } catch (error) {
        if (cancelled) return

        setCloudBackupSummary(null)
        setCloudBackupHistory([])
        setCloudHistoryLoaded(true)
        setToast({ message: getFriendlyCloudError(error), type: 'error' })
        window.setTimeout(() => setToast(null), 3200)
      }
    }

    void loadCloudBackupState()

    return () => {
      cancelled = true
    }
  }, [cloudUser])

  const getExportMessage = (label: string, result: FileDeliveryResult) => {
    if (result === 'saved') return `${label} disimpan di Documents/aman-invoice.`
    if (result === 'shared') return `${label} siap dibagikan atau disimpan lewat pilihan Android.`
    return `${label} berhasil dibuat.`
  }

  const downloadBackupPayload = async (payload: BackupPayload, filenamePrefix: string) => {
    const file = new File([JSON.stringify(payload, null, 2)], `${filenamePrefix}-${todayISO()}.json`, {
      type: 'application/json',
    })
    return saveOrDownloadFile(file)
  }

  const markBackupCreated = () => {
    const backedUpAt = nowISO()
    localStorage.setItem('amanInvoice:lastBackupAt', backedUpAt)
    setLastBackupAt(backedUpAt)
    return backedUpAt
  }

  const handleBackup = async () => {
    if (!data.businessProfile) return

    try {
      const result = await downloadBackupPayload(createCurrentBackupPayload(), 'aman-invoice-backup')
      markBackupCreated()
      notify(getExportMessage('Backup JSON', result))
    } catch {
      notify('Backup JSON gagal dibuat.', 'error')
    }
  }

  const handleCloudPackage = async () => {
    if (!data.businessProfile) return

    try {
      const backupPayload = createCurrentBackupPayload()
      const file = new File(
        [buildCloudPackageJson(backupPayload, businessProfile)],
        getCloudPackageFilename(todayISO()),
        {
          type: 'application/json',
        },
      )
      const result = await saveOrDownloadFile(file)
      markBackupCreated()
      notify(getExportMessage('Paket cloud JSON', result))
    } catch {
      notify('Paket cloud JSON gagal dibuat.', 'error')
    }
  }

  const handleCloudLogin = async () => {
    try {
      setCloudBusy(true)
      const user = await loginWithGoogle()
      if (user) {
        setCloudUser(user)
        notify(`Login sebagai ${user.email || user.displayName || 'akun Google'}.`)
      } else {
        notify('Mengarahkan ke Google Login.')
      }
    } catch (error) {
      notify(getFriendlyAuthError(error), 'error')
    } finally {
      setCloudBusy(false)
    }
  }

  const handleCloudLogout = async () => {
    try {
      setCloudBusy(true)
      await logoutGoogle()
      setCloudUser(null)
      notify('Keluar dari Google berhasil.')
    } catch (error) {
      notify(getFriendlyAuthError(error), 'error')
    } finally {
      setCloudBusy(false)
    }
  }

  const handleCloudBackup = async () => {
    if (!cloudUser) {
      notify('Login Google dulu untuk backup cloud.', 'error')
      return
    }

    if (!data.businessProfile) return

    try {
      setCloudBusy(true)
      const cloudBackupResult = await saveCloudBackup(createCurrentBackupPayload(), cloudUser, APP_VERSION)
      localStorage.setItem(LAST_CLOUD_BACKUP_KEY, cloudBackupResult.mainBackup.updatedAt)
      setLastCloudBackupAt(cloudBackupResult.mainBackup.updatedAt)
      setCloudBackupSummary(getCloudRestoreSummary(cloudBackupResult.mainBackup))
      setCloudBackupHistory((history) => [
        cloudBackupResult.historyBackup,
        ...history.filter((item) => item.id !== cloudBackupResult.historyBackup.id),
      ].slice(0, 5))
      setCloudHistoryLoaded(true)
      notify('Backup cloud berhasil disimpan dan riwayat backup diperbarui.')
    } catch (error) {
      notify(getFriendlyCloudError(error), 'error')
    } finally {
      setCloudBusy(false)
    }
  }

  const restoreCloudBackupDocument = async (
    cloudBackup: CloudBackupDocument | CloudBackupHistoryDocument,
    restoreLabel: string,
  ) => {
    const summary = getCloudRestoreSummary(cloudBackup)
    const confirmed = window.confirm(
      [
        `${restoreLabel} akan menimpa data lokal setelah snapshot data lama dibuat.`,
        '',
        `Backup: ${formatDate(summary.updatedAt.slice(0, 10))}`,
        `Pelanggan: ${summary.counts.customers}`,
        `Item: ${summary.counts.items}`,
        `Dokumen: ${summary.counts.documents}`,
        `Pembayaran: ${summary.counts.payments}`,
        '',
        'Lanjutkan restore dari cloud?',
      ].join('\n'),
    )

    if (!confirmed) return false

    await handleBeforeRestoreSnapshot()
    await data.restoreBackup(buildBackupPayloadFromCloudDocument(cloudBackup))
    const restoredAt = localStorage.getItem('amanInvoice:lastRestoreAt') || nowISO()
    const cloudRestoredAt = nowISO()
    localStorage.setItem(LAST_CLOUD_RESTORE_KEY, cloudRestoredAt)
    setLastRestoreAt(restoredAt)
    setLastCloudRestoreAt(cloudRestoredAt)
    setCloudBackupSummary(summary)
    notify('Restore cloud berhasil. Snapshot data lama sudah dibuat.')
    navigate('home')

    return true
  }

  const handleCloudRestore = async () => {
    if (!cloudUser) {
      notify('Login Google dulu untuk restore cloud.', 'error')
      return
    }

    try {
      setCloudBusy(true)
      const cloudBackup = await getCloudBackup(cloudUser)
      if (!cloudBackup) {
        notify('Cloud backup belum ada.', 'error')
        return
      }

      await restoreCloudBackupDocument(cloudBackup, 'Restore backup cloud utama')
    } catch (error) {
      notify(getFriendlyCloudError(error), 'error')
    } finally {
      setCloudBusy(false)
    }
  }

  const handleCloudHistoryRestore = async (backupId: string) => {
    if (!cloudUser) {
      notify('Login Google dulu untuk restore cloud.', 'error')
      return
    }

    try {
      setCloudBusy(true)
      const cloudBackup = await getCloudBackupHistoryItem(cloudUser, backupId)
      if (!cloudBackup) {
        notify('Backup history tidak ditemukan.', 'error')
        return
      }

      await restoreCloudBackupDocument(cloudBackup, 'Restore dari backup history')
    } catch (error) {
      notify(getFriendlyCloudError(error), 'error')
    } finally {
      setCloudBusy(false)
    }
  }

  const handleExportDataSafetyReport = async () => {
    try {
      const file = new File(
        [buildDataSafetyReportJson(dataSafetyReport, { lastBackupAt, lastRestoreAt })],
        `aman-invoice-data-safety-${todayISO()}.json`,
        {
          type: 'application/json',
        },
      )
      const result = await saveOrDownloadFile(file)
      notify(getExportMessage('Audit data safety', result))
    } catch {
      notify('Audit data safety gagal dibuat.', 'error')
    }
  }

  const handleBeforeRestoreSnapshot = async () => {
    if (!data.businessProfile) return ''

    await downloadBackupPayload(createCurrentBackupPayload(), 'aman-invoice-before-restore')
    return markBackupCreated()
  }

  const handleRestore = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      const payload = parseBackupPayload(await file.text())
      setPendingRestore(payload)
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Restore backup gagal.', 'error')
    }
  }

  const handleRestoreConfirmed = async () => {
    if (!pendingRestore) return

    try {
      await handleBeforeRestoreSnapshot()
      await data.restoreBackup(pendingRestore)
      const restoredAt = localStorage.getItem('amanInvoice:lastRestoreAt') || nowISO()
      setLastRestoreAt(restoredAt)
      setPendingRestore(null)
      notify('Restore backup berhasil. Snapshot data lama sudah dibuat.')
      navigate('home')
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Restore backup gagal.', 'error')
    }
  }

  const title =
    view.kind === 'form'
      ? `${view.documentId ? 'Edit' : 'Buat'} ${DOCUMENT_LABEL[view.docType]}`
      : view.kind === 'detail'
        ? selectedDocument?.number || 'Detail Dokumen'
        : {
            home: 'Beranda',
            documents: 'Dokumen',
            customers: 'Pelanggan',
            reports: 'Laporan',
            settings: 'Pengaturan',
          }[screen]

  const subtitle =
    view.kind === 'main'
      ? {
          home: 'Pantau ringkasan usaha dan tagihan Anda dengan cepat.',
          documents: 'Kelola penawaran, invoice, dan kwitansi dengan mudah.',
          customers: 'Kelola data pelanggan Anda dengan mudah.',
          reports: 'Pantau pendapatan, tagihan, dan performa usaha dengan cepat.',
          settings: 'Atur profil usaha, dokumen, backup, dan preferensi aplikasi dengan mudah.',
        }[screen]
      : undefined

  let content: React.ReactNode

  if (data.error) {
    content = <LocalDataErrorState message={data.error} onRetry={() => void data.reload()} />
  } else if (data.loading || !data.businessProfile) {
    content = <LoadingState />
  } else if (view.kind === 'form') {
    content = (
      <DocumentFormScreen
        businessProfile={businessProfile}
        customers={data.customers}
        documents={data.documents}
        existingDocument={selectedDocument}
        items={data.items}
        payments={data.payments}
        sourceQuote={sourceQuote}
        type={view.docType}
        onCancel={() => setView(view.documentId ? { kind: 'detail', documentId: view.documentId } : { kind: 'main' })}
        onSaved={(document) => {
          notify(`${DOCUMENT_LABEL[document.type]} berhasil disimpan.`)
          setView({ kind: 'detail', documentId: document.id })
        }}
        saveCatalogItem={data.saveCatalogItem}
        saveCustomer={data.saveCustomer}
        saveDocument={data.saveDocument}
      />
    )
  } else if (view.kind === 'detail' && selectedDocument) {
    content = (
      <DocumentDetailScreen
        businessProfile={businessProfile}
        customer={customersById.get(selectedDocument.customerId)}
        document={selectedDocument}
        payments={data.payments.filter((payment) => payment.documentId === selectedDocument.id)}
        receipts={data.documents.filter((document) => document.type === 'receipt')}
        onBack={() => setView({ kind: 'main' })}
        onCreateReceipt={async (payment) => {
          const receipt = await data.createReceiptFromPayment(payment)
          notify('Kwitansi berhasil dibuat.')
          setView({ kind: 'detail', documentId: receipt.id })
        }}
        onDuplicate={() => void handleDuplicate(selectedDocument)}
        onEdit={() => setView({ kind: 'form', docType: selectedDocument.type, documentId: selectedDocument.id })}
        onArchive={async () => {
          await data.archiveDocument(selectedDocument.id)
          notify('Dokumen dipindahkan ke arsip.')
        }}
        onDelete={async () => {
          await data.deleteDocument(selectedDocument.id)
          notify('Dokumen berhasil dihapus permanen.')
          setView({ kind: 'main' })
        }}
        onDeletePayment={async (payment) => {
          await data.deletePayment(payment.id)
          notify('Pembayaran dihapus dan status invoice dihitung ulang.')
        }}
        onEditPayment={(payment) => setPaymentTarget({ invoice: selectedDocument, payment })}
        onPayment={() => setPaymentTarget({ invoice: selectedDocument })}
        onRestore={async () => {
          await data.restoreDocument(selectedDocument.id)
          notify('Dokumen dikembalikan dari arsip.')
        }}
        onShareError={(message) => notify(message, 'error')}
        onShared={(message) => notify(message)}
        onStatusChange={async (status) => {
          if (selectedDocument.type === 'invoice' && status === 'paid' && selectedDocument.remainingAmount > 0) {
            notify('Invoice masih memiliki sisa tagihan. Catat pembayaran dulu sebelum menandai lunas.', 'error')
            return
          }

          await data.saveDocument({ ...selectedDocument, status })
          notify('Status dokumen diperbarui.')
        }}
        onConvert={() =>
          setView({ kind: 'form', docType: 'invoice', sourceQuoteId: selectedDocument.id })
        }
      />
    )
  } else {
    content =
      screen === 'home' ? (
        <HomeScreen
          businessProfile={businessProfile}
          customers={data.customers}
          documents={activeDocuments}
          payments={activePayments}
          onCreate={openCreateForm}
          onNavigate={navigate}
          onOpenDocument={(documentId) => setView({ kind: 'detail', documentId })}
        />
      ) : screen === 'documents' ? (
        <DocumentsScreen
          customers={customersById}
          documents={data.documents}
          payments={data.payments}
          onConvert={(document) =>
            setView({ kind: 'form', docType: 'invoice', sourceQuoteId: document.id })
          }
          onCreate={openCreateForm}
          onDuplicate={(document) => void handleDuplicate(document)}
          onEdit={(document) => setView({ kind: 'form', docType: document.type, documentId: document.id })}
          onOpen={(documentId) => setView({ kind: 'detail', documentId })}
          onPayment={(document) => setPaymentTarget({ invoice: document })}
        />
      ) : screen === 'customers' ? (
        <CustomersScreen
          customers={data.customers}
          documents={activeDocuments}
          items={data.items}
          onOpenDocument={(documentId) => setView({ kind: 'detail', documentId })}
          saveCatalogItem={data.saveCatalogItem}
          saveCustomer={data.saveCustomer}
        />
      ) : screen === 'reports' ? (
        <ReportsScreen
          businessProfile={businessProfile}
          customers={customersById}
          documents={activeDocuments}
          payments={activePayments}
          reminderLogs={data.reminderLogs}
          onOpenDocument={(documentId) => setView({ kind: 'detail', documentId })}
          recordReminder={data.recordReminder}
        />
      ) : (
        <SettingsScreen
          businessProfile={businessProfile}
          customerCount={data.customers.length}
          dataSafetyReport={dataSafetyReport}
          documentCount={activeDocuments.length}
          cloudBackupHistory={cloudBackupHistory}
          cloudBackupSummary={cloudBackupSummary}
          cloudHistoryLoaded={cloudHistoryLoaded}
          lastBackupAt={lastBackupAt}
          lastCloudBackupAt={lastCloudBackupAt}
          lastCloudRestoreAt={lastCloudRestoreAt}
          lastRestoreAt={lastRestoreAt}
          localCloudSummary={localCloudSummary}
          cloudAuthReady={cloudAuthReady}
          cloudBusy={cloudBusy}
          cloudUser={cloudUser}
          onBackup={handleBackup}
          onCloudBackup={handleCloudBackup}
          onCloudHistoryRestore={handleCloudHistoryRestore}
          onCloudLogin={handleCloudLogin}
          onCloudPackage={handleCloudPackage}
          onCloudRestore={handleCloudRestore}
          onCloudLogout={handleCloudLogout}
          onExportSafetyReport={handleExportDataSafetyReport}
          onRestore={handleRestore}
          saveBusinessProfile={data.saveBusinessProfile}
        />
      )
  }

  return (
    <>
      <AppShell
        activeScreen={screen}
        title={title}
        subtitle={subtitle}
        onNavigate={navigate}
        onQuickAction={() => setShowQuickCreate(true)}
      >
        {content}
      </AppShell>

      {showQuickCreate ? (
        <QuickCreateSheet
          onClose={() => setShowQuickCreate(false)}
          onCreate={openCreateForm}
          onCustomer={() => {
            setShowQuickCreate(false)
            navigate('customers')
          }}
        />
      ) : null}

      {paymentTarget ? (
        <PaymentDialog
          invoice={paymentTarget.invoice}
          payment={paymentTarget.payment}
          onClose={() => setPaymentTarget(null)}
          onSaved={async (input, createReceipt) => {
            try {
              if (paymentTarget.payment) {
                await data.updatePayment(paymentTarget.payment.id, input)
                notify('Pembayaran diperbarui dan status invoice dihitung ulang.')
              } else {
                await data.recordPayment(input, createReceipt)
                notify(createReceipt ? 'Pembayaran dan kwitansi berhasil disimpan.' : 'Pembayaran berhasil dicatat.')
              }
              setPaymentTarget(null)
            } catch (error) {
              notify(error instanceof Error ? error.message : 'Pembayaran gagal disimpan.', 'error')
            }
          }}
        />
      ) : null}

      {pendingRestore ? (
        <RestoreConfirmDialog
          currentCounts={{
            customers: data.customers.length,
            documents: data.documents.length,
            items: data.items.length,
            payments: data.payments.length,
            reminderLogs: data.reminderLogs.length,
          }}
          payload={pendingRestore}
          safetyReport={getDataSafetyReport(pendingRestore.data)}
          onCancel={() => setPendingRestore(null)}
          onConfirm={handleRestoreConfirmed}
        />
      ) : null}

      {toast ? (
        <div
          className={`fixed left-4 right-4 z-50 mx-auto max-w-md rounded-lg px-4 py-3 text-sm font-semibold shadow-soft md:bottom-6 ${
            toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-slate-950 text-white'
          }`}
          style={{ bottom: 'calc(5rem + var(--safe-bottom))' }}
        >
          {toast.message}
        </div>
      ) : null}
    </>
  )
}

function LoadingState() {
  return (
    <div className="grid min-h-80 place-items-center rounded-lg border border-slate-200 bg-white">
      <div className="text-center">
        <ShieldCheck className="mx-auto h-10 w-10 text-brand-600" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-slate-600">Menyiapkan data lokal...</p>
      </div>
    </div>
  )
}

function LocalDataErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="grid min-h-80 place-items-center rounded-lg border border-red-200 bg-red-50 p-6 text-center">
      <div className="max-w-md">
        <AlertTriangle className="mx-auto h-10 w-10 text-red-600" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold tracking-normal text-red-900">Data lokal belum bisa dibuka</h2>
        <p className="mt-2 text-sm text-red-700">
          Tutup lalu buka ulang aplikasi. Jika masih muncul, coba refresh aplikasi atau restore dari backup terakhir.
        </p>
        <p className="mt-3 rounded-lg bg-white/70 p-3 text-xs font-semibold text-red-700">{message}</p>
        <button type="button" className="btn btn-danger mt-4" onClick={onRetry}>
          Coba Lagi
        </button>
      </div>
    </div>
  )
}

interface HomeScreenProps {
  businessProfile: BusinessProfile
  customers: Customer[]
  documents: BusinessDocument[]
  payments: Payment[]
  onCreate: (type: DocumentType) => void
  onNavigate: (screen: MainScreen) => void
  onOpenDocument: (documentId: string) => void
}

function HomeScreen({
  businessProfile,
  customers,
  documents,
  payments,
  onCreate,
  onNavigate,
  onOpenDocument,
}: HomeScreenProps) {
  const today = todayISO()
  const currentMonth = today.slice(0, 7)
  const currentMonthLabel = new Date(`${currentMonth}-01T00:00:00`).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  })
  const monthlyQuotes = documents.filter(
    (document) => document.type === 'quote' && document.date.startsWith(currentMonth),
  )
  const activeInvoices = documents.filter(
    (document) => document.type === 'invoice' && document.status !== 'cancelled',
  )
  const activeInvoiceIds = new Set(activeInvoices.map((document) => document.id))
  const invoicePayments = payments.filter((payment) => activeInvoiceIds.has(payment.documentId))
  const monthlyInvoices = activeInvoices.filter(
    (document) => document.date.startsWith(currentMonth),
  )
  const monthlyPayments = invoicePayments.filter((payment) => payment.date.startsWith(currentMonth))
  const monthlyQuoteTotal = monthlyQuotes.reduce((total, document) => total + document.grandTotal, 0)
  const monthlyInvoiceTotal = monthlyInvoices.reduce((total, document) => total + document.grandTotal, 0)
  const monthlyPaymentTotal = monthlyPayments.reduce((total, payment) => total + payment.amount, 0)
  const monthlyPaidInvoices = monthlyInvoices.filter(
    (document) => document.remainingAmount === 0 && document.status !== 'cancelled',
  )
  const unpaidInvoices = activeInvoices.filter((document) => document.remainingAmount > 0)
  const reminderLeadDays = businessProfile.reminderLeadDays || 7
  const dueSoon = getReminderInvoices(unpaidInvoices, today, reminderLeadDays)
  const outstandingQuotes = getOutstandingQuotes(documents)
  const outstandingTotal = unpaidInvoices.reduce((total, document) => total + document.remainingAmount, 0)
  const collectionRate = monthlyInvoiceTotal
    ? Math.min(100, Math.round((monthlyPaymentTotal / monthlyInvoiceTotal) * 100))
    : 0
  const recentDocuments = [...documents].sort((first, second) => {
    const firstDate = first.updatedAt || first.createdAt || first.date
    const secondDate = second.updatedAt || second.createdAt || second.date
    return secondDate.localeCompare(firstDate)
  })
  const recentPayments = [...invoicePayments].sort((first, second) => {
    const dateCompare = second.date.localeCompare(first.date)
    if (dateCompare !== 0) return dateCompare
    return (second.updatedAt || second.createdAt).localeCompare(first.updatedAt || first.createdAt)
  })
  const unpaidCustomers = customers.filter((customer) =>
    unpaidInvoices.some((document) => document.customerId === customer.id),
  )
  const attentionItems = [
    dueSoon[0]
      ? {
          icon: CalendarClock,
          label: getInvoiceReminderInfo(dueSoon[0], today, reminderLeadDays).label,
          meta: `${dueSoon[0].number} - ${
            customers.find((customer) => customer.id === dueSoon[0].customerId)?.name || 'Pelanggan'
          }`,
          status: dueSoon[0].dueDate < today ? 'Jatuh tempo' : 'Tempo dekat',
          tone: 'red' as const,
          onOpen: () => onOpenDocument(dueSoon[0].id),
        }
      : null,
    outstandingQuotes[0]
      ? {
          icon: FileText,
          label: 'Quote menunggu tindak lanjut',
          meta: `${outstandingQuotes[0].number} - ${
            customers.find((customer) => customer.id === outstandingQuotes[0].customerId)?.name || 'Pelanggan'
          }`,
          status: STATUS_LABEL[outstandingQuotes[0].status],
          tone: 'amber' as const,
          onOpen: () => onOpenDocument(outstandingQuotes[0].id),
        }
      : null,
    unpaidCustomers.length
      ? {
          icon: Users,
          label: 'Pelanggan belum bayar',
          meta: `${formatPlainNumber(unpaidCustomers.length)} pelanggan dengan tagihan belum dibayar`,
          status: 'Belum dibayar',
          tone: 'red' as const,
          onOpen: () => onNavigate('reports'),
        }
      : null,
  ].filter(Boolean) as Array<{
    icon: typeof FileText
    label: string
    meta: string
    onOpen: () => void
    status: string
    tone: 'amber' | 'red'
  }>
  const activityItems = [
    ...recentDocuments.slice(0, 4).map((document) => ({
      icon: document.type === 'invoice' ? CreditCard : document.type === 'receipt' ? Receipt : FileText,
      label: `${DOCUMENT_LABEL[document.type]} ${document.number} dibuat`,
      meta: customers.find((customer) => customer.id === document.customerId)?.name || document.manualPayerName || 'Pelanggan',
      onOpen: () => onOpenDocument(document.id),
      sortKey: document.updatedAt || document.createdAt || document.date,
      status: document.status,
      time: formatDate(document.date),
      tone:
        document.type === 'invoice'
          ? 'bg-violet-50 text-violet-700'
          : document.type === 'receipt'
            ? 'bg-orange-50 text-orange-700'
            : 'bg-blue-50 text-blue-700',
    })),
    ...recentPayments.slice(0, 4).map((payment) => {
      const invoice = documents.find((document) => document.id === payment.documentId)
      return {
        icon: Wallet,
        label: `Pembayaran ${formatRupiah(payment.amount)} diterima`,
        meta: invoice?.number || 'Invoice',
        onOpen: () => {
          if (invoice) onOpenDocument(invoice.id)
        },
        sortKey: payment.updatedAt || payment.createdAt || payment.date,
        status: undefined,
        time: formatDate(payment.date),
        tone: 'bg-brand-50 text-brand-700',
      }
    }),
  ].sort((first, second) => second.sortKey.localeCompare(first.sortKey)).slice(0, 3)
  const profileComplete = Boolean(businessProfile.name && businessProfile.phone)
  const collectionSummaryTitle = monthlyInvoices.length
    ? `${formatPlainNumber(monthlyPaidInvoices.length)} dari ${formatPlainNumber(monthlyInvoices.length)} invoice bulan ini sudah lunas`
    : 'Belum ada invoice bulan ini'
  const collectionSummaryDescription = monthlyInvoices.length
    ? `Total piutang aktif saat ini ${formatRupiah(outstandingTotal)}`
    : 'Buat invoice pertama saat pekerjaan sudah siap ditagihkan.'

  const metrics = [
    {
      label: 'Penawaran Bulan Ini',
      value: formatRupiah(monthlyQuoteTotal),
      detail: `${formatPlainNumber(monthlyQuotes.length)} dokumen bulan ini`,
      icon: FileText,
      tone: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Tagihan Bulan Ini',
      value: formatRupiah(monthlyInvoiceTotal),
      detail: `${formatPlainNumber(monthlyInvoices.length)} invoice bulan ini`,
      icon: CreditCard,
      tone: 'bg-brand-50 text-brand-700',
    },
    {
      label: 'Sudah Dibayar',
      value: formatRupiah(monthlyPaymentTotal),
      detail: monthlyInvoiceTotal ? `${collectionRate}% dari tagihan bulan ini` : 'Belum ada tagihan bulan ini',
      icon: Wallet,
      tone: 'bg-brand-50 text-brand-700',
    },
    {
      label: 'Belum Dibayar',
      value: formatRupiah(outstandingTotal),
      detail: `${formatPlainNumber(unpaidInvoices.length)} invoice belum lunas`,
      icon: Bell,
      tone: 'bg-amber-50 text-amber-700',
    },
  ]

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
          <CalendarClock className="h-4 w-4 text-brand-700" aria-hidden="true" />
          {currentMonthLabel}
        </span>
      </div>

      {!profileComplete ? (
        <div className="panel flex flex-col gap-4 border-amber-200 bg-amber-50 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-amber-700">Profil usaha belum lengkap</p>
            <h2 className="mt-1 text-xl font-bold tracking-normal">Isi nama usaha dan WhatsApp dulu</h2>
            <p className="mt-1 text-sm text-amber-800/80">
              Dokumen tetap bisa dibuat, tetapi preview akan memakai placeholder sampai profil diisi.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('settings')}>
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Atur Profil
          </button>
        </div>
      ) : null}

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <div key={metric.label} className="panel p-3 sm:p-4">
              <div className="flex items-start gap-3 sm:items-center sm:gap-4">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-14 sm:w-14 ${metric.tone}`}>
                  <Icon className="h-4 w-4 sm:h-7 sm:w-7" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-500 sm:text-sm">{metric.label}</p>
                  <p className="mt-0.5 break-words text-lg font-bold tracking-normal text-slate-950 sm:mt-1 sm:text-2xl">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-400">{metric.detail}</p>
                </div>
              </div>
            </div>
          )
        })}
      </section>

      <section className="panel p-4 text-center sm:p-5">
        <div className="mx-auto flex max-w-xl flex-col items-center">
          <div
            className="relative h-36 w-36 rounded-full sm:h-40 sm:w-40"
            style={{
              background: `conic-gradient(#1E8A4C ${collectionRate * 3.6}deg, #E5E7EB 0deg)`,
            }}
          >
            <div className="absolute inset-3 flex flex-col items-center justify-center rounded-full bg-white">
              <span className="text-[32px] font-bold leading-none text-brand-700 sm:text-4xl">{collectionRate}%</span>
              <span className="mt-0.5 text-[11px] font-semibold text-slate-500">terbayar</span>
            </div>
          </div>
          <h2 className="mt-3 text-base font-bold tracking-normal text-slate-950 sm:text-lg">{collectionSummaryTitle}</h2>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">{collectionSummaryDescription}</p>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${collectionRate}%` }} />
          </div>
          <div className="mt-3 grid w-full grid-cols-3 gap-2">
            <CollectionStatusMini label="Lunas" tone="brand" value={monthlyPaidInvoices.length} />
            <CollectionStatusMini label="Belum" tone="amber" value={unpaidInvoices.length} />
            <CollectionStatusMini label="Tempo" tone="red" value={dueSoon.length} />
          </div>
          <button type="button" className="btn btn-secondary mt-3 w-full sm:w-auto" onClick={() => onNavigate('reports')}>
            Lihat Detail
          </button>
        </div>
      </section>

      <section className="panel p-4 sm:p-5">
        <h2 className="mb-3 text-base font-bold tracking-normal sm:mb-4 sm:text-lg">Aksi Cepat</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <HomeActionTile icon={CreditCard} label="Buat Invoice" onClick={() => onCreate('invoice')} primary />
          <HomeActionTile icon={FileText} label="Buat Quote" onClick={() => onCreate('quote')} />
          <HomeActionTile icon={UserPlus} label="Tambah Pelanggan" onClick={() => onNavigate('customers')} />
          <HomeActionTile icon={BarChart3} label="Lihat Laporan" onClick={() => onNavigate('reports')} />
        </div>
      </section>

      <section className="panel overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
          <h2 className="text-lg font-bold tracking-normal">Perlu Perhatian</h2>
          <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => onNavigate('reports')}>
            Lihat semua
          </button>
        </div>
        {attentionItems.length ? (
          <div className="divide-y divide-slate-100">
            {attentionItems.map((item) => (
              <HomeListRow
                key={`${item.label}-${item.meta}`}
                icon={item.icon}
                label={item.label}
                meta={item.meta}
                status={item.status}
                tone={item.tone}
                onOpen={item.onOpen}
              />
            ))}
          </div>
        ) : (
          <p className="p-5 text-sm text-slate-500">Belum ada pekerjaan yang perlu ditindaklanjuti.</p>
        )}
      </section>

      <section className="panel overflow-hidden p-0">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5">
          <h2 className="text-lg font-bold tracking-normal">Aktivitas Terbaru</h2>
          <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => onNavigate('documents')}>
            Lihat semua
          </button>
        </div>
        {activityItems.length ? (
          <div className="divide-y divide-slate-100">
            {activityItems.map((item) => (
              <HomeActivityRow
                key={`${item.label}-${item.time}`}
                icon={item.icon}
                label={item.label}
                meta={item.meta}
                onOpen={item.onOpen}
                status={item.status}
                time={item.time}
                tone={item.tone}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={FileText}
            title="Belum ada dokumen"
            description="Buat penawaran pertama, lalu konversi menjadi invoice saat pelanggan setuju."
            actionLabel="Buat Penawaran"
            onAction={() => onCreate('quote')}
          />
        )}
      </section>
    </div>
  )
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-2.5 sm:p-3">
      <p className="text-[11px] font-semibold uppercase tracking-normal text-slate-500 sm:text-xs">{label}</p>
      <p className="mt-0.5 text-base font-bold sm:mt-1 sm:text-lg">{value}</p>
    </div>
  )
}

function CollectionStatusMini({
  label,
  tone,
  value,
}: {
  label: string
  tone: 'amber' | 'brand' | 'red'
  value: number
}) {
  const toneClass = {
    amber: 'bg-amber-50 text-amber-700',
    brand: 'bg-brand-50 text-brand-700',
    red: 'bg-red-50 text-red-700',
  }[tone]

  return (
    <div className={`rounded-lg px-2 py-2 ${toneClass}`}>
      <p className="text-base font-bold leading-tight">{formatPlainNumber(value)}</p>
      <p className="text-[11px] font-semibold leading-tight">{label}</p>
    </div>
  )
}

function HomeActionTile({
  icon: Icon,
  label,
  onClick,
  primary = false,
}: {
  icon: typeof FileText
  label: string
  onClick: () => void
  primary?: boolean
}) {
  return (
    <button
      type="button"
      className={`flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border p-2.5 text-center text-xs font-bold leading-tight transition sm:min-h-24 sm:gap-3 sm:p-4 sm:text-base ${
        primary
          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
          : 'border-brand-100 bg-brand-50/50 text-brand-700 hover:bg-brand-50'
      }`}
      onClick={onClick}
    >
      <Icon className="h-5 w-5 sm:h-8 sm:w-8" aria-hidden="true" />
      {label}
    </button>
  )
}

function HomeListRow({
  icon: Icon,
  label,
  meta,
  onOpen,
  status,
  tone,
}: {
  icon: typeof FileText
  label: string
  meta: string
  onOpen: () => void
  status: string
  tone: 'amber' | 'red'
}) {
  const toneClass =
    tone === 'red'
      ? 'bg-red-50 text-red-700'
      : 'bg-amber-50 text-amber-700'

  return (
    <button
      type="button"
      className="flex w-full items-center gap-2.5 p-3 text-left transition hover:bg-slate-50 sm:gap-4 sm:p-4"
      onClick={onOpen}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 ${toneClass}`}>
        <Icon className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-tight text-slate-950 sm:text-base">{label}</span>
        <span className="block break-words text-xs text-slate-500 sm:text-sm">{meta}</span>
      </span>
      <span className="hidden sm:inline-flex">
        <StatusBadge label={status} status={tone === 'red' ? 'jatuh_tempo' : 'belum_bayar'} />
      </span>
      <span className="text-xl text-slate-400">&gt;</span>
    </button>
  )
}

function HomeActivityRow({
  icon: Icon,
  label,
  meta,
  onOpen,
  status,
  time,
  tone,
}: {
  icon: typeof FileText
  label: string
  meta: string
  onOpen: () => void
  status?: DocumentStatus
  time: string
  tone: string
}) {
  return (
    <button
      type="button"
      className="flex w-full items-center gap-2.5 p-3 text-left transition hover:bg-slate-50 sm:gap-4 sm:p-4"
      style={status ? { borderLeft: `3px solid ${getStatusAccentColor(status)}` } : undefined}
      onClick={onOpen}
    >
      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 ${tone}`}>
        <Icon className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold leading-tight text-slate-950 sm:text-base">{label}</span>
        <span className="block break-words text-xs text-slate-500 sm:text-sm">{meta}</span>
      </span>
      <span className="hidden text-sm font-semibold text-slate-500 sm:inline">{time}</span>
      <span className="text-xl text-slate-400">&gt;</span>
    </button>
  )
}

function ReportFollowUpLine({
  icon: Icon,
  label,
  tone,
  value,
}: {
  icon: typeof FileText
  label: string
  tone: 'amber' | 'brand' | 'red'
  value: number
}) {
  const toneClass = {
    amber: 'border-amber-400 bg-amber-50 text-amber-700',
    brand: 'border-brand-600 bg-brand-50 text-brand-700',
    red: 'border-red-500 bg-red-50 text-red-700',
  }[tone]

  return (
    <div className={`flex items-center justify-between gap-3 rounded-lg border-l-[3px] p-3 ${toneClass}`}>
      <span className="flex items-center gap-2 text-sm font-bold text-slate-700">
        <Icon className="h-4 w-4" aria-hidden="true" />
        {label}
      </span>
      <span className="text-lg font-bold tracking-normal">{formatPlainNumber(value)}</span>
    </div>
  )
}

interface DocumentsScreenProps {
  customers: Map<string, Customer>
  documents: BusinessDocument[]
  payments: Payment[]
  onConvert: (document: BusinessDocument) => void
  onCreate: (type: DocumentType) => void
  onDuplicate: (document: BusinessDocument) => void
  onEdit: (document: BusinessDocument) => void
  onOpen: (documentId: string) => void
  onPayment: (document: BusinessDocument) => void
}

function DocumentsScreen({
  customers,
  documents,
  payments,
  onConvert,
  onCreate,
  onDuplicate,
  onEdit,
  onOpen,
  onPayment,
}: DocumentsScreenProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<'all' | DocumentType | 'due' | 'unpaid' | 'paid' | 'archived'>('all')
  const [status, setStatus] = useState<'all' | DocumentStatus>('all')

  const activeDocuments = documents.filter((document) => !document.archivedAt)
  const documentStats = [
    {
      icon: FileText,
      label: 'Semua',
      tone: 'bg-slate-100 text-slate-600',
      value: activeDocuments.length,
    },
    {
      icon: FileText,
      label: 'Penawaran',
      tone: 'bg-indigo-50 text-indigo-700',
      value: activeDocuments.filter((document) => document.type === 'quote').length,
    },
    {
      icon: CreditCard,
      label: 'Invoice',
      tone: 'bg-brand-50 text-brand-700',
      value: activeDocuments.filter((document) => document.type === 'invoice').length,
    },
    {
      icon: Receipt,
      label: 'Kwitansi',
      tone: 'bg-orange-50 text-orange-700',
      value: activeDocuments.filter((document) => document.type === 'receipt').length,
    },
  ]
  const statusFilterOptions =
    filter === 'quote' || filter === 'invoice' || filter === 'receipt'
      ? getStatusOptions(filter, status === 'all' ? STATUS_OPTIONS[filter][0] : status)
      : filter === 'due' || filter === 'unpaid' || filter === 'paid'
        ? getStatusOptions('invoice', status === 'all' ? 'unpaid' : status)
        : (Object.keys(STATUS_LABEL) as DocumentStatus[])
  const normalizedQuery = query.trim().toLowerCase()
  const emptyActionType: DocumentType =
    filter === 'quote' || filter === 'receipt' ? filter : filter === 'all' ? 'quote' : 'invoice'
  const filteredDocuments = documents.filter((document) => {
    if (filter === 'archived' && !document.archivedAt) return false
    if (filter !== 'archived' && document.archivedAt) return false

    const customer = customers.get(document.customerId)
    const searchable = [
      document.number,
      DOCUMENT_LABEL[document.type],
      STATUS_LABEL[document.status],
      customer?.name,
      customer?.companyName,
      customer?.phone,
      document.manualPayerName,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    const matchesQuery = searchable.includes(normalizedQuery)
    const matchesStatus = status === 'all' || document.status === status
    const matchesFilter =
      filter === 'all' ||
      document.type === filter ||
      (filter === 'due' &&
        document.type === 'invoice' &&
        Boolean(document.dueDate) &&
        document.dueDate <= todayISO() &&
        document.remainingAmount > 0) ||
      (filter === 'unpaid' && document.type === 'invoice' && document.remainingAmount > 0) ||
      (filter === 'paid' && document.type === 'invoice' && document.remainingAmount === 0) ||
      (filter === 'archived' && Boolean(document.archivedAt))

    return matchesQuery && matchesStatus && matchesFilter
  }).sort((first, second) => {
    if (filter === 'due' || filter === 'unpaid') {
      const firstDue = first.dueDate || '9999-12-31'
      const secondDue = second.dueDate || '9999-12-31'
      const dueCompare = firstDue.localeCompare(secondDue)
      if (dueCompare !== 0) return dueCompare
    }

    return (second.updatedAt || second.createdAt).localeCompare(first.updatedAt || first.createdAt)
  })

  const exportCsv = async () => {
    const file = new File([buildDocumentsCsv(filteredDocuments, customers)], `aman-invoice-dokumen-${todayISO()}.csv`, {
      type: 'text/csv;charset=utf-8',
    })
    try {
      await saveOrDownloadFile(file)
    } catch {
      window.alert('Export CSV dokumen gagal.')
    }
  }

  const filterItems: Array<{ id: typeof filter; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'quote', label: 'Penawaran' },
    { id: 'invoice', label: 'Invoice' },
    { id: 'receipt', label: 'Kwitansi' },
    { id: 'due', label: 'Lewat Tempo' },
    { id: 'unpaid', label: 'Belum Lunas' },
    { id: 'paid', label: 'Lunas' },
    { id: 'archived', label: 'Arsip' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => onCreate('quote')}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Buat Dokumen
        </button>
      </div>

      <section className="panel p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="field pl-9"
              placeholder="Cari nomor dokumen atau pelanggan"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <label className="relative">
            <ListFilter className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <select
              className="field pl-9 font-semibold"
              value={status}
              onChange={(event) => setStatus(event.target.value as typeof status)}
            >
              <option value="all">Semua status</option>
              {statusFilterOptions.map((key) => (
                <option key={key} value={key}>
                  {STATUS_LABEL[key]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {documentStats.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.label}
                type="button"
                className="rounded-lg border border-slate-200 bg-white p-3 text-left transition hover:border-brand-200 hover:bg-brand-50/30 sm:p-4"
                onClick={() => {
                  setFilter(
                    item.label === 'Penawaran'
                      ? 'quote'
                      : item.label === 'Invoice'
                        ? 'invoice'
                        : item.label === 'Kwitansi'
                          ? 'receipt'
                          : 'all',
                  )
                  setStatus('all')
                }}
              >
                <div className="flex items-center gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg sm:h-12 sm:w-12 ${item.tone}`}>
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-bold text-slate-600 sm:text-sm">{item.label}</span>
                    <span className="mt-1 block text-xl font-bold text-slate-950 sm:text-2xl">
                      {formatPlainNumber(item.value)}
                    </span>
                    <span className="text-xs text-slate-500 sm:text-sm">Dokumen</span>
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        <div className="scroll-hide mt-4 flex gap-2 overflow-x-auto pb-1">
          {filterItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold sm:text-sm ${
                filter === item.id
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
              onClick={() => {
                setFilter(item.id)
                setStatus('all')
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-500">
          {formatPlainNumber(filteredDocuments.length)} dokumen ditampilkan, urutan paling baru atau paling perlu
          ditindaklanjuti.
        </p>
      </section>

      <section className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-normal">Daftar Dokumen</h2>
          <p className="text-sm text-slate-500">
            {formatPlainNumber(filteredDocuments.length)} dokumen siap dibuka, diedit, atau dibagikan.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={!filteredDocuments.length}
          onClick={() => void exportCsv()}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export CSV
        </button>
      </section>

      {filteredDocuments.length ? (
        <div className="space-y-3">
          {filteredDocuments.map((document) => (
            <DocumentRow
              key={document.id}
              customer={customers.get(document.customerId)}
              document={document}
              payments={payments.filter((payment) => payment.documentId === document.id)}
              onConvert={() => onConvert(document)}
              onDuplicate={() => onDuplicate(document)}
              onEdit={() => onEdit(document)}
              onOpen={() => onOpen(document.id)}
              onPayment={() => onPayment(document)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={ListFilter}
          title="Tidak ada dokumen yang cocok"
          description="Ubah filter atau buat dokumen baru untuk mulai mencatat administrasi usaha."
          actionLabel={`Buat ${DOCUMENT_LABEL[emptyActionType]}`}
          onAction={() => onCreate(emptyActionType)}
        />
      )}
    </div>
  )
}

function DocumentRow({
  customer,
  document,
  payments,
  onConvert,
  onDuplicate,
  onEdit,
  onOpen,
  onPayment,
}: {
  customer?: Customer
  document: BusinessDocument
  payments: Payment[]
  onConvert: () => void
  onDuplicate: () => void
  onEdit: () => void
  onOpen: () => void
  onPayment: () => void
}) {
  const iconTone =
    document.type === 'quote'
      ? 'bg-blue-50 text-blue-700'
      : document.type === 'invoice'
        ? 'bg-violet-50 text-violet-700'
        : 'bg-orange-50 text-orange-700'
  const RowIcon = document.type === 'invoice' ? CreditCard : document.type === 'receipt' ? Receipt : FileText
  const borderColor = getStatusAccentColor(document.status)

  return (
    <article className="panel overflow-hidden p-0" style={{ borderLeft: `3px solid ${borderColor}` }}>
      <div className="grid gap-2.5 p-3 md:grid-cols-[auto_auto_minmax(0,1fr)_minmax(160px,auto)_auto] md:items-center md:gap-3 md:p-4">
        <span className="hidden h-5 w-5 rounded border border-slate-300 bg-white md:block" aria-hidden="true" />
        <button
          type="button"
          className={`flex h-10 w-10 items-center justify-center rounded-lg sm:h-14 sm:w-14 ${iconTone}`}
          onClick={onOpen}
        >
          <RowIcon className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
        </button>
        <button type="button" className="min-w-0 text-left" onClick={onOpen}>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <h3 className="text-base font-bold leading-tight tracking-normal text-slate-950 sm:text-lg">{document.number}</h3>
            <StatusBadge status={document.status} />
            {document.archivedAt ? (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                Diarsipkan
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 break-words text-xs text-slate-500 sm:mt-1 sm:text-sm">
            {customer?.name || document.manualPayerName || 'Pelanggan'} - {formatDate(document.date)}
          </p>
          {document.type === 'invoice' ? (
            <p className="mt-1 text-xs text-slate-500">
              Terbayar {formatRupiah(payments.reduce((total, payment) => total + payment.amount, 0))} - Sisa{' '}
              {formatRupiah(document.remainingAmount)}
            </p>
          ) : null}
        </button>
        <button type="button" className="text-left md:text-right" onClick={onOpen}>
          <span className="block text-xs font-semibold text-slate-500 sm:text-sm">{DOCUMENT_LABEL[document.type]}</span>
          <span className="mt-0.5 block text-xl font-bold tracking-normal text-brand-700 sm:mt-1 sm:text-2xl">
            {formatRupiah(document.grandTotal)}
          </span>
        </button>
        <button type="button" className="hidden text-2xl text-slate-400 md:block" onClick={onOpen}>
          &gt;
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 px-3 py-2 sm:gap-2 sm:px-4 sm:py-3">
        <button type="button" className="btn btn-secondary" onClick={onEdit}>
          <Edit3 className="h-4 w-4" aria-hidden="true" />
          Edit
        </button>
        <button type="button" className="btn btn-secondary" onClick={onDuplicate}>
          <Copy className="h-4 w-4" aria-hidden="true" />
          Duplikat
        </button>
        {document.type === 'quote' && document.status !== 'converted' && !document.archivedAt ? (
          <button type="button" className="btn btn-secondary" onClick={onConvert}>
            Jadi Invoice
          </button>
        ) : null}
        {document.type === 'invoice' &&
        document.status !== 'paid' &&
        document.status !== 'cancelled' &&
        !document.archivedAt ? (
          <button type="button" className="btn btn-primary" onClick={onPayment}>
            <Wallet className="h-4 w-4" aria-hidden="true" />
            Bayar
          </button>
        ) : null}
      </div>
    </article>
  )
}

interface CustomersScreenProps {
  customers: Customer[]
  documents: BusinessDocument[]
  items: CatalogItem[]
  onOpenDocument: (documentId: string) => void
  saveCatalogItem: (input: CatalogItemFormState, id?: string) => Promise<CatalogItem>
  saveCustomer: (input: CustomerFormState, id?: string) => Promise<Customer>
}

interface CustomerFormState {
  name: string
  companyName: string
  phone: string
  email: string
  address: string
  notes: string
}

interface CatalogItemFormState {
  name: string
  type: ItemType
  unit: string
  defaultPrice: number
  description: string
}

const emptyCustomerForm: CustomerFormState = {
  name: '',
  companyName: '',
  phone: '',
  email: '',
  address: '',
  notes: '',
}

const emptyItemForm: CatalogItemFormState = {
  name: '',
  type: 'service',
  unit: 'jasa',
  defaultPrice: 0,
  description: '',
}

function CustomersScreen({
  customers,
  documents,
  items,
  onOpenDocument,
  saveCatalogItem,
  saveCustomer,
}: CustomersScreenProps) {
  const [customerForm, setCustomerForm] = useState<CustomerFormState>(emptyCustomerForm)
  const [editingCustomerId, setEditingCustomerId] = useState<string | undefined>()
  const [itemForm, setItemForm] = useState<CatalogItemFormState>(emptyItemForm)
  const [editingItemId, setEditingItemId] = useState<string | undefined>()
  const [query, setQuery] = useState('')
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | undefined>()
  const [customerSection, setCustomerSection] = useState<'customers' | 'items'>('customers')
  const [customerFilter, setCustomerFilter] = useState<'all' | 'active' | 'inactive' | 'top'>('all')
  const [showCustomerForm, setShowCustomerForm] = useState(false)
  const [showItemForm, setShowItemForm] = useState(false)

  const submitCustomer = async (event: FormEvent) => {
    event.preventDefault()
    if (!customerForm.name.trim()) return
    const savedCustomer = await saveCustomer(customerForm, editingCustomerId)
    setSelectedCustomerId(savedCustomer.id)
    setCustomerForm(emptyCustomerForm)
    setEditingCustomerId(undefined)
    setShowCustomerForm(false)
  }

  const submitItem = async (event: FormEvent) => {
    event.preventDefault()
    if (!itemForm.name.trim()) return
    await saveCatalogItem(itemForm, editingItemId)
    setItemForm(emptyItemForm)
    setEditingItemId(undefined)
    setShowItemForm(false)
  }

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId)
  const selectedCustomerDocuments = selectedCustomer
    ? documents.filter((document) => document.customerId === selectedCustomer.id)
    : []
  const selectedCustomerSubtitle =
    selectedCustomer && [selectedCustomer.companyName, selectedCustomer.phone, selectedCustomer.email].filter(Boolean).join(' - ')
  const editingCustomer = editingCustomerId
    ? customers.find((customer) => customer.id === editingCustomerId)
    : undefined
  const editingCustomerDocuments = editingCustomer
    ? documents.filter((document) => document.customerId === editingCustomer.id)
    : []
  const getCustomerFinancialDocuments = (customerId: string) =>
    documents.filter((document) => document.customerId === customerId && document.status !== 'cancelled')
  const customersWithDocuments = customers.filter((customer) =>
    documents.some((document) => document.customerId === customer.id),
  )
  const topCustomerCount = customers.filter((customer) => {
    const customerDocuments = getCustomerFinancialDocuments(customer.id)
    return customerDocuments.reduce((total, document) => total + document.grandTotal, 0) > 0
  }).length
  const filteredCustomers = customers.filter((customer) => {
    const customerDocuments = documents.filter((document) => document.customerId === customer.id)
    const customerFinancialDocuments = getCustomerFinancialDocuments(customer.id)
    const hasTransactions = customerDocuments.length > 0
    const hasValue = customerFinancialDocuments.reduce((total, document) => total + document.grandTotal, 0) > 0
    const matchesQuery = [customer.name, customer.companyName, customer.phone, customer.email]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase())
    const matchesFilter =
      customerFilter === 'all' ||
      (customerFilter === 'active' && hasTransactions) ||
      (customerFilter === 'inactive' && !hasTransactions) ||
      (customerFilter === 'top' && hasValue)

    return matchesQuery && matchesFilter
  })
  const customerFilterItems: Array<{ id: typeof customerFilter; label: string }> = [
    { id: 'all', label: 'Semua' },
    { id: 'active', label: 'Aktif' },
    { id: 'inactive', label: 'Belum Ada Transaksi' },
    { id: 'top', label: 'Pelanggan Utama' },
  ]
  const customerStats = [
    {
      icon: Users,
      label: 'Total Pelanggan',
      tone: 'bg-brand-50 text-brand-700',
      value: customers.length,
      detail: 'Semua waktu',
    },
    {
      icon: Building2,
      label: 'Pelanggan Aktif',
      tone: 'bg-blue-50 text-blue-700',
      value: customersWithDocuments.length,
      detail: 'Memiliki transaksi',
    },
    {
      icon: FileText,
      label: 'Belum Ada Transaksi',
      tone: 'bg-violet-50 text-violet-700',
      value: customers.length - customersWithDocuments.length,
      detail: 'Belum pernah order',
    },
    {
      icon: Crown,
      label: 'Pelanggan Utama',
      tone: 'bg-amber-50 text-amber-700',
      value: topCustomerCount,
      detail: 'Punya nilai transaksi',
    },
  ]

  useEffect(() => {
    if (!showCustomerForm && !showItemForm && !selectedCustomerId) return undefined

    const handleBackRequest = (event: Event) => {
      markBackRequestHandled(event)

      if (showCustomerForm) {
        setEditingCustomerId(undefined)
        setCustomerForm(emptyCustomerForm)
        setShowCustomerForm(false)
        return
      }

      if (showItemForm) {
        setEditingItemId(undefined)
        setItemForm(emptyItemForm)
        setShowItemForm(false)
        return
      }

      setSelectedCustomerId(undefined)
    }

    window.addEventListener(INTERNAL_BACK_REQUEST_EVENT, handleBackRequest)

    return () => {
      window.removeEventListener(INTERNAL_BACK_REQUEST_EVENT, handleBackRequest)
    }
  }, [selectedCustomerId, showCustomerForm, showItemForm])

  const editCustomer = (customer: Customer) => {
    setCustomerSection('customers')
    setShowCustomerForm(true)
    setEditingCustomerId(customer.id)
    setSelectedCustomerId(customer.id)
    setCustomerForm({
      name: customer.name,
      companyName: customer.companyName,
      phone: customer.phone,
      email: customer.email,
      address: customer.address,
      notes: customer.notes,
    })
  }

  const editItem = (item: CatalogItem) => {
    setCustomerSection('items')
    setShowItemForm(true)
    setEditingItemId(item.id)
    setItemForm({
      name: item.name,
      type: item.type,
      unit: item.unit,
      defaultPrice: item.defaultPrice,
      description: item.description,
    })
  }

  const exportCustomersCsv = async () => {
    const file = new File([buildCustomersCsv(filteredCustomers, documents)], `aman-invoice-pelanggan-${todayISO()}.csv`, {
      type: 'text/csv;charset=utf-8',
    })
    try {
      await saveOrDownloadFile(file)
    } catch {
      window.alert('Export CSV pelanggan gagal.')
    }
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${
            customerSection === 'customers'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
          }`}
          onClick={() => setCustomerSection('customers')}
        >
          <Users className="h-4 w-4" aria-hidden="true" />
          Pelanggan ({formatPlainNumber(customers.length)})
        </button>
        <button
          type="button"
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition ${
            customerSection === 'items'
              ? 'bg-brand-600 text-white shadow-sm'
              : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
          }`}
          onClick={() => setCustomerSection('items')}
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          Item ({formatPlainNumber(items.length)})
        </button>
      </section>

      {customerSection === 'customers' ? (
        <section className="space-y-5">
          <section className="panel p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-normal">Pelanggan</h2>
                <p className="text-sm text-slate-500">Simpan kontak agar quote, invoice, dan reminder lebih cepat.</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    className="field pl-9"
                    placeholder="Cari pelanggan"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setEditingCustomerId(undefined)
                    setCustomerForm(emptyCustomerForm)
                    setShowCustomerForm(true)
                  }}
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Tambah
                </button>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {customerStats.map((item) => {
              const Icon = item.icon
              return (
                <div key={item.label} className="panel p-3 sm:p-4">
                  <div className="flex items-start gap-3 sm:items-center sm:gap-4">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-14 sm:w-14 ${item.tone}`}>
                      <Icon className="h-4 w-4 sm:h-7 sm:w-7" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-600 sm:text-sm">{item.label}</p>
                      <p className="mt-0.5 text-lg font-bold tracking-normal text-slate-950 sm:mt-2 sm:text-2xl">
                        {formatPlainNumber(item.value)}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-slate-400">{item.detail}</p>
                    </div>
                  </div>
                </div>
              )
            })}
          </section>

          <section className="panel flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="scroll-hide flex gap-2 overflow-x-auto pb-1 lg:pb-0">
              {customerFilterItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold sm:px-4 sm:py-2 sm:text-sm ${
                    customerFilter === item.id
                      ? 'border-brand-600 bg-brand-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                  onClick={() => setCustomerFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary w-full lg:w-auto"
              disabled={!filteredCustomers.length}
              onClick={() => void exportCustomersCsv()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
          </section>

          <section className="panel p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-normal">Daftar Pelanggan</h2>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-bold text-brand-700">
                {formatPlainNumber(filteredCustomers.length)} tampil
              </span>
            </div>
            {filteredCustomers.length ? (
              <div className="overflow-hidden rounded-lg border border-slate-200">
                {filteredCustomers.map((customer) => {
                  const customerDocuments = documents.filter((document) => document.customerId === customer.id)
                  const invoiceBalance = customerDocuments
                    .filter((document) => document.type === 'invoice' && document.status !== 'cancelled')
                    .reduce((total, document) => total + document.remainingAmount, 0)
                  const isActive = customerDocuments.length > 0

                  return (
                    <article key={customer.id} className="border-b border-slate-100 last:border-b-0">
                      <div className="grid gap-2.5 p-3 md:grid-cols-[auto_minmax(0,1fr)_minmax(220px,auto)_auto] md:items-center md:gap-4 md:p-4">
                        <button type="button" onClick={() => setSelectedCustomerId(customer.id)}>
                          <CustomerAvatar name={customer.name} size={44} />
                        </button>
                        <button type="button" className="min-w-0 text-left" onClick={() => setSelectedCustomerId(customer.id)}>
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <h3 className="text-sm font-bold leading-tight text-slate-950 sm:text-base">{customer.name}</h3>
                            <StatusBadge status={isActive ? 'aktif' : 'belum_ada_transaksi'} />
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 sm:mt-1 sm:text-sm">{customer.companyName || 'Pelanggan'}</p>
                          <p className="mt-0.5 text-xs font-semibold text-slate-400 sm:mt-1">
                            {customerDocuments.length} dokumen - Piutang {formatRupiah(invoiceBalance)}
                          </p>
                        </button>
                        <div className="space-y-1 text-xs text-slate-600 sm:space-y-2 sm:text-sm">
                          <p className="flex items-center gap-2">
                            <MessageCircle className="h-4 w-4 text-brand-700" aria-hidden="true" />
                            {customer.phone || 'WhatsApp belum diisi'}
                          </p>
                          <p className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            {customer.email || 'Email belum diisi'}
                          </p>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button type="button" className="icon-btn" title="Edit pelanggan" aria-label="Edit pelanggan" onClick={() => editCustomer(customer)}>
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="text-2xl text-slate-400"
                            onClick={() => setSelectedCustomerId(customer.id)}
                          >
                            &gt;
                          </button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                icon={Users}
                title={query || customerFilter !== 'all' ? 'Tidak ada pelanggan yang cocok' : 'Belum ada pelanggan'}
                description={
                  query || customerFilter !== 'all'
                    ? 'Ubah pencarian atau filter untuk melihat pelanggan lain.'
                    : 'Tambah pelanggan agar dokumen berikutnya bisa dibuat lebih cepat.'
                }
                actionLabel="Tambah Pelanggan"
                onAction={() => setShowCustomerForm(true)}
              />
            )}
          </section>

          {selectedCustomer ? (
            <SettingsBottomSheet
              open={Boolean(selectedCustomer) && !showCustomerForm}
              title="Detail Pelanggan"
              subtitle={selectedCustomerSubtitle || 'Ringkasan pelanggan dan riwayat dokumen.'}
              onClose={() => setSelectedCustomerId(undefined)}
            >
              <CustomerDetailPanel
                customer={selectedCustomer}
                documents={selectedCustomerDocuments}
                onClose={() => setSelectedCustomerId(undefined)}
                onEdit={() => editCustomer(selectedCustomer)}
                onOpenDocument={(documentId) => {
                  setSelectedCustomerId(undefined)
                  onOpenDocument(documentId)
                }}
                showClose={false}
                surface="sheet"
              />
            </SettingsBottomSheet>
          ) : null}

          <SettingsBottomSheet
            open={showCustomerForm}
            title={editingCustomerId ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
            subtitle="Data ini dipakai otomatis saat membuat quote, invoice, dan reminder."
            onClose={() => {
              setEditingCustomerId(undefined)
              setCustomerForm(emptyCustomerForm)
              setShowCustomerForm(false)
            }}
          >
            {editingCustomer ? (
              <CustomerEditorSummary customer={editingCustomer} documents={editingCustomerDocuments} />
            ) : (
              <div className="mb-4 rounded-lg border border-brand-100 bg-brand-50 p-3 text-sm text-brand-800">
                Isi data dasar pelanggan. Detail transaksi akan muncul setelah pelanggan memiliki dokumen.
              </div>
            )}
            <form className="space-y-4" onSubmit={(event) => void submitCustomer(event)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField
                  label="Nama pelanggan"
                  required
                  value={customerForm.name}
                  onChange={(value) => setCustomerForm({ ...customerForm, name: value })}
                />
                <TextField
                  label="Nama usaha"
                  value={customerForm.companyName}
                  onChange={(value) => setCustomerForm({ ...customerForm, companyName: value })}
                />
                <TextField
                  label="Nomor WhatsApp"
                  value={customerForm.phone}
                  onChange={(value) => setCustomerForm({ ...customerForm, phone: value })}
                />
                <TextField
                  label="Email"
                  type="email"
                  value={customerForm.email}
                  onChange={(value) => setCustomerForm({ ...customerForm, email: value })}
                />
                <label className="sm:col-span-2">
                  <span className="label">Alamat</span>
                  <textarea
                    className="field min-h-20"
                    value={customerForm.address}
                    onChange={(event) => setCustomerForm({ ...customerForm, address: event.target.value })}
                  />
                </label>
                <label className="sm:col-span-2">
                  <span className="label">Catatan</span>
                  <textarea
                    className="field min-h-20"
                    value={customerForm.notes}
                    onChange={(event) => setCustomerForm({ ...customerForm, notes: event.target.value })}
                  />
                </label>
              </div>
              <button type="submit" className="btn btn-primary w-full sm:w-auto">
                <Save className="h-4 w-4" aria-hidden="true" />
                Simpan Pelanggan
              </button>
            </form>
          </SettingsBottomSheet>
        </section>
      ) : (
        <section className="space-y-5">
          <section className="panel p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold tracking-normal">Item Barang & Jasa</h2>
                <p className="text-sm text-slate-500">Simpan item yang sering dipakai agar input dokumen lebih cepat.</p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setEditingItemId(undefined)
                  setItemForm(emptyItemForm)
                  setShowItemForm(true)
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Tambah Item
              </button>
            </div>
          </section>

          {showItemForm ? (
            <form className="panel space-y-4 p-5" onSubmit={(event) => void submitItem(event)}>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold tracking-normal">{editingItemId ? 'Edit Item' : 'Tambah Item'}</h2>
                  <p className="text-sm text-slate-500">Barang atau jasa ini bisa dipilih saat membuat dokumen.</p>
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  title="Tutup form"
                  aria-label="Tutup form"
                  onClick={() => {
                    setEditingItemId(undefined)
                    setItemForm(emptyItemForm)
                    setShowItemForm(false)
                  }}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <TextField
                label="Nama item"
                required
                value={itemForm.name}
                onChange={(value) => setItemForm({ ...itemForm, name: value })}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <label>
                  <span className="label">Kategori</span>
                  <select
                    className="field"
                    value={itemForm.type}
                    onChange={(event) => setItemForm({ ...itemForm, type: event.target.value as ItemType })}
                  >
                    <option value="service">Jasa</option>
                    <option value="product">Barang</option>
                  </select>
                </label>
                <TextField
                  label="Satuan"
                  value={itemForm.unit}
                  onChange={(value) => setItemForm({ ...itemForm, unit: value })}
                />
                <NumberField
                  label="Harga default"
                  value={itemForm.defaultPrice}
                  onChange={(value) => setItemForm({ ...itemForm, defaultPrice: value })}
                />
              </div>
              <label>
                <span className="label">Deskripsi</span>
                <textarea
                  className="field min-h-20"
                  value={itemForm.description}
                  onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })}
                />
              </label>
              <button type="submit" className="btn btn-primary">
                <Save className="h-4 w-4" aria-hidden="true" />
                Simpan Item
              </button>
            </form>
          ) : null}

          <section className="panel p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-normal">Item Tersimpan</h2>
              <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-bold text-brand-700">
                {formatPlainNumber(items.length)} item
              </span>
            </div>
            {items.length ? (
              <div className="space-y-3">
                {items.map((item) => (
                  <article key={item.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-bold">{item.name}</h3>
                        <p className="mt-1 text-sm text-slate-500">
                          {item.type === 'service' ? 'Jasa' : 'Barang'} - {item.unit} - {formatRupiah(item.defaultPrice)}
                        </p>
                      </div>
                      <button type="button" className="icon-btn" title="Edit item" aria-label="Edit item" onClick={() => editItem(item)}>
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <EmptyState
                icon={PackagePlus}
                title="Belum ada item"
                description="Tambahkan jasa atau barang yang sering muncul di penawaran dan invoice."
                actionLabel="Tambah Item"
                onAction={() => setShowItemForm(true)}
              />
            )}
          </section>
        </section>
      )}
    </div>
  )
}

function CustomerEditorSummary({
  customer,
  documents,
}: {
  customer: Customer
  documents: BusinessDocument[]
}) {
  const financialDocuments = documents.filter((document) => document.status !== 'cancelled')
  const invoices = financialDocuments.filter((document) => document.type === 'invoice')
  const totalValue = financialDocuments.reduce((total, document) => total + document.grandTotal, 0)
  const outstanding = invoices.reduce((total, document) => total + document.remainingAmount, 0)
  const isActive = documents.length > 0
  const contactLine = [customer.phone || 'WA belum diisi', customer.email || 'Email belum diisi']
    .filter(Boolean)
    .join(' - ')

  return (
    <section className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-start gap-3">
        <CustomerAvatar name={customer.name} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-base font-bold text-slate-950">{customer.name}</h3>
            <StatusBadge status={isActive ? 'aktif' : 'belum_ada_transaksi'} />
          </div>
          <p className="mt-0.5 text-xs font-semibold text-slate-500 sm:text-sm">
            {customer.companyName || 'Pelanggan personal'}
          </p>
          <p className="mt-1 break-words text-xs text-slate-500 sm:text-sm">{contactLine}</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <MiniMetric label="Dokumen" value={formatPlainNumber(documents.length)} />
        <MiniMetric label="Invoice" value={formatPlainNumber(invoices.length)} />
        <MiniMetric label="Nilai" value={formatRupiah(totalValue)} />
        <MiniMetric label="Piutang" value={formatRupiah(outstanding)} />
      </div>

      {customer.address || customer.notes ? (
        <div className="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-2 sm:text-sm">
          {customer.address ? (
            <div className="rounded-lg bg-white p-3">
              <p className="font-bold text-slate-900">Alamat</p>
              <p className="mt-1 line-clamp-3 break-words">{customer.address}</p>
            </div>
          ) : null}
          {customer.notes ? (
            <div className="rounded-lg bg-white p-3">
              <p className="font-bold text-slate-900">Catatan</p>
              <p className="mt-1 line-clamp-3 break-words">{customer.notes}</p>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-white p-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 truncate text-xs font-bold text-slate-900 sm:text-sm">{value}</p>
    </div>
  )
}

function CustomerDetailPanel({
  customer,
  documents,
  onClose,
  onEdit,
  onOpenDocument,
  showClose = true,
  surface = 'panel',
}: {
  customer: Customer
  documents: BusinessDocument[]
  onClose: () => void
  onEdit: () => void
  onOpenDocument: (documentId: string) => void
  showClose?: boolean
  surface?: 'panel' | 'sheet'
}) {
  const invoices = documents.filter((document) => document.type === 'invoice' && document.status !== 'cancelled')
  const quotes = documents.filter((document) => document.type === 'quote')
  const receipts = documents.filter((document) => document.type === 'receipt')
  const totalInvoiced = invoices.reduce((total, document) => total + document.grandTotal, 0)
  const totalPaid = invoices.reduce((total, document) => total + document.paidAmount, 0)
  const outstanding = invoices.reduce((total, document) => total + document.remainingAmount, 0)
  const latestDocuments = [...documents]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5)
  const [statementCopied, setStatementCopied] = useState(false)
  const statementMessage = buildCustomerStatementMessage(customer, documents)

  const exportStatementCsv = async () => {
    const file = new File(
      [buildCustomerStatementCsv(customer, documents)],
      `aman-statement-${customer.id}-${todayISO()}.csv`,
      {
        type: 'text/csv;charset=utf-8',
      },
    )
    try {
      await saveOrDownloadFile(file)
    } catch {
      window.alert('Export CSV statement gagal.')
    }
  }

  const exportStatementJson = async () => {
    const file = new File(
      [buildCustomerStatementJson(customer, documents)],
      `aman-statement-${customer.id}-${todayISO()}.json`,
      {
        type: 'application/json',
      },
    )
    try {
      await saveOrDownloadFile(file)
    } catch {
      window.alert('Export JSON statement gagal.')
    }
  }

  const isSheet = surface === 'sheet'

  return (
    <section className={isSheet ? 'space-y-4' : 'panel p-5'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          {!isSheet ? <p className="text-sm font-semibold text-brand-700">Detail Pelanggan</p> : null}
          <h2 className={isSheet ? 'text-xl font-bold tracking-normal' : 'mt-1 text-xl font-bold tracking-normal'}>
            {customer.name}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {[customer.companyName, customer.phone, customer.email].filter(Boolean).join(' - ') ||
              'Kontak belum lengkap'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {customer.phone ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openWhatsAppMessage(customer.phone, `Halo ${customer.name},`)}
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={onEdit}>
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Edit
          </button>
          {showClose ? (
            <button type="button" className="icon-btn" title="Tutup detail" aria-label="Tutup detail" onClick={onClose}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className={`${isSheet ? '' : 'mt-5'} grid gap-3 sm:grid-cols-2 xl:grid-cols-4`}>
        <InfoTile label="Dokumen" value={formatPlainNumber(documents.length)} />
        <InfoTile label="Invoice" value={formatPlainNumber(invoices.length)} />
        <InfoTile label="Terbayar" value={formatRupiah(totalPaid)} />
        <InfoTile label="Piutang" value={formatRupiah(outstanding)} />
      </div>

      <div className={`${isSheet ? '' : 'mt-5'} rounded-lg border border-slate-200 p-4`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="font-bold">Statement Pelanggan</h3>
            <p className="text-sm text-slate-500">
              Ringkasan invoice, pembayaran, piutang, dan dokumen terakhir.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                void copyTextToClipboard(statementMessage).then((copied) => {
                  setStatementCopied(copied)
                })
              }}
            >
              <Clipboard className="h-4 w-4" aria-hidden="true" />
              {statementCopied ? 'Disalin' : 'Salin'}
            </button>
            {customer.phone ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => openWhatsAppMessage(customer.phone, statementMessage)}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                WA Statement
              </button>
            ) : null}
            <button type="button" className="btn btn-secondary" onClick={() => void exportStatementCsv()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              CSV
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void exportStatementJson()}>
              <FileJson className="h-4 w-4" aria-hidden="true" />
              JSON
            </button>
          </div>
        </div>
      </div>

      {customer.address || customer.notes ? (
        <div className={`${isSheet ? '' : 'mt-5'} grid gap-3 sm:grid-cols-2`}>
          {customer.address ? (
            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              <p className="mb-1 font-bold text-slate-900">Alamat</p>
              <p>{customer.address}</p>
            </div>
          ) : null}
          {customer.notes ? (
            <div className="rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
              <p className="mb-1 font-bold text-slate-900">Catatan</p>
              <p>{customer.notes}</p>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={`${isSheet ? '' : 'mt-5'} rounded-lg border border-slate-200`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
          <div>
            <h3 className="font-bold">Riwayat Dokumen</h3>
            <p className="text-sm text-slate-500">
              {quotes.length} penawaran - {invoices.length} invoice - {receipts.length} kwitansi
            </p>
          </div>
          <p className="text-sm font-bold text-brand-700">{formatRupiah(totalInvoiced)}</p>
        </div>
        {latestDocuments.length ? (
          <div className="divide-y divide-slate-200">
            {latestDocuments.map((document) => (
              <button
                key={document.id}
                type="button"
                className="flex w-full items-center justify-between gap-3 p-4 text-left hover:bg-slate-50"
                onClick={() => onOpenDocument(document.id)}
              >
                <span className="min-w-0">
                  <span className="block break-words font-bold">{document.number}</span>
                  <span className="block break-words text-sm text-slate-500">
                    {DOCUMENT_LABEL[document.type]} - {formatDate(document.date)}
                  </span>
                </span>
                <span className="shrink-0 text-right text-sm font-bold text-brand-700">
                  {formatRupiah(document.grandTotal)}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="p-4 text-sm text-slate-500">Belum ada dokumen untuk pelanggan ini.</p>
        )}
      </div>
    </section>
  )
}

function ReportsScreen({
  businessProfile,
  customers,
  documents,
  onOpenDocument,
  payments,
  recordReminder,
  reminderLogs,
}: {
  businessProfile: BusinessProfile
  customers: Map<string, Customer>
  documents: BusinessDocument[]
  onOpenDocument: (documentId: string) => void
  payments: Payment[]
  recordReminder: (input: {
    channel: ReminderChannel
    customerId: string
    documentId: string
    message: string
  }) => Promise<ReminderLog>
  reminderLogs: ReminderLog[]
}) {
  const today = todayISO()
  const currentMonth = today.slice(0, 7)
  const currentMonthLabel = new Date(`${currentMonth}-01T00:00:00`).toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  })
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null)
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null)
  const [reminderNotice, setReminderNotice] = useState('')
  const canUseWebNotifications = Capacitor.getPlatform() !== 'android' && 'Notification' in window
  const invoices = documents.filter((document) => document.type === 'invoice')
  const activeInvoices = invoices.filter((document) => document.status !== 'cancelled')
  const activeInvoiceIds = new Set(activeInvoices.map((document) => document.id))
  const reportPayments = payments.filter((payment) => activeInvoiceIds.has(payment.documentId))
  const quotes = documents.filter((document) => document.type === 'quote')
  const paidInvoices = activeInvoices.filter((document) => document.remainingAmount === 0)
  const unpaidInvoices = activeInvoices.filter((document) => document.remainingAmount > 0)
  const overdueInvoices = unpaidInvoices.filter((document) => document.dueDate && document.dueDate < today)
  const reminderLeadDays = businessProfile.reminderLeadDays || 7
  const reminderInvoices = getReminderInvoices(documents, today, reminderLeadDays)
  const outstandingQuotes = getOutstandingQuotes(documents)
  const totalInvoiced = activeInvoices.reduce((sum, document) => sum + document.grandTotal, 0)
  const totalPaid = reportPayments.reduce((sum, payment) => sum + payment.amount, 0)
  const totalOutstanding = unpaidInvoices.reduce((sum, document) => sum + document.remainingAmount, 0)
  const collectionRate = totalInvoiced ? Math.min(100, Math.round((totalPaid / totalInvoiced) * 100)) : 0
  const latestReminderByDocument = new Map<string, ReminderLog>()
  reminderLogs.forEach((log) => {
    const currentLatest = latestReminderByDocument.get(log.documentId)
    if (!currentLatest || log.createdAt > currentLatest.createdAt) {
      latestReminderByDocument.set(log.documentId, log)
    }
  })
  const recentPayments = [...reportPayments].sort((first, second) => {
    const dateCompare = second.date.localeCompare(first.date)
    if (dateCompare !== 0) return dateCompare
    return (second.updatedAt || second.createdAt).localeCompare(first.updatedAt || first.createdAt)
  })
  const customerTotals = [...customers.values()]
    .map((customer) => ({
      customer,
      total: activeInvoices
        .filter((document) => document.customerId === customer.id)
        .reduce((sum, document) => sum + document.grandTotal, 0),
      balance: activeInvoices
        .filter((document) => document.customerId === customer.id)
        .reduce((sum, document) => sum + document.remainingAmount, 0),
    }))
    .sort((a, b) => b.total - a.total)
  const trendMonths = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(`${today.slice(0, 7)}-01T00:00:00`)
    date.setMonth(date.getMonth() - (5 - index))
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    return {
      key,
      label: date.toLocaleDateString('id-ID', { month: 'short' }),
      paid: reportPayments
        .filter((payment) => payment.date.startsWith(key))
        .reduce((sum, payment) => sum + payment.amount, 0),
      invoiced: activeInvoices
        .filter((document) => document.date.startsWith(key))
        .reduce((sum, document) => sum + document.grandTotal, 0),
    }
  })
  const trendMax = Math.max(1, ...trendMonths.flatMap((item) => [item.paid, item.invoiced]))
  const trendPath = trendMonths
    .map((item, index) => {
      const x = trendMonths.length === 1 ? 8 : 8 + (index * 84) / (trendMonths.length - 1)
      const y = 88 - (item.paid / trendMax) * 70
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')

  const metrics = [
    {
      amount: quotes.reduce((sum, doc) => sum + doc.grandTotal, 0),
      icon: FileText,
      label: 'Penawaran',
      tone: 'bg-blue-50 text-blue-700',
      value: quotes.length.toString(),
    },
    {
      amount: totalInvoiced,
      icon: CreditCard,
      label: 'Invoice',
      tone: 'bg-brand-50 text-brand-700',
      value: activeInvoices.length.toString(),
    },
    {
      amount: totalPaid,
      icon: Wallet,
      label: 'Pembayaran',
      tone: 'bg-emerald-50 text-emerald-700',
      value: reportPayments.length.toString(),
    },
    {
      amount: totalOutstanding,
      icon: Bell,
      label: 'Piutang',
      tone: 'bg-amber-50 text-amber-700',
      value: unpaidInvoices.length.toString(),
    },
  ]
  const outstandingQuoteTotal = outstandingQuotes.reduce((sum, document) => sum + document.grandTotal, 0)
  const hasTrendData = trendMonths.some((item) => item.paid > 0 || item.invoiced > 0)
  const getTrendHeight = (amount: number) => (amount > 0 ? `${Math.max(8, (amount / trendMax) * 100)}%` : '0%')

  const exportReportCsv = async () => {
    const file = new File([buildReportCsv(documents, payments, customers)], `aman-invoice-laporan-${today}.csv`, {
      type: 'text/csv;charset=utf-8',
    })
    try {
      await saveOrDownloadFile(file)
    } catch {
      window.alert('Export CSV laporan gagal.')
    }
  }

  const handleReminderAction = async (
    document: BusinessDocument,
    message: string,
    channel: ReminderChannel,
  ) => {
    await recordReminder({
      channel,
      customerId: document.customerId,
      documentId: document.id,
      message,
    })
  }

  const handleReminderNotification = async (document: BusinessDocument, message: string) => {
    const result = await sendLocalNotification(`Reminder ${document.number}`, message)

    if (result === 'sent') {
      await handleReminderAction(document, message, 'notification')
      setReminderNotice(`Notifikasi ${document.number} dikirim.`)
      return
    }

    setReminderNotice(
      result === 'unsupported'
        ? 'Browser ini belum mendukung notifikasi lokal.'
        : 'Izin notifikasi belum diberikan.',
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-slate-600 shadow-sm">
          <CalendarClock className="h-4 w-4 text-brand-700" aria-hidden="true" />
          {currentMonthLabel}
        </span>
        <button type="button" className="btn btn-secondary" onClick={() => void exportReportCsv()}>
          <Download className="h-4 w-4" aria-hidden="true" />
          CSV Laporan
        </button>
      </div>

      <section className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <div key={metric.label} className="panel p-3 sm:p-4">
              <div className="flex items-start gap-3 sm:items-center sm:gap-4">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:h-14 sm:w-14 ${metric.tone}`}>
                  <Icon className="h-4 w-4 sm:h-7 sm:w-7" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-600 sm:text-sm">{metric.label}</p>
                  <p className="mt-0.5 break-words text-lg font-bold tracking-normal text-slate-950 sm:mt-1 sm:text-2xl">
                    {formatRupiah(metric.amount)}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-slate-400">{metric.value} data tercatat</p>
                </div>
              </div>
            </div>
          )
        })}
      </section>

      <section className="panel p-5">
        <div className="mb-3 flex flex-col gap-2 sm:mb-5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
          <div>
            <h2 className="text-base font-bold tracking-normal sm:text-lg">Tren Pendapatan & Tagihan</h2>
            <p className="text-xs text-slate-500 sm:text-sm">Perbandingan pembayaran masuk dan invoice 6 bulan terakhir.</p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-600 sm:gap-4 sm:text-sm">
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-brand-600" />
              Masuk
            </span>
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-blue-600" />
              Tagihan
            </span>
          </div>
        </div>
        <div className="relative min-h-36 overflow-hidden rounded-lg bg-white pb-2 sm:min-h-64">
          <div className="absolute inset-x-0 top-3 space-y-5 px-1 sm:top-4 sm:space-y-6">
            {[0, 1, 2, 3].map((line) => (
              <span key={line} className="block border-t border-slate-100" />
            ))}
          </div>
          {hasTrendData ? (
            <svg className="pointer-events-none absolute inset-x-4 top-5 h-20 sm:top-7 sm:h-40" viewBox="0 0 100 100" preserveAspectRatio="none">
              <path d={trendPath} fill="none" stroke="#059669" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
              {trendMonths.map((item, index) => {
                const cx = trendMonths.length === 1 ? 8 : 8 + (index * 84) / (trendMonths.length - 1)
                const cy = 88 - (item.paid / trendMax) * 70
                return (
                  <circle
                    key={item.key}
                    cx={cx}
                    cy={cy}
                    fill="white"
                    r="2.8"
                    stroke="#059669"
                    strokeWidth="2"
                    vectorEffect="non-scaling-stroke"
                  />
                )
              })}
            </svg>
          ) : null}
          <div className="relative grid h-28 grid-cols-6 items-end gap-2 px-2 pt-6 sm:h-56 sm:gap-3 sm:px-4 sm:pt-12">
            {trendMonths.map((item) => (
              <div key={item.key} className="flex h-full flex-col items-center justify-end gap-2">
                <div className="flex h-20 items-end gap-1 sm:h-40">
                  <span
                    className="w-3 rounded-t-md bg-brand-600 sm:w-5"
                    style={{ height: getTrendHeight(item.paid) }}
                    title={`Masuk ${formatRupiah(item.paid)}`}
                  />
                  <span
                    className="w-3 rounded-t-md bg-blue-600 sm:w-5"
                    style={{ height: getTrendHeight(item.invoiced) }}
                    title={`Tagihan ${formatRupiah(item.invoiced)}`}
                  />
                </div>
                <span className="text-xs font-semibold text-slate-500">{item.label}</span>
              </div>
            ))}
          </div>
          {!hasTrendData ? (
            <p className="absolute inset-x-4 top-24 rounded-lg bg-white/90 p-3 text-center text-sm font-semibold text-slate-500 sm:top-1/2 sm:-translate-y-1/2">
              Belum ada pembayaran atau invoice pada 6 bulan terakhir.
            </p>
          ) : null}
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="mb-4 text-lg font-bold tracking-normal">Status Pembayaran</h2>
        <div className="grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)_minmax(220px,0.55fr)] lg:items-center">
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-brand-50 ring-8 ring-slate-100">
            <span className="text-3xl font-bold text-slate-950">{collectionRate}%</span>
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-normal">
              {formatPlainNumber(paidInvoices.length)} dari {formatPlainNumber(activeInvoices.length)} invoice aktif sudah lunas
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Pantau status pembayaran untuk menjaga arus kas tetap sehat.
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${collectionRate}%` }} />
            </div>
          </div>
          <div className="grid gap-2">
            <ReportFollowUpLine icon={CheckCircle2} label="Lunas" tone="brand" value={paidInvoices.length} />
            <ReportFollowUpLine icon={CalendarClock} label="Belum bayar" tone="amber" value={unpaidInvoices.length} />
            <ReportFollowUpLine icon={Bell} label="Jatuh tempo" tone="red" value={overdueInvoices.length} />
          </div>
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
              <CalendarClock className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Reminder Tagihan
            </h2>
            <p className="text-sm text-slate-500">
              Invoice overdue dan jatuh tempo dalam {reminderLeadDays} hari.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700">
              {formatPlainNumber(reminderInvoices.length)} perlu ditindaklanjuti
            </span>
          </div>
        </div>
        {reminderNotice ? (
          <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm font-semibold text-slate-600">
            {reminderNotice}
          </p>
        ) : null}
        {reminderInvoices.length ? (
          <div className="space-y-3">
            {reminderInvoices.slice(0, 6).map((document) => {
              const customer = customers.get(document.customerId)
              const reminder = getInvoiceReminderInfo(document, today, reminderLeadDays)
              const message = buildPaymentReminderMessage(
                document,
                customer,
                today,
                businessProfile.reminderMessageTemplate,
              )
              const latestReminder = latestReminderByDocument.get(document.id)

              return (
                <div
                  key={document.id}
                  className="rounded-lg border border-slate-200 p-4"
                  style={{ borderLeft: `3px solid ${getStatusAccentColor(document.status)}` }}
                >
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold">{document.number}</p>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${reminder.tone}`}>
                          {reminder.label}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-500">
                        {customer?.name || document.manualPayerName || 'Pelanggan'} - Tempo {formatDate(document.dueDate)}
                      </p>
                      {latestReminder ? (
                        <p className="mt-1 text-xs font-semibold text-brand-700">
                          Reminder terakhir {formatDate(latestReminder.createdAt.slice(0, 10))}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="mr-2 text-sm font-bold text-brand-700">{formatRupiah(document.remainingAmount)}</p>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => onOpenDocument(document.id)}
                      >
                        <FileText className="h-4 w-4" aria-hidden="true" />
                        Buka
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          void copyTextToClipboard(message).then((copied) => {
                            if (copied) {
                              void handleReminderAction(document, message, 'copy')
                              setCopiedReminderId(document.id)
                              return
                            }

                            setReminderNotice('Salin pesan belum diizinkan browser. Coba lagi atau gunakan WhatsApp.')
                          })
                        }}
                      >
                        <Clipboard className="h-4 w-4" aria-hidden="true" />
                        {copiedReminderId === document.id ? 'Disalin' : 'Salin'}
                      </button>
                      {canUseWebNotifications ? (
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => void handleReminderNotification(document, message)}
                        >
                          <Bell className="h-4 w-4" aria-hidden="true" />
                          Notif
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          openWhatsAppMessage(customer?.phone || '', message)
                          void handleReminderAction(document, message, 'whatsapp')
                        }}
                      >
                        <MessageCircle className="h-4 w-4" aria-hidden="true" />
                        WA
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
            Tidak ada invoice yang perlu reminder dalam {reminderLeadDays} hari.
          </p>
        )}
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
              <FileText className="h-5 w-5 text-brand-700" aria-hidden="true" />
              Outstanding Quote
            </h2>
            <p className="text-sm text-slate-500">
              Quote draft, terkirim, atau diterima yang belum jadi invoice.
            </p>
          </div>
          <span className="rounded-full bg-blue-50 px-3 py-1 text-sm font-bold text-blue-700">
            {formatPlainNumber(outstandingQuotes.length)} quote - {formatRupiah(outstandingQuoteTotal)}
          </span>
        </div>
        {outstandingQuotes.length ? (
          <div className="space-y-4">
            {QUOTE_PROCUREMENT_TYPES.map((procurementType) => {
              const procurementQuotes = outstandingQuotes.filter(
                (document) => getQuoteProcurementType(document) === procurementType,
              )

              if (!procurementQuotes.length) return null

              return (
                <div key={procurementType} className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="break-words font-bold text-slate-900">{QUOTE_PROCUREMENT_LABEL[procurementType]}</h3>
                    <span className="text-sm font-bold text-brand-700">
                      {formatPlainNumber(procurementQuotes.length)}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {procurementQuotes.map((document) => {
                      const customer = customers.get(document.customerId)
                      const approval = getQuoteApproval(document)
                      const followUp = getQuoteFollowUp(document)
                      const message = buildQuoteFollowUpMessage(document, customer)

                      return (
                        <article
                          key={document.id}
                          className="rounded-lg bg-slate-50 p-4"
                          style={{ borderLeft: `3px solid ${getStatusAccentColor(document.status)}` }}
                        >
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold">{document.number}</p>
                                <StatusBadge status={document.status} />
                                <StatusBadge status={approval.status} />
                              </div>
                              <p className="mt-1 text-sm text-slate-500">
                                {customer?.name || document.manualPayerName || 'Pelanggan'} - {formatRupiah(document.grandTotal)}
                              </p>
                              <p className="mt-1 text-sm text-slate-600">
                                {followUp.nextAction || 'Belum ada next action'}
                              </p>
                              <p className="mt-1 text-xs font-semibold text-slate-500">
                                {QUOTE_FOLLOW_UP_STATUS_LABEL[followUp.status]} - PIC {followUp.ownerName || 'Belum diisi'}
                                {followUp.dueDate ? ` - Due ${formatDate(followUp.dueDate)}` : ''}
                              </p>
                            </div>
                            <div className="flex w-full flex-wrap gap-2 lg:w-auto lg:justify-end">
                              <button
                                type="button"
                                className="btn btn-secondary flex-1 lg:flex-none"
                                onClick={() => onOpenDocument(document.id)}
                              >
                                <FileText className="h-4 w-4" aria-hidden="true" />
                                Buka
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary flex-1 lg:flex-none"
                                onClick={() => {
                                  void copyTextToClipboard(message).then((copied) => {
                                    if (copied) {
                                      setCopiedQuoteId(document.id)
                                      return
                                    }

                                    setReminderNotice('Salin pesan quote belum diizinkan browser. Coba lagi atau gunakan WhatsApp.')
                                  })
                                }}
                              >
                                <Clipboard className="h-4 w-4" aria-hidden="true" />
                                {copiedQuoteId === document.id ? 'Disalin' : 'Salin'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary flex-1 lg:flex-none"
                                onClick={() => openWhatsAppMessage(customer?.phone || '', message)}
                              >
                                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                                WA
                              </button>
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
            Belum ada outstanding quote yang perlu ditindaklanjuti.
          </p>
        )}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold tracking-normal">
            <BarChart3 className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Pelanggan dengan tagihan terbesar
          </h2>
          {customerTotals.some((item) => item.total > 0) ? (
            <div className="space-y-3">
              {customerTotals
                .filter((item) => item.total > 0)
                .slice(0, 5)
                .map((item) => (
                  <div key={item.customer.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:justify-between sm:gap-3">
                      <div className="min-w-0">
                        <p className="break-words font-bold">{item.customer.name}</p>
                        <p className="text-sm text-slate-500">Piutang {formatRupiah(item.balance)}</p>
                      </div>
                      <p className="shrink-0 font-bold text-brand-700 sm:text-right">{formatRupiah(item.total)}</p>
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Belum ada invoice pelanggan.</p>
          )}
        </div>

        <div className="panel p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold tracking-normal">
            <Wallet className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Riwayat pembayaran
          </h2>
          {recentPayments.length ? (
            <div className="space-y-3">
              {recentPayments.slice(0, 8).map((payment) => {
                const invoice = documents.find((document) => document.id === payment.documentId)
                return (
                  <div key={payment.id} className="flex flex-col gap-2 rounded-lg border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-bold">{invoice?.number || 'Invoice'}</p>
                      <p className="text-sm text-slate-500">
                        {formatDate(payment.date)} - {PAYMENT_METHOD_LABEL[payment.method]}
                      </p>
                    </div>
                    <p className="shrink-0 font-bold text-brand-700 sm:text-right">{formatRupiah(payment.amount)}</p>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Belum ada pembayaran masuk.</p>
          )}
        </div>
      </section>
    </div>
  )
}

function SettingsScreen({
  businessProfile,
  customerCount,
  cloudBackupHistory,
  cloudBackupSummary,
  cloudHistoryLoaded,
  dataSafetyReport,
  documentCount,
  lastBackupAt,
  lastCloudBackupAt,
  lastCloudRestoreAt,
  lastRestoreAt,
  localCloudSummary,
  cloudAuthReady,
  cloudBusy,
  cloudUser,
  onBackup,
  onCloudBackup,
  onCloudHistoryRestore,
  onCloudLogin,
  onCloudPackage,
  onCloudRestore,
  onCloudLogout,
  onExportSafetyReport,
  onRestore,
  saveBusinessProfile,
}: {
  businessProfile: BusinessProfile
  cloudBackupHistory: CloudBackupHistoryDocument[]
  cloudBackupSummary: CloudRestoreSummary | null
  cloudHistoryLoaded: boolean
  cloudAuthReady: boolean
  cloudBusy: boolean
  cloudUser: CloudBackupUser | null
  customerCount: number
  dataSafetyReport: ReturnType<typeof getDataSafetyReport>
  documentCount: number
  lastBackupAt: string
  lastCloudBackupAt: string
  lastCloudRestoreAt: string
  lastRestoreAt: string
  localCloudSummary: CloudBackupSummary
  onBackup: () => Promise<void>
  onCloudBackup: () => Promise<void>
  onCloudHistoryRestore: (backupId: string) => Promise<void>
  onCloudLogin: () => Promise<void>
  onCloudLogout: () => Promise<void>
  onCloudPackage: () => Promise<void>
  onCloudRestore: () => Promise<void>
  onExportSafetyReport: () => Promise<void>
  onRestore: (event: ChangeEvent<HTMLInputElement>) => void
  saveBusinessProfile: (profile: BusinessProfile) => Promise<void>
}) {
  type SettingsEditor = 'profile' | 'documents' | 'backup' | 'app'

  const [form, setForm] = useState({
    ...businessProfile,
    documentTemplate: businessProfile.documentTemplate || 'simple-green',
    bankAccountsText: businessProfile.bankAccounts.join('\n'),
  })
  const [logoError, setLogoError] = useState('')
  const [settingsEditor, setSettingsEditor] = useState<SettingsEditor | null>(null)

  useEffect(() => {
    if (!settingsEditor) return undefined

    const previousOverflow = document.body.style.overflow
    const handleBackRequest = (event: Event) => {
      markBackRequestHandled(event)
      setSettingsEditor(null)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsEditor(null)
    }

    document.body.style.overflow = 'hidden'
    window.addEventListener(INTERNAL_BACK_REQUEST_EVENT, handleBackRequest)
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener(INTERNAL_BACK_REQUEST_EVENT, handleBackRequest)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [settingsEditor])

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    setLogoError('')

    if (!file) return
    if (!file.type.startsWith('image/')) {
      setLogoError('File logo harus berupa gambar.')
      return
    }
    if (file.size > 1_000_000) {
      setLogoError('Ukuran logo maksimal 1 MB agar backup tetap ringan.')
      return
    }

    try {
      const logoUrl = await readImageAsDataUrl(file)
      setForm((currentForm) => ({
        ...currentForm,
        logoUrl,
      }))
    } catch (error) {
      setLogoError(error instanceof Error ? error.message : 'Logo gagal dibaca.')
    }
  }

  const submit = async (event: FormEvent, options?: { closeAfterSave?: boolean }) => {
    event.preventDefault()
    const { bankAccountsText, ...profileForm } = form
    await saveBusinessProfile({
      ...businessProfile,
      ...profileForm,
      documentTemplate: profileForm.documentTemplate as DocumentTemplate,
      bankAccounts: bankAccountsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
    })

    if (options?.closeAfterSave) setSettingsEditor(null)
  }

  const launchReadinessItems = getLaunchReadinessItems({
    businessName: form.name,
    businessPhone: form.phone,
    customerCount,
    dataSafetyHealthy: !dataSafetyReport.hasBlockingIssues,
    documentCount,
    hasBankInfo: Boolean(form.bankAccountsText.trim() || form.paymentNotes.trim()),
    hasLogo: Boolean(form.logoUrl),
    lastBackupAt,
  })
  const launchReadinessScore = getLaunchReadinessScore(launchReadinessItems)
  const profileReady = Boolean(form.name.trim() && form.phone.trim())
  const settingsYear = todayISO().slice(0, 4)
  const cloudStatusLabel = cloudUser ? 'Cloud siap dipakai' : cloudAuthReady ? 'Belum login Google' : 'Memeriksa cloud'
  const editorTitle = {
    app: 'Bantuan & Info Aplikasi',
    backup: 'Backup & Keamanan Data',
    documents: 'Dokumen & Reminder',
    profile: 'Profil Usaha',
  } satisfies Record<SettingsEditor, string>
  const editorSubtitle = {
    app: 'Feedback, bantuan, update, dan status aplikasi.',
    backup: 'Backup lokal, cloud manual, restore, dan audit data.',
    documents: 'Template dokumen, reminder, dan tampilan dokumen.',
    profile: 'Identitas usaha yang tampil di quote, invoice, dan kwitansi.',
  } satisfies Record<SettingsEditor, string>

  return (
    <div className="space-y-5">
      <section className="space-y-3 sm:space-y-4">
        <SettingsSectionCard
          actionLabel="Edit Profil"
          active={settingsEditor === 'profile'}
          icon={Building2}
          subtitle={profileReady ? 'Identitas usaha siap dipakai di dokumen.' : 'Lengkapi nama usaha dan WhatsApp.'}
          title="Profil Usaha"
          tone={profileReady ? 'bg-brand-50 text-brand-700' : 'bg-amber-50 text-amber-700'}
          onAction={() => setSettingsEditor('profile')}
        >
          <div className="grid grid-cols-[80px_minmax(0,1fr)] gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-400 md:h-24 md:w-24">
              {form.logoUrl ? (
                <img src={form.logoUrl} alt="" className="h-full w-full object-contain p-2" />
              ) : (
                <ImageIcon className="h-9 w-9" aria-hidden="true" />
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <SettingsPreviewItem icon={Building2} label="Nama Usaha" value={form.name || 'Belum diisi'} />
              <SettingsPreviewItem icon={MessageCircle} label="WhatsApp" value={form.phone || 'Belum diisi'} />
              <SettingsPreviewItem icon={Users} label="Nama Pemilik" value={form.ownerName || 'Belum diisi'} />
              <SettingsPreviewItem icon={FileText} label="Email" value={form.email || 'Belum diisi'} />
            </div>
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard
          actionLabel="Atur Format"
          active={settingsEditor === 'documents'}
          icon={FileText}
          subtitle="Nomor dokumen otomatis"
          title="Dokumen & Penomoran"
          tone="bg-blue-50 text-blue-700"
          onAction={() => setSettingsEditor('documents')}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <SettingsCodePreview label="Invoice" value={`INV-${settingsYear}-0001`} />
            <SettingsCodePreview label="Quote / Penawaran" value={`QUO-${settingsYear}-0001`} />
            <SettingsCodePreview label="Kwitansi" value={`RCP-${settingsYear}-0001`} />
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard
          actionLabel="Buka Backup"
          active={settingsEditor === 'backup'}
          icon={ShieldCheck}
          subtitle="Backup lokal dan cloud manual"
          title="Backup & Keamanan Data"
          tone={dataSafetyReport.hasBlockingIssues ? 'bg-red-50 text-red-700' : 'bg-brand-50 text-brand-700'}
          onAction={() => setSettingsEditor('backup')}
        >
          <div className="grid gap-3 lg:grid-cols-3">
            <SettingsInfoPill icon={CheckCircle2} label={dataSafetyReport.summary} value="Audit data lokal" />
            <SettingsInfoPill icon={Cloud} label={cloudStatusLabel} value={cloudUser?.email || 'Backup cloud manual'} />
            <SettingsInfoPill
              icon={CalendarClock}
              label={lastBackupAt ? formatDate(lastBackupAt.slice(0, 10)) : 'Belum ada backup'}
              value="Backup lokal terakhir"
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <button type="button" className="btn btn-primary w-full" onClick={() => void onBackup()}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              Backup Sekarang
            </button>
            <label className="btn btn-secondary w-full">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Restore Data
              <input className="sr-only" type="file" accept="application/json" onChange={onRestore} />
            </label>
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard
          actionLabel="Atur Reminder"
          active={settingsEditor === 'documents'}
          icon={Bell}
          subtitle="Pengingat untuk tagihan dan quote"
          title="Reminder & Notifikasi"
          tone="bg-brand-50 text-brand-700"
          onAction={() => setSettingsEditor('documents')}
        >
          <div className="divide-y divide-slate-100">
            <SettingsTogglePreview
              icon={CalendarClock}
              label="Reminder invoice jatuh tempo"
              value={`Pengingat ${form.reminderLeadDays || 7} hari sebelum jatuh tempo`}
            />
            <SettingsTogglePreview
              icon={FileText}
              label="Follow-up quote"
              value="Ditampilkan di laporan outstanding quote"
            />
            <SettingsTogglePreview
              icon={Wallet}
              label="Status pembayaran"
              value="Dihitung otomatis dari pembayaran invoice"
            />
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard
          actionLabel="Atur Tampilan"
          active={settingsEditor === 'documents'}
          icon={Palette}
          subtitle="Logo, template, dan warna dokumen"
          title="Tampilan Dokumen"
          tone="bg-emerald-50 text-emerald-700"
          onAction={() => setSettingsEditor('documents')}
        >
          <div className="grid gap-3 md:grid-cols-3">
            <SettingsPreviewItem icon={ImageIcon} label="Logo usaha" value={form.logoUrl ? 'Sudah ada' : 'Belum diisi'} />
            <SettingsPreviewItem
              icon={FileText}
              label="Template dokumen"
              value={DOCUMENT_TEMPLATE_LABEL[form.documentTemplate as DocumentTemplate]}
            />
            <SettingsPreviewItem icon={Palette} label="Warna dokumen" value="Hijau AMAN" />
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard
          actionLabel="Buka Bantuan"
          active={settingsEditor === 'app'}
          icon={MessageCircle}
          subtitle="Feedback, bantuan, dan info aplikasi"
          title="Bantuan"
          tone="bg-blue-50 text-blue-700"
          onAction={() => setSettingsEditor('app')}
        >
          <div className="divide-y divide-slate-100">
            <SettingsLinkPreview
              label="Panduan penggunaan"
              value="Pelajari cara memakai AMAN Invoice"
              onClick={() => setSettingsEditor('app')}
            />
            <SettingsLinkPreview
              label="Hubungi bantuan"
              value="Tim AMAN Digital siap membantu"
              onClick={() => openWhatsAppMessage(SUPPORT_WHATSAPP_PHONE, SUPPORT_MESSAGES.help)}
            />
            <SettingsLinkPreview
              label="Tentang aplikasi"
              value="Versi, status beta, dan catatan data lokal"
              onClick={() => setSettingsEditor('app')}
            />
          </div>
        </SettingsSectionCard>
      </section>

      <SettingsBottomSheet
        open={settingsEditor !== null}
        subtitle={settingsEditor ? editorSubtitle[settingsEditor] : ''}
        title={settingsEditor ? editorTitle[settingsEditor] : ''}
        onClose={() => setSettingsEditor(null)}
      >
      {settingsEditor === 'profile' ? (
        <form className="space-y-4" onSubmit={(event) => void submit(event, { closeAfterSave: true })}>
          <h2 className="text-lg font-bold tracking-normal">Profil Usaha</h2>
          <section className="rounded-lg border border-slate-200 p-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 text-slate-400">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="" className="h-full w-full object-contain p-1" />
                ) : (
                  <ImageIcon className="h-8 w-8" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">Logo usaha</p>
                {logoError ? <p className="mt-2 text-sm font-semibold text-red-700">{logoError}</p> : null}
                <div className="mt-3 flex flex-wrap gap-2">
                  <label className="btn btn-secondary">
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    Upload Logo
                    <input className="sr-only" type="file" accept="image/*" onChange={handleLogoUpload} />
                  </label>
                  {form.logoUrl ? (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => setForm({ ...form, logoUrl: '' })}
                    >
                      Hapus Logo
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Nama usaha" value={form.name} onChange={(value) => setForm({ ...form, name: value })} />
            <TextField label="Nama pemilik" value={form.ownerName} onChange={(value) => setForm({ ...form, ownerName: value })} />
            <TextField label="Nomor WhatsApp" value={form.phone} onChange={(value) => setForm({ ...form, phone: value })} />
            <TextField label="Email" type="email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} />
            <label className="sm:col-span-2">
              <span className="label">Alamat</span>
              <textarea className="field min-h-24" value={form.address} onChange={(event) => setForm({ ...form, address: event.target.value })} />
            </label>
            <label className="sm:col-span-2">
              <span className="label">Nomor rekening</span>
              <textarea
                className="field min-h-24"
                placeholder="BCA 123456789 a.n. Nama Usaha"
                value={form.bankAccountsText}
                onChange={(event) => setForm({ ...form, bankAccountsText: event.target.value })}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="label">Catatan pembayaran</span>
              <textarea className="field min-h-24" value={form.paymentNotes} onChange={(event) => setForm({ ...form, paymentNotes: event.target.value })} />
            </label>
          </div>
          <button type="submit" className="btn btn-primary w-full sm:w-auto">
            <Save className="h-4 w-4" aria-hidden="true" />
            Simpan Profil
          </button>
        </form>
      ) : null}

      {settingsEditor === 'documents' ? (
        <form className="space-y-4" onSubmit={(event) => void submit(event, { closeAfterSave: true })}>
          <h2 className="text-lg font-bold tracking-normal">Dokumen & Reminder</h2>
          <section className="rounded-lg border border-slate-200 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Palette className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Template Dokumen
            </h3>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              {(Object.entries(DOCUMENT_TEMPLATE_LABEL) as Array<[DocumentTemplate, string]>).map(
                ([templateId, label]) => (
                  <label
                    key={templateId}
                    className={`rounded-lg border p-3 text-sm transition ${
                      form.documentTemplate === templateId
                        ? 'border-brand-600 bg-brand-50 text-brand-700'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="radio"
                      className="sr-only"
                      name="documentTemplate"
                      value={templateId}
                      checked={form.documentTemplate === templateId}
                      onChange={() => setForm({ ...form, documentTemplate: templateId })}
                    />
                    <span className="font-bold">{label}</span>
                  </label>
                ),
              )}
            </div>
          </section>
          <section className="rounded-lg border border-slate-200 p-4">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <CalendarClock className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Reminder
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
              <NumberField
                label="Hari sebelum tempo"
                min={1}
                value={form.reminderLeadDays}
                onChange={(value) => setForm({ ...form, reminderLeadDays: Math.min(30, Math.max(1, value)) })}
              />
              <label>
                <span className="label">Template pesan</span>
                <textarea
                  className="field min-h-24"
                  value={form.reminderMessageTemplate}
                  onChange={(event) => setForm({ ...form, reminderMessageTemplate: event.target.value })}
                />
              </label>
            </div>
          </section>
          <button type="submit" className="btn btn-primary w-full sm:w-auto">
            <Save className="h-4 w-4" aria-hidden="true" />
            Simpan Dokumen
          </button>
        </form>
      ) : null}

      {settingsEditor === 'backup' ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-5">
            <CloudBackupPanel
              authReady={cloudAuthReady}
              busy={cloudBusy}
              cloudBackupHistory={cloudBackupHistory}
              cloudBackupSummary={cloudBackupSummary}
              cloudHistoryLoaded={cloudHistoryLoaded}
              lastCloudBackupAt={lastCloudBackupAt}
              lastCloudRestoreAt={lastCloudRestoreAt}
              localCloudSummary={localCloudSummary}
              user={cloudUser}
              onBackup={onCloudBackup}
              onHistoryRestore={onCloudHistoryRestore}
              onLogin={onCloudLogin}
              onLogout={onCloudLogout}
              onRestore={onCloudRestore}
            />

            <section className="panel p-5">
              <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
                <DatabaseBackup className="h-5 w-5 text-brand-700" aria-hidden="true" />
                Backup JSON
              </h2>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <button type="button" className="btn btn-primary w-full" onClick={() => void onBackup()}>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Backup JSON
                </button>
                <label className="btn btn-secondary w-full">
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  Restore JSON
                  <input className="sr-only" type="file" accept="application/json" onChange={onRestore} />
                </label>
              </div>
              <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                Backup terakhir: {lastBackupAt ? formatDate(lastBackupAt.slice(0, 10)) : 'Belum ada'}
              </p>
            </section>
          </div>

          <aside className="space-y-5">
            <DataSafetyPanel
              lastBackupAt={lastBackupAt}
              lastRestoreAt={lastRestoreAt}
              report={dataSafetyReport}
              onExportReport={onExportSafetyReport}
            />

            <details className="panel p-5">
              <summary className="cursor-pointer text-lg font-bold tracking-normal text-slate-900">
                Cloud Target
              </summary>
              <form className="mt-4 space-y-3" onSubmit={(event) => void submit(event)}>
                <TextField
                  label="Provider"
                  value={form.cloudProviderName}
                  onChange={(value) => setForm({ ...form, cloudProviderName: value })}
                />
                <TextField
                  label="Folder backup"
                  value={form.cloudBackupFolder}
                  onChange={(value) => setForm({ ...form, cloudBackupFolder: value })}
                />
                <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-slate-300 text-brand-600"
                    checked={form.cloudSyncEnabled}
                    onChange={(event) => setForm({ ...form, cloudSyncEnabled: event.target.checked })}
                  />
                  Metadata cloud
                </label>
                <button type="submit" className="btn btn-secondary w-full">
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Simpan Target
                </button>
              </form>
            </details>
          </aside>
        </div>
      ) : null}

      {settingsEditor === 'app' ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <AppInfoPanel />
          <aside className="space-y-5">
            <LaunchReadinessPanel items={launchReadinessItems} score={launchReadinessScore} />
            <ProCloudPanel
              businessProfile={businessProfile}
              lastBackupAt={lastBackupAt}
              onCloudPackage={onCloudPackage}
            />
            <section className="panel p-5">
              <h2 className="text-lg font-bold tracking-normal">APK Android</h2>
              <p className="mt-2 text-sm text-slate-500">
                APK memakai package resmi, login native Google, dan asset aplikasi tanpa service worker PWA.
              </p>
            </section>
          </aside>
        </div>
      ) : null}
      </SettingsBottomSheet>
    </div>
  )
}

function SettingsSectionCard({
  actionLabel,
  active,
  children,
  icon: Icon,
  onAction,
  subtitle,
  title,
  tone,
}: {
  actionLabel: string
  active: boolean
  children: React.ReactNode
  icon: typeof FileText
  onAction: () => void
  subtitle: string
  title: string
  tone: string
}) {
  return (
    <section className={`panel p-4 sm:p-5 ${active ? 'border-brand-200 ring-1 ring-brand-100' : ''}`}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg sm:h-14 sm:w-14 ${tone}`}>
            <Icon className="h-5 w-5 sm:h-7 sm:w-7" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold tracking-normal text-slate-950 sm:text-xl">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-500 sm:mt-1 sm:text-sm">{subtitle}</p>
          </div>
        </div>
        <button type="button" className="btn btn-secondary min-h-10 w-full shrink-0 px-3 py-2 sm:w-auto" onClick={onAction}>
          <Edit3 className="h-4 w-4" aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  )
}

function SettingsBottomSheet({
  children,
  onClose,
  open,
  subtitle,
  title,
}: {
  children: React.ReactNode
  onClose: () => void
  open: boolean
  subtitle: string
  title: string
}) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-sheet-title"
    >
      <button
        type="button"
        className="absolute inset-0 bg-slate-950/40"
        aria-label="Tutup panel pengaturan"
        onClick={onClose}
      />
      <section
        className="relative z-10 flex w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_-12px_40px_rgba(15,23,42,0.22)] sm:w-[calc(100%-2rem)] sm:rounded-2xl"
        style={{ maxHeight: 'calc(92dvh - var(--safe-top) - var(--safe-bottom))' }}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-100 bg-white px-4 py-3 sm:px-5 sm:py-4">
          <div className="min-w-0">
            <h2 id="settings-sheet-title" className="text-base font-bold tracking-normal text-slate-950 sm:text-lg">
              {title}
            </h2>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{subtitle}</p> : null}
          </div>
          <button type="button" className="icon-btn shrink-0" title="Tutup panel" aria-label="Tutup panel" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>
        <div
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5 sm:py-5"
          style={{ paddingBottom: 'calc(1rem + var(--safe-bottom))' }}
        >
          {children}
        </div>
      </section>
    </div>
  )
}

function SettingsPreviewItem({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FileText
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
      <div className="min-w-0">
        <p className="break-words font-bold text-slate-900">{value}</p>
        <p className="text-xs font-semibold text-slate-500">{label}</p>
      </div>
    </div>
  )
}

function SettingsCodePreview({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-sm text-slate-500">{label}</p>
    </div>
  )
}

function SettingsInfoPill({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FileText
  label: string
  value: string
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="block break-words font-bold text-slate-900">{label}</span>
          <span className="block break-words text-sm text-slate-500">{value}</span>
        </span>
      </div>
    </div>
  )
}

function SettingsTogglePreview({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof FileText
  label: string
  value: string
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
        <div className="min-w-0">
          <p className="font-bold text-slate-900">{label}</p>
          <p className="text-sm text-slate-500">{value}</p>
        </div>
      </div>
      <StatusBadge status="aktif" />
    </div>
  )
}

function SettingsLinkPreview({
  label,
  onClick,
  value,
}: {
  label: string
  onClick: () => void
  value: string
}) {
  return (
    <button type="button" className="flex w-full items-center justify-between gap-3 py-3 text-left" onClick={onClick}>
      <span>
        <span className="block font-bold text-slate-900">{label}</span>
        <span className="block text-sm text-slate-500">{value}</span>
      </span>
      <span className="text-2xl text-slate-400">&gt;</span>
    </button>
  )
}

function DataSafetyPanel({
  lastBackupAt,
  lastRestoreAt,
  onExportReport,
  report,
}: {
  lastBackupAt: string
  lastRestoreAt: string
  onExportReport: () => Promise<void>
  report: ReturnType<typeof getDataSafetyReport>
}) {
  const issuePreview = report.issues.slice(0, 3)
  const statusClass = report.hasBlockingIssues
    ? 'border-red-200 bg-red-50 text-red-700'
    : report.issues.length
      ? 'border-amber-200 bg-amber-50 text-amber-700'
      : 'border-brand-200 bg-brand-50 text-brand-700'

  return (
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Data Safety
      </h2>
      <div className={`mt-4 rounded-lg border p-4 ${statusClass}`}>
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-bold">{report.summary}</p>
          <p className="text-2xl font-bold tracking-normal">{report.score}%</p>
        </div>
        <p className="mt-1 text-xs font-semibold">Audit relasi lokal dan integritas backup.</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <SafetyMetric label="Dokumen" value={report.counts.documents} />
        <SafetyMetric label="Pembayaran" value={report.counts.payments} />
        <SafetyMetric label="Pelanggan" value={report.counts.customers} />
        <SafetyMetric label="Reminder" value={report.counts.reminderLogs} />
      </div>
      <div className="mt-3 space-y-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
        <p>Backup: {lastBackupAt ? formatDate(lastBackupAt.slice(0, 10)) : 'Belum ada'}</p>
        <p>Restore: {lastRestoreAt ? formatDate(lastRestoreAt.slice(0, 10)) : 'Belum pernah'}</p>
      </div>
      {issuePreview.length ? (
        <div className="mt-3 space-y-2">
          {issuePreview.map((issue) => (
            <div key={issue.id} className="rounded-lg border border-slate-200 p-3 text-sm">
              <p className={issue.severity === 'error' ? 'font-bold text-red-700' : 'font-bold text-amber-700'}>
                {issue.label}
              </p>
              <p className="mt-1 text-slate-500">{issue.detail}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
          Tidak ada relasi data yang putus.
        </p>
      )}
      <button type="button" className="btn btn-secondary mt-4 w-full" onClick={() => void onExportReport()}>
        <FileJson className="h-4 w-4" aria-hidden="true" />
        Export Audit
      </button>
    </section>
  )
}

function SafetyMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-bold tracking-normal text-slate-900">{value}</p>
    </div>
  )
}

function CloudBackupPanel({
  authReady,
  busy,
  cloudBackupHistory,
  cloudBackupSummary,
  cloudHistoryLoaded,
  lastCloudBackupAt,
  lastCloudRestoreAt,
  localCloudSummary,
  onBackup,
  onHistoryRestore,
  onLogin,
  onLogout,
  onRestore,
  user,
}: {
  authReady: boolean
  busy: boolean
  cloudBackupHistory: CloudBackupHistoryDocument[]
  cloudBackupSummary: CloudRestoreSummary | null
  cloudHistoryLoaded: boolean
  lastCloudBackupAt: string
  lastCloudRestoreAt: string
  localCloudSummary: CloudBackupSummary
  onBackup: () => Promise<void>
  onHistoryRestore: (backupId: string) => Promise<void>
  onLogin: () => Promise<void>
  onLogout: () => Promise<void>
  onRestore: () => Promise<void>
  user: CloudBackupUser | null
}) {
  const accountLabel = user?.email || user?.displayName || 'akun Google'
  const backupLabel = lastCloudBackupAt ? formatCloudBackupTime(lastCloudBackupAt) : 'Cloud backup belum ada'
  const restoreLabel = lastCloudRestoreAt ? formatCloudBackupTime(lastCloudRestoreAt) : 'Belum pernah restore cloud'
  const disabled = busy || !authReady
  const cloudSummary = cloudBackupSummary
    ? {
        customersCount: cloudBackupSummary.counts.customers,
        documentsCount: cloudBackupSummary.counts.documents,
        itemsCount: cloudBackupSummary.counts.items,
        paymentsCount: cloudBackupSummary.counts.payments,
      }
    : null
  const statusLabel = !authReady
    ? 'Memeriksa cloud'
    : !user
      ? 'Belum login'
      : !cloudHistoryLoaded
        ? 'Memuat backup'
        : cloudBackupSummary
          ? 'Backup tersedia'
          : cloudBackupHistory.length
            ? 'Cloud siap'
            : 'Belum ada backup'

  return (
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <Cloud className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Cloud Backup
      </h2>
      <p className="mt-2 text-sm text-slate-500">
        Login Google untuk backup dan restore manual. Fitur cloud masih beta, backup lokal JSON tetap disarankan.
      </p>
      <div className="mt-4 space-y-2 text-sm">
        <div className="rounded-lg bg-slate-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold text-slate-500">Status sinkronisasi</p>
              <p className="mt-1 font-bold text-slate-900">{statusLabel}</p>
            </div>
            <span className="max-w-full break-words rounded-full bg-brand-50 px-3 py-1 text-right text-xs font-bold text-brand-700">
              {user ? `Login sebagai ${accountLabel}` : authReady ? 'Cloud belum login' : 'Memeriksa login'}
            </span>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-500">Backup cloud terakhir</p>
            <p className="mt-1 font-bold text-slate-900">{backupLabel}</p>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="font-semibold text-slate-500">Restore cloud terakhir</p>
            <p className="mt-1 font-bold text-slate-900">{restoreLabel}</p>
          </div>
        </div>
        <CloudSummaryCards label="Data lokal saat ini" summary={localCloudSummary} />
        <CloudSummaryCards label="Data cloud terakhir" summary={cloudSummary} />
      </div>
      <div className="mt-4 grid gap-2">
        {user ? (
          <button type="button" className="btn btn-secondary w-full" disabled={disabled} onClick={() => void onLogout()}>
            <Users className="h-4 w-4" aria-hidden="true" />
            Keluar
          </button>
        ) : (
          <button type="button" className="btn btn-primary w-full" disabled={disabled} onClick={() => void onLogin()}>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Masuk Google
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary w-full"
          disabled={disabled || !user}
          onClick={() => void onBackup()}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Backup ke Cloud
        </button>
        <button
          type="button"
          className="btn btn-secondary w-full"
          disabled={disabled || !user}
          onClick={() => void onRestore()}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          Restore dari Cloud
        </button>
      </div>
      <div className="mt-5">
        <h3 className="text-sm font-bold text-slate-900">Riwayat Backup</h3>
        {!user ? (
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
            Login Google untuk melihat riwayat backup cloud.
          </p>
        ) : !cloudHistoryLoaded ? (
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
            Memuat riwayat backup cloud...
          </p>
        ) : cloudBackupHistory.length ? (
          <div className="mt-3 space-y-2">
            {cloudBackupHistory.map((backup) => (
              <div key={backup.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900">{formatCloudBackupTime(backup.updatedAt)}</p>
                    <p className="mt-1 break-all text-xs font-semibold text-slate-500">{backup.id}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary min-h-10 px-3 py-2 text-xs"
                    disabled={disabled || !user}
                    onClick={() => void onHistoryRestore(backup.id)}
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Restore
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <CloudMiniMetric label="Pelanggan" value={backup.summary.customersCount} />
                  <CloudMiniMetric label="Item" value={backup.summary.itemsCount} />
                  <CloudMiniMetric label="Dokumen" value={backup.summary.documentsCount} />
                  <CloudMiniMetric label="Pembayaran" value={backup.summary.paymentsCount} />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
            Belum ada riwayat backup cloud.
          </p>
        )}
      </div>
      {!user && authReady ? (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-700">
          Login dulu sebelum memakai backup atau restore cloud.
        </p>
      ) : null}
    </section>
  )
}

function formatCloudBackupTime(value: string) {
  if (!value) return 'Belum ada'
  return `${formatDate(value.slice(0, 10))} ${value.slice(11, 16)}`
}

function CloudSummaryCards({ label, summary }: { label: string; summary: CloudBackupSummary | null }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-sm font-bold text-slate-900">{label}</p>
      {summary ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <CloudMiniMetric label="Pelanggan" value={summary.customersCount} />
          <CloudMiniMetric label="Item" value={summary.itemsCount} />
          <CloudMiniMetric label="Dokumen" value={summary.documentsCount} />
          <CloudMiniMetric label="Pembayaran" value={summary.paymentsCount} />
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-500">Belum ada backup cloud.</p>
      )}
    </div>
  )
}

function CloudMiniMetric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md bg-slate-50 p-2">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="mt-1 font-bold text-slate-900">{value}</p>
    </div>
  )
}

function LaunchReadinessPanel({
  items,
  score,
}: {
  items: ReturnType<typeof getLaunchReadinessItems>
  score: number
}) {
  return (
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Kesiapan Rilis
      </h2>
      <div className="mt-4 rounded-lg bg-slate-50 p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-600">Skor kesiapan</p>
          <p className="text-2xl font-bold tracking-normal text-brand-700">{score}%</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${score}%` }} />
        </div>
      </div>
      <div className="mt-4 space-y-2">
        {items.map((item) => (
          <div key={item.id} className="flex items-center gap-2 text-sm">
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                item.done ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className={item.done ? 'font-semibold text-slate-900' : 'text-slate-500'}>{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function ProCloudPanel({
  businessProfile,
  lastBackupAt,
  onCloudPackage,
}: {
  businessProfile: BusinessProfile
  lastBackupAt: string
  onCloudPackage: () => Promise<void>
}) {
  const localBackupReady = Boolean(lastBackupAt)
  const cloudTarget = [businessProfile.cloudProviderName, businessProfile.cloudBackupFolder]
    .filter(Boolean)
    .join(' - ')

  return (
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <Crown className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Mode Data
      </h2>
      <div className="mt-4 rounded-lg border border-slate-200 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-600">
            <Cloud className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold">Mode lokal aktif</p>
            <p className="mt-1 text-sm text-slate-500">
              Data utama tetap di perangkat. Backup cloud manual tersedia, sedangkan sinkron otomatis belum aktif.
            </p>
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-2 text-sm">
        <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
          <span className="font-semibold text-slate-600">Backup lokal</span>
          <span className={localBackupReady ? 'font-bold text-brand-700' : 'font-bold text-amber-700'}>
            {localBackupReady ? 'Tersedia' : 'Belum ada'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <span className="font-semibold text-slate-600">Target</span>
          <span className="min-w-0 break-words text-right font-bold text-slate-700">
            {businessProfile.cloudSyncEnabled ? cloudTarget || 'Belum diisi' : 'Nonaktif'}
          </span>
        </div>
        <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
          <span className="font-semibold text-slate-600">Rencana Pro</span>
          <span className="font-bold text-slate-700">Sinkron multi perangkat</span>
        </div>
      </div>
      <button type="button" className="btn btn-secondary mt-4 w-full" onClick={() => void onCloudPackage()}>
        <Download className="h-4 w-4" aria-hidden="true" />
        Paket Cloud
      </button>
    </section>
  )
}

function AppInfoPanel() {
  const [updateStatus, setUpdateStatus] = useState('Belum dicek.')
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false)
  const runtimeLabel = Capacitor.getPlatform() === 'android' ? 'APK Android' : 'PWA / Browser'
  const firebaseStatus = isFirebaseConfigured ? 'Siap' : 'Config belum lengkap'
  const buildBugMessage = () =>
    [
      'Halo AMAN Digital, saya menemukan kendala di AMAN Invoice.',
      `Perangkat: ${navigator.platform || 'Belum terdeteksi'}`,
      `Browser/APK: ${runtimeLabel}`,
      'Cerita masalah:',
      '',
    ].join('\n')
  const supportActions = [
    {
      description: 'Saran tampilan, alur, atau fitur yang perlu dibuat lebih enak.',
      icon: Send,
      label: 'Kirim Feedback',
      message: () => SUPPORT_MESSAGES.feedback,
      tone: 'border-brand-100 bg-brand-50 text-brand-700',
    },
    {
      description: 'Laporkan error, tombol tidak jalan, atau tampilan yang bermasalah.',
      icon: AlertTriangle,
      label: 'Laporkan Bug',
      message: buildBugMessage,
      tone: 'border-red-100 bg-red-50 text-red-700',
    },
    {
      description: 'Butuh arahan pakai quote, invoice, backup, atau APK.',
      icon: MessageCircle,
      label: 'Minta Bantuan',
      message: () => SUPPORT_MESSAGES.help,
      tone: 'border-blue-100 bg-blue-50 text-blue-700',
    },
  ]

  const checkForUpdate = async () => {
    if (Capacitor.getPlatform() === 'android' || !('serviceWorker' in navigator)) {
      setUpdateStatus('Update APK dilakukan dengan memasang file APK terbaru.')
      return
    }

    try {
      setIsCheckingUpdate(true)
      setUpdateStatus('Mengecek update aplikasi...')

      const registration = await navigator.serviceWorker.getRegistration()
      if (!registration) {
        setUpdateStatus('Service worker PWA belum aktif. Coba muat ulang aplikasi.')
        return
      }

      const updateFound = new Promise<boolean>((resolve) => {
        let isResolved = false
        const finish = (result: boolean) => {
          if (!isResolved) {
            isResolved = true
            resolve(result)
          }
        }

        registration.addEventListener(
          'updatefound',
          () => {
            const installingWorker = registration.installing
            if (!installingWorker) {
              finish(false)
              return
            }

            installingWorker.addEventListener('statechange', () => {
              if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                finish(true)
              }
            })
          },
          { once: true },
        )

        window.setTimeout(() => finish(Boolean(registration.waiting)), 2500)
      })

      await registration.update()
      const hasUpdate = Boolean(registration.waiting) || (await updateFound)

      if (hasUpdate) {
        setUpdateStatus('Update tersedia. Muat ulang aplikasi untuk memakai versi terbaru.')
        if (window.confirm('Update aplikasi tersedia. Muat ulang sekarang?')) {
          window.location.reload()
        }
        return
      }

      setUpdateStatus('Aplikasi sudah versi terbaru.')
    } catch {
      setUpdateStatus('Cek update gagal. Coba muat ulang aplikasi atau periksa koneksi.')
    } finally {
      setIsCheckingUpdate(false)
    }
  }

  const reloadApplication = () => {
    if (window.confirm('Muat ulang aplikasi sekarang?')) {
      window.location.reload()
    }
  }

  const clearPwaCache = async () => {
    if (Capacitor.getPlatform() === 'android') {
      setUpdateStatus('Cache PWA tidak aktif di APK build ini. Data dokumen tetap aman.')
      return
    }

    if (!('caches' in window)) {
      setUpdateStatus('Cache Storage tidak didukung di browser ini.')
      return
    }

    if (!window.confirm('Bersihkan cache PWA? Data dokumen tidak akan dihapus.')) {
      return
    }

    try {
      const cacheNames = await caches.keys()
      await Promise.all(cacheNames.map((cacheName) => caches.delete(cacheName)))
      setUpdateStatus(
        cacheNames.length
          ? 'Cache PWA dibersihkan. Muat ulang aplikasi untuk mengambil file terbaru.'
          : 'Tidak ada cache PWA yang perlu dibersihkan.',
      )
    } catch {
      setUpdateStatus('Bersihkan cache PWA gagal. Coba tutup aplikasi lalu buka kembali.')
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-lg border border-brand-100 bg-brand-50 p-4">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-brand-700">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-bold tracking-normal text-slate-950">{APP_NAME}</h2>
            <p className="mt-1 text-sm text-slate-600">
              AMAN Digital - {APP_RELEASE_STATUS}. Data tersimpan lokal di perangkat.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
          <SummaryLine label="Versi" value={APP_VERSION} />
          <SummaryLine label="Mode" value={runtimeLabel} />
          <SummaryLine label="Package APK" value={ANDROID_PACKAGE_ID} />
          <SummaryLine label="Firebase" value={firebaseStatus} />
          <SummaryLine label="Brand" value="AMAN Digital" />
          <div className="flex flex-col gap-1 rounded-lg bg-white p-3">
            <span className="text-slate-500">Website</span>
            <a
              className="break-all font-semibold text-brand-700"
              href={APP_WEBSITE_URL}
              rel="noreferrer"
              target="_blank"
            >
              amandigital.web.id/aman-invoice1
            </a>
          </div>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <FileText className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Panduan Cepat
        </h3>
        <div className="mt-3 grid gap-2 text-sm text-slate-600">
          <p className="rounded-lg bg-slate-50 p-3">
            1. Isi Profil Usaha agar logo, kontak, dan rekening muncul di dokumen.
          </p>
          <p className="rounded-lg bg-slate-50 p-3">
            2. Tambah Pelanggan dan Item agar pembuatan quote/invoice lebih cepat.
          </p>
          <p className="rounded-lg bg-slate-50 p-3">
            3. Gunakan Backup JSON atau Cloud Backup sebelum update APK.
          </p>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <RotateCcw className="h-4 w-4 text-brand-700" aria-hidden="true" />
              Update & Cache
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Pakai ini jika PWA masih menampilkan versi lama.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
            v{APP_VERSION}
          </span>
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm font-semibold text-slate-600">
          {updateStatus}
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <button
            type="button"
            className="btn btn-secondary w-full"
            disabled={isCheckingUpdate}
            onClick={() => void checkForUpdate()}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {isCheckingUpdate ? 'Mengecek' : 'Cek Update'}
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={reloadApplication}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={() => void clearPwaCache()}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Bersihkan Cache
          </button>
        </div>
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs font-semibold text-amber-700 sm:text-sm">
          Bersihkan cache hanya menghapus file aplikasi, bukan data dokumen Anda.
        </p>
      </section>

      <section className="rounded-lg border border-slate-200 p-4">
        <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <MessageCircle className="h-4 w-4 text-brand-700" aria-hidden="true" />
          Bantuan WhatsApp
        </h3>
        <p className="mt-1 text-sm text-slate-500">
          Masukan pengguna sangat membantu menyempurnakan AMAN Invoice.
        </p>
        <div className="mt-3 grid gap-2">
          {supportActions.map((action) => {
            const Icon = action.icon
            return (
              <button
                key={action.label}
                type="button"
                className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left transition hover:opacity-90 ${action.tone}`}
                onClick={() => openWhatsAppMessage(SUPPORT_WHATSAPP_PHONE, action.message())}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold">{action.label}</span>
                  <span className="mt-0.5 block text-xs font-semibold opacity-80 sm:text-sm">
                    {action.description}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <h3 className="text-sm font-bold text-slate-900">Catatan Data</h3>
        <p className="mt-1 text-sm text-slate-500">
          Data utama tetap lokal di perangkat. Backup JSON atau Cloud Backup manual tetap disarankan rutin sebelum update aplikasi.
        </p>
      </section>
    </div>
  )
}

function DocumentDetailScreen({
  businessProfile,
  customer,
  document,
  payments,
  receipts,
  onBack,
  onArchive,
  onConvert,
  onCreateReceipt,
  onDelete,
  onDeletePayment,
  onDuplicate,
  onEdit,
  onEditPayment,
  onPayment,
  onRestore,
  onShareError,
  onShared,
  onStatusChange,
}: {
  businessProfile: BusinessProfile
  customer?: Customer
  document: BusinessDocument
  payments: Payment[]
  receipts: BusinessDocument[]
  onBack: () => void
  onArchive: () => Promise<void>
  onConvert: () => void
  onCreateReceipt: (payment: Payment) => Promise<void>
  onDelete: () => Promise<void>
  onDeletePayment: (payment: Payment) => Promise<void>
  onDuplicate: () => void
  onEdit: () => void
  onEditPayment: (payment: Payment) => void
  onPayment: () => void
  onRestore: () => Promise<void>
  onShareError: (message: string) => void
  onShared: (message: string) => void
  onStatusChange: (status: DocumentStatus) => Promise<void>
}) {
  const previewRef = useRef<HTMLDivElement>(null)
  const exportPreviewRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<DocumentStatus>(document.status)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setStatus(document.status)
  }, [document.id, document.status])

  const jpgFilename = `aman-invoice-${document.number}.jpg`
  const pdfFilename = `aman-invoice-${document.number}.pdf`
  const message = buildDocumentMessage(document, customer)
  const quoteApproval = document.type === 'quote' ? getQuoteApproval(document) : null
  const quoteFollowUp = document.type === 'quote' ? getQuoteFollowUp(document) : null
  const quoteProcurementLabel =
    document.type === 'quote' ? QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)] : ''
  const isStatusSystemManaged = isSystemManagedStatus(document.type, document.status)
  const getDocumentDeliveryMessage = (label: string, result: FileDeliveryResult) => {
    if (result === 'saved') return `${label} disimpan di Documents/aman-invoice.`
    if (result === 'shared') return `${label} siap dibagikan atau disimpan lewat pilihan Android.`
    return `${label} berhasil dibuat.`
  }

  const exportImage = async () => {
    const exportNode = exportPreviewRef.current || previewRef.current
    if (!exportNode) return

    try {
      setBusy(true)
      const file = await nodeToJpgFile(exportNode, jpgFilename)
      const result = await saveOrDownloadFile(file)
      onShared(getDocumentDeliveryMessage('JPG', result))
    } catch {
      onShareError('Export JPG gagal. Coba tombol Share PDF atau tutup aplikasi lalu buka kembali.')
    } finally {
      setBusy(false)
    }
  }

  const exportPdf = async () => {
    const exportNode = exportPreviewRef.current || previewRef.current
    if (!exportNode) return

    try {
      setBusy(true)
      const file = await nodeToPdfFile(exportNode, pdfFilename)
      const result = await saveOrDownloadFile(file)
      onShared(getDocumentDeliveryMessage('PDF', result))
    } catch {
      onShareError('Export PDF gagal. Coba tombol Share PDF atau tutup aplikasi lalu buka kembali.')
    } finally {
      setBusy(false)
    }
  }

  const sharePdf = async () => {
    const exportNode = exportPreviewRef.current || previewRef.current
    if (!exportNode) return

    try {
      setBusy(true)
      const file = await nodeToPdfFile(exportNode, pdfFilename)
      const result = await shareOrDownloadFile(file, {
        title: document.number,
        text: message,
      })

      if (result === 'downloaded') {
        openWhatsAppMessage(customer?.phone || '', message)
      }

      onShared(
        result === 'shared'
          ? 'PDF berhasil dibagikan.'
          : result === 'saved'
            ? 'PDF disimpan karena share sheet tidak tersedia.'
            : 'PDF diunduh, WhatsApp dibuka untuk dikirim.',
      )
    } catch {
      onShareError('Share PDF gagal. Dokumen tetap bisa diexport ke PDF atau JPG.')
    } finally {
      setBusy(false)
    }
  }

  const exportJson = async () => {
    const file = new File(
      [buildDocumentExportJson(document, businessProfile, customer)],
      `aman-invoice-${document.number}.json`,
      { type: 'application/json' },
    )
    try {
      const result = await saveOrDownloadFile(file)
      onShared(getDocumentDeliveryMessage('JSON dokumen', result))
    } catch {
      onShareError('Export JSON dokumen gagal.')
    }
  }

  const copyMessage = async () => {
    const copied = await copyTextToClipboard(message)
    if (copied) {
      onShared('Pesan dokumen disalin.')
      return
    }

    onShareError('Salin pesan belum diizinkan browser. Coba lagi atau gunakan tombol WhatsApp.')
  }

  const openWhatsApp = () => {
    openWhatsAppMessage(customer?.phone || '', message)
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
      <section className="space-y-4">
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Kembali
        </button>
        {document.archivedAt ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            Dokumen ini sedang diarsipkan sejak {formatDate(document.archivedAt.slice(0, 10))}.
          </div>
        ) : null}
        <DocumentPreview ref={previewRef} businessProfile={businessProfile} customer={customer} document={document} />
        <div className="pointer-events-none fixed -left-[9999px] top-0 w-[794px] bg-white">
          <DocumentPreview
            ref={exportPreviewRef}
            businessProfile={businessProfile}
            customer={customer}
            document={document}
            layout="print"
          />
        </div>
      </section>

      <aside className="space-y-3 sm:space-y-5">
        <section className="panel space-y-3 p-5 sm:space-y-4">
          <div>
            <h2 className="text-base font-bold tracking-normal sm:text-lg">Aksi Dokumen</h2>
            <p className="text-xs text-slate-500 sm:text-sm">Kirim, simpan, atau proses dokumen ini.</p>
          </div>
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kirim & export</p>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void sharePdf()}>
                <Send className="h-4 w-4" aria-hidden="true" />
                Kirim PDF
              </button>
              <button type="button" className="btn btn-secondary" onClick={openWhatsApp}>
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Buka WA
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void exportPdf()}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Simpan PDF
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void exportImage()}>
                <ImageDown className="h-4 w-4" aria-hidden="true" />
                Simpan JPG
              </button>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-slate-200 pt-3 sm:space-y-2 sm:pt-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kelola dokumen</p>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              <button type="button" className="btn btn-secondary" disabled={Boolean(document.archivedAt)} onClick={onEdit}>
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Edit
              </button>
              <button type="button" className="btn btn-secondary" onClick={onDuplicate}>
                <Copy className="h-4 w-4" aria-hidden="true" />
                Duplikat
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => void copyMessage()}>
                <Clipboard className="h-4 w-4" aria-hidden="true" />
                Salin Pesan
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => void exportJson()}>
                <FileJson className="h-4 w-4" aria-hidden="true" />
                JSON
              </button>
            </div>
          </div>

          {document.type === 'quote' && document.status !== 'converted' && !document.archivedAt ? (
            <button type="button" className="btn btn-primary w-full" onClick={onConvert}>
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Convert ke Invoice
            </button>
          ) : null}
          {document.type === 'invoice' &&
          document.status !== 'paid' &&
          document.status !== 'cancelled' &&
          !document.archivedAt ? (
            <button type="button" className="btn btn-primary w-full" onClick={onPayment}>
              <Wallet className="h-4 w-4" aria-hidden="true" />
              Catat Pembayaran
            </button>
          ) : null}

          <details className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
            <summary className="cursor-pointer text-sm font-bold text-slate-700">Arsip & hapus</summary>
            <div className="mt-2 space-y-1.5 sm:mt-3 sm:space-y-2">
              {document.archivedAt ? (
                <button type="button" className="btn btn-secondary w-full" onClick={() => void onRestore()}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Kembalikan dari Arsip
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary w-full"
                  onClick={() => {
                    if (window.confirm('Arsipkan dokumen ini? Dokumen tidak akan muncul di ringkasan aktif.')) {
                      void onArchive()
                    }
                  }}
                >
                  <Archive className="h-4 w-4" aria-hidden="true" />
                  Arsipkan
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger w-full"
                onClick={() => {
                  const confirmed = window.confirm(
                    document.type === 'invoice'
                      ? 'Hapus permanen invoice ini? Pembayaran dan kwitansi terkait juga akan dihapus.'
                      : 'Hapus permanen dokumen ini? Aksi ini tidak bisa dibatalkan.',
                  )
                  if (confirmed) void onDelete()
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Hapus Permanen
              </button>
            </div>
          </details>
        </section>

        <section className="panel space-y-2 p-5 sm:space-y-3">
          <h2 className="text-base font-bold tracking-normal sm:text-lg">Status</h2>
          <select
            className="field"
            disabled={isStatusSystemManaged}
            value={status}
            onChange={(event) => setStatus(event.target.value as DocumentStatus)}
          >
            {getStatusOptions(document.type, status).map((option) => (
              <option key={option} value={option} disabled={isSystemManagedStatus(document.type, option)}>
                {STATUS_LABEL[option]}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-secondary w-full"
            disabled={Boolean(document.archivedAt) || isStatusSystemManaged}
            onClick={() => void onStatusChange(status)}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            Simpan Status
          </button>
        </section>

        {quoteApproval && quoteFollowUp ? (
          <section className="panel space-y-2 p-5 sm:space-y-3">
            <h2 className="text-base font-bold tracking-normal sm:text-lg">Kontrol Quote</h2>
            <SummaryLine label="Jenis" value={quoteProcurementLabel} />
            <SummaryLine label="TTD Pelanggan" value={QUOTE_APPROVAL_STATUS_LABEL[quoteApproval.status]} />
            <SummaryLine label="Penandatangan" value={quoteApproval.approverName || 'Belum diisi'} />
            <SummaryLine label="Follow-up" value={QUOTE_FOLLOW_UP_STATUS_LABEL[quoteFollowUp.status]} />
            <SummaryLine label="PIC" value={quoteFollowUp.ownerName || 'Belum diisi'} />
            <SummaryLine label="Due" value={quoteFollowUp.dueDate ? formatDate(quoteFollowUp.dueDate) : 'Belum dijadwalkan'} />
            <p className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 sm:p-3 sm:text-sm">
              {quoteFollowUp.nextAction || 'Next action belum diisi.'}
            </p>
          </section>
        ) : null}

        {document.type === 'invoice' ? (
          <section className="panel p-5">
            <h2 className="mb-4 text-lg font-bold tracking-normal">Pembayaran</h2>
            {payments.length ? (
              <div className="space-y-3">
                {payments.map((payment) => {
                  const receipt = receipts.find((item) => item.paymentId === payment.id)
                  return (
                    <div key={payment.id} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold">{formatRupiah(payment.amount)}</p>
                          <p className="text-sm text-slate-500">
                            {formatDate(payment.date)} - {PAYMENT_METHOD_LABEL[payment.method]}
                          </p>
                        </div>
                        {receipt ? (
                          <StatusBadge status="issued" />
                        ) : (
                          <button type="button" className="btn btn-secondary" onClick={() => void onCreateReceipt(payment)}>
                            Kwitansi
                          </button>
                        )}
                        <div className="flex flex-wrap justify-end gap-2">
                          <button type="button" className="btn btn-secondary" onClick={() => onEditPayment(payment)}>
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => {
                              const confirmed = window.confirm(
                                receipt
                                  ? 'Hapus pembayaran ini? Kwitansi terkait juga akan dihapus.'
                                  : 'Hapus pembayaran ini?',
                              )
                              if (confirmed) void onDeletePayment(payment)
                            }}
                          >
                            Hapus
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Belum ada pembayaran.</p>
            )}
          </section>
        ) : null}
      </aside>
    </div>
  )
}

function DocumentFormScreen({
  businessProfile,
  customers,
  documents,
  existingDocument,
  items,
  payments,
  saveCatalogItem,
  saveCustomer,
  saveDocument,
  sourceQuote,
  type,
  onCancel,
  onSaved,
}: {
  businessProfile: BusinessProfile
  customers: Customer[]
  documents: BusinessDocument[]
  existingDocument?: BusinessDocument
  items: CatalogItem[]
  payments: Payment[]
  saveCatalogItem: (input: CatalogItemFormState, id?: string) => Promise<CatalogItem>
  saveCustomer: (input: CustomerFormState, id?: string) => Promise<Customer>
  saveDocument: (
    document: BusinessDocument,
    initialPayment?: Omit<{ documentId: string; date: string; amount: number; method: PaymentMethod; notes: string }, 'documentId'>,
  ) => Promise<BusinessDocument>
  sourceQuote?: BusinessDocument
  type: DocumentType
  onCancel: () => void
  onSaved: (document: BusinessDocument) => void
}) {
  const baseDocument = existingDocument || sourceQuote
  const lineDiscount = baseDocument?.items.reduce((sum, item) => sum + item.discount, 0) || 0
  const initialLines = baseDocument?.items.length
    ? baseDocument.items.map((item) => ({ ...item, id: createId('line') }))
    : [emptyLine()]
  const paidAmount = existingDocument
    ? payments.filter((payment) => payment.documentId === existingDocument.id).reduce((sum, payment) => sum + payment.amount, 0)
    : 0
  const initialQuoteApproval =
    type === 'quote' && baseDocument?.type === 'quote'
      ? getQuoteApproval(baseDocument)
      : createDefaultQuoteApproval()
  const initialQuoteFollowUp =
    type === 'quote' && baseDocument?.type === 'quote'
      ? getQuoteFollowUp(baseDocument)
      : createDefaultQuoteFollowUp()

  const [customerId, setCustomerId] = useState(baseDocument?.customerId || '')
  const [newCustomer, setNewCustomer] = useState<CustomerFormState>(emptyCustomerForm)
  const [useNewCustomer, setUseNewCustomer] = useState(false)
  const [manualPayerName, setManualPayerName] = useState(baseDocument?.manualPayerName || '')
  const [date, setDate] = useState(existingDocument?.date || todayISO())
  const [dueDate, setDueDate] = useState(existingDocument?.dueDate || (type === 'invoice' ? addDays(todayISO(), 7) : ''))
  const [validUntil, setValidUntil] = useState(existingDocument?.validUntil || (type === 'quote' ? addDays(todayISO(), 7) : ''))
  const [status, setStatus] = useState<DocumentStatus>(
    existingDocument?.status || (type === 'receipt' ? 'issued' : 'draft'),
  )
  const [lines, setLines] = useState<DocumentLineItem[]>(initialLines)
  const [globalDiscount, setGlobalDiscount] = useState(Math.max(0, (baseDocument?.discountTotal || 0) - lineDiscount))
  const [taxRate, setTaxRate] = useState(baseDocument?.taxRate || 0)
  const [notes, setNotes] = useState(
    existingDocument?.notes ||
      (type === 'quote'
        ? 'Harga berlaku sesuai tanggal yang tertera.'
        : type === 'invoice'
          ? businessProfile.paymentNotes
          : ''),
  )
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(existingDocument?.paymentMethod || 'cash')
  const [initialPayment, setInitialPayment] = useState(0)
  const [initialPaymentNotes, setInitialPaymentNotes] = useState('DP awal')
  const [quoteProcurementType, setQuoteProcurementType] = useState<QuoteProcurementType>(
    type === 'quote' && baseDocument?.type === 'quote' ? getQuoteProcurementType(baseDocument) : 'services',
  )
  const [quoteApprovalStatus, setQuoteApprovalStatus] = useState<QuoteApprovalStatus>(initialQuoteApproval.status)
  const [quoteApproverName, setQuoteApproverName] = useState(initialQuoteApproval.approverName)
  const [quoteApproverRole, setQuoteApproverRole] = useState(initialQuoteApproval.approverRole)
  const [quoteApprovedAt, setQuoteApprovedAt] = useState(initialQuoteApproval.approvedAt)
  const [quoteApprovalNote, setQuoteApprovalNote] = useState(initialQuoteApproval.note)
  const [quoteFollowUpStatus, setQuoteFollowUpStatus] = useState<QuoteFollowUpStatus>(initialQuoteFollowUp.status)
  const [quoteFollowUpOwnerName, setQuoteFollowUpOwnerName] = useState(initialQuoteFollowUp.ownerName)
  const [quoteFollowUpNextAction, setQuoteFollowUpNextAction] = useState(initialQuoteFollowUp.nextAction)
  const [quoteFollowUpDueDate, setQuoteFollowUpDueDate] = useState(initialQuoteFollowUp.dueDate)
  const [quoteFollowUpLastContactAt, setQuoteFollowUpLastContactAt] = useState(initialQuoteFollowUp.lastContactAt)
  const [quoteFollowUpNote, setQuoteFollowUpNote] = useState(initialQuoteFollowUp.note)
  const [quoteApprovalOpen, setQuoteApprovalOpen] = useState(
    Boolean(
      initialQuoteApproval.status !== 'pending' ||
        initialQuoteApproval.approverName ||
        initialQuoteApproval.approverRole ||
        initialQuoteApproval.approvedAt ||
        initialQuoteApproval.note,
    ),
  )
  const [quoteFollowUpOpen, setQuoteFollowUpOpen] = useState(
    Boolean(
      initialQuoteFollowUp.status !== 'open' ||
        initialQuoteFollowUp.ownerName ||
        initialQuoteFollowUp.nextAction ||
        initialQuoteFollowUp.dueDate ||
        initialQuoteFollowUp.lastContactAt ||
        initialQuoteFollowUp.note,
    ),
  )
  const [saveNewItems, setSaveNewItems] = useState(true)
  const [error, setError] = useState('')

  const totals = calculateTotals(lines, globalDiscount, taxRate, type === 'receipt' ? 0 : paidAmount)
  const documentNumber =
    existingDocument?.number || nextDocumentNumber(type, documents, date || todayISO())
  const isStatusSystemManaged = isSystemManagedStatus(type, status)

  const updateLine = (id: string, patch: Partial<DocumentLineItem>) => {
    setLines((currentLines) =>
      currentLines.map((line) =>
        line.id === id
          ? {
              ...line,
              ...patch,
            }
          : line,
      ),
    )
  }

  const applyCatalogItem = (lineId: string, itemId: string) => {
    const item = items.find((catalogItem) => catalogItem.id === itemId)
    if (!item) return

    updateLine(lineId, {
      itemId: item.id,
      name: item.name,
      description: item.description,
      unit: item.unit,
      price: item.defaultPrice,
    })
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    let finalCustomerId = customerId

    if (useNewCustomer && newCustomer.name.trim()) {
      const savedCustomer = await saveCustomer(newCustomer)
      finalCustomerId = savedCustomer.id
    }

    if (type !== 'receipt' && !finalCustomerId) {
      setError('Pilih atau tambah pelanggan terlebih dahulu.')
      return
    }

    if (type === 'receipt' && !finalCustomerId && !manualPayerName.trim()) {
      setError('Isi pelanggan atau nama penerima pembayaran.')
      return
    }

    const validLines = lines.filter((line) => line.name.trim())
    if (!validLines.length) {
      setError('Tambahkan minimal satu item dokumen.')
      return
    }

    const hasInvalidLineNumber = validLines.some(
      (line) =>
        isInvalidNonNegativeNumber(line.qty) ||
        isInvalidNonNegativeNumber(line.price) ||
        isInvalidNonNegativeNumber(line.discount),
    )
    const hasInvalidSummaryNumber =
      (type !== 'receipt' && (isInvalidNonNegativeNumber(globalDiscount) || isInvalidNonNegativeNumber(taxRate))) ||
      (type === 'invoice' && !existingDocument && isInvalidNonNegativeNumber(initialPayment))

    if (hasInvalidLineNumber || hasInvalidSummaryNumber) {
      setError('Qty, harga, diskon, pajak, dan DP tidak boleh negatif atau tidak valid.')
      return
    }

    const finalTotals = calculateTotals(
      validLines,
      type === 'receipt' ? 0 : globalDiscount,
      type === 'receipt' ? 0 : taxRate,
      type === 'receipt' ? 0 : paidAmount,
    )

    if (type === 'invoice' && paidAmount > finalTotals.grandTotal) {
      setError('Total invoice lebih kecil dari pembayaran yang sudah tercatat. Edit pembayaran dulu.')
      return
    }

    if (type === 'invoice' && initialPayment > finalTotals.grandTotal) {
      setError('DP awal melebihi total invoice.')
      return
    }

    const now = nowISO()
    const document: BusinessDocument = {
      id: existingDocument?.id || createId('doc'),
      type,
      number: documentNumber,
      customerId: finalCustomerId,
      manualPayerName: type === 'receipt' ? manualPayerName.trim() : undefined,
      date,
      dueDate: type === 'invoice' ? dueDate : '',
      validUntil: type === 'quote' ? validUntil : '',
      status,
      items: finalTotals.items,
      subtotal: finalTotals.subtotal,
      discountTotal: finalTotals.discountTotal,
      taxRate: type === 'receipt' ? 0 : taxRate,
      taxTotal: finalTotals.taxTotal,
      grandTotal: finalTotals.grandTotal,
      paidAmount: type === 'receipt' ? finalTotals.grandTotal : paidAmount,
      remainingAmount: type === 'receipt' ? 0 : Math.max(0, finalTotals.grandTotal - paidAmount),
      notes,
      paymentMethod: type === 'receipt' ? paymentMethod : undefined,
      sourceQuoteId: type === 'invoice' ? sourceQuote?.id || existingDocument?.sourceQuoteId || null : null,
      paymentId: existingDocument?.paymentId || null,
      ...(type === 'quote'
        ? {
            quoteProcurementType,
            quoteApproval: {
              approvedAt: quoteApprovedAt,
              approverName: quoteApproverName.trim(),
              approverRole: quoteApproverRole.trim(),
              note: quoteApprovalNote.trim(),
              status: quoteApprovalStatus,
            },
            quoteFollowUp: {
              dueDate: quoteFollowUpDueDate,
              lastContactAt: quoteFollowUpLastContactAt,
              nextAction: quoteFollowUpNextAction.trim(),
              note: quoteFollowUpNote.trim(),
              ownerName: quoteFollowUpOwnerName.trim(),
              status: quoteFollowUpStatus,
            },
          }
        : {}),
      createdAt: existingDocument?.createdAt || now,
      updatedAt: now,
    }

    if (saveNewItems) {
      const existingItemNames = new Set(items.map((item) => item.name.toLowerCase()))
      for (const line of finalTotals.items) {
        if (!existingItemNames.has(line.name.toLowerCase())) {
          await saveCatalogItem({
            name: line.name,
            type: 'service',
            unit: line.unit || 'unit',
            defaultPrice: line.price,
            description: line.description,
          })
        }
      }
    }

    try {
      const savedDocument = await saveDocument(
        document,
        type === 'invoice' && !existingDocument && initialPayment > 0
          ? {
              date,
              amount: initialPayment,
              method: paymentMethod,
              notes: initialPaymentNotes,
          }
          : undefined,
      )
      onSaved(savedDocument)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Dokumen gagal disimpan.')
    }
  }

  return (
    <form className="space-y-5" onSubmit={(event) => void submit(event)}>
      <div className="panel p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <button type="button" className="btn btn-secondary mb-4" onClick={onCancel}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Batal
            </button>
            <h2 className="text-xl font-bold tracking-normal">{documentNumber}</h2>
            <p className="mt-1 text-sm text-slate-500">{DOCUMENT_LABEL[type]} untuk {businessProfile.name || 'usaha Anda'}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 md:w-[460px]">
            <TextField label="Tanggal" type="date" value={date} onChange={setDate} />
            <label>
              <span className="label">Status</span>
              <select
                className="field"
                disabled={isStatusSystemManaged}
                value={status}
                onChange={(event) => setStatus(event.target.value as DocumentStatus)}
              >
                {getStatusOptions(type, status).map((option) => (
                  <option key={option} value={option} disabled={isSystemManagedStatus(type, option)}>
                    {STATUS_LABEL[option]}
                  </option>
                ))}
              </select>
            </label>
            {type === 'quote' ? (
              <TextField label="Berlaku sampai" type="date" value={validUntil} onChange={setValidUntil} />
            ) : null}
            {type === 'invoice' ? (
              <TextField label="Jatuh tempo" type="date" value={dueDate} onChange={setDueDate} />
            ) : null}
            {type === 'receipt' ? (
              <label>
                <span className="label">Metode</span>
                <select className="field" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_LABEL[method]}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="space-y-5">
          <div className="panel space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-normal">{type === 'receipt' ? 'Penerima' : 'Pelanggan'}</h2>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setUseNewCustomer((value) => !value)}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {useNewCustomer ? 'Pilih Pelanggan' : 'Pelanggan Baru'}
              </button>
            </div>

            {!useNewCustomer ? (
              <label>
                <span className="label">Pilih pelanggan</span>
                <select className="field" value={customerId} onChange={(event) => setCustomerId(event.target.value)}>
                  <option value="">Pilih pelanggan</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="Nama pelanggan" value={newCustomer.name} onChange={(value) => setNewCustomer({ ...newCustomer, name: value })} />
                <TextField label="WhatsApp" value={newCustomer.phone} onChange={(value) => setNewCustomer({ ...newCustomer, phone: value })} />
                <TextField label="Nama usaha" value={newCustomer.companyName} onChange={(value) => setNewCustomer({ ...newCustomer, companyName: value })} />
                <TextField label="Email" value={newCustomer.email} onChange={(value) => setNewCustomer({ ...newCustomer, email: value })} />
              </div>
            )}

            {type === 'receipt' ? (
              <TextField label="Nama manual jika tanpa pelanggan" value={manualPayerName} onChange={setManualPayerName} />
            ) : null}
          </div>

          <div className="panel space-y-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold tracking-normal">Item Dokumen</h2>
              <button type="button" className="btn btn-secondary" onClick={() => setLines([...lines, emptyLine()])}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Item
              </button>
            </div>
            <div className="space-y-4">
              {lines.map((line, index) => (
                <div key={line.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <p className="text-sm font-bold text-slate-700">Item {index + 1}</p>
                    {lines.length > 1 ? (
                      <button
                        type="button"
                        className="icon-btn"
                        title="Hapus item"
                        aria-label="Hapus item"
                        onClick={() => setLines(lines.filter((item) => item.id !== line.id))}
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 md:grid-cols-6">
                    <label className="md:col-span-2">
                      <span className="label">Pilih item tersimpan</span>
                      <select className="field" value={line.itemId || ''} onChange={(event) => applyCatalogItem(line.id, event.target.value)}>
                        <option value="">Input manual</option>
                        {items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="md:col-span-4">
                      <TextField label="Nama item" value={line.name} onChange={(value) => updateLine(line.id, { name: value })} />
                    </div>
                    <div className="md:col-span-6">
                      <TextField label="Deskripsi" value={line.description} onChange={(value) => updateLine(line.id, { description: value })} />
                    </div>
                    <NumberField label="Qty" value={line.qty} min={0} onChange={(value) => updateLine(line.id, { qty: value })} />
                    <TextField label="Satuan" value={line.unit} onChange={(value) => updateLine(line.id, { unit: value })} />
                    <NumberField label="Harga" value={line.price} min={0} onChange={(value) => updateLine(line.id, { price: value })} />
                    <NumberField label="Diskon item" value={line.discount} min={0} onChange={(value) => updateLine(line.id, { discount: value })} />
                    <div className="md:col-span-2">
                      <span className="label">Subtotal</span>
                      <div className="rounded-md bg-slate-50 px-3 py-2.5 text-sm font-bold text-brand-700">
                        {formatRupiah(calculateTotals([line]).grandTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
                checked={saveNewItems}
                onChange={(event) => setSaveNewItems(event.target.checked)}
              />
              Simpan item baru ke daftar barang/jasa
            </label>
          </div>

          <div className="panel space-y-4 p-5">
            {/* Heading dijadikan label terhubung lewat id: sebelumnya textarea
                ini tidak punya nama aksesibel sama sekali (heading biasa tidak
                terhubung secara programatik). Dua textarea catatan lain di form
                ini sudah memakai pola <label>, ini yang terlewat. */}
            <h2 id="doc-notes-label" className="text-lg font-bold tracking-normal">Catatan</h2>
            <textarea
              id="doc-notes"
              aria-labelledby="doc-notes-label"
              className="field min-h-28"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>
        </section>

        <aside className="space-y-5">
          {type !== 'receipt' ? (
            <section className="panel space-y-3 p-5">
              <h2 className="text-lg font-bold tracking-normal">Diskon & Pajak</h2>
              <NumberField label="Diskon global" value={globalDiscount} min={0} onChange={setGlobalDiscount} />
              <NumberField label="Pajak (%)" value={taxRate} min={0} onChange={setTaxRate} />
            </section>
          ) : null}

          {type === 'quote' ? (
            <section className="panel space-y-4 p-5">
              <div>
                <h2 className="text-lg font-bold tracking-normal">Quote</h2>
                <p className="text-sm text-slate-500">Isi kategori dulu. TTD dan follow-up bisa dilengkapi saat perlu.</p>
              </div>
              <label>
                <span className="label">Jenis pengadaan</span>
                <select
                  className="field"
                  value={quoteProcurementType}
                  onChange={(event) => setQuoteProcurementType(event.target.value as QuoteProcurementType)}
                >
                  {QUOTE_PROCUREMENT_TYPES.map((option) => (
                    <option key={option} value={option}>
                      {QUOTE_PROCUREMENT_LABEL[option]}
                    </option>
                  ))}
                </select>
              </label>

              <details
                className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                open={quoteApprovalOpen}
                onToggle={(event) => setQuoteApprovalOpen(event.currentTarget.open)}
              >
                <summary className="cursor-pointer text-sm font-bold text-slate-700">
                  TTD Pelanggan - {QUOTE_APPROVAL_STATUS_LABEL[quoteApprovalStatus]}
                </summary>
                <div className="mt-3 space-y-3">
                  <label>
                    <span className="label">Status TTD</span>
                    <select
                      className="field"
                      value={quoteApprovalStatus}
                      onChange={(event) => setQuoteApprovalStatus(event.target.value as QuoteApprovalStatus)}
                    >
                      {QUOTE_APPROVAL_STATUSES.map((option) => (
                        <option key={option} value={option}>
                          {QUOTE_APPROVAL_STATUS_LABEL[option]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextField label="Nama penandatangan" value={quoteApproverName} onChange={setQuoteApproverName} />
                  <TextField label="Jabatan/peran" value={quoteApproverRole} onChange={setQuoteApproverRole} />
                  <TextField label="Tanggal TTD" type="date" value={quoteApprovedAt} onChange={setQuoteApprovedAt} />
                  <label>
                    <span className="label">Catatan internal</span>
                    <textarea
                      className="field min-h-24"
                      value={quoteApprovalNote}
                      onChange={(event) => setQuoteApprovalNote(event.target.value)}
                    />
                  </label>
                </div>
              </details>

              <details
                className="rounded-lg border border-slate-200 bg-slate-50 p-3"
                open={quoteFollowUpOpen}
                onToggle={(event) => setQuoteFollowUpOpen(event.currentTarget.open)}
              >
                <summary className="cursor-pointer text-sm font-bold text-slate-700">
                  Follow-up Owner - {QUOTE_FOLLOW_UP_STATUS_LABEL[quoteFollowUpStatus]}
                </summary>
                <div className="mt-3 space-y-3">
                  <label>
                    <span className="label">Status follow-up</span>
                    <select
                      className="field"
                      value={quoteFollowUpStatus}
                      onChange={(event) => setQuoteFollowUpStatus(event.target.value as QuoteFollowUpStatus)}
                    >
                      {QUOTE_FOLLOW_UP_STATUSES.map((option) => (
                        <option key={option} value={option}>
                          {QUOTE_FOLLOW_UP_STATUS_LABEL[option]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextField label="PIC/owner" value={quoteFollowUpOwnerName} onChange={setQuoteFollowUpOwnerName} />
                  <TextField label="Next action" value={quoteFollowUpNextAction} onChange={setQuoteFollowUpNextAction} />
                  <TextField label="Tanggal follow-up" type="date" value={quoteFollowUpDueDate} onChange={setQuoteFollowUpDueDate} />
                  <TextField
                    label="Kontak terakhir"
                    type="date"
                    value={quoteFollowUpLastContactAt}
                    onChange={setQuoteFollowUpLastContactAt}
                  />
                  <label>
                    <span className="label">Catatan follow-up</span>
                    <textarea
                      className="field min-h-24"
                      value={quoteFollowUpNote}
                      onChange={(event) => setQuoteFollowUpNote(event.target.value)}
                    />
                  </label>
                </div>
              </details>
            </section>
          ) : null}

          {type === 'invoice' && !existingDocument ? (
            <section className="panel space-y-3 p-5">
              <h2 className="text-lg font-bold tracking-normal">DP Awal</h2>
              <NumberField label="Jumlah DP" value={initialPayment} min={0} onChange={setInitialPayment} />
              <label>
                <span className="label">Metode</span>
                <select className="field" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as PaymentMethod)}>
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {PAYMENT_METHOD_LABEL[method]}
                    </option>
                  ))}
                </select>
              </label>
              <TextField label="Catatan DP" value={initialPaymentNotes} onChange={setInitialPaymentNotes} />
            </section>
          ) : null}

          <section className="panel space-y-3 p-5">
            <h2 className="text-lg font-bold tracking-normal">Ringkasan</h2>
            <SummaryLine label="Subtotal" value={formatRupiah(totals.subtotal)} />
            <SummaryLine label="Diskon" value={`-${formatRupiah(totals.discountTotal)}`} />
            <SummaryLine label="Pajak" value={formatRupiah(totals.taxTotal)} />
            <div className="border-t border-slate-200 pt-3">
              <SummaryLine label="Total" value={formatRupiah(totals.grandTotal)} strong />
              {type === 'invoice' ? (
                <>
                  <SummaryLine label="Terbayar" value={formatRupiah(paidAmount + initialPayment)} />
                  <SummaryLine label="Sisa" value={formatRupiah(Math.max(0, totals.grandTotal - paidAmount - initialPayment))} />
                </>
              ) : null}
            </div>
            {error ? <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p> : null}
            <button type="submit" className="btn btn-primary w-full">
              <Save className="h-4 w-4" aria-hidden="true" />
              Simpan {DOCUMENT_LABEL[type]}
            </button>
          </section>
        </aside>
      </div>
    </form>
  )
}

function RestoreConfirmDialog({
  currentCounts,
  payload,
  safetyReport,
  onCancel,
  onConfirm,
}: {
  currentCounts: {
    customers: number
    documents: number
    items: number
    payments: number
    reminderLogs: number
  }
  payload: BackupPayload
  safetyReport: ReturnType<typeof getDataSafetyReport>
  onCancel: () => void
  onConfirm: () => Promise<void>
}) {
  const nextCounts = {
    customers: payload.data.customers.length,
    documents: payload.data.documents.length,
    items: payload.data.items.length,
    payments: payload.data.payments.length,
    reminderLogs: payload.data.reminderLogs.length,
  }
  const issuePreview = safetyReport.issues.slice(0, 4)

  return (
    <Modal title="Konfirmasi Restore Backup" onClose={onCancel}>
      <div className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p>
              Restore akan mengganti seluruh data lokal saat ini. Aplikasi akan mengunduh snapshot
              data lama sebelum restore berjalan.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <RestoreCountCard title="Data saat ini" counts={currentCounts} />
          <RestoreCountCard title="Isi backup" counts={nextCounts} />
        </div>

        <div
          className={`rounded-lg border p-4 text-sm ${
            safetyReport.hasBlockingIssues
              ? 'border-red-200 bg-red-50 text-red-700'
              : safetyReport.issues.length
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-brand-200 bg-brand-50 text-brand-700'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="font-bold">Pemeriksaan backup</p>
            <p className="font-bold">{safetyReport.summary}</p>
          </div>
          {issuePreview.length ? (
            <div className="mt-3 space-y-2">
              {issuePreview.map((issue) => (
                <p key={issue.id}>{issue.label}</p>
              ))}
            </div>
          ) : (
            <p className="mt-2">Tidak ada relasi data yang putus.</p>
          )}
        </div>

        <p className="text-sm text-slate-500">
          File backup dibuat pada {formatDate(payload.exportedAt.slice(0, 10))}.
        </p>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Batal
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={safetyReport.hasBlockingIssues}
            onClick={() => void onConfirm()}
          >
            {safetyReport.hasBlockingIssues ? 'Restore Ditahan' : 'Restore Sekarang'}
          </button>
        </div>
      </div>
    </Modal>
  )
}

function RestoreCountCard({
  counts,
  title,
}: {
  counts: {
    customers: number
    documents: number
    items: number
    payments: number
    reminderLogs: number
  }
  title: string
}) {
  return (
    <div className="rounded-lg border border-slate-200 p-4 text-sm">
      <p className="font-bold text-slate-900">{title}</p>
      <div className="mt-3 space-y-1 text-slate-600">
        <p>Pelanggan: {counts.customers}</p>
        <p>Item: {counts.items}</p>
        <p>Dokumen: {counts.documents}</p>
        <p>Pembayaran: {counts.payments}</p>
        <p>Reminder: {counts.reminderLogs}</p>
      </div>
    </div>
  )
}

function PaymentDialog({
  invoice,
  payment,
  onClose,
  onSaved,
}: {
  invoice: BusinessDocument
  payment?: Payment
  onClose: () => void
  onSaved: (
    input: { documentId: string; date: string; amount: number; method: PaymentMethod; notes: string },
    createReceipt: boolean,
  ) => Promise<void>
}) {
  const [date, setDate] = useState(payment?.date || todayISO())
  const [amount, setAmount] = useState(payment?.amount || invoice.remainingAmount || invoice.grandTotal)
  const [method, setMethod] = useState<PaymentMethod>(payment?.method || 'transfer')
  const [notes, setNotes] = useState(payment?.notes || 'Pembayaran invoice')
  const [createReceipt, setCreateReceipt] = useState(true)
  const [error, setError] = useState('')
  const maxAmount = Math.max(0, invoice.remainingAmount + (payment?.amount || 0))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Jumlah pembayaran harus lebih dari 0.')
      return
    }

    if (amount > maxAmount) {
      setError('Jumlah pembayaran melebihi sisa tagihan. Periksa nominal sebelum menyimpan.')
      return
    }

    await onSaved(
      {
        documentId: invoice.id,
        date,
        amount,
        method,
        notes,
      },
      payment ? false : createReceipt,
    )
  }

  return (
    <Modal title={`${payment ? 'Edit' : 'Catat'} Pembayaran ${invoice.number}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
        <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
          Batas pembayaran: <span className="font-bold text-slate-900">{formatRupiah(maxAmount)}</span>
        </div>
        <TextField label="Tanggal pembayaran" type="date" value={date} onChange={setDate} />
        <NumberField label="Jumlah bayar" value={amount} min={0} onChange={setAmount} />
        <label>
          <span className="label">Metode bayar</span>
          <select className="field" value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((paymentMethod) => (
              <option key={paymentMethod} value={paymentMethod}>
                {PAYMENT_METHOD_LABEL[paymentMethod]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Catatan</span>
          <textarea className="field min-h-20" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {!payment ? (
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
              checked={createReceipt}
              onChange={(event) => setCreateReceipt(event.target.checked)}
            />
            Buat kwitansi otomatis
          </label>
        ) : null}
        {error ? <p className="rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Batal
          </button>
          <button type="submit" className="btn btn-primary">
            {payment ? 'Perbarui Pembayaran' : 'Simpan Pembayaran'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function QuickCreateSheet({
  onClose,
  onCreate,
  onCustomer,
}: {
  onClose: () => void
  onCreate: (type: DocumentType) => void
  onCustomer: () => void
}) {
  return (
    <Modal title="Buat Dokumen" onClose={onClose}>
      <div className="grid gap-3">
        <button type="button" className="btn btn-primary justify-start" onClick={() => onCreate('quote')}>
          <FileText className="h-4 w-4" aria-hidden="true" />
          Buat Penawaran
        </button>
        <button type="button" className="btn btn-secondary justify-start" onClick={() => onCreate('invoice')}>
          <CreditCard className="h-4 w-4" aria-hidden="true" />
          Buat Invoice
        </button>
        <button type="button" className="btn btn-secondary justify-start" onClick={() => onCreate('receipt')}>
          <Receipt className="h-4 w-4" aria-hidden="true" />
          Buat Kwitansi
        </button>
        <button type="button" className="btn btn-secondary justify-start" onClick={onCustomer}>
          <Users className="h-4 w-4" aria-hidden="true" />
          Tambah Pelanggan
        </button>
      </div>
    </Modal>
  )
}

function Modal({
  children,
  onClose,
  title,
}: {
  children: React.ReactNode
  onClose: () => void
  title: string
}) {
  return (
    <div
      className="fixed inset-0 z-40 grid place-items-end bg-slate-950/45 p-0 sm:place-items-center sm:p-4"
      style={{ paddingTop: 'var(--safe-top)', paddingBottom: 'var(--safe-bottom)' }}
    >
      <div
        className="w-full overflow-y-auto rounded-t-xl bg-white p-5 shadow-soft sm:max-w-lg sm:rounded-xl"
        style={{ maxHeight: 'calc(92dvh - var(--safe-top) - var(--safe-bottom))' }}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-normal">{title}</h2>
          <button type="button" className="icon-btn" title="Tutup" aria-label="Tutup" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

function SummaryLine({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3 ${strong ? 'text-base font-bold' : ''}`}>
      <span className="text-slate-500 sm:shrink-0">{label}</span>
      <span className={`min-w-0 break-words sm:text-right ${strong ? 'text-brand-700' : 'font-semibold text-slate-900'}`}>
        {value}
      </span>
    </div>
  )
}

function TextField({
  label,
  onChange,
  required,
  type = 'text',
  value,
}: {
  label: string
  onChange: (value: string) => void
  required?: boolean
  type?: string
  value: string
}) {
  return (
    <label>
      <span className="label">{label}</span>
      <input
        className="field"
        required={required}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  )
}

function NumberField({
  label,
  min,
  onChange,
  value,
}: {
  label: string
  min?: number
  onChange: (value: number) => void
  value: number
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draftValue, setDraftValue] = useState(() => formatNumberInputValue(value, min))

  useEffect(() => {
    if (!isEditing) {
      setDraftValue(formatNumberInputValue(value, min))
    }
  }, [isEditing, min, value])

  const commitValue = (rawValue: string) => {
    onChange(normalizeNumberInput(rawValue, min))
  }

  return (
    <label>
      <span className="label">{label}</span>
      <input
        className="field"
        inputMode="decimal"
        min={min}
        step="any"
        type="number"
        value={isEditing ? draftValue : formatNumberInputValue(value, min)}
        onBlur={() => {
          const normalizedValue = normalizeNumberInput(draftValue, min)
          onChange(normalizedValue)
          setDraftValue(String(normalizedValue))
          setIsEditing(false)
        }}
        onChange={(event) => {
          const rawValue = sanitizeNumberDraftValue(event.target.value)
          setDraftValue(rawValue)
          commitValue(rawValue)
        }}
        onFocus={(event) => {
          setIsEditing(true)
          setDraftValue(formatNumberInputValue(value, min))
          if (normalizeNumberInput(value, min) === 0) {
            event.currentTarget.select()
          }
        }}
      />
    </label>
  )
}

export default App
