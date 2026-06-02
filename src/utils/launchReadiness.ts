export interface LaunchReadinessInput {
  businessName: string
  businessPhone: string
  customerCount: number
  dataSafetyHealthy?: boolean
  documentCount: number
  hasBankInfo: boolean
  hasLogo: boolean
  lastBackupAt: string
}

export interface LaunchReadinessItem {
  done: boolean
  id: string
  label: string
}

export const getLaunchReadinessItems = (input: LaunchReadinessInput): LaunchReadinessItem[] => [
  {
    done: Boolean(input.businessName.trim() && input.businessPhone.trim()),
    id: 'profile',
    label: 'Profil usaha siap',
  },
  {
    done: input.hasLogo,
    id: 'logo',
    label: 'Logo usaha terpasang',
  },
  {
    done: input.hasBankInfo,
    id: 'payment',
    label: 'Info pembayaran tersedia',
  },
  {
    done: input.customerCount > 0,
    id: 'customers',
    label: 'Minimal satu pelanggan',
  },
  {
    done: input.documentCount > 0,
    id: 'documents',
    label: 'Minimal satu dokumen dibuat',
  },
  {
    done: Boolean(input.lastBackupAt),
    id: 'backup',
    label: 'Backup JSON terakhir ada',
  },
  {
    done: input.dataSafetyHealthy ?? true,
    id: 'data-safety',
    label: 'Audit data safety sehat',
  },
]

export const getLaunchReadinessScore = (items: LaunchReadinessItem[]): number => {
  if (!items.length) return 0
  return Math.round((items.filter((item) => item.done).length / items.length) * 100)
}
