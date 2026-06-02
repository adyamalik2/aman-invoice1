export const todayISO = (): string => {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

export const nowISO = (): string => new Date().toISOString()

export const addDays = (dateISO: string, days: number): string => {
  const date = new Date(`${dateISO}T00:00:00`)
  date.setDate(date.getDate() + days)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 10)
}

export const formatDate = (dateISO: string): string => {
  if (!dateISO) return '-'

  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(`${dateISO}T00:00:00`))
}

export const isPastDate = (dateISO: string, compareTo = todayISO()): boolean =>
  Boolean(dateISO) && dateISO < compareTo
