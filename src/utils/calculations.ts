import type {
  BusinessDocument,
  DocumentLineItem,
  InvoiceStatus,
  Payment,
} from '../types'
import { isPastDate } from './date'

export interface DocumentTotals {
  subtotal: number
  discountTotal: number
  taxTotal: number
  grandTotal: number
  paidAmount: number
  remainingAmount: number
  items: DocumentLineItem[]
}

export interface PaymentBalanceCheck {
  currentPaidAmount: number
  nextPaidAmount: number
  overpaidAmount: number
}

const nonNegativeNumber = (value: number): number => {
  const parsedValue = Number(value || 0)
  return Number.isFinite(parsedValue) ? Math.max(0, parsedValue) : 0
}

export const calculateLineTotal = (line: Pick<DocumentLineItem, 'qty' | 'price' | 'discount'>): number =>
  Math.max(0, nonNegativeNumber(line.qty) * nonNegativeNumber(line.price) - nonNegativeNumber(line.discount))

export const calculateTotals = (
  lines: DocumentLineItem[],
  globalDiscount = 0,
  taxRate = 0,
  paidAmount = 0,
): DocumentTotals => {
  const items = lines.map((line) => ({
    ...line,
    qty: nonNegativeNumber(line.qty),
    price: nonNegativeNumber(line.price),
    discount: nonNegativeNumber(line.discount),
    total: calculateLineTotal(line),
  }))
  const grossSubtotal = items.reduce((total, item) => total + item.qty * item.price, 0)
  const lineDiscountTotal = items.reduce((total, item) => total + item.discount, 0)
  const discountTotal = nonNegativeNumber(globalDiscount) + lineDiscountTotal
  const taxableAmount = Math.max(0, grossSubtotal - discountTotal)
  const taxTotal = Math.round(taxableAmount * (nonNegativeNumber(taxRate) / 100))
  const grandTotal = taxableAmount + taxTotal
  const safePaidAmount = nonNegativeNumber(paidAmount)

  return {
    subtotal: grossSubtotal,
    discountTotal,
    taxTotal,
    grandTotal,
    paidAmount: safePaidAmount,
    remainingAmount: Math.max(0, grandTotal - safePaidAmount),
    items,
  }
}

export const deriveInvoiceStatus = (
  invoice: BusinessDocument,
  payments: Payment[],
): InvoiceStatus => {
  const paidAmount = payments.reduce((total, payment) => total + payment.amount, 0)

  if (invoice.status === 'cancelled') return 'cancelled'
  if (paidAmount >= invoice.grandTotal && invoice.grandTotal > 0) return 'paid'
  if (paidAmount > 0) return 'partial'
  if (invoice.status === 'draft' || invoice.status === 'sent') return invoice.status
  if (isPastDate(invoice.dueDate)) return 'overdue'
  return 'unpaid'
}

export const assertPaymentWithinInvoiceBalance = (
  invoice: BusinessDocument,
  payments: Payment[],
  amount: number,
  replacingPaymentId?: string,
): PaymentBalanceCheck => {
  const safeAmount = Number(amount || 0)

  if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
    throw new Error('Jumlah pembayaran harus lebih dari 0.')
  }

  const currentPaidAmount = payments
    .filter((payment) => payment.id !== replacingPaymentId)
    .reduce((total, payment) => total + payment.amount, 0)
  const nextPaidAmount = currentPaidAmount + safeAmount
  const overpaidAmount = Math.max(0, nextPaidAmount - invoice.grandTotal)

  if (overpaidAmount > 0) {
    throw new Error('Jumlah pembayaran melebihi sisa tagihan. Periksa nominal sebelum menyimpan.')
  }

  return {
    currentPaidAmount,
    nextPaidAmount,
    overpaidAmount,
  }
}

export const applyPaymentsToDocument = (
  document: BusinessDocument,
  payments: Payment[],
): BusinessDocument => {
  if (document.type !== 'invoice') return document

  const paidAmount = payments.reduce((total, payment) => total + payment.amount, 0)

  return {
    ...document,
    paidAmount,
    remainingAmount: Math.max(0, document.grandTotal - paidAmount),
    status: deriveInvoiceStatus(document, payments),
  }
}
