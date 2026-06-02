import { forwardRef } from 'react'
import {
  DOCUMENT_LABEL,
  PAYMENT_METHOD_LABEL,
  QUOTE_PROCUREMENT_LABEL,
} from '../constants/app'
import type { BusinessDocument, BusinessProfile, Customer } from '../types'
import { formatDate } from '../utils/date'
import { formatRupiah } from '../utils/money'
import { getQuoteApproval, getQuoteProcurementType } from '../utils/quotes'
import { formatTerbilangRupiah } from '../utils/terbilang'
import { StatusBadge } from './StatusBadge'

interface DocumentPreviewProps {
  document: BusinessDocument
  businessProfile: BusinessProfile
  customer?: Customer
  layout?: 'screen' | 'print'
}

const TEMPLATE_STYLES = {
  'simple-green': {
    root: 'bg-white text-slate-900',
    header: 'border-b-4 border-brand-600 bg-white',
    badge: 'bg-brand-50 text-brand-700',
    businessName: 'text-slate-950',
    businessMeta: 'text-slate-500',
    logoBox: 'border-brand-100 bg-brand-50 text-brand-700',
    docCard: 'border-slate-200 bg-white',
    docMuted: 'text-slate-500',
    tableHead: 'bg-slate-50 text-slate-500',
    total: 'text-brand-700',
    note: 'bg-slate-50 text-slate-600',
    signatureLine: 'border-slate-300',
  },
  'professional-white': {
    root: 'bg-white text-slate-900',
    header: 'border-b border-slate-300 bg-white',
    badge: 'bg-slate-100 text-slate-700',
    businessName: 'text-slate-950',
    businessMeta: 'text-slate-500',
    logoBox: 'border-slate-200 bg-white text-slate-700',
    docCard: 'border-slate-300 bg-slate-50',
    docMuted: 'text-slate-500',
    tableHead: 'bg-white text-slate-500',
    total: 'text-slate-950',
    note: 'bg-white text-slate-600',
    signatureLine: 'border-slate-400',
  },
  'modern-business': {
    root: 'bg-white text-slate-900',
    header: 'border-b-4 border-emerald-400 bg-slate-950',
    badge: 'bg-emerald-400 text-slate-950',
    businessName: 'text-white',
    businessMeta: 'text-slate-300',
    logoBox: 'border-emerald-300 bg-white text-slate-950',
    docCard: 'border-slate-700 bg-slate-900 text-white',
    docMuted: 'text-slate-300',
    tableHead: 'bg-slate-900 text-slate-100',
    total: 'text-emerald-700',
    note: 'bg-slate-50 text-slate-600',
    signatureLine: 'border-slate-400',
  },
}

function SignatureBox({
  label,
  lineClass,
  name,
  role,
  supportingText,
}: {
  label: string
  lineClass: string
  name: string
  role: string
  supportingText?: string
}) {
  return (
    <div className="text-center">
      <p className="text-sm text-slate-500">{label}</p>
      <div className={`mt-16 border-t pt-2 text-sm font-semibold ${lineClass}`}>
        {name}
      </div>
      <p className="mt-1 text-xs text-slate-500">{role}</p>
      {supportingText ? <p className="mt-1 text-xs text-slate-400">{supportingText}</p> : null}
    </div>
  )
}

export const DocumentPreview = forwardRef<HTMLDivElement, DocumentPreviewProps>(
  ({ document, businessProfile, customer, layout = 'screen' }, ref) => {
    const isReceipt = document.type === 'receipt'
    const isPrintLayout = layout === 'print'
    const businessName = businessProfile.name || 'Nama Usaha'
    const template = businessProfile.documentTemplate || 'simple-green'
    const styles = TEMPLATE_STYLES[template]
    const signatureName = businessProfile.ownerName || businessName || 'Pemilik Usaha'
    const recipientName = customer?.name || document.manualPayerName || 'Nama Pelanggan'
    const recipientMeta = [customer?.companyName, customer?.phone, customer?.address]
      .filter(Boolean)
      .join(' - ')
    const quoteApproval = document.type === 'quote' ? getQuoteApproval(document) : null
    const quoteProcurementLabel =
      document.type === 'quote'
        ? QUOTE_PROCUREMENT_LABEL[getQuoteProcurementType(document)]
        : ''
    const customerSignatureName = quoteApproval?.approverName || recipientName || 'Nama Pelanggan'
    const customerSignatureRole = quoteApproval?.approverRole || 'Pelanggan / Pemberi Persetujuan'
    const priceColumnClass = isPrintLayout
      ? 'px-4 py-3 text-right'
      : 'hidden px-4 py-3 text-right sm:table-cell'

    return (
      <div
        ref={ref}
        className={`w-full overflow-hidden ${isPrintLayout ? 'rounded-none shadow-none' : 'rounded-lg shadow-soft'} ${styles.root}`}
      >
        <div className={`${isPrintLayout ? 'p-8' : 'p-6 sm:p-8'} ${styles.header}`}>
          <div
            className={`flex gap-5 ${
              isPrintLayout ? 'flex-row items-start justify-between' : 'flex-col sm:flex-row sm:items-start sm:justify-between'
            }`}
          >
            <div className="flex min-w-0 gap-4">
              {businessProfile.logoUrl ? (
                <img
                  src={businessProfile.logoUrl}
                  alt=""
                  className={`h-16 w-16 shrink-0 rounded-lg border object-contain p-1 ${styles.logoBox}`}
                />
              ) : (
                <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border text-lg font-bold ${styles.logoBox}`}>
                  {businessName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <div className={`mb-3 inline-flex rounded-md px-3 py-1 text-xs font-bold uppercase tracking-wide ${styles.badge}`}>
                  {DOCUMENT_LABEL[document.type]}
                </div>
                <h2
                  className={`${isPrintLayout ? 'text-3xl' : 'text-2xl sm:text-3xl'} font-bold tracking-normal ${styles.businessName}`}
                >
                  {businessName}
                </h2>
                <div className={`mt-2 space-y-1 text-sm ${styles.businessMeta}`}>
                  <p>{businessProfile.address || 'Alamat usaha belum diisi'}</p>
                  <p>{businessProfile.phone || 'Nomor WhatsApp belum diisi'}</p>
                  {businessProfile.email ? <p>{businessProfile.email}</p> : null}
                </div>
              </div>
            </div>

            <div className={`rounded-lg border p-4 text-left ${isPrintLayout ? 'min-w-60' : 'sm:min-w-60'} ${styles.docCard}`}>
              <p className={`text-xs font-semibold uppercase tracking-wide ${styles.docMuted}`}>
                Nomor Dokumen
              </p>
              <p className="mt-1 text-lg font-bold">{document.number}</p>
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className={`text-xs ${styles.docMuted}`}>Tanggal</p>
                  <p className="font-semibold">{formatDate(document.date)}</p>
                </div>
                <div>
                  <p className={`text-xs ${styles.docMuted}`}>
                    {document.type === 'quote' ? 'Berlaku' : isReceipt ? 'Metode' : 'Tempo'}
                  </p>
                  <p className="font-semibold">
                    {document.type === 'quote'
                      ? formatDate(document.validUntil)
                      : isReceipt
                        ? PAYMENT_METHOD_LABEL[document.paymentMethod || 'cash']
                        : formatDate(document.dueDate)}
                  </p>
                </div>
              </div>
              <div className="mt-3">
                <StatusBadge status={document.status} />
              </div>
              {quoteProcurementLabel ? (
                <p className={`mt-3 text-xs ${styles.docMuted}`}>
                  Jenis: <span className="font-semibold">{quoteProcurementLabel}</span>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className={`space-y-6 ${isPrintLayout ? 'p-8' : 'p-6 sm:p-8'}`}>
          <section className={`grid gap-4 ${isPrintLayout ? 'grid-cols-2' : 'sm:grid-cols-2'}`}>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {isReceipt ? 'Diterima dari' : 'Kepada'}
              </p>
              <p className="mt-1 text-lg font-bold">{recipientName}</p>
              {recipientMeta ? <p className="mt-1 text-sm text-slate-500">{recipientMeta}</p> : null}
            </div>
            {businessProfile.bankAccounts.length || businessProfile.paymentNotes ? (
              <div className="rounded-lg bg-slate-50 p-4 text-sm">
                <p className="font-semibold text-slate-900">Info Pembayaran</p>
                {businessProfile.bankAccounts.map((account) => (
                  <p key={account} className="mt-1 text-slate-600">
                    {account}
                  </p>
                ))}
                {businessProfile.paymentNotes ? (
                  <p className="mt-2 text-slate-600">{businessProfile.paymentNotes}</p>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="overflow-hidden rounded-lg border border-slate-200">
            <table className="w-full border-collapse text-left text-sm">
              <thead className={`text-xs uppercase tracking-wide ${styles.tableHead}`}>
                <tr>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className={priceColumnClass}>Harga</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {document.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-slate-900">{item.name || 'Item'}</p>
                      {item.description ? (
                        <p className="mt-1 text-xs text-slate-500">{item.description}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right align-top">
                      {item.qty} {item.unit}
                    </td>
                    <td className={`${priceColumnClass} align-top`}>
                      {formatRupiah(item.price)}
                    </td>
                    <td className="px-4 py-3 text-right align-top font-semibold">
                      {formatRupiah(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="ml-auto w-full max-w-sm space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Subtotal</span>
              <span className="font-semibold">{formatRupiah(document.subtotal)}</span>
            </div>
            {document.discountTotal > 0 ? (
              <div className="flex justify-between">
                <span className="text-slate-500">Diskon</span>
                <span className="font-semibold">-{formatRupiah(document.discountTotal)}</span>
              </div>
            ) : null}
            {document.taxTotal > 0 ? (
              <div className="flex justify-between">
                <span className="text-slate-500">Pajak {document.taxRate}%</span>
                <span className="font-semibold">{formatRupiah(document.taxTotal)}</span>
              </div>
            ) : null}
            <div className="flex justify-between border-t border-slate-200 pt-3 text-base">
              <span className="font-bold">Total</span>
              <span className={`font-bold ${styles.total}`}>{formatRupiah(document.grandTotal)}</span>
            </div>
            {document.type === 'invoice' ? (
              <>
                <div className="flex justify-between">
                  <span className="text-slate-500">Terbayar</span>
                  <span className="font-semibold">{formatRupiah(document.paidAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Sisa</span>
                  <span className="font-semibold">{formatRupiah(document.remainingAmount)}</span>
                </div>
              </>
            ) : null}
          </section>

          {isReceipt ? (
            <section className={`rounded-lg p-4 text-sm ${styles.note}`}>
              <p className="mb-1 font-semibold text-slate-900">Terbilang</p>
              <p className="font-semibold">{formatTerbilangRupiah(document.grandTotal)}</p>
            </section>
          ) : null}

          {document.notes ? (
            <section className={`rounded-lg p-4 text-sm ${styles.note}`}>
              <p className="mb-1 font-semibold text-slate-900">Catatan</p>
              <p>{document.notes}</p>
            </section>
          ) : null}

          <section
            className={`pt-8 ${
              document.type === 'quote'
                ? `grid gap-10 ${isPrintLayout ? 'grid-cols-2' : 'sm:grid-cols-2'}`
                : 'flex justify-end'
            }`}
          >
            {document.type === 'quote' ? (
              <SignatureBox
                label="Disetujui oleh,"
                lineClass={styles.signatureLine}
                name={customerSignatureName}
                role={customerSignatureRole}
                supportingText={quoteApproval?.approvedAt ? `Tanggal: ${formatDate(quoteApproval.approvedAt)}` : undefined}
              />
            ) : null}
            <div className={document.type === 'quote' ? '' : 'w-48'}>
              <SignatureBox
                label="Hormat kami,"
                lineClass={styles.signatureLine}
                name={signatureName}
                role="Pemilik / Penanggung Jawab"
              />
            </div>
          </section>

          <footer className="border-t border-slate-200 pt-4 text-center text-xs text-slate-400">
            Dibuat dengan AMAN Invoice
          </footer>
        </div>
      </div>
    )
  },
)

DocumentPreview.displayName = 'DocumentPreview'
