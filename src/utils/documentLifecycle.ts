import type { BusinessDocument } from '../types'
import { calculateTotals } from './calculations'
import { nextDocumentNumber } from './documentNumber'
import { createDefaultQuoteApproval, createDefaultQuoteFollowUp } from './quotes'

const documentHasNumberCollision = (
  document: BusinessDocument,
  documents: BusinessDocument[],
): boolean =>
  documents.some(
    (existingDocument) =>
      existingDocument.id !== document.id &&
      existingDocument.type === document.type &&
      existingDocument.number === document.number,
  )

export const resolveDocumentNumber = (
  document: BusinessDocument,
  documents: BusinessDocument[],
): string => {
  if (document.number && !documentHasNumberCollision(document, documents)) {
    return document.number
  }

  return nextDocumentNumber(
    document.type,
    documents.filter((existingDocument) => existingDocument.id !== document.id),
    document.date,
  )
}

export const prepareDocumentForSave = (
  document: BusinessDocument,
  documents: BusinessDocument[],
  updatedAt: string,
): BusinessDocument => ({
  ...document,
  number: resolveDocumentNumber(document, documents),
  updatedAt,
})

export const prepareDuplicatedDocument = (
  document: BusinessDocument,
  documents: BusinessDocument[],
  id: string,
  now: string,
): BusinessDocument => {
  const totals = calculateTotals(
    document.items,
    Math.max(0, document.discountTotal - document.items.reduce((sum, item) => sum + item.discount, 0)),
    document.taxRate,
    0,
  )
  const duplicate: BusinessDocument = {
    ...document,
    ...totals,
    id,
    number: nextDocumentNumber(document.type, documents, document.date),
    status: document.type === 'receipt' ? 'issued' : 'draft',
    paidAmount: document.type === 'receipt' ? totals.grandTotal : 0,
    remainingAmount: document.type === 'receipt' ? 0 : totals.grandTotal,
    paymentId: null,
    sourceQuoteId: null,
    createdAt: now,
    updatedAt: now,
  }

  if (duplicate.type === 'quote') {
    return {
      ...duplicate,
      quoteApproval: createDefaultQuoteApproval(),
      quoteFollowUp: createDefaultQuoteFollowUp(),
    }
  }

  delete duplicate.quoteApproval
  delete duplicate.quoteFollowUp
  delete duplicate.quoteProcurementType

  return duplicate
}

export const getQuoteStatusAfterSourceInvoiceDelete = (quote: BusinessDocument): BusinessDocument['status'] =>
  quote.quoteApproval?.status === 'approved' ? 'accepted' : 'sent'
