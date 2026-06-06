import { Capacitor } from '@capacitor/core'
import { DOCUMENT_LABEL, QUOTE_PROCUREMENT_LABEL, STATUS_LABEL } from '../constants/app'
import type { BusinessDocument, Customer } from '../types'
import { formatDate } from './date'
import { formatRupiah } from './money'
import { getQuoteProcurementType } from './quotes'

export const normalizeWhatsAppPhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8')) return `62${digits}`
  return digits
}

export const buildWhatsAppUrl = (phone: string, message: string): string => {
  const normalizedPhone = normalizeWhatsAppPhone(phone)
  const target = normalizedPhone ? `/${normalizedPhone}` : '/'
  return `https://wa.me${target}?text=${encodeURIComponent(message)}`
}

export const buildWhatsAppIntentUrl = (phone: string, message: string): string => {
  const normalizedPhone = normalizeWhatsAppPhone(phone)
  const params = new URLSearchParams()

  if (normalizedPhone) {
    params.set('phone', normalizedPhone)
  }

  params.set('text', message)

  return [
    `intent://send?${params.toString()}`,
    '#Intent;',
    'scheme=whatsapp;',
    'package=com.whatsapp;',
    `S.browser_fallback_url=${encodeURIComponent(buildWhatsAppUrl(phone, message))};`,
    'end',
  ].join('')
}

export const openWhatsAppMessage = (phone: string, message: string): void => {
  const isAndroid = Capacitor.getPlatform() === 'android'
  const url = isAndroid ? buildWhatsAppIntentUrl(phone, message) : buildWhatsAppUrl(phone, message)

  if (isAndroid) {
    window.location.href = url
    return
  }

  const opened = window.open(url, '_blank', 'noopener,noreferrer')
  if (!opened) {
    window.location.href = url
  }
}

export const buildDocumentMessage = (
  document: BusinessDocument,
  customer?: Customer,
): string => {
  const label = DOCUMENT_LABEL[document.type]
  const customerName = customer?.name || document.manualPayerName || 'Pelanggan'
  const dateLine =
    document.type === 'quote'
      ? `Berlaku sampai: ${formatDate(document.validUntil)}.`
      : document.type === 'invoice'
        ? `Jatuh tempo: ${formatDate(document.dueDate)}.`
        : `Tanggal: ${formatDate(document.date)}.`
  const quoteLines =
    document.type === 'quote'
      ? [
          `Jenis pengadaan: ${QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)]}.`,
          'Mohon ditandatangani pada kolom TTD pelanggan jika penawaran disetujui.',
        ]
      : []

  return [
    `Halo ${customerName}, berikut ${label.toLowerCase()} ${document.number}.`,
    dateLine,
    `Status: ${STATUS_LABEL[document.status]}.`,
    ...quoteLines,
    `Total: ${formatRupiah(document.grandTotal)}.`,
    document.remainingAmount > 0 ? `Sisa pembayaran: ${formatRupiah(document.remainingAmount)}.` : '',
    'Terima kasih.',
  ]
    .filter(Boolean)
    .join('\n')
}
