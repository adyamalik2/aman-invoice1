import type { BackupPayload } from '../types'
import { getBackupCounts } from './backup'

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

export const getDataSafetyReport = (data: BackupData): DataSafetyReport => {
  const issues: DataSafetyIssue[] = []
  const customerIds = new Set(data.customers.map((customer) => customer.id))
  const documentById = new Map(data.documents.map((document) => [document.id, document]))
  const invoiceSourceQuoteIds = new Set(
    data.documents
      .filter((document) => document.type === 'invoice' && document.sourceQuoteId)
      .map((document) => document.sourceQuoteId as string),
  )
  const paymentIds = new Set(data.payments.map((payment) => payment.id))

  const duplicateGroups: Array<[string, string, Array<{ id: string }>]> = [
    ['customers', 'Pelanggan', data.customers],
    ['items', 'Item', data.items],
    ['documents', 'Dokumen', data.documents],
    ['payments', 'Pembayaran', data.payments],
    ['reminderLogs', 'Log reminder', data.reminderLogs],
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

  data.documents.forEach((document) => {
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

    if (document.grandTotal < 0 || document.remainingAmount < 0 || document.paidAmount < 0) {
      pushIssue(
        issues,
        'error',
        `document-negative-total-${document.id}`,
        `Nilai ${document.number || document.id} tidak valid`,
        'Total, pembayaran, atau sisa tagihan bernilai negatif.',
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

  data.payments.forEach((payment) => {
    const document = documentById.get(payment.documentId)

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

    if (payment.amount <= 0) {
      pushIssue(
        issues,
        'error',
        `payment-invalid-amount-${payment.id}`,
        `Pembayaran ${payment.id} tidak valid`,
        'Jumlah pembayaran harus lebih besar dari nol.',
      )
    }
  })

  data.reminderLogs.forEach((log) => {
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
    counts: getBackupCounts(data),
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
