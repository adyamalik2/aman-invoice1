import { BarChart3, FileText, Home, Settings, Users } from 'lucide-react'

export type MainScreen = 'home' | 'documents' | 'customers' | 'reports' | 'settings'

export const NAV_ITEMS: Array<{
  id: MainScreen
  label: string
  icon: typeof Home
}> = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'documents', label: 'Dokumen', icon: FileText },
  { id: 'customers', label: 'Pelanggan', icon: Users },
  { id: 'reports', label: 'Laporan', icon: BarChart3 },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
]
