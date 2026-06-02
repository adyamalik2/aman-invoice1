import { DOCUMENT_LABEL } from '../constants/app'
import type { BusinessDocument, Customer } from '../types'
import { formatDate } from './date'
import { formatRupiah } from './money'

export type ReminderState = 'closed' | 'overdue' | 'due-today' | 'due-soon' | 'not-due'

export interface InvoiceReminderInfo {
  daysUntilDue: number | null
  label: string
  state: ReminderState
  tone: string
}

const dayMs = 24 * 60 * 60 * 1000

const daysBetweenISO = (fromISO: string, toISO: string): number => {
  const from = new Date(`${fromISO}T00:00:00`).getTime()
  const to = new Date(`${toISO}T00:00:00`).getTime()
  return Math.round((to - from) / dayMs)
}

export const getInvoiceReminderInfo = (
  document: BusinessDocument,
  todayISO: string,
  leadDays = 7,
): InvoiceReminderInfo => {
  if (
    document.type !== 'invoice' ||
    document.status === 'cancelled' ||
    document.remainingAmount <= 0
  ) {
    return {
      daysUntilDue: null,
      label: 'Selesai',
      state: 'closed',
      tone: 'bg-slate-100 text-slate-600',
    }
  }

  if (!document.dueDate) {
    return {
      daysUntilDue: null,
      label: 'Tanpa tempo',
      state: 'not-due',
      tone: 'bg-slate-100 text-slate-600',
    }
  }

  const daysUntilDue = daysBetweenISO(todayISO, document.dueDate)

  if (daysUntilDue < 0) {
    return {
      daysUntilDue,
      label: `Lewat ${Math.abs(daysUntilDue)} hari`,
      state: 'overdue',
      tone: 'bg-red-50 text-red-700',
    }
  }

  if (daysUntilDue === 0) {
    return {
      daysUntilDue,
      label: 'Jatuh tempo hari ini',
      state: 'due-today',
      tone: 'bg-amber-50 text-amber-700',
    }
  }

  if (daysUntilDue <= leadDays) {
    return {
      daysUntilDue,
      label: `${daysUntilDue} hari lagi`,
      state: 'due-soon',
      tone: 'bg-yellow-50 text-yellow-700',
    }
  }

  return {
    daysUntilDue,
    label: `Tempo ${formatDate(document.dueDate)}`,
    state: 'not-due',
    tone: 'bg-slate-100 text-slate-600',
  }
}

export const getReminderInvoices = (
  documents: BusinessDocument[],
  todayISO: string,
  leadDays = 7,
): BusinessDocument[] =>
  documents
    .filter((document) => {
      const reminder = getInvoiceReminderInfo(document, todayISO, leadDays)
      return reminder.state === 'overdue' || reminder.state === 'due-today' || reminder.state === 'due-soon'
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))

export const buildPaymentReminderMessage = (
  document: BusinessDocument,
  customer?: Customer,
  todayISO = new Date().toISOString().slice(0, 10),
  template?: string,
): string => {
  const customerName = customer?.name || document.manualPayerName || 'Pelanggan'
  const reminder = getInvoiceReminderInfo(document, todayISO)
  const dueText =
    reminder.state === 'overdue'
      ? `sudah melewati jatuh tempo ${formatDate(document.dueDate)}`
      : reminder.state === 'due-today'
        ? `jatuh tempo hari ini, ${formatDate(document.dueDate)}`
        : `akan jatuh tempo pada ${formatDate(document.dueDate)}`
  const values: Record<string, string> = {
    customer: customerName,
    dueDate: formatDate(document.dueDate),
    dueText,
    number: document.number,
    remaining: formatRupiah(document.remainingAmount),
    total: formatRupiah(document.grandTotal),
  }

  if (template?.trim()) {
    return template.replace(/\{(customer|dueDate|dueText|number|remaining|total)\}/g, (_, key: string) => values[key])
  }

  return [
    `Halo ${customerName}, kami ingin mengingatkan ${DOCUMENT_LABEL[document.type].toLowerCase()} ${document.number} ${dueText}.`,
    `Sisa tagihan: ${formatRupiah(document.remainingAmount)}.`,
    'Mohon abaikan pesan ini jika pembayaran sudah dilakukan.',
    'Terima kasih.',
  ].join('\n')
}
