import { useCallback, useEffect, useMemo, useState } from 'react'
import { db, createId, ensureBusinessProfile } from '../db'
import type {
  BackupPayload,
  BusinessDocument,
  BusinessProfile,
  CatalogItem,
  Customer,
  Payment,
  PaymentMethod,
  ReminderChannel,
  ReminderLog,
} from '../types'
import { createBackupPayload } from '../utils/backup'
import {
  applyPaymentsToDocument,
  assertPaymentWithinInvoiceBalance,
  calculateTotals,
} from '../utils/calculations'
import { getDataSafetyReport } from '../utils/dataSafety'
import { nowISO } from '../utils/date'
import { nextDocumentNumber } from '../utils/documentNumber'
import {
  getQuoteStatusAfterSourceInvoiceDelete,
  prepareDocumentForSave,
  prepareDuplicatedDocument,
} from '../utils/documentLifecycle'

interface CustomerInput {
  name: string
  companyName: string
  phone: string
  email: string
  address: string
  notes: string
}

interface CatalogItemInput {
  name: string
  type: 'product' | 'service'
  unit: string
  defaultPrice: number
  description: string
}

interface PaymentInput {
  documentId: string
  date: string
  amount: number
  method: PaymentMethod
  notes: string
}

export function useAmanData() {
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile | null>(null)
  const [customers, setCustomers] = useState<Customer[]>([])
  const [items, setItems] = useState<CatalogItem[]>([])
  const [documents, setDocuments] = useState<BusinessDocument[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [reminderLogs, setReminderLogs] = useState<ReminderLog[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [profile, customerRows, itemRows, documentRows, paymentRows, reminderRows] = await Promise.all([
        ensureBusinessProfile(),
        db.customers.orderBy('updatedAt').reverse().toArray(),
        db.items.orderBy('updatedAt').reverse().toArray(),
        db.documents.orderBy('updatedAt').reverse().toArray(),
        db.payments.orderBy('createdAt').reverse().toArray(),
        db.reminderLogs.orderBy('createdAt').reverse().toArray(),
      ])
      const hydratedDocuments = documentRows.map((document) =>
        applyPaymentsToDocument(
          document,
          paymentRows.filter((payment) => payment.documentId === document.id),
        ),
      )

      setBusinessProfile(profile)
      setCustomers(customerRows)
      setItems(itemRows)
      setDocuments(hydratedDocuments)
      setPayments(paymentRows)
      setReminderLogs(reminderRows)
    } catch (reloadError) {
      setError(reloadError instanceof Error ? reloadError.message : 'Data lokal gagal dimuat.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const saveBusinessProfile = useCallback(
    async (profile: BusinessProfile) => {
      await db.businessProfile.put({
        ...profile,
        updatedAt: nowISO(),
      })
      await reload()
    },
    [reload],
  )

  const saveCustomer = useCallback(
    async (input: CustomerInput, id?: string) => {
      const existing = id ? await db.customers.get(id) : undefined
      const now = nowISO()
      const customer: Customer = {
        id: id || createId('cust'),
        name: input.name.trim(),
        companyName: input.companyName.trim(),
        phone: input.phone.trim(),
        email: input.email.trim(),
        address: input.address.trim(),
        notes: input.notes.trim(),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      }

      await db.customers.put(customer)
      await reload()
      return customer
    },
    [reload],
  )

  const saveCatalogItem = useCallback(
    async (input: CatalogItemInput, id?: string) => {
      const existing = id ? await db.items.get(id) : undefined
      const now = nowISO()
      const item: CatalogItem = {
        id: id || createId('item'),
        name: input.name.trim(),
        type: input.type,
        unit: input.unit.trim() || 'unit',
        defaultPrice: Math.max(0, Number(input.defaultPrice || 0)),
        description: input.description.trim(),
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      }

      await db.items.put(item)
      await reload()
      return item
    },
    [reload],
  )

  const saveDocument = useCallback(
    async (document: BusinessDocument, initialPayment?: Omit<PaymentInput, 'documentId'>) => {
      let savedDocument = document
      await db.transaction('rw', db.documents, db.payments, async () => {
        const allDocuments = await db.documents.toArray()
        savedDocument = prepareDocumentForSave(document, allDocuments, nowISO())

        await db.documents.put(savedDocument)

        if (savedDocument.sourceQuoteId && savedDocument.type === 'invoice') {
          const quote = await db.documents.get(savedDocument.sourceQuoteId)
          if (quote) {
            await db.documents.put({
              ...quote,
              status: 'converted',
              updatedAt: nowISO(),
            })
          }
        }

        if (initialPayment && initialPayment.amount > 0) {
          if (savedDocument.type !== 'invoice') {
            throw new Error('Pembayaran awal hanya bisa dicatat untuk invoice.')
          }

          assertPaymentWithinInvoiceBalance(savedDocument, [], initialPayment.amount)

          const payment: Payment = {
            id: createId('pay'),
            documentId: savedDocument.id,
            date: initialPayment.date,
            amount: Number(initialPayment.amount || 0),
            method: initialPayment.method,
            notes: initialPayment.notes,
            createdAt: nowISO(),
            updatedAt: nowISO(),
          }

          await db.payments.put(payment)
          const allPayments = await db.payments.where('documentId').equals(savedDocument.id).toArray()
          savedDocument = {
            ...applyPaymentsToDocument(savedDocument, allPayments),
            updatedAt: nowISO(),
          }
          await db.documents.put(savedDocument)
        }
      })

      await reload()
      return savedDocument
    },
    [reload],
  )

  const duplicateDocument = useCallback(
    async (document: BusinessDocument) => {
      const allDocuments = await db.documents.toArray()
      const now = nowISO()
      const duplicate = prepareDuplicatedDocument(document, allDocuments, createId('doc'), now)

      await db.documents.put(duplicate)
      await reload()
      return duplicate
    },
    [reload],
  )

  const createReceiptFromPayment = useCallback(
    async (payment: Payment) => {
      const existingReceipt = await db.documents.where('paymentId').equals(payment.id).first()
      if (existingReceipt) return existingReceipt

      const invoice = await db.documents.get(payment.documentId)
      if (!invoice) throw new Error('Invoice untuk pembayaran ini tidak ditemukan.')

      const allDocuments = await db.documents.toArray()
      const now = nowISO()
      const receiptLine = {
        id: createId('line'),
        name: `Pembayaran ${invoice.number}`,
        description: payment.notes,
        qty: 1,
        unit: 'kali',
        price: payment.amount,
        discount: 0,
        total: payment.amount,
      }
      const totals = calculateTotals([receiptLine], 0, 0, payment.amount)
      const receipt: BusinessDocument = {
        id: createId('doc'),
        type: 'receipt',
        number: nextDocumentNumber('receipt', allDocuments, payment.date),
        customerId: invoice.customerId,
        manualPayerName: invoice.manualPayerName,
        date: payment.date,
        dueDate: '',
        validUntil: '',
        status: 'issued',
        items: totals.items,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxRate: 0,
        taxTotal: totals.taxTotal,
        grandTotal: payment.amount,
        paidAmount: payment.amount,
        remainingAmount: 0,
        notes: payment.notes || `Kwitansi untuk pembayaran invoice ${invoice.number}.`,
        paymentMethod: payment.method,
        sourceQuoteId: null,
        paymentId: payment.id,
        createdAt: now,
        updatedAt: now,
      }

      await db.documents.put(receipt)
      await reload()
      return receipt
    },
    [reload],
  )

  const syncReceiptFromPayment = useCallback(async (payment: Payment, invoice: BusinessDocument) => {
    const receipt = await db.documents.where('paymentId').equals(payment.id).first()
    if (!receipt) return

    const receiptLine = {
      ...(receipt.items[0] || {
        id: createId('line'),
        name: '',
        description: '',
        qty: 1,
        unit: 'kali',
        price: 0,
        discount: 0,
        total: 0,
      }),
      name: `Pembayaran ${invoice.number}`,
      description: payment.notes,
      qty: 1,
      unit: 'kali',
      price: payment.amount,
      discount: 0,
      total: payment.amount,
    }
    const totals = calculateTotals([receiptLine], 0, 0, payment.amount)

    await db.documents.put({
      ...receipt,
      customerId: invoice.customerId,
      manualPayerName: invoice.manualPayerName,
      date: payment.date,
      items: totals.items,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      taxTotal: totals.taxTotal,
      grandTotal: payment.amount,
      paidAmount: payment.amount,
      remainingAmount: 0,
      notes: payment.notes || `Kwitansi untuk pembayaran invoice ${invoice.number}.`,
      paymentMethod: payment.method,
      updatedAt: nowISO(),
    })
  }, [])

  const recordPayment = useCallback(
    async (input: PaymentInput, shouldCreateReceipt: boolean) => {
      const invoice = await db.documents.get(input.documentId)
      if (!invoice || invoice.type !== 'invoice') {
        throw new Error('Invoice untuk pembayaran ini tidak ditemukan.')
      }
      const existingPayments = await db.payments.where('documentId').equals(input.documentId).toArray()
      assertPaymentWithinInvoiceBalance(invoice, existingPayments, input.amount)

      const payment: Payment = {
        id: createId('pay'),
        documentId: input.documentId,
        date: input.date,
        amount: Number(input.amount || 0),
        method: input.method,
        notes: input.notes.trim(),
        createdAt: nowISO(),
        updatedAt: nowISO(),
      }

      await db.transaction('rw', db.documents, db.payments, async () => {
        await db.payments.put(payment)
        const invoicePayments = await db.payments.where('documentId').equals(input.documentId).toArray()
        await db.documents.put({
          ...applyPaymentsToDocument(invoice, invoicePayments),
          updatedAt: nowISO(),
        })
      })

      if (shouldCreateReceipt) {
        await createReceiptFromPayment(payment)
      } else {
        await reload()
      }

      return payment
    },
    [createReceiptFromPayment, reload],
  )

  const updatePayment = useCallback(
    async (paymentId: string, input: PaymentInput) => {
      const existingPayment = await db.payments.get(paymentId)
      if (!existingPayment) throw new Error('Pembayaran tidak ditemukan.')

      const invoice = await db.documents.get(existingPayment.documentId)
      if (!invoice || invoice.type !== 'invoice') {
        throw new Error('Invoice untuk pembayaran ini tidak ditemukan.')
      }

      const invoicePayments = await db.payments.where('documentId').equals(existingPayment.documentId).toArray()
      assertPaymentWithinInvoiceBalance(invoice, invoicePayments, input.amount, paymentId)

      const updatedPayment: Payment = {
        ...existingPayment,
        date: input.date,
        amount: Number(input.amount || 0),
        method: input.method,
        notes: input.notes.trim(),
        updatedAt: nowISO(),
      }

      await db.transaction('rw', db.documents, db.payments, async () => {
        await db.payments.put(updatedPayment)
        const updatedPayments = await db.payments.where('documentId').equals(existingPayment.documentId).toArray()
        await db.documents.put({
          ...applyPaymentsToDocument(invoice, updatedPayments),
          updatedAt: nowISO(),
        })
        await syncReceiptFromPayment(updatedPayment, invoice)
      })

      await reload()
      return updatedPayment
    },
    [reload, syncReceiptFromPayment],
  )

  const deletePayment = useCallback(
    async (paymentId: string) => {
      const payment = await db.payments.get(paymentId)
      if (!payment) throw new Error('Pembayaran tidak ditemukan.')

      const invoice = await db.documents.get(payment.documentId)
      if (!invoice || invoice.type !== 'invoice') {
        throw new Error('Invoice untuk pembayaran ini tidak ditemukan.')
      }

      await db.transaction('rw', db.documents, db.payments, async () => {
        const receipts = await db.documents.where('paymentId').equals(paymentId).toArray()
        await db.documents.bulkDelete(receipts.map((receipt) => receipt.id))
        await db.payments.delete(paymentId)
        const remainingPayments = await db.payments.where('documentId').equals(payment.documentId).toArray()
        await db.documents.put({
          ...applyPaymentsToDocument(invoice, remainingPayments),
          updatedAt: nowISO(),
        })
      })

      await reload()
    },
    [reload],
  )

  const archiveDocument = useCallback(
    async (documentId: string) => {
      const document = await db.documents.get(documentId)
      if (!document) throw new Error('Dokumen tidak ditemukan.')

      await db.documents.put({
        ...document,
        archivedAt: nowISO(),
        updatedAt: nowISO(),
      })
      await reload()
    },
    [reload],
  )

  const restoreDocument = useCallback(
    async (documentId: string) => {
      const document = await db.documents.get(documentId)
      if (!document) throw new Error('Dokumen tidak ditemukan.')

      const restored = { ...document, updatedAt: nowISO() }
      delete restored.archivedAt

      await db.documents.put(restored)
      await reload()
    },
    [reload],
  )

  const deleteDocument = useCallback(
    async (documentId: string) => {
      const document = await db.documents.get(documentId)
      if (!document) throw new Error('Dokumen tidak ditemukan.')

      await db.transaction('rw', db.documents, db.payments, async () => {
        if (document.type === 'invoice') {
          const invoicePayments = await db.payments.where('documentId').equals(document.id).toArray()
          const paymentIds = invoicePayments.map((payment) => payment.id)
          const receipts = paymentIds.length
            ? await db.documents
                .filter((receipt) => {
                  const paymentId = receipt.paymentId
                  return receipt.type === 'receipt' && paymentId !== null && paymentIds.includes(paymentId)
                })
                .toArray()
            : []

          await db.documents.bulkDelete(receipts.map((receipt) => receipt.id))
          await db.payments.bulkDelete(paymentIds)

          if (document.sourceQuoteId) {
            const sourceQuote = await db.documents.get(document.sourceQuoteId)
            if (sourceQuote?.type === 'quote' && sourceQuote.status === 'converted') {
              await db.documents.put({
                ...sourceQuote,
                status: getQuoteStatusAfterSourceInvoiceDelete(sourceQuote),
                updatedAt: nowISO(),
              })
            }
          }
        }

        await db.documents.delete(document.id)
      })

      await reload()
    },
    [reload],
  )

  const restoreBackup = useCallback(
    async (payload: BackupPayload) => {
      const safetyReport = getDataSafetyReport(payload.data)
      if (safetyReport.hasBlockingIssues) {
        const firstIssue = safetyReport.issues.find((issue) => issue.severity === 'error')
        throw new Error(
          firstIssue
            ? `Restore ditahan: ${firstIssue.label}.`
            : 'Restore ditahan karena backup memiliki masalah blocking.',
        )
      }

      await db.transaction(
        'rw',
        [db.businessProfile, db.customers, db.items, db.documents, db.payments, db.reminderLogs],
        async () => {
          await Promise.all([
            db.businessProfile.clear(),
            db.customers.clear(),
            db.items.clear(),
            db.documents.clear(),
            db.payments.clear(),
            db.reminderLogs.clear(),
          ])
          await db.businessProfile.put(payload.data.businessProfile)
          await db.customers.bulkPut(payload.data.customers)
          await db.items.bulkPut(payload.data.items)
          await db.documents.bulkPut(payload.data.documents)
          await db.payments.bulkPut(payload.data.payments)
          await db.reminderLogs.bulkPut(payload.data.reminderLogs || [])
        },
      )
      localStorage.setItem('amanInvoice:lastRestoreAt', nowISO())
      await reload()
    },
    [reload],
  )

  const recordReminder = useCallback(
    async (input: {
      channel: ReminderChannel
      customerId: string
      documentId: string
      message: string
    }) => {
      const reminderLog: ReminderLog = {
        id: createId('rem'),
        documentId: input.documentId,
        customerId: input.customerId,
        channel: input.channel,
        message: input.message,
        createdAt: nowISO(),
      }

      await db.reminderLogs.put(reminderLog)
      await reload()
      return reminderLog
    },
    [reload],
  )

  const backupPayload = useMemo(() => {
    if (!businessProfile) return null
    return createBackupPayload(businessProfile, customers, items, documents, payments, reminderLogs)
  }, [businessProfile, customers, documents, items, payments, reminderLogs])

  return {
    backupPayload,
    archiveDocument,
    businessProfile,
    deleteDocument,
    deletePayment,
    customers,
    documents,
    duplicateDocument,
    error,
    items,
    loading,
    payments,
    reminderLogs,
    recordReminder,
    recordPayment,
    reload,
    restoreBackup,
    saveBusinessProfile,
    saveCatalogItem,
    saveCustomer,
    saveDocument,
    createReceiptFromPayment,
    restoreDocument,
    updatePayment,
  }
}
