const SMALL_NUMBERS = [
  '',
  'satu',
  'dua',
  'tiga',
  'empat',
  'lima',
  'enam',
  'tujuh',
  'delapan',
  'sembilan',
  'sepuluh',
  'sebelas',
]

const toWords = (value: number): string => {
  if (value < 12) return SMALL_NUMBERS[value]
  if (value < 20) return `${toWords(value - 10)} belas`
  if (value < 100) {
    const tens = Math.floor(value / 10)
    const rest = value % 10
    return `${toWords(tens)} puluh${rest ? ` ${toWords(rest)}` : ''}`
  }
  if (value < 200) return `seratus${value > 100 ? ` ${toWords(value - 100)}` : ''}`
  if (value < 1000) {
    const hundreds = Math.floor(value / 100)
    const rest = value % 100
    return `${toWords(hundreds)} ratus${rest ? ` ${toWords(rest)}` : ''}`
  }
  if (value < 2000) return `seribu${value > 1000 ? ` ${toWords(value - 1000)}` : ''}`

  const units: Array<[number, string]> = [
    [1_000_000_000_000, 'triliun'],
    [1_000_000_000, 'miliar'],
    [1_000_000, 'juta'],
    [1000, 'ribu'],
  ]

  for (const [unitValue, unitName] of units) {
    if (value >= unitValue) {
      const head = Math.floor(value / unitValue)
      const rest = value % unitValue
      return `${toWords(head)} ${unitName}${rest ? ` ${toWords(rest)}` : ''}`
    }
  }

  return ''
}

export const formatTerbilangRupiah = (value: number): string => {
  const safeValue = Math.max(0, Math.floor(Number.isFinite(value) ? value : 0))

  if (safeValue === 0) return 'Nol rupiah'

  return `${toWords(safeValue)} rupiah`.replace(/\s+/g, ' ').trim().replace(/^./, (char) => char.toUpperCase())
}
