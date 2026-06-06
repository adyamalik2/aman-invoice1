import { STATUS_LABEL } from '../../constants/app'

export const STATUS_CONFIG: Record<string, { bg: string; label: string; text: string }> = {
  accepted: { bg: '#D1FAE5', text: '#065F46', label: STATUS_LABEL.accepted },
  aktif: { bg: '#D1FAE5', text: '#065F46', label: 'Aktif' },
  approved: { bg: '#D1FAE5', text: '#065F46', label: 'Sudah TTD' },
  belum_ada_transaksi: { bg: '#F1F5F9', text: '#475569', label: 'Belum Ada Transaksi' },
  belum_bayar: { bg: '#FEF3C7', text: '#92400E', label: 'Belum Bayar' },
  cancelled: { bg: '#F1F5F9', text: '#475569', label: STATUS_LABEL.cancelled },
  converted: { bg: '#E0E7FF', text: '#3730A3', label: STATUS_LABEL.converted },
  draft: { bg: '#F1F5F9', text: '#475569', label: STATUS_LABEL.draft },
  inactive: { bg: '#F1F5F9', text: '#475569', label: 'Belum Ada Transaksi' },
  issued: { bg: '#E0E7FF', text: '#3730A3', label: STATUS_LABEL.issued },
  jadi_invoice: { bg: '#E0E7FF', text: '#3730A3', label: 'Jadi Invoice' },
  jatuh_tempo: { bg: '#FEE2E2', text: '#991B1B', label: 'Jatuh Tempo' },
  menunggu_ttd: { bg: '#FFF7ED', text: '#9A3412', label: 'Menunggu TTD' },
  overdue: { bg: '#FEE2E2', text: '#991B1B', label: STATUS_LABEL.overdue },
  paid: { bg: '#D1FAE5', text: '#065F46', label: STATUS_LABEL.paid },
  partial: { bg: '#FEF3C7', text: '#92400E', label: STATUS_LABEL.partial },
  pending: { bg: '#FFF7ED', text: '#9A3412', label: 'Menunggu TTD' },
  rejected: { bg: '#FEE2E2', text: '#991B1B', label: STATUS_LABEL.rejected },
  sent: { bg: '#DBEAFE', text: '#1E40AF', label: STATUS_LABEL.sent },
  unpaid: { bg: '#FEF3C7', text: '#92400E', label: STATUS_LABEL.unpaid },
}

export const normalizeStatusKey = (status: string): string => status.toLowerCase().replace(/\s+/g, '_')

export const getStatusAccentColor = (status: string): string => {
  const key = normalizeStatusKey(status)
  const statusBorder: Record<string, string> = {
    accepted: '#10B981',
    aktif: '#10B981',
    approved: '#10B981',
    cancelled: '#94A3B8',
    converted: '#6366F1',
    draft: '#94A3B8',
    issued: '#6366F1',
    overdue: '#EF4444',
    paid: '#10B981',
    partial: '#F59E0B',
    pending: '#F59E0B',
    rejected: '#EF4444',
    sent: '#3B82F6',
    unpaid: '#F59E0B',
  }

  return statusBorder[key] ?? '#94A3B8'
}
