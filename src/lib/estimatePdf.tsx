import React from 'react'
import { renderToBuffer, Document, Page, Text, View, Link, StyleSheet } from '@react-pdf/renderer'
import { clientLink, linkButtonText, linkTextLabel } from '@/lib/itemLinks'
import { SITE_CONFIG, labelForAddOn, labelForEventType } from '@/lib/config'
import { computeBalance, lineItemSavings, groupBySection, hasSourcedItems, isSingleLineSection, SECTION_STYLE, type EstimateForBalance, type EstimatePayment, type CustomItem } from '@/lib/estimateBalance'
import { getDocumentLabel, isAccepted } from '@/lib/documentLabel'
import { formatEventDate, formatPhone } from '@/lib/displayFormat'

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: 'Helvetica', fontSize: 10, color: '#0D0F0F' },
  brand: { fontSize: 9, fontWeight: 700, letterSpacing: 2, color: '#5BBFBF', marginBottom: 2, textTransform: 'uppercase' },
  title: { fontSize: 20, fontWeight: 700, marginBottom: 4 },
  subtitle: { fontSize: 10, color: '#6B7280', marginBottom: 20 },
  sectionLabel: { fontSize: 8, fontWeight: 700, letterSpacing: 1, color: '#9CA3AF', textTransform: 'uppercase', marginBottom: 8, marginTop: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
  rowLabel: { fontSize: 10, color: '#374151' },
  rowSub: { fontSize: 8, color: '#9CA3AF', marginTop: 2 },
  rowLink: { fontSize: 8, color: '#2E7F7F', marginTop: 3, textDecoration: 'underline' },
  rowSave: { fontSize: 8, color: '#3A8F8F', marginTop: 2 },
  rowValue: { fontSize: 10, color: '#0D0F0F', fontWeight: 500 },
  rowWas: { fontSize: 8, color: '#9CA3AF', textDecoration: 'line-through' },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: '#0D0F0F', marginTop: 4 },
  totalLabel: { fontSize: 12, fontWeight: 700 },
  totalValue: { fontSize: 12, fontWeight: 700 },
  owedRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, marginTop: 8, backgroundColor: '#F9FAFB', paddingHorizontal: 12, borderRadius: 4 },
  owedLabel: { fontSize: 13, fontWeight: 700, color: '#0D0F0F' },
  owedValue: { fontSize: 13, fontWeight: 700 },
  groupRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 2, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' },
  groupLabel: { fontSize: 10, fontWeight: 700, color: '#0D0F0F' },
  terms: { fontSize: 8, color: '#6B7280', marginTop: 2, lineHeight: 1.4 },
  footer: { position: 'absolute', bottom: 40, left: 40, right: 40, fontSize: 8, color: '#9CA3AF', textAlign: 'center', borderTopWidth: 1, borderTopColor: '#F3F4F6', paddingTop: 12 },
})

export type EstimateRow = EstimateForBalance & {
  id: string
  client_name: string
  client_email: string
  client_phone?: string | null
  event_type?: string | null
  event_date?: string | null
  venue?: string | null
  package_name?: string | null
  add_ons?: string | null
  custom_items?: CustomItem[] | null
  discount_note?: string | null
  accepted_at?: string | null
  created_at: string
  valid_until?: string | null
  version?: number | null
}

function fmt(n: number) {
  // Whole dollars stay "$1,445"; cents always show two digits ("$391.50").
  const cents = Math.round(n * 100) % 100 !== 0
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: 2 })}`
}

function parseAddOns(raw?: string | null): string[] {
  if (!raw) return []
  try { return JSON.parse(raw) } catch { return [] }
}

function buildDoc(est: EstimateRow, payments: EstimatePayment[]) {
  const addOns = parseAddOns(est.add_ons)
  const customItems = est.custom_items ?? []
  const balance = computeBalance(est, payments)
  const docLabel = getDocumentLabel(isAccepted(est, balance.totalPaid), balance)
  const detailRows: [string, string][] = [
    ['Client', est.client_name],
    ['Email', est.client_email],
    ...(est.client_phone ? [['Phone', formatPhone(est.client_phone)] as [string, string]] : []),
    ...(est.event_type ? [['Event', labelForEventType(est.event_type)] as [string, string]] : []),
    ...(est.event_date ? [['Date', formatEventDate(est.event_date)] as [string, string]] : []),
    ...(est.venue ? [['Venue', est.venue] as [string, string]] : []),
    ...(est.valid_until ? [['Prices held until', formatEventDate(est.valid_until)] as [string, string]] : []),
  ]
  const groups = groupBySection(customItems)

  // A tappable link in the PDF, only when Monica chose to show it.
  function linkEl(it: CustomItem) {
    const shown = clientLink(it)
    if (!shown) return []
    const words = shown.show === 'button' ? linkButtonText(shown.url) : linkTextLabel(shown.url)
    return [React.createElement(Link, { key: 'ln', src: shown.url, style: styles.rowLink }, words)]
  }

  function lineRow(it: CustomItem, key: string) {
    const saved = lineItemSavings(it)
    const detail = it.kind === 'hourly'
      ? `${Number(it.hours)} hours × $${Number(it.rate)}/hr`
      : it.kind === 'sourcing_fee' && it.feeType !== 'flat' ? `${Number(it.feeValue)}% of sourced items` : null
    return React.createElement(View, { key, style: styles.row },
      React.createElement(View, { style: { flex: 1, paddingRight: 14 } },
        React.createElement(Text, { style: styles.rowLabel }, it.label),
        ...(detail ? [React.createElement(Text, { key: 'dt', style: styles.rowSub }, detail)] : []),
        ...(it.description ? [React.createElement(Text, { key: 'sub', style: styles.rowSub }, it.description)] : []),
        ...linkEl(it),
        ...(saved > 0 ? [React.createElement(Text, { key: 'sv', style: styles.rowSave }, `You save ${fmt(saved)}${it.discountNote ? ` — ${it.discountNote}` : ''}`)] : [])
      ),
      React.createElement(View, { style: { alignItems: 'flex-end', flexShrink: 0 } },
        ...(saved > 0 ? [React.createElement(Text, { key: 'was', style: styles.rowWas }, fmt(Number(it.listPrice ?? it.price)))] : []),
        React.createElement(Text, { style: styles.rowValue }, fmt(it.price))
      )
    )
  }

  // The one-line version: no repeated title or price, just what it covers.
  function singleDetail(it: CustomItem, key: string) {
    const saved = lineItemSavings(it)
    const detail = it.kind === 'hourly' ? `${Number(it.hours)} hours × $${Number(it.rate)}/hr` : null
    return React.createElement(View, { key, style: { paddingVertical: 5 } },
      ...(detail ? [React.createElement(Text, { key: 'dt', style: styles.rowLabel }, detail)] : []),
      ...(it.description ? [React.createElement(Text, { key: 'sub', style: styles.rowSub }, it.description)] : []),
      ...linkEl(it),
      ...(saved > 0 ? [React.createElement(Text, { key: 'sv', style: styles.rowSave }, `Was ${fmt(Number(it.listPrice ?? it.price))} · you save ${fmt(saved)}${it.discountNote ? ` — ${it.discountNote}` : ''}`)] : [])
    )
  }

  return React.createElement(Document, {},
    React.createElement(Page, { size: 'A4', style: styles.page },
      React.createElement(Text, { style: styles.brand }, 'Blue Luna Events'),
      React.createElement(Text, { style: styles.title }, `Event ${docLabel}`),
      React.createElement(Text, { style: styles.subtitle }, `Issued ${new Date(est.created_at).toLocaleDateString()}${(est.version ?? 1) > 1 ? ` · Version ${est.version}` : ''}`),

      React.createElement(Text, { style: styles.sectionLabel }, 'Event Details'),
      ...detailRows.map(([label, value], i) =>
        React.createElement(View, { key: `d${i}`, style: styles.row },
          React.createElement(Text, { style: styles.rowLabel }, label),
          React.createElement(Text, { style: styles.rowValue }, value)
        )
      ),

      React.createElement(Text, { style: styles.sectionLabel }, 'Selection'),
      ...(est.package_name ? [
        React.createElement(View, { key: 'pkg', style: styles.row },
          React.createElement(Text, { style: styles.rowLabel }, `${est.package_name} Package`),
          React.createElement(Text, { style: styles.rowValue }, 'Base')
        )
      ] : []),
      ...addOns.map((a, i) =>
        React.createElement(View, { key: `a${i}`, style: styles.row },
          React.createElement(Text, { style: styles.rowLabel }, labelForAddOn(a)),
          React.createElement(Text, { style: styles.rowValue }, 'Add-on')
        )
      ),
      // Each part of the estimate is a block with its own color bar. A section
      // with one line named like it shows once (details under the header).
      ...groups.map((g, gi) => {
        const one = isSingleLineSection(g)
        const color = SECTION_STYLE[g.id].color
        return React.createElement(View, { key: `g${gi}`, wrap: false, style: { borderLeftWidth: 3, borderLeftColor: color, paddingLeft: 10, marginTop: gi === 0 ? 0 : 12 } },
          React.createElement(View, { style: styles.groupRow },
            React.createElement(Text, { style: styles.groupLabel }, g.label),
            React.createElement(Text, { style: styles.groupLabel }, fmt(g.subtotal))
          ),
          ...(one ? [singleDetail(g.lines[0], `s${gi}`)] : g.lines.map((it, i) => lineRow(it, `c${gi}-${i}`)))
        )
      }),

      React.createElement(Text, { style: styles.sectionLabel }, 'Pricing'),
      React.createElement(View, { style: styles.row },
        React.createElement(Text, { style: styles.rowLabel }, 'Subtotal'),
        React.createElement(Text, { style: styles.rowValue }, fmt(balance.grossSubtotal))
      ),
      ...(balance.lineDiscountAmount > 0 ? [
        React.createElement(View, { key: 'lsave', style: styles.row },
          React.createElement(Text, { style: styles.rowLabel }, 'Your savings'),
          React.createElement(Text, { style: { ...styles.rowValue, color: '#3A8F8F' } }, `-${fmt(balance.lineDiscountAmount)}`)
        )
      ] : []),
      ...(balance.discountAmount > 0 ? [
        React.createElement(View, { key: 'disc', style: styles.row },
          React.createElement(Text, { style: styles.rowLabel }, `Discount${est.discount_note ? ` (${est.discount_note})` : ''}`),
          React.createElement(Text, { style: { ...styles.rowValue, color: '#3A8F8F' } }, `-${fmt(balance.discountAmount)}`)
        )
      ] : []),
      React.createElement(View, { style: styles.totalRow },
        React.createElement(Text, { style: styles.totalLabel }, 'Total'),
        React.createElement(Text, { style: styles.totalValue }, fmt(balance.finalTotal))
      ),

      ...(payments.length > 0 ? [
        React.createElement(Text, { key: 'plabel', style: styles.sectionLabel }, 'Payments Received'),
        ...payments.map((p, i) =>
          React.createElement(View, { key: `p${i}`, style: styles.row },
            React.createElement(Text, { style: styles.rowLabel },
              // Never print `note` here — it's Monica's own internal record-keeping
              // (e.g. "webhook failed, confirmed via screenshot"), not something
              // meant for the client's own copy of this document.
              `${new Date(p.created_at).toLocaleDateString()} · ${p.method}`),
            React.createElement(Text, { style: styles.rowValue }, fmt(Number(p.amount)))
          )
        )
      ] : []),

      React.createElement(View, { style: styles.owedRow },
        React.createElement(Text, { style: styles.owedLabel }, balance.isPaidInFull ? 'Paid in Full' : 'Amount Owed'),
        React.createElement(Text, { style: { ...styles.owedValue, color: balance.isPaidInFull ? '#22c55e' : '#0D0F0F' } },
          balance.isPaidInFull ? '✓' : fmt(balance.amountOwed))
      ),

      ...(hasSourcedItems(customItems) ? [
        React.createElement(Text, { key: 'tlabel', style: styles.sectionLabel }, 'Sourced Items'),
        React.createElement(Text, { key: 't1', style: styles.terms }, '• Sourced items are paid in full when Monica orders them.'),
        React.createElement(Text, { key: 't2', style: styles.terms }, '• Once ordered, they can’t be refunded or returned.'),
        React.createElement(Text, { key: 't3', style: styles.terms }, '• Blue Luna isn’t responsible for delays or problems caused by outside stores or shipping, but Monica will always do her best to find a replacement.'),
      ] : []),

      React.createElement(Text, { style: styles.footer },
        `${SITE_CONFIG.name} · ${SITE_CONFIG.phone} · ${SITE_CONFIG.email} · ${SITE_CONFIG.website}`
      )
    )
  )
}

export async function renderEstimatePdf(est: EstimateRow, payments: EstimatePayment[]): Promise<Buffer> {
  return renderToBuffer(buildDoc(est, payments)) as unknown as Promise<Buffer>
}
