import { describe, expect, it } from 'vitest'
import { createEmptyBusinessProfile, normalizeBusinessProfile } from '../src/constants/app'
import type { BusinessDocument, CatalogItem, Customer, DocumentLineItem, Payment, ReminderLog } from '../src/types'
import { createBackupPayload, getBackupCounts, normalizeBackupData, parseBackupPayload } from '../src/utils/backup'
import {
  applyPaymentsToDocument,
  assertPaymentWithinInvoiceBalance,
  calculateTotals,
  deriveInvoiceStatus,
} from '../src/utils/calculations'
import { buildCloudPackageJson, getCloudPackageFilename } from '../src/utils/cloudPackage'
import {
  buildBackupPayloadFromCloudDocument,
  buildCloudBackupDocument,
  buildCloudBackupHistoryDocument,
  buildCloudBackupHistoryId,
  buildCloudBackupHistoryIdWithSuffix,
  buildCloudBackupSummary,
  createCloudBackupHistoryIdSuffix,
  getCloudRestoreSummary,
  isCloudBackupHistoryDocument,
} from '../src/utils/cloudBackup'
import {
  getQuoteStatusAfterSourceInvoiceDelete,
  prepareDocumentForSave,
  prepareDuplicatedDocument,
} from '../src/utils/documentLifecycle'
import {
  buildCustomerStatementCsv,
  buildCustomerStatementJson,
  buildCustomerStatementMessage,
  getCustomerStatementSummary,
} from '../src/utils/customerStatement'
import { nextDocumentNumber } from '../src/utils/documentNumber'
import {
  buildCustomersCsv,
  buildDocumentExportJson,
  buildDocumentsCsv,
  buildReportCsv,
} from '../src/utils/documentExport'
import { buildDataSafetyReportJson, getDataSafetyReport } from '../src/utils/dataSafety'
import { getLaunchReadinessItems, getLaunchReadinessScore } from '../src/utils/launchReadiness'
import { formatRupiah } from '../src/utils/money'
import {
  buildPaymentReminderMessage,
  getInvoiceReminderInfo,
  getReminderInvoices,
} from '../src/utils/reminders'
import {
  buildQuoteFollowUpMessage,
  createDefaultQuoteApproval,
  createDefaultQuoteFollowUp,
  getOutstandingQuotes,
  getQuoteApproval,
  getQuoteFollowUp,
  getQuoteProcurementType,
} from '../src/utils/quotes'
import { formatTerbilangRupiah } from '../src/utils/terbilang'
import {
  buildDocumentMessage,
  buildWhatsAppIntentUrl,
  buildWhatsAppUrl,
  normalizeWhatsAppPhone,
} from '../src/utils/whatsapp'

const line = (patch: Partial<DocumentLineItem> = {}): DocumentLineItem => ({
  id: 'line_001',
  name: 'Jasa Service',
  description: '',
  qty: 2,
  unit: 'jasa',
  price: 450000,
  discount: 0,
  total: 0,
  ...patch,
})

const invoice = (patch: Partial<BusinessDocument> = {}): BusinessDocument => ({
  id: 'doc_001',
  type: 'invoice',
  number: 'INV-2026-0001',
  customerId: 'cust_001',
  date: '2026-06-01',
  dueDate: '2026-06-08',
  validUntil: '',
  status: 'unpaid',
  items: [line()],
  subtotal: 900000,
  discountTotal: 0,
  taxRate: 0,
  taxTotal: 0,
  grandTotal: 900000,
  paidAmount: 0,
  remainingAmount: 900000,
  notes: '',
  sourceQuoteId: null,
  paymentId: null,
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
  ...patch,
})

const quote = (patch: Partial<BusinessDocument> = {}): BusinessDocument =>
  invoice({
    type: 'quote',
    number: 'QUO-2026-0001',
    dueDate: '',
    validUntil: '2026-06-08',
    status: 'sent',
    ...patch,
  })

const payment = (amount: number): Payment => ({
  id: `pay_${amount}`,
  documentId: 'doc_001',
  date: '2026-06-01',
  amount,
  method: 'transfer',
  notes: '',
  createdAt: '2026-06-01T00:00:00.000Z',
})

const reminderLog = (): ReminderLog => ({
  id: 'rem_001',
  documentId: 'doc_001',
  customerId: 'cust_001',
  channel: 'whatsapp',
  message: 'Reminder tagihan',
  createdAt: '2026-06-01T00:00:00.000Z',
})

const customer = (patch: Partial<Customer> = {}): Customer => ({
  id: 'cust_001',
  name: 'Budi Santoso',
  companyName: 'CV Budi',
  phone: '081234567890',
  email: 'budi@example.test',
  address: 'Bandung',
  notes: '',
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
  ...patch,
})

const catalogItem = (patch: Partial<CatalogItem> = {}): CatalogItem => ({
  id: 'item_001',
  name: 'Jasa Service',
  type: 'service',
  unit: 'jasa',
  defaultPrice: 450000,
  description: '',
  createdAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
  ...patch,
})

describe('document calculations', () => {
  it('calculates subtotal, discounts, tax, and remaining amount', () => {
    const totals = calculateTotals([line({ discount: 50000 })], 100000, 10, 300000)

    expect(totals.subtotal).toBe(900000)
    expect(totals.discountTotal).toBe(150000)
    expect(totals.taxTotal).toBe(75000)
    expect(totals.grandTotal).toBe(825000)
    expect(totals.remainingAmount).toBe(525000)
  })

  it('normalizes invalid or negative number inputs before calculating totals', () => {
    const totals = calculateTotals([line({ qty: -2, price: Number.NaN, discount: -50000 })], -100000, -10, -300000)

    expect(totals.items[0]).toMatchObject({
      qty: 0,
      price: 0,
      discount: 0,
      total: 0,
    })
    expect(totals.subtotal).toBe(0)
    expect(totals.discountTotal).toBe(0)
    expect(totals.taxTotal).toBe(0)
    expect(totals.grandTotal).toBe(0)
    expect(totals.paidAmount).toBe(0)
  })

  it('derives invoice payment status from payments', () => {
    expect(deriveInvoiceStatus(invoice(), [])).toBe('unpaid')
    expect(deriveInvoiceStatus(invoice(), [payment(300000)])).toBe('partial')
    expect(deriveInvoiceStatus(invoice(), [payment(900000)])).toBe('paid')
    expect(deriveInvoiceStatus(invoice({ status: 'draft' }), [payment(300000)])).toBe('partial')
    expect(deriveInvoiceStatus(invoice({ status: 'sent' }), [payment(900000)])).toBe('paid')
    expect(deriveInvoiceStatus(invoice({ status: 'cancelled' }), [payment(900000)])).toBe('cancelled')
  })

  it('applies payments to invoice balances', () => {
    const updated = applyPaymentsToDocument(invoice(), [payment(250000), payment(100000)])

    expect(updated.paidAmount).toBe(350000)
    expect(updated.remainingAmount).toBe(550000)
    expect(updated.status).toBe('partial')
  })

  it('rejects overpayments while allowing an edited payment to keep its own balance', () => {
    expect(() => assertPaymentWithinInvoiceBalance(invoice(), [payment(800000)], 100001)).toThrow(
      'Jumlah pembayaran melebihi sisa tagihan.',
    )

    expect(
      assertPaymentWithinInvoiceBalance(invoice(), [payment(800000), payment(100000)], 100000, 'pay_100000'),
    ).toMatchObject({
      currentPaidAmount: 800000,
      nextPaidAmount: 900000,
      overpaidAmount: 0,
    })
  })

  it('rejects invalid payment amounts before saving', () => {
    expect(() => assertPaymentWithinInvoiceBalance(invoice(), [], Number.NaN)).toThrow(
      'Jumlah pembayaran harus lebih dari 0.',
    )
    expect(() => assertPaymentWithinInvoiceBalance(invoice(), [], Number.POSITIVE_INFINITY)).toThrow(
      'Jumlah pembayaran harus lebih dari 0.',
    )
  })
})

describe('document numbers', () => {
  it('generates the next yearly sequence per document type', () => {
    const documents = [
      invoice({ number: 'INV-2026-0001' }),
      invoice({ id: 'doc_002', number: 'INV-2026-0009' }),
      invoice({ id: 'doc_003', type: 'quote', number: 'QUO-2026-0012' }),
    ]

    expect(nextDocumentNumber('invoice', documents, '2026-06-01')).toBe('INV-2026-0010')
    expect(nextDocumentNumber('quote', documents, '2026-06-01')).toBe('QUO-2026-0013')
    expect(nextDocumentNumber('receipt', documents, '2026-06-01')).toBe('RCP-2026-0001')
  })

  it('assigns a fresh number at save time when a generated number collides', () => {
    const saved = prepareDocumentForSave(
      invoice({ id: 'doc_new', number: 'INV-2026-0001' }),
      [
        invoice({ id: 'doc_001', number: 'INV-2026-0001' }),
        invoice({ id: 'doc_002', number: 'INV-2026-0002' }),
      ],
      '2026-06-01T01:00:00.000Z',
    )

    expect(saved.number).toBe('INV-2026-0003')
    expect(saved.updatedAt).toBe('2026-06-01T01:00:00.000Z')
  })

  it('keeps an edited document number when it belongs to the same document', () => {
    const saved = prepareDocumentForSave(
      invoice({ id: 'doc_001', number: 'INV-2026-0001' }),
      [invoice({ id: 'doc_001', number: 'INV-2026-0001' })],
      '2026-06-01T01:00:00.000Z',
    )

    expect(saved.number).toBe('INV-2026-0001')
  })

  it('resets approval and follow-up metadata when duplicating a quotation', () => {
    const sourceQuote = quote({
      quoteApproval: {
        ...createDefaultQuoteApproval(),
        approvedAt: '2026-06-04',
        approverName: 'Ibu Ratna',
        approverRole: 'Purchasing',
        status: 'approved',
      },
      quoteFollowUp: {
        ...createDefaultQuoteFollowUp(),
        dueDate: '2026-06-05',
        nextAction: 'Kirim revisi',
        ownerName: 'Aman Owner',
        status: 'scheduled',
      },
      quoteProcurementType: 'goods',
    })
    const duplicate = prepareDuplicatedDocument(sourceQuote, [sourceQuote], 'doc_dup', '2026-06-01T01:00:00.000Z')

    expect(duplicate.number).toBe('QUO-2026-0002')
    expect(duplicate.status).toBe('draft')
    expect(duplicate.quoteProcurementType).toBe('goods')
    expect(duplicate.quoteApproval).toMatchObject({ approverName: '', status: 'pending' })
    expect(duplicate.quoteFollowUp).toMatchObject({ nextAction: '', ownerName: '', status: 'open' })
  })

  it('keeps duplicated receipts fully paid with no remaining balance', () => {
    const sourceReceipt = invoice({
      type: 'receipt',
      number: 'RCP-2026-0001',
      status: 'issued',
      paidAmount: 900000,
      remainingAmount: 0,
    })
    const duplicate = prepareDuplicatedDocument(sourceReceipt, [sourceReceipt], 'doc_receipt_dup', '2026-06-01T01:00:00.000Z')

    expect(duplicate.number).toBe('RCP-2026-0002')
    expect(duplicate.status).toBe('issued')
    expect(duplicate.paidAmount).toBe(900000)
    expect(duplicate.remainingAmount).toBe(0)
    expect(duplicate.paymentId).toBeNull()
  })

  it('returns a follow-up status for converted quotes when their source invoice is deleted', () => {
    expect(getQuoteStatusAfterSourceInvoiceDelete(quote({ status: 'converted' }))).toBe('sent')
    expect(
      getQuoteStatusAfterSourceInvoiceDelete(
        quote({
          status: 'converted',
          quoteApproval: {
            ...createDefaultQuoteApproval(),
            status: 'approved',
          },
        }),
      ),
    ).toBe('accepted')
  })
})

describe('formatting and backup', () => {
  it('formats rupiah without decimal noise', () => {
    expect(formatRupiah(24500000)).toBe('Rp24.500.000')
  })

  it('formats terbilang rupiah for receipts', () => {
    expect(formatTerbilangRupiah(0)).toBe('Nol rupiah')
    expect(formatTerbilangRupiah(75000)).toBe('Tujuh puluh lima ribu rupiah')
    expect(formatTerbilangRupiah(1000000)).toBe('Satu juta rupiah')
  })

  it('normalizes missing or invalid document template values', () => {
    const normalized = normalizeBusinessProfile({
      id: 'business_profile',
      name: 'AMAN Digital',
      documentTemplate: 'unknown-template' as never,
    })

    expect(normalized.documentTemplate).toBe('simple-green')
    expect(normalized.reminderLeadDays).toBe(7)
    expect(normalized.cloudSyncEnabled).toBe(false)
    expect(normalized.bankAccounts).toEqual([])
    expect(normalized.name).toBe('AMAN Digital')
  })

  it('creates and validates a v1 backup payload', () => {
    const payload = createBackupPayload(createEmptyBusinessProfile(), [], [], [], [], [reminderLog()])
    const parsed = parseBackupPayload(JSON.stringify(payload))

    expect(parsed.version).toBe('aman-invoice-v1')
    expect(parsed.integrity?.counts.reminderLogs).toBe(1)
    expect(parsed.data.businessProfile.documentTemplate).toBe('simple-green')
    expect(parsed.data.reminderLogs).toHaveLength(1)
    expect(parsed.data.documents).toEqual([])
  })

  it('normalizes partial backup data before counting rows', () => {
    const normalized = normalizeBackupData({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [invoice()],
    })
    const counts = getBackupCounts({
      customers: [customer()],
      documents: [invoice()],
    })

    expect(normalized.items).toEqual([])
    expect(normalized.payments).toEqual([])
    expect(normalized.reminderLogs).toEqual([])
    expect(counts).toMatchObject({
      customers: 1,
      documents: 1,
      items: 0,
      payments: 0,
      reminderLogs: 0,
    })
  })

  it('restores old backups without reminder logs', () => {
    const payload = createBackupPayload(createEmptyBusinessProfile(), [], [], [], [])
    const legacyPayload = {
      ...payload,
      data: {
        businessProfile: payload.data.businessProfile,
        customers: [],
        items: [],
        documents: [],
        payments: [],
      },
    }

    expect(parseBackupPayload(JSON.stringify(legacyPayload)).data.reminderLogs).toEqual([])
  })

  it('keeps old quote backups valid when quotation metadata is missing', () => {
    const legacyQuote = quote()
    const payload = createBackupPayload(createEmptyBusinessProfile(), [customer()], [], [legacyQuote], [], [])
    const parsed = parseBackupPayload(JSON.stringify(payload))
    const restoredQuote = parsed.data.documents[0]

    expect(restoredQuote.quoteApproval).toBeUndefined()
    expect(getQuoteProcurementType(restoredQuote)).toBe('services')
    expect(getQuoteApproval(restoredQuote).status).toBe('pending')
    expect(getQuoteFollowUp(restoredQuote).status).toBe('open')
  })

  it('rejects unknown backup versions', () => {
    expect(() => parseBackupPayload(JSON.stringify({ version: 'old', data: {} }))).toThrow(
      'Versi backup tidak dikenali.',
    )
  })

  it('rejects invalid JSON and tampered backup checksums', () => {
    const payload = createBackupPayload(createEmptyBusinessProfile(), [], [], [], [])
    const tamperedPayload = {
      ...payload,
      data: {
        ...payload.data,
        customers: [customer()],
      },
    }

    expect(() => parseBackupPayload('{bad json')).toThrow('File backup bukan JSON valid.')
    expect(() => parseBackupPayload(JSON.stringify(tamperedPayload))).toThrow(
      'File backup tidak lolos pemeriksaan checksum.',
    )
  })
})

describe('data safety reports', () => {
  it('scores clean local data without blocking issues', () => {
    const payload = createBackupPayload(
      createEmptyBusinessProfile(),
      [customer()],
      [],
      [invoice()],
      [payment(300000)],
      [reminderLog()],
    )
    const report = getDataSafetyReport(payload.data)

    expect(report.hasBlockingIssues).toBe(false)
    expect(report.summary).toBe('Data terlihat sehat')
    expect(report.counts).toMatchObject({ customers: 1, documents: 1, payments: 1, reminderLogs: 1 })
  })

  it('blocks restore when payments point to missing invoices', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [],
      documents: [],
      items: [],
      payments: [payment(50000)],
      reminderLogs: [],
    })
    const audit = JSON.parse(buildDataSafetyReportJson(report, { lastBackupAt: '', lastRestoreAt: '' })) as {
      version: string
    }

    expect(report.hasBlockingIssues).toBe(true)
    expect(report.summary).toBe('Perlu diperbaiki sebelum restore')
    expect(report.issues.map((issue) => issue.id)).toContain('payment-missing-document-pay_50000')
    expect(audit.version).toBe('aman-data-safety-report-v1')
  })

  it('keeps legacy data without reminder logs safe for data safety reports', () => {
    const payload = createBackupPayload(createEmptyBusinessProfile(), [customer()], [], [invoice()], [])
    const legacyData = { ...payload.data } as Record<string, unknown>
    delete legacyData.reminderLogs
    const report = getDataSafetyReport(legacyData as Parameters<typeof getDataSafetyReport>[0])

    expect(report.hasBlockingIssues).toBe(false)
    expect(report.counts.reminderLogs).toBe(0)
  })

  it('blocks restore when core records have empty IDs', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer({ id: '' })],
      documents: [invoice()],
      items: [catalogItem({ id: '' })],
      payments: [{ ...payment(50000), id: '' }],
      reminderLogs: [{ ...reminderLog(), id: '' }],
    })
    const issueIds = report.issues.map((issue) => issue.id)

    expect(report.hasBlockingIssues).toBe(true)
    expect(issueIds).toContain('customer-empty-id-0')
    expect(issueIds).toContain('item-empty-id-0')
    expect(issueIds).toContain('payment-empty-id-0')
    expect(issueIds).toContain('reminder-empty-id-0')
  })

  it('warns when quote and invoice conversion links are broken', () => {
    const convertedQuote = quote({
      id: 'quote_001',
      status: 'converted',
    })
    const linkedInvoice = invoice({
      id: 'invoice_001',
      sourceQuoteId: convertedQuote.id,
    })
    const cleanReport = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [convertedQuote, linkedInvoice],
      items: [],
      payments: [],
      reminderLogs: [],
    })
    const brokenReport = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [
        convertedQuote,
        invoice({
          id: 'invoice_missing_quote',
          sourceQuoteId: 'quote_missing',
        }),
      ],
      items: [],
      payments: [],
      reminderLogs: [],
    })

    expect(cleanReport.issues.map((issue) => issue.id)).not.toContain('quote-converted-missing-invoice-quote_001')
    expect(brokenReport.hasBlockingIssues).toBe(false)
    expect(brokenReport.issues.map((issue) => issue.id)).toContain('quote-converted-missing-invoice-quote_001')
    expect(brokenReport.issues.map((issue) => issue.id)).toContain('invoice-missing-source-quote-invoice_missing_quote')
  })

  it('warns when invoice status and remaining balance do not match', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [
        invoice({ id: 'invoice_paid_balance', remainingAmount: 200000, status: 'paid' }),
        invoice({ id: 'invoice_zero_balance', remainingAmount: 0, status: 'partial' }),
      ],
      items: [],
      payments: [],
      reminderLogs: [],
    })

    expect(report.hasBlockingIssues).toBe(false)
    expect(report.issues.map((issue) => issue.id)).toContain('invoice-paid-with-balance-invoice_paid_balance')
    expect(report.issues.map((issue) => issue.id)).toContain('invoice-unpaid-without-balance-invoice_zero_balance')
  })

  it('warns when receipt balances are not fully paid', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [
        invoice({
          id: 'receipt_bad_balance',
          type: 'receipt',
          number: 'RCP-2026-0001',
          paidAmount: 0,
          remainingAmount: 900000,
          status: 'issued',
        }),
      ],
      items: [],
      payments: [],
      reminderLogs: [],
    })

    expect(report.hasBlockingIssues).toBe(false)
    expect(report.issues.map((issue) => issue.id)).toContain('receipt-balance-invalid-receipt_bad_balance')
  })

  it('blocks restore when document financial values are not finite', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [invoice({ id: 'invoice_invalid_number', grandTotal: Number.NaN })],
      items: [],
      payments: [],
      reminderLogs: [],
    })

    expect(report.hasBlockingIssues).toBe(true)
    expect(report.issues.map((issue) => issue.id)).toContain('document-negative-total-invoice_invalid_number')
  })

  it('blocks restore when payment amounts are not finite', () => {
    const report = getDataSafetyReport({
      businessProfile: createEmptyBusinessProfile(),
      customers: [customer()],
      documents: [invoice()],
      items: [],
      payments: [{ ...payment(50000), id: 'pay_invalid_number', amount: Number.POSITIVE_INFINITY }],
      reminderLogs: [],
    })

    expect(report.hasBlockingIssues).toBe(true)
    expect(report.issues.map((issue) => issue.id)).toContain('payment-invalid-amount-pay_invalid_number')
  })
})

describe('export and share helpers', () => {
  it('builds richer WhatsApp document messages and URLs', () => {
    expect(buildWhatsAppUrl('0812-3456-7890', 'Halo')).toBe('https://wa.me/6281234567890?text=Halo')
    expect(buildWhatsAppUrl('', 'Halo')).toBe('https://wa.me/?text=Halo')
    expect(normalizeWhatsAppPhone('812-3456-7890')).toBe('6281234567890')
    expect(buildDocumentMessage(invoice(), customer())).toContain('Jatuh tempo: 08 Jun 2026.')
    expect(buildDocumentMessage(invoice({ status: 'cancelled' }), customer())).toContain('Status: Dibatalkan.')
  })

  it('builds Android WhatsApp intent URLs with web fallback', () => {
    const intentUrl = buildWhatsAppIntentUrl('0812-3456-7890', 'Halo')
    const textOnlyIntentUrl = buildWhatsAppIntentUrl('', 'Halo')

    expect(intentUrl).toContain('package=com.whatsapp;')
    expect(intentUrl).toContain('phone=6281234567890')
    expect(intentUrl).toContain('S.browser_fallback_url=https%3A%2F%2Fwa.me%2F6281234567890%3Ftext%3DHalo;')
    expect(textOnlyIntentUrl).toContain('intent://send?text=Halo')
    expect(textOnlyIntentUrl).toContain('S.browser_fallback_url=https%3A%2F%2Fwa.me%2F%3Ftext%3DHalo;')
  })

  it('adds quotation procurement and approval context to WhatsApp messages', () => {
    const document = quote({
      quoteApproval: {
        ...createDefaultQuoteApproval(),
        status: 'approved',
      },
      quoteProcurementType: 'goods',
    })
    const message = buildDocumentMessage(document, customer())

    expect(message).toContain('Jenis pengadaan: Pengadaan Barang.')
    expect(message).toContain('Mohon ditandatangani pada kolom TTD pelanggan jika penawaran disetujui.')
  })

  it('exports document JSON and CSV rows', () => {
    const profile = createEmptyBusinessProfile()
    const document = invoice()
    const parsed = JSON.parse(buildDocumentExportJson(document, profile, customer())) as {
      data: { document: BusinessDocument; customer: Customer }
      version: string
    }
    const csv = buildDocumentsCsv([document], new Map([[customer().id, customer()]]))

    expect(parsed.version).toBe('aman-document-export-v1')
    expect(parsed.data.document.number).toBe('INV-2026-0001')
    expect(csv).toContain('Invoice,INV-2026-0001,Budi Santoso')
  })

  it('exports quotation approval and follow-up columns to document and report CSV', () => {
    const document = quote({
      quoteApproval: {
        ...createDefaultQuoteApproval(),
        approverName: 'Ibu Ratna',
        approverRole: 'Purchasing',
        approvedAt: '2026-06-04',
        status: 'approved',
      },
      quoteFollowUp: {
        ...createDefaultQuoteFollowUp(),
        dueDate: '2026-06-05',
        nextAction: 'Kirim revisi spesifikasi',
        ownerName: 'Aman Owner',
        status: 'scheduled',
      },
      quoteProcurementType: 'goods',
    })
    const customers = new Map([[customer().id, customer()]])
    const documentCsv = buildDocumentsCsv([document], customers)
    const reportCsv = buildReportCsv([document], [], customers)

    expect(documentCsv).toContain('Jenis Pengadaan,TTD Pelanggan,Next Action,Follow-up Due,PIC')
    expect(documentCsv).toContain('Pengadaan Barang,Sudah TTD,Kirim revisi spesifikasi,2026-06-05,Aman Owner')
    expect(reportCsv).toContain('Outstanding Quote,1,900000')
    expect(reportCsv).toContain('QUO-2026-0001,Budi Santoso,Pengadaan Barang,Sudah TTD,Terkirim,900000')
  })

  it('builds quotation defaults, outstanding quote lists, and follow-up messages', () => {
    const document = quote({
      quoteFollowUp: {
        ...createDefaultQuoteFollowUp(),
        dueDate: '2026-06-05',
        nextAction: 'Minta approval final',
        ownerName: 'Aman Owner',
        status: 'scheduled',
      },
      quoteProcurementType: 'mixed',
    })
    const outstanding = getOutstandingQuotes([
      quote({ id: 'converted', status: 'converted' }),
      invoice(),
      document,
    ])
    const message = buildQuoteFollowUpMessage(document, customer())

    expect(createDefaultQuoteApproval().status).toBe('pending')
    expect(createDefaultQuoteFollowUp().status).toBe('open')
    expect(getQuoteProcurementType(quote())).toBe('services')
    expect(outstanding).toEqual([document])
    expect(message).toContain('Jenis: Barang & Jasa.')
    expect(message).toContain('Tindak lanjut: Minta approval final.')
  })

  it('exports customer and report CSV rows', () => {
    const customers = [customer()]
    const documents = [invoice()]
    const payments = [payment(300000)]

    expect(buildCustomersCsv(customers, documents)).toContain('Budi Santoso,CV Budi')
    expect(buildReportCsv(documents, payments, new Map([[customer().id, customer()]]))).toContain(
      'Pembayaran Masuk,1,300000',
    )
  })

  it('excludes cancelled invoices and their payments from report totals', () => {
    const activeInvoice = invoice({ id: 'doc_active', grandTotal: 500000, remainingAmount: 200000 })
    const cancelledInvoice = invoice({
      id: 'doc_cancelled',
      grandTotal: 900000,
      paidAmount: 900000,
      remainingAmount: 0,
      status: 'cancelled',
    })
    const reportCsv = buildReportCsv(
      [activeInvoice, cancelledInvoice],
      [
        { ...payment(300000), id: 'pay_active', documentId: 'doc_active' },
        { ...payment(900000), id: 'pay_cancelled', documentId: 'doc_cancelled' },
      ],
      new Map([[customer().id, customer()]]),
    )

    expect(reportCsv).toContain('Invoice,1,500000')
    expect(reportCsv).toContain('Pembayaran Masuk,1,300000')
    expect(reportCsv).toContain('Belum Dibayar,1,200000')
    expect(reportCsv).toContain('Budi Santoso,1,200000')
  })

  it('excludes cancelled invoices from customer CSV financial totals', () => {
    const activeInvoice = invoice({ grandTotal: 500000, remainingAmount: 200000 })
    const cancelledInvoice = invoice({
      grandTotal: 900000,
      paidAmount: 900000,
      remainingAmount: 0,
      status: 'cancelled',
    })
    const csv = buildCustomersCsv([customer()], [activeInvoice, cancelledInvoice])

    expect(csv).toContain('Budi Santoso,CV Budi,081234567890,budi@example.test,Bandung,2,1,500000,200000')
  })

  it('builds customer statement message, CSV, and JSON exports', () => {
    const documents = [invoice({ paidAmount: 300000, remainingAmount: 600000 })]
    const summary = getCustomerStatementSummary(documents)
    const message = buildCustomerStatementMessage(customer(), documents)
    const csv = buildCustomerStatementCsv(customer(), documents)
    const parsed = JSON.parse(buildCustomerStatementJson(customer(), documents)) as {
      data: { summary: { outstanding: number } }
      version: string
    }

    expect(summary.outstanding).toBe(600000)
    expect(message).toContain('Sisa piutang: Rp600.000')
    expect(message).toContain('(Invoice, Belum Lunas, 01 Jun 2026)')
    expect(csv).toContain('Invoice,INV-2026-0001')
    expect(parsed.version).toBe('aman-customer-statement-v1')
    expect(parsed.data.summary.outstanding).toBe(600000)
  })

  it('excludes cancelled invoices from customer statement totals', () => {
    const documents = [
      invoice({ grandTotal: 500000, paidAmount: 300000, remainingAmount: 200000 }),
      invoice({ grandTotal: 900000, paidAmount: 900000, remainingAmount: 0, status: 'cancelled' }),
    ]
    const summary = getCustomerStatementSummary(documents)
    const message = buildCustomerStatementMessage(customer(), documents)

    expect(summary.invoiceCount).toBe(1)
    expect(summary.totalInvoiced).toBe(500000)
    expect(summary.totalPaid).toBe(300000)
    expect(summary.outstanding).toBe(200000)
    expect(message).toContain('Total invoice: Rp500.000')
    expect(message).toContain('Sisa piutang: Rp200.000')
    expect(message).toContain('(Invoice, Dibatalkan, 01 Jun 2026)')
  })

  it('builds cloud handoff packages from backup payloads', () => {
    const profile = {
      ...createEmptyBusinessProfile(),
      cloudBackupFolder: 'AMAN/Backup',
      cloudProviderName: 'Google Drive',
      cloudSyncEnabled: true,
    }
    const backup = createBackupPayload(profile, [customer()], [], [invoice()], [], [])
    const parsed = JSON.parse(buildCloudPackageJson(backup, profile)) as {
      backup: { version: string }
      provider: { folder: string; name: string; syncEnabled: boolean }
      version: string
    }

    expect(parsed.version).toBe('aman-cloud-package-v1')
    expect(parsed.provider).toEqual({
      folder: 'AMAN/Backup',
      name: 'Google Drive',
      syncEnabled: true,
    })
    expect(parsed.backup.version).toBe('aman-invoice-v1')
    expect(getCloudPackageFilename('2026-06-01')).toBe('aman-invoice-cloud-package-2026-06-01.json')
  })

  it('builds manual cloud backup payloads and restore summaries from local backup data', () => {
    const profile = createEmptyBusinessProfile()
    const backup = createBackupPayload(profile, [customer()], [], [invoice()], [payment(300000)], [reminderLog()])
    const cloudBackup = buildCloudBackupDocument(
      backup,
      {
        displayName: 'Aman Owner',
        email: 'owner@example.test',
        photoURL: null,
        uid: 'owner_001',
      },
      '1.2.0',
      '2026-06-01T00:00:00.000Z',
      '2026-06-02T00:00:00.000Z',
    )
    const summary = getCloudRestoreSummary(cloudBackup)
    const restoredBackup = buildBackupPayloadFromCloudDocument(cloudBackup)

    expect(cloudBackup.backupVersion).toBe('aman-invoice-v1')
    expect(cloudBackup.user.uid).toBe('owner_001')
    expect(summary.updatedAt).toBe('2026-06-02T00:00:00.000Z')
    expect(summary.counts).toMatchObject({
      customers: 1,
      documents: 1,
      payments: 1,
      reminderLogs: 1,
    })
    expect(restoredBackup.version).toBe('aman-invoice-v1')
    expect(restoredBackup.data.documents[0].number).toBe('INV-2026-0001')
  })

  it('normalizes legacy cloud backups without reminder logs before restore', () => {
    const backup = createBackupPayload(createEmptyBusinessProfile(), [customer()], [], [invoice()], [payment(300000)])
    const cloudBackup = buildCloudBackupDocument(
      backup,
      {
        displayName: null,
        email: 'owner@example.test',
        photoURL: null,
        uid: 'owner_001',
      },
      '1.2.0',
      '2026-06-01T00:00:00.000Z',
      '2026-06-02T00:00:00.000Z',
    )
    const legacyData = { ...cloudBackup.data } as Record<string, unknown>
    delete legacyData.reminderLogs
    const legacyCloudBackup = {
      ...cloudBackup,
      data: legacyData,
    } as unknown as Parameters<typeof getCloudRestoreSummary>[0]
    const summary = getCloudRestoreSummary(legacyCloudBackup)
    const restoredBackup = buildBackupPayloadFromCloudDocument(legacyCloudBackup)

    expect(summary.counts.reminderLogs).toBe(0)
    expect(restoredBackup.data.reminderLogs).toEqual([])
    expect(restoredBackup.integrity.counts.reminderLogs).toBe(0)
  })

  it('builds cloud backup summaries and deterministic history ids', () => {
    const backup = createBackupPayload(createEmptyBusinessProfile(), [customer()], [], [invoice()], [payment(300000)])
    const summary = buildCloudBackupSummary(backup.data)

    expect(summary).toEqual({
      customersCount: 1,
      documentsCount: 1,
      itemsCount: 0,
      paymentsCount: 1,
    })
    expect(buildCloudBackupHistoryId('2026-06-03T09:08:07.000Z')).toBe('backup_20260603_090807')
    expect(buildCloudBackupHistoryId('2026-06-03T09:08:07.123Z')).toBe('backup_20260603_090807_123')
    expect(buildCloudBackupHistoryId('2026-06-03T09:08:07.124Z')).not.toBe(
      buildCloudBackupHistoryId('2026-06-03T09:08:07.123Z'),
    )
    expect(buildCloudBackupHistoryIdWithSuffix('2026-06-03T09:08:07.000Z', 'abc-123!')).toBe(
      'backup_20260603_090807_abc123',
    )
    expect(buildCloudBackupHistoryIdWithSuffix('2026-06-03T09:08:07.123Z', 'abc123')).toBe(
      'backup_20260603_090807_123_abc123',
    )
    expect(createCloudBackupHistoryIdSuffix()).toMatch(/^[a-z0-9]{7}$/)
  })

  it('creates cloud backup history restore points from local backup data', () => {
    const backup = createBackupPayload(createEmptyBusinessProfile(), [customer()], [], [invoice()], [payment(300000)])
    const historyBackup = buildCloudBackupHistoryDocument(
      backup,
      {
        displayName: null,
        email: 'owner@example.test',
        photoURL: null,
        uid: 'owner_001',
      },
      '1.3.0',
      '2026-06-03T09:08:07.000Z',
    )
    const summary = getCloudRestoreSummary(historyBackup)
    const restoredBackup = buildBackupPayloadFromCloudDocument(historyBackup)

    expect(historyBackup.id).toBe('backup_20260603_090807')
    expect(historyBackup.summary.documentsCount).toBe(1)
    expect(isCloudBackupHistoryDocument(historyBackup)).toBe(true)
    expect(summary.counts.payments).toBe(1)
    expect(restoredBackup.data.customers[0].name).toBe('Budi Santoso')
  })

  it('keeps empty cloud backup history safe for UI fallback', () => {
    const history: unknown[] = []

    expect(history.filter(isCloudBackupHistoryDocument)).toEqual([])
  })
})

describe('reminders and launch readiness', () => {
  it('classifies overdue and upcoming invoice reminders', () => {
    expect(getInvoiceReminderInfo(invoice({ dueDate: '2026-05-30' }), '2026-06-01').state).toBe('overdue')
    expect(getInvoiceReminderInfo(invoice({ dueDate: '2026-06-01' }), '2026-06-01').state).toBe('due-today')
    expect(getInvoiceReminderInfo(invoice({ dueDate: '2026-06-06' }), '2026-06-01').state).toBe('due-soon')
    expect(getReminderInvoices([invoice({ dueDate: '2026-06-20' })], '2026-06-01')).toEqual([])
  })

  it('builds payment reminder messages', () => {
    const message = buildPaymentReminderMessage(invoice({ dueDate: '2026-05-30' }), customer(), '2026-06-01')

    expect(message).toContain('kami ingin mengingatkan invoice INV-2026-0001')
    expect(message).toContain('Sisa tagihan: Rp900.000.')
  })

  it('renders custom reminder message templates', () => {
    expect(
      buildPaymentReminderMessage(
        invoice({ dueDate: '2026-06-06' }),
        customer(),
        '2026-06-01',
        'Halo {customer}, {number} tersisa {remaining} dan {dueText}.',
      ),
    ).toBe('Halo Budi Santoso, INV-2026-0001 tersisa Rp900.000 dan akan jatuh tempo pada 06 Jun 2026.')
  })

  it('scores launch readiness checklist items', () => {
    const items = getLaunchReadinessItems({
      businessName: 'AMAN Digital',
      businessPhone: '6281234567890',
      customerCount: 1,
      dataSafetyHealthy: true,
      documentCount: 1,
      hasBankInfo: true,
      hasLogo: false,
      lastBackupAt: '',
    })

    expect(items.filter((item) => item.done)).toHaveLength(5)
    expect(getLaunchReadinessScore(items)).toBe(71)
  })
})
