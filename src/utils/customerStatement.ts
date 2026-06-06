import { DOCUMENT_LABEL, STATUS_LABEL } from '../constants/app'
import type { BusinessDocument, Customer } from '../types'
import { formatDate } from './date'
import { formatRupiah } from './money'

const escapeCsvValue = (value: string | number): string => {
  const text = String(value)
  if (!/[",\n]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

export interface CustomerStatementSummary {
  documentCount: number
  invoiceCount: number
  outstanding: number
  quoteAmount: number
  receiptAmount: number
  totalInvoiced: number
  totalPaid: number
}

export const getCustomerStatementSummary = (
  documents: BusinessDocument[],
): CustomerStatementSummary => {
  const invoices = documents.filter((document) => document.type === 'invoice' && document.status !== 'cancelled')
  const quotes = documents.filter((document) => document.type === 'quote')
  const receipts = documents.filter((document) => document.type === 'receipt')

  return {
    documentCount: documents.length,
    invoiceCount: invoices.length,
    outstanding: invoices.reduce((sum, document) => sum + document.remainingAmount, 0),
    quoteAmount: quotes.reduce((sum, document) => sum + document.grandTotal, 0),
    receiptAmount: receipts.reduce((sum, document) => sum + document.grandTotal, 0),
    totalInvoiced: invoices.reduce((sum, document) => sum + document.grandTotal, 0),
    totalPaid: invoices.reduce((sum, document) => sum + document.paidAmount, 0),
  }
}

export const buildCustomerStatementMessage = (
  customer: Customer,
  documents: BusinessDocument[],
): string => {
  const summary = getCustomerStatementSummary(documents)
  const recentDocuments = [...documents]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)

  const lines = [
    `Halo ${customer.name}, berikut ringkasan transaksi Anda:`,
    `Total invoice: ${formatRupiah(summary.totalInvoiced)}`,
    `Terbayar: ${formatRupiah(summary.totalPaid)}`,
    `Sisa piutang: ${formatRupiah(summary.outstanding)}`,
  ]

  if (recentDocuments.length) {
    lines.push('', 'Dokumen terakhir:')
    recentDocuments.forEach((document) => {
      const statusLabel = STATUS_LABEL[document.status]
      lines.push(
        `- ${document.number} (${DOCUMENT_LABEL[document.type]}, ${statusLabel}, ${formatDate(document.date)}): ${formatRupiah(
          document.grandTotal,
        )}${document.type === 'invoice' ? `, sisa ${formatRupiah(document.remainingAmount)}` : ''}`,
      )
    })
  }

  lines.push('', 'Terima kasih.')
  return lines.join('\n')
}

export const buildCustomerStatementJson = (
  customer: Customer,
  documents: BusinessDocument[],
): string =>
  JSON.stringify(
    {
      version: 'aman-customer-statement-v1',
      exportedAt: new Date().toISOString(),
      data: {
        customer,
        documents,
        summary: getCustomerStatementSummary(documents),
      },
    },
    null,
    2,
  )

export const buildCustomerStatementCsv = (
  customer: Customer,
  documents: BusinessDocument[],
): string => {
  const rows = [
    ['Pelanggan', customer.name],
    ['Usaha', customer.companyName],
    ['WhatsApp', customer.phone],
    [],
    ['Jenis', 'Nomor', 'Tanggal', 'Status', 'Total', 'Terbayar', 'Sisa'],
    ...documents.map((document) => [
      DOCUMENT_LABEL[document.type],
      document.number,
      document.date,
      STATUS_LABEL[document.status],
      document.grandTotal,
      document.paidAmount,
      document.remainingAmount,
    ]),
  ]

  return rows.map((row) => row.map((value) => escapeCsvValue(value)).join(',')).join('\n')
}
