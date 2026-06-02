import { DOCUMENT_PREFIX } from '../constants/app'
import type { BusinessDocument, DocumentType } from '../types'
import { todayISO } from './date'

export const nextDocumentNumber = (
  type: DocumentType,
  documents: BusinessDocument[],
  date = todayISO(),
): string => {
  const prefix = DOCUMENT_PREFIX[type]
  const year = date.slice(0, 4)
  const matcher = new RegExp(`^${prefix}-${year}-(\\d{4,})$`)
  const currentMax = documents
    .filter((document) => document.type === type)
    .map((document) => document.number.match(matcher)?.[1])
    .filter((sequence): sequence is string => Boolean(sequence))
    .reduce((max, sequence) => Math.max(max, Number(sequence)), 0)

  return `${prefix}-${year}-${String(currentMax + 1).padStart(4, '0')}`
}
