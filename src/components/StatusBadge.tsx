import { STATUS_LABEL } from '../constants/app'
import type { DocumentStatus } from '../types'

const STATUS_CLASS: Record<DocumentStatus, string> = {
  accepted: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  converted: 'bg-blue-50 text-blue-700 ring-blue-100',
  draft: 'bg-slate-100 text-slate-600 ring-slate-200',
  issued: 'bg-purple-50 text-purple-700 ring-purple-100',
  overdue: 'bg-red-50 text-red-700 ring-red-100',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  partial: 'bg-amber-50 text-amber-700 ring-amber-100',
  rejected: 'bg-red-50 text-red-700 ring-red-100',
  sent: 'bg-blue-50 text-blue-700 ring-blue-100',
  unpaid: 'bg-orange-50 text-orange-700 ring-orange-100',
}

interface StatusBadgeProps {
  status: DocumentStatus
}

export function StatusBadge({ status }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_CLASS[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  )
}
