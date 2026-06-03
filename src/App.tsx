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
import { Capacitor } from '@capacitor/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { AppShell } from './components/AppShell'
import type { MainScreen } from './components/navItems'
import { DocumentPreview } from './components/DocumentPreview'
import { EmptyState } from './components/EmptyState'
import { StatusBadge } from './components/StatusBadge'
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

const copyTextToClipboard = async (text: string): Promise<void> => {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  textarea.remove()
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

  const getExportMessage = (label: string, result: 'downloaded' | 'saved') =>
    result === 'saved' ? `${label} disimpan di Documents/aman-invoice.` : `${label} berhasil dibuat.`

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
            customers: 'Pelanggan & Item',
            reports: 'Laporan',
            settings: 'Pengaturan',
          }[screen]

  const subtitle =
    view.kind === 'main'
      ? {
          home: 'Ringkasan cepat kondisi dokumen usaha.',
          documents: 'Kelola penawaran, invoice, dan kwitansi dari satu tempat.',
          customers: 'Simpan pelanggan dan item agar dokumen lebih cepat dibuat.',
          reports: 'Pantau tagihan, pembayaran, dan pelanggan utama.',
          settings: 'Atur profil usaha, backup, dan restore data lokal.',
        }[screen]
      : undefined

  let content: React.ReactNode

  if (data.loading || !data.businessProfile) {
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
          lastBackupAt={lastBackupAt}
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
          className={`fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-md rounded-lg px-4 py-3 text-sm font-semibold shadow-soft md:bottom-6 ${
            toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-slate-950 text-white'
          }`}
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

interface HomeScreenProps {
  businessProfile: BusinessProfile
  customers: Customer[]
  documents: BusinessDocument[]
  lastBackupAt: string
  payments: Payment[]
  onCreate: (type: DocumentType) => void
  onNavigate: (screen: MainScreen) => void
  onOpenDocument: (documentId: string) => void
}

function HomeScreen({
  businessProfile,
  customers,
  documents,
  lastBackupAt,
  payments,
  onCreate,
  onNavigate,
  onOpenDocument,
}: HomeScreenProps) {
  const today = todayISO()
  const currentMonth = today.slice(0, 7)
  const monthlyQuotes = documents.filter(
    (document) => document.type === 'quote' && document.date.startsWith(currentMonth),
  )
  const monthlyInvoices = documents.filter(
    (document) => document.type === 'invoice' && document.date.startsWith(currentMonth),
  )
  const monthlyPayments = payments.filter((payment) => payment.date.startsWith(currentMonth))
  const unpaidInvoices = documents.filter(
    (document) => document.type === 'invoice' && document.remainingAmount > 0 && document.status !== 'cancelled',
  )
  const reminderLeadDays = businessProfile.reminderLeadDays || 7
  const dueSoon = getReminderInvoices(unpaidInvoices, today, reminderLeadDays)
  const profileComplete = Boolean(businessProfile.name && businessProfile.phone)

  const metrics = [
    {
      label: 'Total Penawaran',
      value: formatRupiah(monthlyQuotes.reduce((total, document) => total + document.grandTotal, 0)),
      icon: FileText,
      tone: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Total Tagihan',
      value: formatRupiah(monthlyInvoices.reduce((total, document) => total + document.grandTotal, 0)),
      icon: CreditCard,
      tone: 'bg-brand-50 text-brand-700',
    },
    {
      label: 'Total Terbayar',
      value: formatRupiah(monthlyPayments.reduce((total, payment) => total + payment.amount, 0)),
      icon: Wallet,
      tone: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Belum Dibayar',
      value: formatRupiah(unpaidInvoices.reduce((total, document) => total + document.remainingAmount, 0)),
      icon: Bell,
      tone: 'bg-amber-50 text-amber-700',
    },
  ]

  return (
    <div className="space-y-5">
      {!profileComplete ? (
        <div className="panel flex flex-col gap-4 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold text-brand-700">Profil usaha belum lengkap</p>
            <h2 className="mt-1 text-xl font-bold tracking-normal">Isi nama usaha dan WhatsApp dulu</h2>
            <p className="mt-1 text-sm text-slate-500">
              Dokumen tetap bisa dibuat, tetapi preview akan memakai placeholder sampai profil diisi.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('settings')}>
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Atur Profil
          </button>
        </div>
      ) : null}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <div key={metric.label} className="panel p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-500">{metric.label}</p>
                <span className={`flex h-10 w-10 items-center justify-center rounded-md ${metric.tone}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-4 text-2xl font-bold tracking-normal text-slate-950">{metric.value}</p>
              <p className="mt-1 text-xs text-slate-400">Bulan ini</p>
            </div>
          )
        })}
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="panel p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-normal">Aksi Cepat</h2>
              <p className="text-sm text-slate-500">Mulai dari dokumen yang paling sering dipakai.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <button type="button" className="btn btn-primary justify-start" onClick={() => onCreate('quote')}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              Penawaran
            </button>
            <button type="button" className="btn btn-secondary justify-start" onClick={() => onCreate('invoice')}>
              <CreditCard className="h-4 w-4" aria-hidden="true" />
              Invoice
            </button>
            <button type="button" className="btn btn-secondary justify-start" onClick={() => onCreate('receipt')}>
              <Receipt className="h-4 w-4" aria-hidden="true" />
              Kwitansi
            </button>
          </div>

          <div className="mt-6 grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
            <InfoTile label="Pelanggan" value={formatPlainNumber(customers.length)} />
            <InfoTile label="Dokumen" value={formatPlainNumber(documents.length)} />
            <InfoTile
              label="Backup"
              value={lastBackupAt ? formatDate(lastBackupAt.slice(0, 10)) : 'Belum ada'}
            />
          </div>
        </div>

        <div className="panel p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-bold tracking-normal">Jatuh Tempo</h2>
            <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => onNavigate('documents')}>
              Lihat semua
            </button>
          </div>
          {dueSoon.length ? (
            <div className="space-y-3">
              {dueSoon.slice(0, 4).map((document) => (
                <DueSoonButton
                  key={document.id}
                  document={document}
                  reminder={getInvoiceReminderInfo(document, today, reminderLeadDays)}
                  onOpen={() => onOpenDocument(document.id)}
                />
              ))}
            </div>
          ) : (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">
              Tidak ada invoice jatuh tempo dalam 7 hari.
            </p>
          )}
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-normal">Dokumen Terbaru</h2>
          <button type="button" className="text-sm font-semibold text-brand-700" onClick={() => onNavigate('documents')}>
            Buka Dokumen
          </button>
        </div>
        {documents.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {documents.slice(0, 6).map((document) => (
              <DocumentMiniCard
                key={document.id}
                document={document}
                customer={customers.find((customer) => customer.id === document.customerId)}
                onOpen={() => onOpenDocument(document.id)}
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
    <div className="rounded-lg bg-slate-50 p-3">
      <p className="text-xs font-semibold uppercase tracking-normal text-slate-500">{label}</p>
      <p className="mt-1 text-lg font-bold">{value}</p>
    </div>
  )
}

function DueSoonButton({
  document,
  onOpen,
  reminder,
}: {
  document: BusinessDocument
  onOpen: () => void
  reminder: ReturnType<typeof getInvoiceReminderInfo>
}) {
  return (
    <button
      type="button"
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 text-left hover:bg-slate-50"
      onClick={onOpen}
    >
      <span>
        <span className="block text-sm font-bold">{document.number}</span>
        <span className="text-xs text-slate-500">Tempo {formatDate(document.dueDate)}</span>
      </span>
      <span className="text-right">
        <span className={`mb-1 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${reminder.tone}`}>
          {reminder.label}
        </span>
        <span className="block text-sm font-bold text-amber-700">{formatRupiah(document.remainingAmount)}</span>
      </span>
    </button>
  )
}

function DocumentMiniCard({
  document,
  customer,
  onOpen,
}: {
  document: BusinessDocument
  customer?: Customer
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className="rounded-lg border border-slate-200 bg-white p-4 text-left transition hover:border-brand-100 hover:bg-brand-50/30"
      onClick={onOpen}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {DOCUMENT_LABEL[document.type]}
          </p>
          <p className="mt-1 font-bold text-slate-950">{document.number}</p>
        </div>
        <StatusBadge status={document.status} />
      </div>
      <p className="truncate text-sm text-slate-500">{customer?.name || document.manualPayerName || 'Pelanggan'}</p>
      <p className="mt-3 text-lg font-bold text-brand-700">{formatRupiah(document.grandTotal)}</p>
    </button>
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

  const filteredDocuments = documents.filter((document) => {
    if (filter === 'archived' && !document.archivedAt) return false
    if (filter !== 'archived' && document.archivedAt) return false

    const customer = customers.get(document.customerId)
    const searchable = [document.number, DOCUMENT_LABEL[document.type], customer?.name, document.manualPayerName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    const matchesQuery = searchable.includes(query.toLowerCase())
    const matchesStatus = status === 'all' || document.status === status
    const matchesFilter =
      filter === 'all' ||
      document.type === filter ||
      (filter === 'due' && document.type === 'invoice' && document.dueDate <= todayISO() && document.remainingAmount > 0) ||
      (filter === 'unpaid' && document.type === 'invoice' && document.remainingAmount > 0) ||
      (filter === 'paid' && document.type === 'invoice' && document.remainingAmount === 0) ||
      filter === 'archived'

    return matchesQuery && matchesStatus && matchesFilter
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
    { id: 'due', label: 'Jatuh Tempo' },
    { id: 'unpaid', label: 'Belum Lunas' },
    { id: 'paid', label: 'Lunas' },
    { id: 'archived', label: 'Arsip' },
  ]

  return (
    <div className="space-y-5">
      <section className="panel p-4">
        <div className="grid gap-3 lg:grid-cols-[1fr_220px_auto_auto]">
          <label className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="field pl-9"
              placeholder="Cari nomor dokumen atau pelanggan"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <select
            className="field"
            value={status}
            onChange={(event) => setStatus(event.target.value as typeof status)}
          >
            <option value="all">Semua status</option>
            {Object.entries(STATUS_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary" onClick={() => onCreate('quote')}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Buat Dokumen
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!filteredDocuments.length}
            onClick={() => void exportCsv()}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            CSV
          </button>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
          {filterItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold ${
                filter === item.id ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'
              }`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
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
          actionLabel="Buat Invoice"
          onAction={() => onCreate('invoice')}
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
  return (
    <article className="panel p-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <button type="button" className="min-w-0 flex-1 text-left" onClick={onOpen}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
              {DOCUMENT_LABEL[document.type]}
            </span>
            <StatusBadge status={document.status} />
            {document.archivedAt ? (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
                Diarsipkan
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 text-lg font-bold tracking-normal text-slate-950">{document.number}</h3>
          <p className="mt-1 truncate text-sm text-slate-500">
            {customer?.name || document.manualPayerName || 'Pelanggan'} - {formatDate(document.date)}
          </p>
        </button>

        <div className="grid gap-2 sm:grid-cols-[1fr_auto] lg:min-w-[520px] lg:grid-cols-[1fr_auto]">
          <div className="rounded-lg bg-slate-50 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total</p>
            <p className="mt-1 text-xl font-bold text-brand-700">{formatRupiah(document.grandTotal)}</p>
            {document.type === 'invoice' ? (
              <p className="mt-1 text-xs text-slate-500">
                Terbayar {formatRupiah(payments.reduce((total, payment) => total + payment.amount, 0))} - Sisa{' '}
                {formatRupiah(document.remainingAmount)}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button type="button" className="icon-btn" title="Lihat detail" onClick={onOpen}>
              <FileText className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Edit" onClick={onEdit}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
            </button>
            <button type="button" className="icon-btn" title="Duplikat" onClick={onDuplicate}>
              <Copy className="h-4 w-4" aria-hidden="true" />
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
        </div>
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

  const filteredCustomers = customers.filter((customer) =>
    [customer.name, customer.companyName, customer.phone].join(' ').toLowerCase().includes(query.toLowerCase()),
  )

  const submitCustomer = async (event: FormEvent) => {
    event.preventDefault()
    if (!customerForm.name.trim()) return
    const savedCustomer = await saveCustomer(customerForm, editingCustomerId)
    setSelectedCustomerId(savedCustomer.id)
    setCustomerForm(emptyCustomerForm)
    setEditingCustomerId(undefined)
  }

  const submitItem = async (event: FormEvent) => {
    event.preventDefault()
    if (!itemForm.name.trim()) return
    await saveCatalogItem(itemForm, editingItemId)
    setItemForm(emptyItemForm)
    setEditingItemId(undefined)
  }

  const selectedCustomer = customers.find((customer) => customer.id === selectedCustomerId)

  const editCustomer = (customer: Customer) => {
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
    <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
      <section className="space-y-5">
        <form className="panel space-y-4 p-5" onSubmit={(event) => void submitCustomer(event)}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-normal">
                {editingCustomerId ? 'Edit Pelanggan' : 'Tambah Pelanggan'}
              </h2>
              <p className="text-sm text-slate-500">Data ini dipakai otomatis saat membuat dokumen.</p>
            </div>
            {editingCustomerId ? (
              <button
                type="button"
                className="icon-btn"
                title="Batal edit"
                onClick={() => {
                  setEditingCustomerId(undefined)
                  setCustomerForm(emptyCustomerForm)
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Nama pelanggan" required value={customerForm.name} onChange={(value) => setCustomerForm({ ...customerForm, name: value })} />
            <TextField label="Nama usaha" value={customerForm.companyName} onChange={(value) => setCustomerForm({ ...customerForm, companyName: value })} />
            <TextField label="Nomor WhatsApp" value={customerForm.phone} onChange={(value) => setCustomerForm({ ...customerForm, phone: value })} />
            <TextField label="Email" type="email" value={customerForm.email} onChange={(value) => setCustomerForm({ ...customerForm, email: value })} />
            <label className="sm:col-span-2">
              <span className="label">Alamat</span>
              <textarea className="field min-h-20" value={customerForm.address} onChange={(event) => setCustomerForm({ ...customerForm, address: event.target.value })} />
            </label>
            <label className="sm:col-span-2">
              <span className="label">Catatan</span>
              <textarea className="field min-h-20" value={customerForm.notes} onChange={(event) => setCustomerForm({ ...customerForm, notes: event.target.value })} />
            </label>
          </div>
          <button type="submit" className="btn btn-primary">
            <Save className="h-4 w-4" aria-hidden="true" />
            Simpan Pelanggan
          </button>
        </form>

        {selectedCustomer ? (
          <CustomerDetailPanel
            customer={selectedCustomer}
            documents={documents.filter((document) => document.customerId === selectedCustomer.id)}
            onClose={() => setSelectedCustomerId(undefined)}
            onEdit={() => editCustomer(selectedCustomer)}
            onOpenDocument={onOpenDocument}
          />
        ) : null}

        <section className="panel p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-lg font-bold tracking-normal">Daftar Pelanggan</h2>
            <div className="flex flex-col gap-2 sm:flex-row">
              <label className="relative sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input className="field pl-9" placeholder="Cari pelanggan" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!filteredCustomers.length}
                onClick={() => void exportCustomersCsv()}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                CSV
              </button>
            </div>
          </div>
          {filteredCustomers.length ? (
            <div className="space-y-3">
              {filteredCustomers.map((customer) => {
                const customerDocuments = documents.filter((document) => document.customerId === customer.id)
                const invoiceBalance = customerDocuments
                  .filter((document) => document.type === 'invoice')
                  .reduce((total, document) => total + document.remainingAmount, 0)

                return (
                  <article key={customer.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="font-bold text-slate-950">{customer.name}</h3>
                        <p className="mt-1 text-sm text-slate-500">
                          {[customer.companyName, customer.phone].filter(Boolean).join(' - ') || 'Kontak belum lengkap'}
                        </p>
                        <p className="mt-2 text-sm text-slate-500">
                          {customerDocuments.length} dokumen - Piutang {formatRupiah(invoiceBalance)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setSelectedCustomerId(customer.id)}
                        >
                          <FileText className="h-4 w-4" aria-hidden="true" />
                          Detail
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => editCustomer(customer)}
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                          Edit
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : (
            <EmptyState icon={Users} title="Belum ada pelanggan" description="Tambah pelanggan agar dokumen berikutnya bisa dibuat lebih cepat." />
          )}
        </section>
      </section>

      <section className="space-y-5">
        <form className="panel space-y-4 p-5" onSubmit={(event) => void submitItem(event)}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-normal">{editingItemId ? 'Edit Item' : 'Tambah Item'}</h2>
              <p className="text-sm text-slate-500">Simpan barang atau jasa yang sering dipakai.</p>
            </div>
            {editingItemId ? (
              <button
                type="button"
                className="icon-btn"
                title="Batal edit"
                onClick={() => {
                  setEditingItemId(undefined)
                  setItemForm(emptyItemForm)
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <TextField label="Nama item" required value={itemForm.name} onChange={(value) => setItemForm({ ...itemForm, name: value })} />
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className="label">Kategori</span>
              <select className="field" value={itemForm.type} onChange={(event) => setItemForm({ ...itemForm, type: event.target.value as ItemType })}>
                <option value="service">Jasa</option>
                <option value="product">Barang</option>
              </select>
            </label>
            <TextField label="Satuan" value={itemForm.unit} onChange={(value) => setItemForm({ ...itemForm, unit: value })} />
            <NumberField label="Harga default" value={itemForm.defaultPrice} onChange={(value) => setItemForm({ ...itemForm, defaultPrice: value })} />
          </div>
          <label>
            <span className="label">Deskripsi</span>
            <textarea className="field min-h-20" value={itemForm.description} onChange={(event) => setItemForm({ ...itemForm, description: event.target.value })} />
          </label>
          <button type="submit" className="btn btn-primary">
            <Save className="h-4 w-4" aria-hidden="true" />
            Simpan Item
          </button>
        </form>

        <section className="panel p-5">
          <h2 className="mb-4 text-lg font-bold tracking-normal">Item Tersimpan</h2>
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
                    <button
                      type="button"
                      className="icon-btn"
                      title="Edit item"
                      onClick={() => {
                        setEditingItemId(item.id)
                        setItemForm({
                          name: item.name,
                          type: item.type,
                          unit: item.unit,
                          defaultPrice: item.defaultPrice,
                          description: item.description,
                        })
                      }}
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState icon={PackagePlus} title="Belum ada item" description="Tambahkan jasa atau barang yang sering muncul di penawaran dan invoice." />
          )}
        </section>
      </section>
    </div>
  )
}

function CustomerDetailPanel({
  customer,
  documents,
  onClose,
  onEdit,
  onOpenDocument,
}: {
  customer: Customer
  documents: BusinessDocument[]
  onClose: () => void
  onEdit: () => void
  onOpenDocument: (documentId: string) => void
}) {
  const invoices = documents.filter((document) => document.type === 'invoice')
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

  return (
    <section className="panel p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-brand-700">Detail Pelanggan</p>
          <h2 className="mt-1 text-xl font-bold tracking-normal">{customer.name}</h2>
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
          <button type="button" className="icon-btn" title="Tutup detail" onClick={onClose}>
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <InfoTile label="Dokumen" value={formatPlainNumber(documents.length)} />
        <InfoTile label="Invoice" value={formatPlainNumber(invoices.length)} />
        <InfoTile label="Terbayar" value={formatRupiah(totalPaid)} />
        <InfoTile label="Piutang" value={formatRupiah(outstanding)} />
      </div>

      <div className="mt-5 rounded-lg border border-slate-200 p-4">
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
                void copyTextToClipboard(statementMessage)
                setStatementCopied(true)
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
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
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

      <div className="mt-5 rounded-lg border border-slate-200">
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
                  <span className="block truncate font-bold">{document.number}</span>
                  <span className="text-sm text-slate-500">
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
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null)
  const [copiedQuoteId, setCopiedQuoteId] = useState<string | null>(null)
  const [reminderNotice, setReminderNotice] = useState('')
  const invoices = documents.filter((document) => document.type === 'invoice')
  const quotes = documents.filter((document) => document.type === 'quote')
  const unpaidInvoices = invoices.filter((document) => document.remainingAmount > 0 && document.status !== 'cancelled')
  const reminderLeadDays = businessProfile.reminderLeadDays || 7
  const reminderInvoices = getReminderInvoices(documents, today, reminderLeadDays)
  const outstandingQuotes = getOutstandingQuotes(documents)
  const latestReminderByDocument = new Map<string, ReminderLog>()
  reminderLogs.forEach((log) => {
    if (!latestReminderByDocument.has(log.documentId)) {
      latestReminderByDocument.set(log.documentId, log)
    }
  })
  const customerTotals = [...customers.values()]
    .map((customer) => ({
      customer,
      total: invoices
        .filter((document) => document.customerId === customer.id)
        .reduce((sum, document) => sum + document.grandTotal, 0),
      balance: invoices
        .filter((document) => document.customerId === customer.id)
        .reduce((sum, document) => sum + document.remainingAmount, 0),
    }))
    .sort((a, b) => b.total - a.total)

  const metrics = [
    { label: 'Penawaran', value: quotes.length.toString(), amount: quotes.reduce((sum, doc) => sum + doc.grandTotal, 0) },
    { label: 'Invoice', value: invoices.length.toString(), amount: invoices.reduce((sum, doc) => sum + doc.grandTotal, 0) },
    { label: 'Pembayaran Masuk', value: payments.length.toString(), amount: payments.reduce((sum, payment) => sum + payment.amount, 0) },
    { label: 'Belum Dibayar', value: unpaidInvoices.length.toString(), amount: unpaidInvoices.reduce((sum, doc) => sum + doc.remainingAmount, 0) },
  ]
  const outstandingQuoteTotal = outstandingQuotes.reduce((sum, document) => sum + document.grandTotal, 0)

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
            <button type="button" className="btn btn-secondary" onClick={() => void exportReportCsv()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              CSV Laporan
            </button>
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
                <div key={document.id} className="rounded-lg border border-slate-200 p-4">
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
                          void copyTextToClipboard(message)
                          void handleReminderAction(document, message, 'copy')
                          setCopiedReminderId(document.id)
                        }}
                      >
                        <Clipboard className="h-4 w-4" aria-hidden="true" />
                        {copiedReminderId === document.id ? 'Disalin' : 'Salin'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void handleReminderNotification(document, message)}
                      >
                        <Bell className="h-4 w-4" aria-hidden="true" />
                        Notif
                      </button>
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
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="font-bold text-slate-900">{QUOTE_PROCUREMENT_LABEL[procurementType]}</h3>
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
                        <article key={document.id} className="rounded-lg bg-slate-50 p-4">
                          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-bold">{document.number}</p>
                                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-700">
                                  {STATUS_LABEL[document.status]}
                                </span>
                                <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-brand-700">
                                  {QUOTE_APPROVAL_STATUS_LABEL[approval.status]}
                                </span>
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
                            <div className="flex flex-wrap gap-2">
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
                                  void copyTextToClipboard(message)
                                  setCopiedQuoteId(document.id)
                                }}
                              >
                                <Clipboard className="h-4 w-4" aria-hidden="true" />
                                {copiedQuoteId === document.id ? 'Disalin' : 'Salin'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary"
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

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <div key={metric.label} className="panel p-4">
            <p className="text-sm font-semibold text-slate-500">{metric.label}</p>
            <p className="mt-2 text-3xl font-bold tracking-normal">{metric.value}</p>
            <p className="mt-1 text-sm font-semibold text-brand-700">{formatRupiah(metric.amount)}</p>
          </div>
        ))}
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <div className="panel p-5">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-bold tracking-normal">
            <BarChart3 className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Customer dengan tagihan terbanyak
          </h2>
          {customerTotals.some((item) => item.total > 0) ? (
            <div className="space-y-3">
              {customerTotals
                .filter((item) => item.total > 0)
                .slice(0, 5)
                .map((item) => (
                  <div key={item.customer.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="font-bold">{item.customer.name}</p>
                        <p className="text-sm text-slate-500">Piutang {formatRupiah(item.balance)}</p>
                      </div>
                      <p className="font-bold text-brand-700">{formatRupiah(item.total)}</p>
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
          {payments.length ? (
            <div className="space-y-3">
              {payments.slice(0, 8).map((payment) => {
                const invoice = documents.find((document) => document.id === payment.documentId)
                return (
                  <div key={payment.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-4">
                    <div>
                      <p className="font-bold">{invoice?.number || 'Invoice'}</p>
                      <p className="text-sm text-slate-500">
                        {formatDate(payment.date)} - {PAYMENT_METHOD_LABEL[payment.method]}
                      </p>
                    </div>
                    <p className="font-bold text-brand-700">{formatRupiah(payment.amount)}</p>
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
  const [form, setForm] = useState({
    ...businessProfile,
    documentTemplate: businessProfile.documentTemplate || 'simple-green',
    bankAccountsText: businessProfile.bankAccounts.join('\n'),
  })
  const [logoError, setLogoError] = useState('')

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

  const submit = async (event: FormEvent) => {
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

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <form className="panel space-y-4 p-5" onSubmit={(event) => void submit(event)}>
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
              <p className="mt-1 text-sm text-slate-500">
                Logo muncul di preview, export JPG, dan ikut tersimpan di backup JSON.
              </p>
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
                  <span className="mt-1 block text-xs">
                    {templateId === 'simple-green'
                      ? 'Hijau AMAN, ringan untuk UMKM.'
                      : templateId === 'professional-white'
                        ? 'Putih bersih untuk dokumen formal.'
                        : 'Header gelap untuk kesan modern.'}
                  </span>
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
        <section className="rounded-lg border border-slate-200 p-4">
          <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Cloud className="h-4 w-4 text-brand-700" aria-hidden="true" />
            Cloud Target
          </h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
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
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-slate-300 text-brand-600"
                checked={form.cloudSyncEnabled}
                onChange={(event) => setForm({ ...form, cloudSyncEnabled: event.target.checked })}
              />
              Siapkan metadata cloud untuk paket Pro
            </label>
          </div>
        </section>
        <button type="submit" className="btn btn-primary">
          <Save className="h-4 w-4" aria-hidden="true" />
          Simpan Profil
        </button>
      </form>

      <aside className="space-y-5">
        <section className="panel p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
            <DatabaseBackup className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Backup & Restore
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Data tersimpan lokal di perangkat. Restore akan membuat snapshot data lama sebelum menimpa data.
          </p>
          <div className="mt-4 space-y-3">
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

        <DataSafetyPanel
          lastBackupAt={lastBackupAt}
          lastRestoreAt={lastRestoreAt}
          report={dataSafetyReport}
          onExportReport={onExportSafetyReport}
        />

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

        <LaunchReadinessPanel items={launchReadinessItems} score={launchReadinessScore} />

        <ProCloudPanel
          businessProfile={businessProfile}
          lastBackupAt={lastBackupAt}
          onCloudPackage={onCloudPackage}
        />

        <AppInfoPanel />

        <section className="panel p-5">
          <h2 className="text-lg font-bold tracking-normal">PWA + Android</h2>
          <p className="mt-2 text-sm text-slate-500">
            Aplikasi sudah disiapkan sebagai PWA dan bisa disinkronkan ke Capacitor untuk build APK debug.
          </p>
        </section>
      </aside>
    </div>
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
    ? 'Login'
    : !user
      ? 'Belum login'
      : !cloudHistoryLoaded
        ? 'Login'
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
            <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
              {user ? `Login sebagai ${accountLabel}` : authReady ? 'Offline cloud' : 'Memeriksa login'}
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
                    <p className="mt-1 text-xs font-semibold text-slate-500">{backup.id}</p>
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
        Launch Readiness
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
  const cloudReady = Boolean(lastBackupAt)
  const cloudTarget = [businessProfile.cloudProviderName, businessProfile.cloudBackupFolder]
    .filter(Boolean)
    .join(' - ')

  return (
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <Crown className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Pro & Cloud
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
          <span className="font-semibold text-slate-600">Cloud backup</span>
          <span className={cloudReady ? 'font-bold text-brand-700' : 'font-bold text-amber-700'}>
            {cloudReady ? 'Siap dihubungkan' : 'Butuh backup lokal'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <span className="font-semibold text-slate-600">Target</span>
          <span className="text-right font-bold text-slate-700">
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
  const supportActions = [
    {
      label: 'Kirim Feedback via WhatsApp',
      message: SUPPORT_MESSAGES.feedback,
    },
    {
      label: 'Laporkan Bug via WhatsApp',
      message: SUPPORT_MESSAGES.bug,
    },
    {
      label: 'Minta Bantuan via WhatsApp',
      message: SUPPORT_MESSAGES.help,
    },
  ]

  const checkForUpdate = async () => {
    if (Capacitor.getPlatform() === 'android' || !('serviceWorker' in navigator)) {
      setUpdateStatus('Fitur cek update khusus PWA/browser.')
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
    <section className="panel p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold tracking-normal">
        <ShieldCheck className="h-5 w-5 text-brand-700" aria-hidden="true" />
        Tentang AMAN Invoice
      </h2>
      <div className="mt-4 grid gap-2 text-sm">
        <SummaryLine label="Nama aplikasi" value={APP_NAME} />
        <SummaryLine label="Versi" value={APP_VERSION} />
        <SummaryLine label="Status" value={APP_RELEASE_STATUS} />
        <SummaryLine label="Brand" value="AMAN Digital" />
        <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <span className="text-slate-500">Website</span>
          <a
            className="text-right font-semibold text-brand-700"
            href={APP_WEBSITE_URL}
            rel="noreferrer"
            target="_blank"
          >
            amandigital.web.id/aman-invoice1
          </a>
        </div>
      </div>
      <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
        Data tersimpan lokal di perangkat. Backup lokal disarankan rutin.
      </p>
      <p className="mt-3 rounded-lg bg-brand-50 p-3 text-sm font-semibold text-brand-700">
        Aplikasi masih tahap pengembangan dan masukan pengguna sangat membantu.
      </p>
      <section className="mt-4 rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-bold text-slate-900">Update Aplikasi</h3>
        <div className="mt-3 grid gap-2 text-sm">
          <SummaryLine label="Versi saat ini" value={APP_VERSION} />
          <SummaryLine label="Status update" value={updateStatus} />
        </div>
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
          PWA kadang masih menyimpan versi lama karena cache/service worker. Jika aplikasi belum berubah setelah update, gunakan tombol refresh atau bersihkan cache.
        </p>
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-700">
          Bersihkan cache hanya menghapus file aplikasi yang tersimpan, bukan data dokumen Anda.
        </p>
        <div className="mt-4 space-y-2">
          <button
            type="button"
            className="btn btn-secondary w-full"
            disabled={isCheckingUpdate}
            onClick={() => void checkForUpdate()}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            {isCheckingUpdate ? 'Mengecek...' : 'Cek Update'}
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={reloadApplication}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Muat Ulang Aplikasi
          </button>
          <button type="button" className="btn btn-secondary w-full" onClick={() => void clearPwaCache()}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Bersihkan Cache PWA
          </button>
        </div>
      </section>
      <div className="mt-4 space-y-2">
        {supportActions.map((action) => (
          <button
            key={action.label}
            type="button"
            className="btn btn-secondary w-full"
            onClick={() => openWhatsAppMessage(SUPPORT_WHATSAPP_PHONE, action.message)}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {action.label}
          </button>
        ))}
      </div>
    </section>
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

  const exportImage = async () => {
    const exportNode = exportPreviewRef.current || previewRef.current
    if (!exportNode) return

    try {
      setBusy(true)
      const file = await nodeToJpgFile(exportNode, jpgFilename)
      const result = await saveOrDownloadFile(file)
      onShared(result === 'saved' ? 'JPG disimpan di Documents/aman-invoice.' : 'Export JPG berhasil dibuat.')
    } catch {
      onShareError('Export JPG gagal. Jika di APK, pastikan izin file/storage diberikan.')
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
      onShared(result === 'saved' ? 'PDF disimpan di Documents/aman-invoice.' : 'Export PDF berhasil dibuat.')
    } catch {
      onShareError('Export PDF gagal. Jika di APK, pastikan izin file/storage diberikan.')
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

      onShared(result === 'shared' ? 'PDF berhasil dibagikan.' : 'PDF diunduh, WhatsApp dibuka untuk dikirim.')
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
      onShared(result === 'saved' ? 'JSON dokumen disimpan di Documents/aman-invoice.' : 'Export JSON dokumen berhasil dibuat.')
    } catch {
      onShareError('Export JSON dokumen gagal.')
    }
  }

  const copyMessage = async () => {
    await copyTextToClipboard(message)
    onShared('Pesan dokumen disalin.')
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

      <aside className="space-y-5">
        <section className="panel space-y-3 p-5">
          <h2 className="text-lg font-bold tracking-normal">Aksi Dokumen</h2>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void sharePdf()}>
              <Send className="h-4 w-4" aria-hidden="true" />
              Share PDF
            </button>
            <button type="button" className="btn btn-secondary" onClick={openWhatsApp}>
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void exportPdf()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              PDF
            </button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void exportImage()}>
              <ImageDown className="h-4 w-4" aria-hidden="true" />
              JPG
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void exportJson()}>
              <FileJson className="h-4 w-4" aria-hidden="true" />
              JSON
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => void copyMessage()}>
              <Clipboard className="h-4 w-4" aria-hidden="true" />
              Salin
            </button>
            <button type="button" className="btn btn-secondary" disabled={Boolean(document.archivedAt)} onClick={onEdit}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit
            </button>
            <button type="button" className="btn btn-secondary" onClick={onDuplicate}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Duplikat
            </button>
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
        </section>

        <section className="panel space-y-3 p-5">
          <h2 className="text-lg font-bold tracking-normal">Status</h2>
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
          <section className="panel space-y-3 p-5">
            <h2 className="text-lg font-bold tracking-normal">Kontrol Quote</h2>
            <SummaryLine label="Jenis" value={quoteProcurementLabel} />
            <SummaryLine label="TTD Pelanggan" value={QUOTE_APPROVAL_STATUS_LABEL[quoteApproval.status]} />
            <SummaryLine label="Penandatangan" value={quoteApproval.approverName || 'Belum diisi'} />
            <SummaryLine label="Follow-up" value={QUOTE_FOLLOW_UP_STATUS_LABEL[quoteFollowUp.status]} />
            <SummaryLine label="PIC" value={quoteFollowUp.ownerName || 'Belum diisi'} />
            <SummaryLine label="Due" value={quoteFollowUp.dueDate ? formatDate(quoteFollowUp.dueDate) : 'Belum dijadwalkan'} />
            <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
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
            <h2 className="text-lg font-bold tracking-normal">Catatan</h2>
            <textarea className="field min-h-28" value={notes} onChange={(event) => setNotes(event.target.value)} />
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
            <>
              <section className="panel space-y-3 p-5">
                <h2 className="text-lg font-bold tracking-normal">Jenis Pengadaan</h2>
                <label>
                  <span className="label">Kategori quote</span>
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
              </section>

              <section className="panel space-y-3 p-5">
                <h2 className="text-lg font-bold tracking-normal">TTD Pelanggan</h2>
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
              </section>

              <section className="panel space-y-3 p-5">
                <h2 className="text-lg font-bold tracking-normal">Follow-up Owner</h2>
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
              </section>
            </>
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
    <div className="fixed inset-0 z-40 grid place-items-end bg-slate-950/45 p-0 sm:place-items-center sm:p-4">
      <div className="max-h-[92vh] w-full overflow-y-auto rounded-t-xl bg-white p-5 shadow-soft sm:max-w-lg sm:rounded-xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-normal">{title}</h2>
          <button type="button" className="icon-btn" title="Tutup" onClick={onClose}>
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
    <div className={`flex justify-between gap-3 text-sm ${strong ? 'text-base font-bold' : ''}`}>
      <span className="text-slate-500">{label}</span>
      <span className={strong ? 'text-brand-700' : 'font-semibold text-slate-900'}>{value}</span>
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
