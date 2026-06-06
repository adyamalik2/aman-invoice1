import type { DocumentStatus, QuoteApprovalStatus } from '../../types'
import { normalizeStatusKey, STATUS_CONFIG } from './statusStyles'

type BadgeStatus =
  | DocumentStatus
  | QuoteApprovalStatus
  | 'aktif'
  | 'inactive'
  | 'belum_ada_transaksi'
  | 'belum_bayar'
  | 'jatuh_tempo'
  | 'jadi_invoice'
  | 'menunggu_ttd'

interface StatusBadgeProps {
  label?: string
  status?: BadgeStatus | string
}

export function StatusBadge({ label, status = 'draft' }: StatusBadgeProps) {
  const key = normalizeStatusKey(status)
  const config = STATUS_CONFIG[key] ?? STATUS_CONFIG.draft

  return (
    <span
      className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-5 tracking-normal sm:text-xs"
      style={{ backgroundColor: config.bg, color: config.text }}
    >
      {label || config.label}
    </span>
  )
}
