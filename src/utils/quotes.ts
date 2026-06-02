import {
  QUOTE_APPROVAL_STATUS_LABEL,
  QUOTE_FOLLOW_UP_STATUS_LABEL,
  QUOTE_PROCUREMENT_LABEL,
} from '../constants/app'
import type {
  BusinessDocument,
  Customer,
  QuoteApproval,
  QuoteFollowUp,
  QuoteProcurementType,
} from '../types'
import { formatDate } from './date'
import { formatRupiah } from './money'

export const createDefaultQuoteApproval = (): QuoteApproval => ({
  approvedAt: '',
  approverName: '',
  approverRole: '',
  note: '',
  status: 'pending',
})

export const createDefaultQuoteFollowUp = (): QuoteFollowUp => ({
  dueDate: '',
  lastContactAt: '',
  nextAction: '',
  note: '',
  ownerName: '',
  status: 'open',
})

export const getQuoteProcurementType = (
  document: Pick<BusinessDocument, 'quoteProcurementType'>,
): QuoteProcurementType => document.quoteProcurementType || 'services'

export const getQuoteApproval = (
  document: Pick<BusinessDocument, 'quoteApproval'>,
): QuoteApproval => ({
  ...createDefaultQuoteApproval(),
  ...document.quoteApproval,
})

export const getQuoteFollowUp = (
  document: Pick<BusinessDocument, 'quoteFollowUp'>,
): QuoteFollowUp => ({
  ...createDefaultQuoteFollowUp(),
  ...document.quoteFollowUp,
})

export const isOutstandingQuote = (document: BusinessDocument): boolean =>
  document.type === 'quote' &&
  !document.archivedAt &&
  (document.status === 'draft' || document.status === 'sent' || document.status === 'accepted')

export const getOutstandingQuotes = (documents: BusinessDocument[]): BusinessDocument[] =>
  documents
    .filter(isOutstandingQuote)
    .sort((a, b) => {
      const aFollowUp = getQuoteFollowUp(a)
      const bFollowUp = getQuoteFollowUp(b)
      const aDue = aFollowUp.dueDate || a.validUntil || a.date
      const bDue = bFollowUp.dueDate || b.validUntil || b.date
      return aDue.localeCompare(bDue)
    })

export const buildQuoteFollowUpMessage = (
  document: BusinessDocument,
  customer?: Customer,
): string => {
  const procurementLabel = QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)]
  const approval = getQuoteApproval(document)
  const followUp = getQuoteFollowUp(document)
  const customerName = customer?.name || document.manualPayerName || 'Pelanggan'

  return [
    `Halo ${customerName}, kami ingin menindaklanjuti penawaran ${document.number}.`,
    `Jenis: ${procurementLabel}.`,
    `Total: ${formatRupiah(document.grandTotal)}.`,
    `Status TTD: ${QUOTE_APPROVAL_STATUS_LABEL[approval.status]}.`,
    followUp.nextAction ? `Tindak lanjut: ${followUp.nextAction}.` : '',
    followUp.dueDate ? `Target follow-up: ${formatDate(followUp.dueDate)}.` : '',
    'Terima kasih.',
  ]
    .filter(Boolean)
    .join('\n')
}

export const getQuoteApprovalLabel = (document: BusinessDocument): string =>
  QUOTE_APPROVAL_STATUS_LABEL[getQuoteApproval(document).status]

export const getQuoteFollowUpLabel = (document: BusinessDocument): string =>
  QUOTE_FOLLOW_UP_STATUS_LABEL[getQuoteFollowUp(document).status]
