import {
  DOCUMENT_LABEL,
  QUOTE_APPROVAL_STATUS_LABEL,
  QUOTE_PROCUREMENT_LABEL,
  STATUS_LABEL,
} from '../constants/app'
import type { BusinessDocument, BusinessProfile, Customer, Payment } from '../types'
import { getOutstandingQuotes, getQuoteApproval, getQuoteFollowUp, getQuoteProcurementType } from './quotes'

const escapeCsvValue = (value: string | number): string => {
  const text = String(value)
  if (!/[",\n]/.test(text)) return text
  return `"${text.replace(/"/g, '""')}"`
}

const buildQuoteExportColumns = (document: BusinessDocument): string[] => {
  if (document.type !== 'quote') return ['', '', '', '', '']

  const approval = getQuoteApproval(document)
  const followUp = getQuoteFollowUp(document)

  return [
    QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)],
    QUOTE_APPROVAL_STATUS_LABEL[approval.status],
    followUp.nextAction,
    followUp.dueDate,
    followUp.ownerName,
  ]
}

export const buildDocumentExportJson = (
  document: BusinessDocument,
  businessProfile: BusinessProfile,
  customer?: Customer,
): string =>
  JSON.stringify(
    {
      version: 'aman-document-export-v1',
      exportedAt: new Date().toISOString(),
      data: {
        businessProfile,
        customer: customer || null,
        document,
      },
    },
    null,
    2,
  )

export const buildDocumentsCsv = (
  documents: BusinessDocument[],
  customers: Map<string, Customer>,
): string => {
  const header = [
    'Jenis',
    'Nomor',
    'Pelanggan',
    'Tanggal',
    'Jatuh Tempo',
    'Status',
    'Total',
    'Terbayar',
    'Sisa',
    'Jenis Pengadaan',
    'TTD Pelanggan',
    'Next Action',
    'Follow-up Due',
    'PIC',
  ]

  const rows = documents.map((document) => {
    const customer = customers.get(document.customerId)

    return [
      DOCUMENT_LABEL[document.type],
      document.number,
      customer?.name || document.manualPayerName || '',
      document.date,
      document.dueDate,
      STATUS_LABEL[document.status],
      document.grandTotal,
      document.paidAmount,
      document.remainingAmount,
      ...buildQuoteExportColumns(document),
    ]
  })

  return [header, ...rows]
    .map((row) => row.map((value) => escapeCsvValue(value)).join(','))
    .join('\n')
}

export const buildCustomersCsv = (
  customers: Customer[],
  documents: BusinessDocument[],
): string => {
  const header = [
    'Nama',
    'Usaha',
    'WhatsApp',
    'Email',
    'Alamat',
    'Dokumen',
    'Invoice',
    'Total Invoice',
    'Piutang',
  ]

  const rows = customers.map((customer) => {
    const customerDocuments = documents.filter((document) => document.customerId === customer.id)
    const invoices = customerDocuments.filter(
      (document) => document.type === 'invoice' && document.status !== 'cancelled',
    )

    return [
      customer.name,
      customer.companyName,
      customer.phone,
      customer.email,
      customer.address,
      customerDocuments.length,
      invoices.length,
      invoices.reduce((sum, document) => sum + document.grandTotal, 0),
      invoices.reduce((sum, document) => sum + document.remainingAmount, 0),
    ]
  })

  return [header, ...rows]
    .map((row) => row.map((value) => escapeCsvValue(value)).join(','))
    .join('\n')
}

export const buildReportCsv = (
  documents: BusinessDocument[],
  payments: Payment[],
  customers: Map<string, Customer>,
): string => {
  const invoices = documents.filter((document) => document.type === 'invoice')
  const activeInvoices = invoices.filter((document) => document.status !== 'cancelled')
  const activeInvoiceIds = new Set(activeInvoices.map((document) => document.id))
  const reportPayments = payments.filter((payment) => activeInvoiceIds.has(payment.documentId))
  const quotes = documents.filter((document) => document.type === 'quote')
  const unpaidInvoices = activeInvoices.filter((document) => document.remainingAmount > 0)
  const outstandingQuotes = getOutstandingQuotes(documents)
  const rows = [
    ['Metrik', 'Jumlah', 'Nilai'],
    ['Penawaran', quotes.length, quotes.reduce((sum, document) => sum + document.grandTotal, 0)],
    ['Invoice', activeInvoices.length, activeInvoices.reduce((sum, document) => sum + document.grandTotal, 0)],
    ['Pembayaran Masuk', reportPayments.length, reportPayments.reduce((sum, payment) => sum + payment.amount, 0)],
    ['Belum Dibayar', unpaidInvoices.length, unpaidInvoices.reduce((sum, document) => sum + document.remainingAmount, 0)],
    ['Outstanding Quote', outstandingQuotes.length, outstandingQuotes.reduce((sum, document) => sum + document.grandTotal, 0)],
    [],
    ['Pelanggan', 'Invoice', 'Piutang'],
    ...[...customers.values()].map((customer) => {
      const customerInvoices = activeInvoices.filter((document) => document.customerId === customer.id)
      return [
        customer.name,
        customerInvoices.length,
        customerInvoices.reduce((sum, document) => sum + document.remainingAmount, 0),
      ]
    }),
    [],
    ['Outstanding Quote', 'Pelanggan', 'Jenis Pengadaan', 'TTD Pelanggan', 'Status', 'Total', 'Next Action', 'Follow-up Due', 'PIC'],
    ...outstandingQuotes.map((document) => {
      const customer = customers.get(document.customerId)
      const approval = getQuoteApproval(document)
      const followUp = getQuoteFollowUp(document)

      return [
        document.number,
        customer?.name || document.manualPayerName || '',
        QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)],
        QUOTE_APPROVAL_STATUS_LABEL[approval.status],
        STATUS_LABEL[document.status],
        document.grandTotal,
        followUp.nextAction,
        followUp.dueDate,
        followUp.ownerName,
      ]
    }),
  ]

  return rows.map((row) => row.map((value) => escapeCsvValue(value)).join(',')).join('\n')
}
