import type { BackupPayload } from '../types'
import { getBackupCounts, normalizeBackupData } from './backup'

type BackupData = BackupPayload['data']

export type DataSafetySeverity = 'error' | 'warning' | 'info'

export interface DataSafetyIssue {
  detail: string
  id: string
  label: string
  severity: DataSafetySeverity
}

export interface DataSafetyReport {
  counts: ReturnType<typeof getBackupCounts>
  generatedAt: string
  hasBlockingIssues: boolean
  issues: DataSafetyIssue[]
  score: number
  summary: string
}

const getDuplicateIds = <T extends { id: string }>(rows: T[]): string[] => {
  const seen = new Set<string>()
  const duplicates = new Set<string>()

  rows.forEach((row) => {
    if (!row.id) return
    if (seen.has(row.id)) {
      duplicates.add(row.id)
      return
    }
    seen.add(row.id)
  })

  return [...duplicates]
}

const pushIssue = (
  issues: DataSafetyIssue[],
  severity: DataSafetySeverity,
  id: string,
  label: string,
  detail: string,
) => {
  issues.push({ detail, id, label, severity })
}

const isInvalidMoneyValue = (value: number): boolean => typeof value !== 'number' || !Number.isFinite(value) || value < 0

const isInvalidPaymentAmount = (value: number): boolean =>
  typeof value !== 'number' || !Number.isFinite(value) || value <= 0

export const getDataSafetyReport = (data: BackupData): DataSafetyReport => {
  const issues: DataSafetyIssue[] = []
  const safeData = normalizeBackupData(data)
  const customerIds = new Set(safeData.customers.map((customer) => customer.id))
  const documentById = new Map(safeData.documents.map((document) => [document.id, document]))
  const invoiceSourceQuoteIds = new Set(
    safeData.documents
      .filter((document) => document.type === 'invoice' && document.sourceQuoteId)
      .map((document) => document.sourceQuoteId as string),
  )
  const paymentIds = new Set(safeData.payments.map((payment) => payment.id))

  const duplicateGroups: Array<[string, string, Array<{ id: string }>]> = [
    ['customers', 'Pelanggan', safeData.customers],
    ['items', 'Item', safeData.items],
    ['documents', 'Dokumen', safeData.documents],
    ['payments', 'Pembayaran', safeData.payments],
    ['reminderLogs', 'Log reminder', safeData.reminderLogs],
  ]

  duplicateGroups.forEach(([key, label, rows]) => {
    const duplicates = getDuplicateIds(rows)
    if (duplicates.length) {
      pushIssue(
        issues,
        'error',
        `duplicate-${key}`,
        `${label} punya ID ganda`,
        `ID ganda: ${duplicates.slice(0, 4).join(', ')}${duplicates.length > 4 ? ', ...' : ''}.`,
      )
    }
  })

  safeData.customers.forEach((customer, index) => {
    if (!customer.id) {
      pushIssue(
        issues,
        'error',
        `customer-empty-id-${index}`,
        'Pelanggan tanpa ID',
        'Ada data pelanggan yang tidak memiliki ID dan berisiko gagal dipulihkan.',
      )
    }
  })

  safeData.items.forEach((item, index) => {
    if (!item.id) {
      pushIssue(
        issues,
        'error',
        `item-empty-id-${index}`,
        'Item tanpa ID',
        'Ada data item yang tidak memiliki ID dan berisiko gagal dipulihkan.',
      )
    }
  })

  safeData.documents.forEach((document) => {
    if (!document.id) {
      pushIssue(issues, 'error', 'document-empty-id', 'Dokumen tanpa ID', 'Ada dokumen yang tidak memiliki ID.')
    }

    if (document.customerId && !customerIds.has(document.customerId)) {
      pushIssue(
        issues,
        'warning',
        `document-missing-customer-${document.id}`,
        `Pelanggan ${document.number || document.id} tidak ditemukan`,
        'Dokumen tetap bisa dibuka, tetapi nama pelanggan mungkin kosong.',
      )
    }

    if (!Array.isArray(document.items) || document.items.length === 0) {
      pushIssue(
        issues,
        'warning',
        `document-empty-items-${document.id}`,
        `Item ${document.number || document.id} kosong`,
        'Dokumen tidak memiliki baris item.',
      )
    }

    if (
      isInvalidMoneyValue(document.grandTotal) ||
      isInvalidMoneyValue(document.remainingAmount) ||
      isInvalidMoneyValue(document.paidAmount)
    ) {
      pushIssue(
        issues,
        'error',
        `document-negative-total-${document.id}`,
        `Nilai ${document.number || document.id} tidak valid`,
        'Total, pembayaran, atau sisa tagihan bernilai negatif atau tidak valid.',
      )
    }

    if (document.type === 'invoice' && document.status === 'paid' && document.remainingAmount > 0) {
      pushIssue(
        issues,
        'warning',
        `invoice-paid-with-balance-${document.id}`,
        `Invoice ${document.number || document.id} lunas tetapi masih ada sisa`,
        'Status invoice tidak cocok dengan sisa tagihan. Catat pembayaran atau perbarui status invoice.',
      )
    }

    if (
      document.type === 'invoice' &&
      document.status !== 'paid' &&
      document.status !== 'cancelled' &&
      document.remainingAmount === 0 &&
      document.grandTotal > 0
    ) {
      pushIssue(
        issues,
        'warning',
        `invoice-unpaid-without-balance-${document.id}`,
        `Invoice ${document.number || document.id} belum lunas tetapi sisa nol`,
        'Status invoice tidak cocok dengan pembayaran. Periksa status atau data pembayaran.',
      )
    }

    if (document.type === 'receipt' && (document.remainingAmount !== 0 || document.paidAmount !== document.grandTotal)) {
      pushIssue(
        issues,
        'warning',
        `receipt-balance-invalid-${document.id}`,
        `Kwitansi ${document.number || document.id} tidak penuh`,
        'Kwitansi seharusnya memiliki sisa nol dan terbayar sama dengan total.',
      )
    }

    if (document.paymentId && !paymentIds.has(document.paymentId)) {
      pushIssue(
        issues,
        'warning',
        `receipt-missing-payment-${document.id}`,
        `Kwitansi ${document.number || document.id} kehilangan pembayaran`,
        'Kwitansi masih tersimpan, tetapi tautan ke pembayaran asal tidak ditemukan.',
      )
    }

    if (document.sourceQuoteId) {
      const sourceQuote = documentById.get(document.sourceQuoteId)

      if (document.type !== 'invoice') {
        pushIssue(
          issues,
          'warning',
          `document-unexpected-source-quote-${document.id}`,
          `Relasi quote ${document.number || document.id} tidak sesuai`,
          'Hanya invoice yang seharusnya menyimpan tautan ke quote sumber.',
        )
      } else if (!sourceQuote) {
        pushIssue(
          issues,
          'warning',
          `invoice-missing-source-quote-${document.id}`,
          `Invoice ${document.number || document.id} kehilangan quote sumber`,
          'Invoice masih bisa dibuka, tetapi riwayat konversi quote tidak lengkap.',
        )
      } else if (sourceQuote.type !== 'quote') {
        pushIssue(
          issues,
          'warning',
          `invoice-invalid-source-quote-${document.id}`,
          `Invoice ${document.number || document.id} menunjuk dokumen bukan quote`,
          'Relasi konversi sebaiknya hanya menunjuk dokumen penawaran.',
        )
      } else if (sourceQuote.status !== 'converted') {
        pushIssue(
          issues,
          'warning',
          `invoice-source-quote-not-converted-${document.id}`,
          `Quote sumber ${sourceQuote.number || sourceQuote.id} belum berstatus jadi invoice`,
          'Invoice sudah tersambung ke quote, tetapi status quote belum sinkron.',
        )
      }
    }

    if (document.type === 'quote' && document.status === 'converted' && !invoiceSourceQuoteIds.has(document.id)) {
      pushIssue(
        issues,
        'warning',
        `quote-converted-missing-invoice-${document.id}`,
        `Quote ${document.number || document.id} berstatus jadi invoice tanpa invoice sumber`,
        'Quote ini mungkin pernah dikonversi, tetapi invoice hasil konversinya tidak ditemukan.',
      )
    }
  })

  safeData.payments.forEach((payment, index) => {
    const document = documentById.get(payment.documentId)

    if (!payment.id) {
      pushIssue(
        issues,
        'error',
        `payment-empty-id-${index}`,
        'Pembayaran tanpa ID',
        'Ada data pembayaran yang tidak memiliki ID dan berisiko gagal dipulihkan.',
      )
    }

    if (!document) {
      pushIssue(
        issues,
        'error',
        `payment-missing-document-${payment.id}`,
        `Pembayaran ${payment.id} tidak punya invoice`,
        'Pembayaran ini menunjuk dokumen yang tidak ada di backup.',
      )
      return
    }

    if (document.type !== 'invoice') {
      pushIssue(
        issues,
        'warning',
        `payment-non-invoice-${payment.id}`,
        `Pembayaran ${payment.id} bukan ke invoice`,
        'Pembayaran sebaiknya hanya terkait ke dokumen invoice.',
      )
    }

    if (isInvalidPaymentAmount(payment.amount)) {
      pushIssue(
        issues,
        'error',
        `payment-invalid-amount-${payment.id}`,
        `Pembayaran ${payment.id} tidak valid`,
        'Jumlah pembayaran harus lebih besar dari nol.',
      )
    }
  })

  safeData.reminderLogs.forEach((log, index) => {
    if (!log.id) {
      pushIssue(
        issues,
        'error',
        `reminder-empty-id-${index}`,
        'Log reminder tanpa ID',
        'Ada riwayat reminder yang tidak memiliki ID dan berisiko gagal dipulihkan.',
      )
    }

    if (!documentById.has(log.documentId)) {
      pushIssue(
        issues,
        'warning',
        `reminder-missing-document-${log.id}`,
        `Log reminder ${log.id} kehilangan dokumen`,
        'Riwayat reminder ini tidak lagi tersambung ke dokumen.',
      )
    }

    if (log.customerId && !customerIds.has(log.customerId)) {
      pushIssue(
        issues,
        'warning',
        `reminder-missing-customer-${log.id}`,
        `Log reminder ${log.id} kehilangan pelanggan`,
        'Riwayat reminder ini tidak lagi tersambung ke pelanggan.',
      )
    }
  })

  const errorCount = issues.filter((issue) => issue.severity === 'error').length
  const warningCount = issues.filter((issue) => issue.severity === 'warning').length
  const score = Math.max(0, 100 - errorCount * 30 - warningCount * 10)
  const summary =
    errorCount > 0
      ? 'Perlu diperbaiki sebelum restore'
      : warningCount > 0
        ? 'Aman dengan catatan'
        : 'Data terlihat sehat'

  return {
    counts: getBackupCounts(safeData),
    generatedAt: new Date().toISOString(),
    hasBlockingIssues: errorCount > 0,
    issues,
    score,
    summary,
  }
}

export const buildDataSafetyReportJson = (
  report: DataSafetyReport,
  metadata: { lastBackupAt: string; lastRestoreAt: string },
): string =>
  JSON.stringify(
    {
      version: 'aman-data-safety-report-v1',
      exportedAt: new Date().toISOString(),
      metadata,
      report,
    },
    null,
    2,
  )
