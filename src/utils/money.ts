export const parseNumber = (value: string | number): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0

  const parsed = Number(value.replace(/[^\d.-]/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

export const formatRupiah = (value: number): string =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  })
    .format(Number.isFinite(value) ? value : 0)
    .replace(/\s+/g, '')

export const formatPlainNumber = (value: number): string =>
  new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0)
