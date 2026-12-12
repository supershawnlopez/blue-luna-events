'use client'

import { useEffect, useState, useCallback, Suspense, type CSSProperties } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, ChevronDown, Copy, Files, Check, ExternalLink, Download, Mail, Plus, Trash2, Tag, Pencil, X } from 'lucide-react'
import StudioNav from '@/components/studio/StudioNav'
import { computeBalance, computeLinePrice, lineItemSavings, customItemsNetTotal, recalcItems, groupBySection, sectionOf, ESTIMATE_SECTIONS, DEFAULT_SOURCING_FEE_PERCENT, DEFAULT_COORDINATION_RATE, DEFAULT_COORDINATION_HOURS, FREE_CHANGE_ROUNDS, type EstimatePayment, type CustomItem, type EstimateSection } from '@/lib/estimateBalance'
import type { VersionEntry } from '@/lib/estimateVersions'
import { labelForAddOn, labelForEventType, CONFIGURATOR_EVENT_TYPES } from '@/lib/config'
import { getDocumentLabel, isAccepted } from '@/lib/documentLabel'

type Estimate = {
  id: string
  client_name: string
  client_email: string
  client_phone?: string | null
  event_type?: string | null
  event_date?: string | null
  venue?: string | null
  package_id?: string | null
  package_name?: string | null
  add_ons?: string | null
  custom_items?: CustomItem[] | null
  quoted_total: number
  notes?: string | null
  status: string
  share_token: string
  discount_type?: string | null
  discount_value?: number | null
  discount_note?: string | null
  deposit_type?: string | null
  deposit_value?: number | null
  accepted_at?: string | null
  valid_until?: string | null
  version?: number | null
  version_history?: VersionEntry[] | null
}

type CatalogItem = {
  id: string
  label: string
  description: string | null
  pricing_type: 'flat' | 'per_unit'
  price: number
  unit: string | null
}

type ActivityEntry = {
  id: string
  type: 'estimate_sent' | 'receipt_sent' | string
  recipient: string | null
  actor_type?: string | null
  metadata?: Record<string, unknown> | null
  created_at: string
}

function activityLabel(type: string): string {
  if (type === 'estimate_sent') return 'Estimate emailed'
  if (type === 'receipt_sent') return 'Receipt emailed'
  if (type === 'invoice_viewed') return 'Invoice opened'
  if (type === 'payment_button_clicked') return 'Payment button clicked'
  if (type === 'checkout_started') return 'Checkout started'
  if (type === 'payment_received') return 'Payment received'
  return type
}

function activityDetail(entry: ActivityEntry): string | null {
  const details: string[] = []
  const amount = entry.metadata?.amount ?? entry.metadata?.amount_paid
  if (typeof amount === 'number' && amount > 0) details.push(fmt(amount))
  if (entry.recipient) details.push(`to ${entry.recipient}`)
  if (entry.actor_type && entry.actor_type !== 'system') details.push(entry.actor_type)
  return details.length ? details.join(' · ') : null
}

const METHODS = [
  { id: 'zelle', label: 'Zelle' },
  { id: 'cash', label: 'Cash' },
  { id: 'check', label: 'Check' },
  { id: 'other', label: 'Other' },
]

const DEPOSIT_PRESETS = [25, 50, 75, 100]

// Extra line under Studio-priced lines: "3 hrs × $65/hr", "15% of sourced items".
function lineDetail(it: CustomItem): string | null {
  if (it.kind === 'hourly') return `${Number(it.hours)} hrs × $${Number(it.rate)}/hr`
  if (it.kind === 'sourcing_fee') return it.feeType === 'flat' ? 'Flat fee' : `${Number(it.feeValue)}% of sourced items`
  return null
}

const stepBtn: CSSProperties = {
  width: '36px', height: '36px', borderRadius: '10px', border: '1px solid rgba(var(--s-fg), 0.14)',
  background: 'rgba(var(--s-fg), 0.06)', color: 'var(--s-ink)', fontSize: '1rem', fontWeight: 700, cursor: 'pointer',
  display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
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

export default function EstimateDetail() {
  return (
    <Suspense fallback={null}>
      <EstimateDetailInner />
    </Suspense>
  )
}

function EstimateDetailInner() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const id = params.id as string
  const [showDuplicatedBanner, setShowDuplicatedBanner] = useState(() => searchParams.get('duplicated') === '1')
  const [est, setEst] = useState<Estimate | null>(null)
  const [payments, setPayments] = useState<EstimatePayment[]>([])
  const [activity, setActivity] = useState<ActivityEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [saving, setSaving] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [deleteConfirming, setDeleteConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // Discount editor
  const [discountOpen, setDiscountOpen] = useState(false)
  const [discountType, setDiscountType] = useState<'percent' | 'flat'>('percent')
  const [discountValue, setDiscountValue] = useState('')
  const [discountNote, setDiscountNote] = useState('')

  // Deposit editor
  const [depositOpen, setDepositOpen] = useState(false)
  const [depositType, setDepositType] = useState<'percent' | 'flat'>('percent')
  const [depositValue, setDepositValue] = useState('50')

  // Add payment
  const [paymentOpen, setPaymentOpen] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('zelle')
  const [paymentNote, setPaymentNote] = useState('')
  const [receiptSendingId, setReceiptSendingId] = useState<string | null>(null)
  const [receiptSentId, setReceiptSentId] = useState<string | null>(null)
  const [receiptErrorId, setReceiptErrorId] = useState<string | null>(null)

  // Email
  const [emailSending, setEmailSending] = useState(false)
  const [emailSent, setEmailSent] = useState<string | null>(null)

  // Edit details (client info + event info)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [dName, setDName] = useState('')
  const [dEmail, setDEmail] = useState('')
  const [dPhone, setDPhone] = useState('')
  const [dEventType, setDEventType] = useState('')
  const [dEventDate, setDEventDate] = useState('')
  const [dVenue, setDVenue] = useState('')
  const [dNotes, setDNotes] = useState('')

  // Edit selection (package + add-ons + custom items)
  const [selectionOpen, setSelectionOpen] = useState(() => searchParams.get('build') === '1')
  const [selCustomItems, setSelCustomItems] = useState<CustomItem[]>([])
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([])
  const [newItemCatalogId, setNewItemCatalogId] = useState<string>('')
  const [newItemLabel, setNewItemLabel] = useState('')
  const [newItemDescription, setNewItemDescription] = useState('')
  const [newItemPrice, setNewItemPrice] = useState('')
  const [newItemQty, setNewItemQty] = useState('')
  const [newItemDiscType, setNewItemDiscType] = useState<'percent' | 'flat'>('percent')
  const [newItemDiscValue, setNewItemDiscValue] = useState('')
  const [newItemDiscNote, setNewItemDiscNote] = useState('')
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null)
  const [itemSheetOpen, setItemSheetOpen] = useState(false)
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false)
  const [newItemSection, setNewItemSection] = useState<EstimateSection>('decor')
  const [saveToPriceList, setSaveToPriceList] = useState(false)
  const [priceListNotice, setPriceListNotice] = useState<string | null>(null)
  const [dValidUntil, setDValidUntil] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)

  const load = useCallback(async () => {
    const [estRes, paymentsRes, activityRes, catalogRes] = await Promise.all([
      fetch(`/api/studio/estimates/${id}`),
      fetch(`/api/studio/estimates/${id}/payments`),
      fetch(`/api/studio/estimates/${id}/activity`),
      fetch(`/api/studio/catalog`),
    ])
    if (estRes.ok) {
      const data = await estRes.json()
      setEst(data)
      setDiscountType(data.discount_type === 'flat' ? 'flat' : 'percent')
      setDiscountValue(data.discount_value ? String(data.discount_value) : '')
      setDiscountNote(data.discount_note ?? '')
      setDepositType(data.deposit_type === 'flat' ? 'flat' : 'percent')
      setDepositValue(data.deposit_value != null ? String(data.deposit_value) : '50')
      setDName(data.client_name ?? '')
      setDEmail(data.client_email ?? '')
      setDPhone(data.client_phone ?? '')
      setDEventType(data.event_type ?? '')
      setDEventDate(data.event_date ?? '')
      setDVenue(data.venue ?? '')
      setDNotes(data.notes ?? '')
      setDValidUntil(data.valid_until ?? '')
      setSelCustomItems(Array.isArray(data.custom_items) ? data.custom_items : [])
    }
    if (paymentsRes.ok) setPayments(await paymentsRes.json())
    if (activityRes.ok) setActivity(await activityRes.json())
    if (catalogRes.ok) setCatalogItems(await catalogRes.json())
    setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  async function saveDiscount() {
    const value = parseFloat(discountValue)
    if (!Number.isFinite(value) || value <= 0) return
    const normalizedValue = discountType === 'percent' ? Math.min(value, 99.99) : Math.min(value, Math.max(0, balance.subtotal - 0.01))
    if (normalizedValue <= 0) return
    setSaving(true)
    const res = await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        discount_type: discountType,
        discount_value: normalizedValue,
        discount_note: discountNote,
      }),
    })
    if (res.ok) await load()
    setSaving(false)
    if (res.ok) setDiscountOpen(false)
  }

  async function clearDiscount() {
    setSaving(true)
    await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ discount_type: null, discount_value: null, discount_note: null }),
    })
    setDiscountType('percent'); setDiscountValue(''); setDiscountNote('')
    await load()
    setSaving(false)
  }

  async function saveDeposit() {
    const value = parseFloat(depositValue)
    if (!Number.isFinite(value) || value <= 0) return
    const normalizedValue = depositType === 'percent' ? Math.min(value, 100) : Math.min(value, balance.finalTotal)
    setSaving(true)
    const res = await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deposit_type: depositType,
        deposit_value: normalizedValue,
      }),
    })
    if (res.ok) await load()
    setSaving(false)
    if (res.ok) setDepositOpen(false)
  }

  async function resetDepositToDefault() {
    setSaving(true)
    await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deposit_type: null, deposit_value: null }),
    })
    setDepositType('percent'); setDepositValue('50')
    await load()
    setSaving(false)
    setDepositOpen(false)
  }

  async function saveDetails() {
    setSaving(true)
    await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_name: dName,
        client_email: dEmail,
        client_phone: dPhone || null,
        event_type: dEventType || null,
        event_date: dEventDate || null,
        venue: dVenue || null,
        notes: dNotes || null,
        valid_until: dValidUntil || null,
      }),
    })
    await load()
    setSaving(false)
    setDetailsOpen(false)
  }

  function calcSelectionTotal(): number {
    return customItemsNetTotal(selCustomItems)
  }

  // Turn the current item-sheet fields into a stored CustomItem. When there's
  // no per-line discount we store the plain {label, description, price} shape
  // so undiscounted lines stay identical to how they've always been saved.
  function buildItemFromForm(): CustomItem | null {
    const listPrice = parseFloat(newItemPrice)
    if (!newItemLabel.trim() || !listPrice || listPrice <= 0) return null
    const label = newItemLabel.trim()
    const description = newItemDescription.trim() || undefined
    const discValue = parseFloat(newItemDiscValue)
    const hasDiscount = discValue > 0
    // 'decor' is the default, so décor lines keep the original plain shape.
    const section = newItemSection === 'decor' ? {} : { section: newItemSection }
    if (!hasDiscount) {
      return { label, description, ...section, price: Math.round(listPrice * 100) / 100 }
    }
    const price = computeLinePrice({ price: listPrice, listPrice, discountType: newItemDiscType, discountValue: discValue })
    return {
      label,
      description,
      ...section,
      listPrice: Math.round(listPrice * 100) / 100,
      discountType: newItemDiscType,
      discountValue: discValue,
      discountNote: newItemDiscNote.trim() || null,
      price,
    }
  }

  // Package/add-ons are eliminated from this editor going forward (team call,
  // 2026-08-04) — deliberately NOT included in this PATCH body, so package_id/
  // package_name/add_ons stay whatever they already are on older estimates
  // rather than getting silently wiped by an editor that no longer offers them.
  //
  // Every add/edit/remove persists to the server immediately (2026-08-16,
  // Shawn's real feedback: a separate "Save" step made it look like items
  // weren't actually being added) — this just pushes whatever item list is
  // passed in, right when it changes. No more discard-on-Cancel; there's
  // nothing local left to discard once every change is already saved.
  // Studio-priced lines (sourcing fee, hourly) are re-priced here for an
  // instant preview, and again on the server, which is the source of truth.
  async function persistItems(raw: CustomItem[]) {
    const items = recalcItems(raw)
    setSelCustomItems(items)
    setSaving(true)
    const total = customItemsNetTotal(items)
    const res = await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ custom_items: items, quoted_total: total }),
    })
    if (res.ok) {
      const data = await res.json()
      setEst(data)
    }
    setSaving(false)
  }

  // One tap: adds Planning & Coordination (3 hrs × $65) and a 15% sourcing
  // fee. Both are ordinary lines Monica can change or remove.
  function addPlanningAndSourcing() {
    const next = [...selCustomItems]
    if (!next.some(it => it.kind === 'hourly')) {
      next.push({ label: 'Planning & Coordination', description: 'Shopping, vendor calls, delivery coordination and day-of logistics.', section: 'planning', kind: 'hourly', hours: DEFAULT_COORDINATION_HOURS, rate: DEFAULT_COORDINATION_RATE, price: 0 })
    }
    if (!next.some(it => it.kind === 'sourcing_fee')) {
      next.push({ label: 'Sourcing & Handling', description: 'Ordering, receiving, checking and bringing your sourced items.', section: 'sourced', kind: 'sourcing_fee', feeType: 'percent', feeValue: DEFAULT_SOURCING_FEE_PERCENT, price: 0 })
    }
    persistItems(next)
  }

  function changeHours(index: number, delta: number) {
    const next = selCustomItems.map((it, i) => i === index ? { ...it, hours: Math.max(0.5, (Number(it.hours) || 0) + delta) } : it)
    persistItems(next)
  }

  function changeRate(index: number, rate: number) {
    if (!Number.isFinite(rate) || rate <= 0) return
    persistItems(selCustomItems.map((it, i) => i === index ? { ...it, rate } : it))
  }

  function changeFee(index: number, feeType: 'percent' | 'flat', feeValue: number) {
    if (!Number.isFinite(feeValue) || feeValue < 0) return
    persistItems(selCustomItems.map((it, i) => i === index ? { ...it, feeType, feeValue } : it))
  }

  function resetItemForm() {
    setNewItemCatalogId('')
    setNewItemLabel('')
    setNewItemDescription('')
    setNewItemPrice('')
    setNewItemQty('')
    setNewItemDiscType('percent')
    setNewItemDiscValue('')
    setNewItemDiscNote('')
    setNewItemSection('decor')
    setSaveToPriceList(false)
    setEditingItemIndex(null)
    setItemSheetOpen(false)
  }

  function openAddItemSheet() {
    resetItemForm()
    setItemSheetOpen(true)
  }

  function selectCatalogItem(catalogId: string) {
    setNewItemCatalogId(catalogId)
    const item = catalogItems.find(c => c.id === catalogId)
    if (!item) { setNewItemLabel(''); setNewItemDescription(''); setNewItemPrice(''); setNewItemQty(''); return }
    setNewItemDiscValue(''); setNewItemDiscNote('')
    setNewItemLabel(item.label)
    setNewItemDescription(item.description ?? '')
    if (item.pricing_type === 'per_unit') {
      setNewItemQty('')
      setNewItemPrice('')
    } else {
      setNewItemPrice(String(item.price))
    }
  }

  function updateQty(qty: string) {
    setNewItemQty(qty)
    const item = catalogItems.find(c => c.id === newItemCatalogId)
    if (item && item.pricing_type === 'per_unit') {
      const n = parseFloat(qty)
      setNewItemPrice(n > 0 ? String(Math.round(item.price * n * 100) / 100) : '')
    }
  }

  function saveItem() {
    const item = buildItemFromForm()
    if (!item) return
    const next = editingItemIndex !== null
      ? selCustomItems.map((it, i) => i === editingItemIndex ? item : it)
      : [...selCustomItems, item]
    if (saveToPriceList) {
      const listPrice = Number(item.listPrice ?? item.price)
      fetch('/api/studio/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: item.label, description: item.description ?? null, pricing_type: 'flat', price: listPrice }),
      }).then(async r => {
        if (r.ok) {
          const saved = await r.json()
          setCatalogItems(c => [...c, saved].sort((a, b) => a.label.localeCompare(b.label)))
          setPriceListNotice(`Saved "${item.label}" to your Price List`)
          setTimeout(() => setPriceListNotice(null), 3000)
        }
      })
    }
    resetItemForm()
    persistItems(next)
  }

  function editCustomItem(index: number) {
    const it = selCustomItems[index]
    setNewItemCatalogId('')
    setNewItemLabel(it.label)
    setNewItemDescription(it.description ?? '')
    setNewItemPrice(String(it.listPrice ?? it.price))
    setNewItemQty('')
    setNewItemDiscType(it.discountType === 'flat' ? 'flat' : 'percent')
    setNewItemDiscValue(it.discountValue ? String(it.discountValue) : '')
    setNewItemDiscNote(it.discountNote ?? '')
    setNewItemSection(sectionOf(it))
    setEditingItemIndex(index)
    setItemSheetOpen(true)
  }

  function removeCustomItem(index: number) {
    const next = selCustomItems.filter((_, i) => i !== index)
    if (editingItemIndex === index) resetItemForm()
    persistItems(next)
  }

  const selectedCatalogItem = catalogItems.find(c => c.id === newItemCatalogId)

  // Live preview of the per-line discount inside the item sheet.
  const itemFormList = parseFloat(newItemPrice) || 0
  const itemFormDiscValue = parseFloat(newItemDiscValue) || 0
  const itemFormNet = itemFormDiscValue > 0
    ? computeLinePrice({ price: itemFormList, listPrice: itemFormList, discountType: newItemDiscType, discountValue: itemFormDiscValue })
    : itemFormList

  async function addPayment() {
    const amount = parseFloat(paymentAmount)
    if (!amount || amount <= 0) return
    setSaving(true)
    await fetch(`/api/studio/estimates/${id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount, method: paymentMethod, note: paymentNote || null }),
    })
    setPaymentAmount(''); setPaymentNote(''); setPaymentOpen(false)
    await load()
    setSaving(false)
  }

  async function deletePayment(paymentId: string) {
    setSaving(true)
    await fetch(`/api/studio/estimates/${id}/payments?paymentId=${paymentId}`, { method: 'DELETE' })
    await load()
    setSaving(false)
  }

  async function resendReceipt(paymentId: string) {
    setReceiptSendingId(paymentId)
    setReceiptSentId(null)
    setReceiptErrorId(null)
    const res = await fetch(`/api/studio/estimates/${id}/payments/${paymentId}/receipt`, { method: 'POST' })
    setReceiptSendingId(null)
    if (res.ok) {
      setReceiptSentId(paymentId)
      setTimeout(() => setReceiptSentId(null), 3000)
      fetch(`/api/studio/estimates/${id}/activity`).then(r => r.ok && r.json()).then(a => a && setActivity(a))
    } else {
      setReceiptErrorId(paymentId)
    }
  }

  // Once Monica has actually handed the client a way in — emailed it, or
  // copied the share link to send herself — it's no longer a "Draft".
  async function markSentIfDraft() {
    if (!est || est.status !== 'draft') return
    const res = await fetch(`/api/studio/estimates/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'sent' }),
    })
    if (res.ok) setEst(await res.json())
  }

  async function sendEmail() {
    setEmailSending(true)
    setEmailSent(null)
    const res = await fetch(`/api/studio/estimates/${id}/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    const data = await res.json()
    if (res.ok) {
      setEmailSent(data.sentTo)
      markSentIfDraft()
      fetch(`/api/studio/estimates/${id}`).then(r => r.ok && r.json()).then(e => e && setEst(e))
      fetch(`/api/studio/estimates/${id}/activity`).then(r => r.ok && r.json()).then(a => a && setActivity(a))
    }
    setEmailSending(false)
  }

  function copyLink() {
    if (!est) return
    navigator.clipboard.writeText(`${window.location.origin}/q/${est.share_token}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
    markSentIfDraft()
    // Same link, new version: if lines changed since the client last got it,
    // this records "Version N" + what changed (shown on their page).
    fetch(`/api/studio/estimates/${id}/publish`, { method: 'POST' })
      .then(r => r.ok ? fetch(`/api/studio/estimates/${id}`) : null)
      .then(r => r && r.ok ? r.json() : null)
      .then(data => { if (data) setEst(data) })
  }

  // Lets Monica offer the same client a different mix of items (more/less)
  // without touching the original estimate she may have already sent.
  async function duplicateEstimate() {
    setDuplicating(true)
    const res = await fetch(`/api/studio/estimates/${id}/duplicate`, { method: 'POST' })
    if (res.ok) {
      const data = await res.json()
      router.push(`/studio/estimates/${data.id}?duplicated=1`)
    } else {
      setDuplicating(false)
    }
  }

  async function deleteEstimate() {
    setDeleting(true)
    setDeleteError(null)
    const res = await fetch(`/api/studio/estimates/${id}`, { method: 'DELETE' })
    if (res.ok) {
      router.push('/studio/estimates')
      return
    }
    const data = await res.json().catch(() => null)
    setDeleteError(data?.error || "Couldn't delete this estimate.")
    setDeleting(false)
    setDeleteConfirming(false)
  }

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--s-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'rgba(var(--s-fg), 0.3)', fontSize: '0.85rem' }}>Loading…</p>
      </div>
    )
  }

  if (!est) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--s-bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
        <p style={{ color: 'rgba(var(--s-fg), 0.4)', fontSize: '0.9rem' }}>Estimate not found</p>
        <Link href="/studio/estimates" style={{ color: 'var(--s-accent)', fontSize: '0.85rem' }}>Back to Estimates</Link>
      </div>
    )
  }

  const addOns = parseAddOns(est.add_ons)
  const balance = computeBalance(est, payments)
  const discountInput = parseFloat(discountValue)
  const discountPreview = Number.isFinite(discountInput) && discountInput > 0
    ? discountType === 'percent'
      ? Math.round(balance.subtotal * (discountInput / 100) * 100) / 100
      : Math.min(discountInput, balance.subtotal)
    : 0
  const discountWouldZeroInvoice = discountPreview >= balance.subtotal && balance.subtotal > 0
  const canSaveDiscount = !saving && Number.isFinite(discountInput) && discountInput > 0 && !discountWouldZeroInvoice
  const hasFullInvoiceDiscount = balance.discountAmount >= balance.subtotal && balance.subtotal > 0
  const accepted = isAccepted(est, balance.totalPaid)
  const docLabel = getDocumentLabel(accepted, balance)
  const fromTab = searchParams.get('fromTab')
  const backHref = fromTab === 'invoices' || fromTab === 'trash' ? `/studio/estimates?tab=${fromTab}` : '/studio/estimates'
  const shareUrl = `${typeof window !== 'undefined' ? window.location.origin : ''}/q/${est.share_token}`
  const studioPreviewUrl = `${shareUrl}?preview=studio`

  return (
    <div style={{ minHeight: '100vh', background: 'var(--s-bg)', paddingBottom: '120px' }}>
      <div style={{ padding: 'calc(env(safe-area-inset-top, 44px) + 20px) 24px 20px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
        <div className="est-head" style={{ maxWidth: '560px', margin: '0 auto', display: 'flex', alignItems: 'center', gap: '12px' }}>
          <Link href={backHref} style={{ background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.1)', borderRadius: '10px', padding: '8px', display: 'flex', color: 'rgba(var(--s-fg), 0.6)', textDecoration: 'none' }}>
            <ChevronLeft size={18} />
          </Link>
          <div>
            <p style={{ fontSize: '10px', fontWeight: 800, letterSpacing: '0.15em', color: 'var(--s-accent)', textTransform: 'uppercase', margin: '0 0 2px' }}>{docLabel}</p>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>{est.client_name}</h1>
          </div>
        </div>
      </div>

      {/* One flat list on phones (est-oN sets the phone order). On iPad landscape
          and desktop: line items + totals on the left, everything else on the right. */}
      <style>{`
        .est-cols { display: flex; flex-direction: column; }
        .est-main, .est-side { display: contents; }
        ${[1,2,3,4,5,6,7,8,9].map(n => `.est-o${n} { order: ${n}; }`).join(' ')}
        @media (min-width: 1024px) {
          .est-head, .est-detail { max-width: 1160px !important; }
          .est-cols { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr); gap: 24px; align-items: start; }
          .est-main, .est-side { display: block; min-width: 0; }
        }
      `}</style>
      <div className="est-detail" style={{ maxWidth: '560px', margin: '0 auto', padding: '24px' }}>

        {showDuplicatedBanner && (
          <div style={{ background: 'rgba(91,191,191,0.1)', border: '1px solid rgba(91,191,191,0.3)', borderRadius: '12px', padding: '12px 14px', marginBottom: '16px', display: 'flex', alignItems: 'flex-start', gap: '10px', justifyContent: 'space-between' }}>
            <p style={{ fontSize: '0.8rem', color: 'var(--s-ink)', margin: 0, lineHeight: 1.4 }}>
              <strong>This is a new, separate copy.</strong> The original estimate is untouched — edit this one freely.
            </p>
            <button onClick={() => setShowDuplicatedBanner(false)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.5)', cursor: 'pointer', padding: '2px', flexShrink: 0 }}>
              <X size={14} />
            </button>
          </div>
        )}

        <div className="est-cols">
        <div className="est-main">
          <div className="est-o5">
        {/* Selection */}
        <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', padding: '16px 18px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <p style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>Line Items</p>
            {!selectionOpen && (
              <button onClick={() => setSelectionOpen(true)} style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: 700 }}>
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>

          {!selectionOpen && (
            <>
              {/* Package/add-ons are legacy fields — still shown read-only for
                  older estimates, but this editor never sets them anymore. */}
              {est.package_name && (
                <p style={{ fontSize: '0.9rem', color: 'var(--s-ink)', fontWeight: 600, marginBottom: '6px' }}>{est.package_name} Package</p>
              )}
              {addOns.map((a, i) => (
                <p key={i} style={{ fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.5)', margin: '4px 0' }}>+ {labelForAddOn(a)}</p>
              ))}
              {groupBySection(est.custom_items).map((group, gi, groups) => (
                <div key={group.id} style={{ marginTop: gi === 0 ? 0 : '14px' }}>
                  {groups.length > 1 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', paddingBottom: '4px', marginBottom: '4px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
                      <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.7)', margin: 0 }}>{group.label}</p>
                      <p style={{ fontSize: '0.72rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.5)', margin: 0 }}>{fmt(group.subtotal)}</p>
                    </div>
                  )}
                  {group.lines.map((it, i) => {
                    const saved = lineItemSavings(it)
                    return (
                      <div key={`c${i}`} style={{ margin: '4px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div style={{ minWidth: 0, marginRight: '10px' }}>
                          <p style={{ fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.5)', margin: 0 }}>+ {it.label}</p>
                          {lineDetail(it) && (
                            <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.4)', margin: '2px 0 0' }}>{lineDetail(it)}</p>
                          )}
                          {it.description && (
                            <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.3)', margin: '2px 0 0' }}>{it.description}</p>
                          )}
                          {saved > 0 && (
                            <p style={{ fontSize: '0.72rem', color: 'var(--s-accent)', margin: '2px 0 0' }}>
                              You save {fmt(saved)}{it.discountNote ? ` — ${it.discountNote}` : ''}
                            </p>
                          )}
                        </div>
                        <div style={{ flexShrink: 0, textAlign: 'right' }}>
                          {saved > 0 && (
                            <span style={{ color: 'rgba(var(--s-fg), 0.3)', fontSize: '0.72rem', textDecoration: 'line-through', display: 'block' }}>{fmt(Number(it.listPrice ?? it.price))}</span>
                          )}
                          <span style={{ color: 'var(--s-accent)', fontWeight: 600, fontSize: '0.82rem' }}>{fmt(Number(it.price))}</span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
              {!est.package_name && addOns.length === 0 && (est.custom_items ?? []).length === 0 && (
                <p style={{ fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.3)', margin: 0 }}>Nothing added yet.</p>
              )}
            </>
          )}

          {selectionOpen && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <p style={{ fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>Items</p>
                <Link href="/studio/catalog" style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.4)', textDecoration: 'none' }}>Manage Price List →</Link>
              </div>

              {groupBySection(selCustomItems.map((it, i) => ({ ...it, _i: i }))).map(group => (
                <div key={group.id} style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                    <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.75)', margin: 0 }}>{group.label}</p>
                    <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.5)', margin: 0 }}>{fmt(group.subtotal)}</p>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {group.lines.map(line => {
                      const i = (line as CustomItem & { _i: number })._i
                      const it = selCustomItems[i]
                      if (it.kind === 'hourly') return (
                        <div key={i} style={{ background: 'rgba(var(--s-fg), 0.04)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '10px', padding: '10px 14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                            <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0, minWidth: 0 }}>{it.label}</p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                              <p style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--s-accent)', margin: 0 }}>{fmt(Number(it.price))}</p>
                              <button aria-label="Remove line" onClick={() => removeCustomItem(i)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.3)', cursor: 'pointer', padding: '2px' }}><Trash2 size={13} /></button>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                            <button aria-label="One less half hour" onClick={() => changeHours(i, -0.5)} style={stepBtn}>−</button>
                            <p style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0, minWidth: '64px', textAlign: 'center' }}>{Number(it.hours)} hrs</p>
                            <button aria-label="One more half hour" onClick={() => changeHours(i, 0.5)} style={stepBtn}>+</button>
                            <span style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.45)', marginLeft: '4px' }}>at $</span>
                            <input
                              key={`rate-${i}-${it.rate}`} type="number" inputMode="decimal" defaultValue={Number(it.rate)}
                              onBlur={e => { const v = parseFloat(e.target.value); if (v !== Number(it.rate)) changeRate(i, v) }}
                              style={{ width: '64px', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '6px 8px', fontSize: '16px', color: 'var(--s-ink)' }}
                            />
                            <span style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.45)' }}>/hr</span>
                          </div>
                        </div>
                      )
                      if (it.kind === 'sourcing_fee') return (
                        <div key={i} style={{ background: 'rgba(var(--s-fg), 0.04)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '10px', padding: '10px 14px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                            <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0, minWidth: 0 }}>{it.label}</p>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                              <p style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--s-accent)', margin: 0 }}>{fmt(Number(it.price))}</p>
                              <button aria-label="Remove line" onClick={() => removeCustomItem(i)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.3)', cursor: 'pointer', padding: '2px' }}><Trash2 size={13} /></button>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', flexWrap: 'wrap' }}>
                            {(['percent', 'flat'] as const).map(t => (
                              <button key={t} onClick={() => changeFee(i, t, t === 'percent' ? DEFAULT_SOURCING_FEE_PERCENT : Number(it.price) || 0)} style={{ ...stepBtn, width: 'auto', padding: '0 12px', border: it.feeType === t ? '1.5px solid var(--s-accent)' : stepBtn.border, color: it.feeType === t ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)' }}>{t === 'percent' ? '% of sourced' : 'Flat $'}</button>
                            ))}
                            <input
                              key={`fee-${i}-${it.feeType}-${it.feeValue}`} type="number" inputMode="decimal" defaultValue={Number(it.feeValue)}
                              onBlur={e => { const v = parseFloat(e.target.value); if (v !== Number(it.feeValue)) changeFee(i, it.feeType === 'flat' ? 'flat' : 'percent', v) }}
                              style={{ width: '72px', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '6px 8px', fontSize: '16px', color: 'var(--s-ink)' }}
                            />
                            <span style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.45)' }}>{it.feeType === 'flat' ? 'dollars' : '%'}</span>
                          </div>
                        </div>
                      )
                      return (
                        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: editingItemIndex === i ? 'rgba(91,191,191,0.08)' : 'rgba(var(--s-fg), 0.04)', border: editingItemIndex === i ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '10px', padding: '10px 14px' }}>
                          <button onClick={() => editCustomItem(i)} style={{ background: 'none', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', minWidth: 0, marginRight: '10px', flex: 1 }}>
                            <p style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{it.label}</p>
                            {it.description && (
                              <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.4)', margin: '2px 0 0' }}>{it.description}</p>
                            )}
                          </button>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                            <div style={{ textAlign: 'right' }}>
                              {lineItemSavings(it) > 0 && (
                                <p style={{ fontSize: '0.68rem', color: 'rgba(var(--s-fg), 0.3)', textDecoration: 'line-through', margin: 0 }}>{fmt(Number(it.listPrice ?? it.price))}</p>
                              )}
                              <p style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--s-accent)', margin: 0 }}>{fmt(Number(it.price))}</p>
                            </div>
                            <button aria-label="Edit line" onClick={() => editCustomItem(i)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.4)', cursor: 'pointer', padding: '2px' }}>
                              <Pencil size={13} />
                            </button>
                            <button aria-label="Remove line" onClick={() => removeCustomItem(i)} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.3)', cursor: 'pointer', padding: '2px' }}>
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              ))}

              {priceListNotice && (
                <p style={{ fontSize: '0.75rem', color: 'var(--s-accent)', margin: '0 0 10px' }}>✓ {priceListNotice}</p>
              )}

              <button
                onClick={openAddItemSheet}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(91,191,191,0.1)', border: '1.5px dashed rgba(91,191,191,0.4)', borderRadius: '10px', padding: '12px', color: 'var(--s-accent)', fontWeight: 700, fontSize: '0.85rem', cursor: 'pointer', marginBottom: '16px' }}
              >
                <Plus size={15} /> Add Item
              </button>
              {!(selCustomItems.some(it => it.kind === 'hourly') && selCustomItems.some(it => it.kind === 'sourcing_fee')) && (
                <button
                  onClick={addPlanningAndSourcing}
                  style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'transparent', border: '1px solid rgba(var(--s-fg), 0.14)', borderRadius: '10px', padding: '11px', color: 'rgba(var(--s-fg), 0.75)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer', margin: '-8px 0 6px' }}
                >
                  <Plus size={14} /> Add planning &amp; sourcing
                </button>
              )}
              {!(selCustomItems.some(it => it.kind === 'hourly') && selCustomItems.some(it => it.kind === 'sourcing_fee')) && (
                <p style={{ fontSize: '0.7rem', color: 'rgba(var(--s-fg), 0.35)', margin: '0 0 16px', lineHeight: 1.4 }}>
                  For clients who want you to shop and coordinate: adds {DEFAULT_COORDINATION_HOURS} hrs at ${DEFAULT_COORDINATION_RATE}/hr and a {DEFAULT_SOURCING_FEE_PERCENT}% sourcing fee. Change either anytime.
                </p>
              )}

              <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', marginBottom: '4px' }}>
                Total: <strong style={{ color: 'var(--s-ink)' }}>${calcSelectionTotal().toLocaleString()}</strong>
              </p>
              <p style={{ fontSize: '0.72rem', color: saving ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.3)', marginBottom: '12px' }}>
                {saving ? 'Saving…' : 'Each change saves automatically'}
              </p>

              <button onClick={() => { setSelectionOpen(false); resetItemForm() }} style={{ width: '100%', padding: '10px', borderRadius: '8px', background: '#5BBFBF', border: 'none', color: '#0D0F0F', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>Done</button>
            </div>
          )}
        </div>
          </div>
          <div className="est-o6">
        {/* Pricing + Discount */}
        <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', overflow: 'hidden', marginBottom: '16px' }}>
          {balance.lineDiscountAmount > 0 && (
            <>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between' }}>
                <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', margin: 0 }}>Item value</p>
                <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{fmt(balance.grossSubtotal)}</p>
              </div>
              <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between' }}>
                <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', margin: 0 }}>Line-item savings</p>
                <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--s-accent)', margin: 0 }}>-{fmt(balance.lineDiscountAmount)}</p>
              </div>
            </>
          )}
          <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between' }}>
            <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', margin: 0 }}>Subtotal</p>
            <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{fmt(balance.subtotal)}</p>
          </div>
          {hasFullInvoiceDiscount && (
            <div style={{ padding: '12px 18px', borderBottom: '1px solid rgba(251,191,36,0.18)', background: 'rgba(251,191,36,0.08)' }}>
              <p style={{ fontSize: '0.82rem', lineHeight: 1.45, color: '#fbbf24', margin: 0, fontWeight: 700 }}>This discount removes the full invoice total. Edit or delete the discount before sending so payment can be collected.</p>
            </div>
          )}
          {balance.discountAmount > 0 && (
            <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', margin: 0 }}>Discount{est.discount_note ? ` — ${est.discount_note}` : ''}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--s-accent)', margin: 0 }}>-{fmt(balance.discountAmount)}</p>
                <button onClick={clearDiscount} disabled={saving} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.3)', cursor: 'pointer', padding: '2px' }}>
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )}
          <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between' }}>
            <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>Total</p>
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>{fmt(balance.finalTotal)}</p>
          </div>
          <div style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between' }}>
            <p style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.6)', margin: 0 }}>Paid so far</p>
            <p style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{fmt(balance.totalPaid)}</p>
          </div>
          <div style={{ padding: '14px 18px', background: balance.isPaidInFull ? 'rgba(34,197,94,0.08)' : 'rgba(201,169,110,0.08)', display: 'flex', justifyContent: 'space-between' }}>
            <p style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>{balance.isPaidInFull ? 'Paid in Full' : 'Amount Owed'}</p>
            {!balance.isPaidInFull && <p style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--s-gold)', margin: 0 }}>{fmt(balance.amountOwed)}</p>}
            {balance.isPaidInFull && <Check size={20} color="#4ade80" />}
          </div>

          {!discountOpen && (
            <button onClick={() => setDiscountOpen(true)} style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '12px', background: 'rgba(var(--s-fg), 0.03)', border: 'none', borderTop: '1px solid rgba(var(--s-fg), 0.06)', color: 'rgba(var(--s-fg), 0.5)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
              <Tag size={13} /> {balance.discountAmount > 0 ? 'Edit Discount' : 'Add Discount'}
            </button>
          )}

          {discountOpen && (
            <div style={{ padding: '16px 18px', borderTop: '1px solid rgba(255,255,255,0.08)', background: 'rgba(0,0,0,0.15)' }}>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <button onClick={() => setDiscountType('percent')} style={{ flex: 1, padding: '8px', borderRadius: '8px', border: discountType === 'percent' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: discountType === 'percent' ? 'rgba(91,191,191,0.1)' : 'transparent', color: discountType === 'percent' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>%</button>
                <button onClick={() => setDiscountType('flat')} style={{ flex: 1, padding: '8px', borderRadius: '8px', border: discountType === 'flat' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: discountType === 'flat' ? 'rgba(91,191,191,0.1)' : 'transparent', color: discountType === 'flat' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>$</button>
              </div>
              <input
                type="number" min="0" max={discountType === 'percent' ? 99.99 : undefined} placeholder={discountType === 'percent' ? 'e.g. 10' : 'e.g. 50'} value={discountValue}
                onChange={e => {
                  const next = e.target.value
                  if (discountType === 'percent' && Number(next) >= 100) {
                    setDiscountValue('99')
                    return
                  }
                  setDiscountValue(next)
                }}
                style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.9rem', color: 'var(--s-ink)', marginBottom: '8px', boxSizing: 'border-box' }}
              />
              <p style={{ fontSize: '0.78rem', color: discountWouldZeroInvoice ? '#fbbf24' : 'rgba(var(--s-fg), 0.4)', margin: '0 0 8px', lineHeight: 1.4 }}>
                Discount would be: <strong style={{ color: discountWouldZeroInvoice ? '#fbbf24' : 'rgba(var(--s-fg), 0.7)' }}>{fmt(discountPreview)}</strong>
                {discountWouldZeroInvoice ? ' — cannot remove the full invoice total.' : ''}
              </p>
              <input
                type="text" placeholder="Note — birthday discount, friend discount..." value={discountNote}
                onChange={e => setDiscountNote(e.target.value)}
                style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.85rem', color: 'var(--s-ink)', marginBottom: '10px', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={() => setDiscountOpen(false)} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={saveDiscount} disabled={!canSaveDiscount} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: canSaveDiscount ? '#5BBFBF' : 'rgba(91,191,191,0.35)', border: 'none', color: '#0D0F0F', fontWeight: 700, fontSize: '0.82rem', cursor: canSaveDiscount ? 'pointer' : 'not-allowed' }}>Save</button>
              </div>
            </div>
          )}

          {!depositOpen && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 18px', borderTop: '1px solid rgba(var(--s-fg), 0.06)' }}>
              <p style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.4)', margin: 0 }}>
                Deposit due at checkout: <strong style={{ color: 'rgba(var(--s-fg), 0.7)' }}>{fmt(balance.suggestedDeposit)}</strong>
                {(!est.deposit_type || !est.deposit_value) ? ' (default 50%)' : est.deposit_type === 'percent' ? ` (${est.deposit_value}%)` : ' (custom amount)'}
              </p>
              <button onClick={() => setDepositOpen(true)} style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700, flexShrink: 0, marginLeft: '10px' }}>
                Edit
              </button>
            </div>
          )}

          {depositOpen && (
            <div style={{ padding: '16px 18px', borderTop: '1px solid rgba(255,255,255,0.08)', background: 'rgba(0,0,0,0.15)' }}>
              <p style={{ fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>Deposit — defaults to 50%</p>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <button onClick={() => setDepositType('percent')} style={{ flex: 1, padding: '8px', borderRadius: '8px', border: depositType === 'percent' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: depositType === 'percent' ? 'rgba(91,191,191,0.1)' : 'transparent', color: depositType === 'percent' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>%</button>
                <button onClick={() => setDepositType('flat')} style={{ flex: 1, padding: '8px', borderRadius: '8px', border: depositType === 'flat' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: depositType === 'flat' ? 'rgba(91,191,191,0.1)' : 'transparent', color: depositType === 'flat' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>$</button>
              </div>
              {depositType === 'percent' && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px', marginBottom: '10px' }}>
                  {DEPOSIT_PRESETS.map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => { setDepositType('percent'); setDepositValue(String(preset)) }}
                      style={{
                        padding: '9px 4px',
                        borderRadius: '8px',
                        border: Number(depositValue) === preset ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)',
                        background: Number(depositValue) === preset ? 'rgba(91,191,191,0.12)' : 'rgba(var(--s-fg), 0.04)',
                        color: Number(depositValue) === preset ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.65)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {preset}%
                    </button>
                  ))}
                </div>
              )}
              <input
                type="number" inputMode="decimal" min="0" max={depositType === 'percent' ? 100 : undefined} placeholder={depositType === 'percent' ? 'Type custom %' : 'e.g. 200'} value={depositValue}
                onChange={e => {
                  const next = e.target.value
                  if (depositType === 'percent' && Number(next) > 100) {
                    setDepositValue('100')
                    return
                  }
                  setDepositValue(next)
                }}
                style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '16px', color: 'var(--s-ink)', marginBottom: '10px', boxSizing: 'border-box' }}
              />
              <p style={{ fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.4)', marginBottom: '10px' }}>
                Deposit would be: <strong style={{ color: 'var(--s-ink)' }}>
                  {fmt(Math.round((depositType === 'flat' ? Math.min(parseFloat(depositValue) || 0, balance.finalTotal) : balance.finalTotal * ((parseFloat(depositValue) || 0) / 100)) * 100) / 100)}
                </strong>
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={() => { setDepositOpen(false); setDepositType(est.deposit_type === 'flat' ? 'flat' : 'percent'); setDepositValue(est.deposit_value != null ? String(est.deposit_value) : '50') }} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={resetDepositToDefault} disabled={saving} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>Reset to 50%</button>
                <button onClick={saveDeposit} disabled={saving || !Number.isFinite(parseFloat(depositValue)) || parseFloat(depositValue) <= 0} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: (saving || !Number.isFinite(parseFloat(depositValue)) || parseFloat(depositValue) <= 0) ? 'rgba(91,191,191,0.35)' : '#5BBFBF', border: 'none', color: '#0D0F0F', fontWeight: 700, fontSize: '0.82rem', cursor: (saving || !Number.isFinite(parseFloat(depositValue)) || parseFloat(depositValue) <= 0) ? 'not-allowed' : 'pointer' }}>Save</button>
              </div>
            </div>
          )}
        </div>
          </div>
        </div>
        <div className="est-side">
          <div className="est-o1">
        {/* Share link + actions */}
        <div style={{ background: 'rgba(91,191,191,0.06)', border: '1px solid rgba(91,191,191,0.2)', borderRadius: '14px', padding: '16px 18px', marginBottom: '20px' }}>
          <p style={{ fontSize: '11px', fontWeight: 700, color: 'var(--s-accent)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>Client Share Link</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
            <p style={{ flex: 1, fontSize: '0.78rem', color: 'rgba(var(--s-fg), 0.6)', wordBreak: 'break-all', margin: 0 }}>{shareUrl}</p>
            <button onClick={copyLink} style={{ background: copied ? '#5BBFBF' : 'rgba(var(--s-fg), 0.08)', border: 'none', borderRadius: '8px', padding: '8px', cursor: 'pointer', flexShrink: 0 }}>
              {copied ? <Check size={15} color="#0D0F0F" /> : <Copy size={15} style={{ color: 'rgba(var(--s-fg), 0.6)' }} />}
            </button>
          </div>
          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <a href={studioPreviewUrl} target="_blank" rel="noopener noreferrer" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: '#5BBFBF', color: '#0D0F0F', borderRadius: '10px', padding: '10px', fontWeight: 700, fontSize: '0.82rem', textDecoration: 'none' }}>
              Open <ExternalLink size={13} />
            </a>
            <a href={`/api/studio/estimates/${est.id}/pdf`} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', background: 'rgba(var(--s-fg), 0.08)', color: 'rgba(var(--s-fg), 0.7)', borderRadius: '10px', padding: '10px', fontWeight: 600, fontSize: '0.82rem', textDecoration: 'none' }}>
              PDF <Download size={13} />
            </a>
          </div>
          <button
            onClick={sendEmail}
            disabled={emailSending}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              background: 'rgba(var(--s-fg), 0.08)', color: 'rgba(var(--s-fg), 0.85)',
              border: 'none', borderRadius: '10px', padding: '10px', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer',
            }}
          >
            <Mail size={13} /> {emailSending ? 'Sending…' : `Email ${docLabel} to Client`}
          </button>
          {emailSent && (
            <p style={{ fontSize: '0.75rem', color: 'var(--s-accent)', textAlign: 'center', marginTop: '8px' }}>✓ Sent to {emailSent}</p>
          )}
          <button
            onClick={duplicateEstimate}
            disabled={duplicating}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              background: 'none', color: 'rgba(var(--s-fg), 0.5)',
              border: 'none', borderTop: '1px solid rgba(91,191,191,0.15)', padding: '12px 0 0', marginTop: '10px',
              fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer',
            }}
          >
            <Files size={13} /> {duplicating ? 'Duplicating…' : 'Duplicate as a New Estimate'}
          </button>
        </div>
          </div>
          <div className="est-o2">
        {/* Versions: same link, updated in place. Shows what the client was told changed. */}
        {(est.version ?? 1) > 1 && (() => {
          const history = est.version_history ?? []
          const changeRounds = history.length
          const hourly = selCustomItems.findIndex(it => it.kind === 'hourly')
          return (
            <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', padding: '16px 18px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--s-ink)', margin: 0 }}>Version {est.version}</p>
                <button onClick={() => setHistoryOpen(o => !o)} style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700 }}>
                  {historyOpen ? 'Hide changes' : 'What changed'}
                </button>
              </div>
              <p style={{ fontSize: '0.75rem', color: 'rgba(var(--s-fg), 0.45)', margin: '4px 0 0' }}>Same link. The client sees the newest version and what changed.</p>
              {historyOpen && [...history].reverse().map(h => (
                <div key={h.version} style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid rgba(var(--s-fg), 0.06)' }}>
                  <p style={{ fontSize: '0.75rem', fontWeight: 700, color: 'rgba(var(--s-fg), 0.7)', margin: '0 0 4px' }}>
                    Version {h.version} · {new Date(h.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {fmt(h.total)}
                  </p>
                  {h.changes.map((c, ci) => (
                    <p key={ci} style={{ fontSize: '0.75rem', color: 'rgba(var(--s-fg), 0.5)', margin: '2px 0 0' }}>• {c}</p>
                  ))}
                </div>
              ))}
              {changeRounds >= FREE_CHANGE_ROUNDS && (
                <div style={{ marginTop: '12px', background: 'rgba(201,169,110,0.08)', border: '1px solid rgba(201,169,110,0.25)', borderRadius: '10px', padding: '10px 12px' }}>
                  <p style={{ fontSize: '0.78rem', color: 'var(--s-gold)', margin: 0, lineHeight: 1.45 }}>
                    {changeRounds} rounds of changes so far ({FREE_CHANGE_ROUNDS} included). Your time is worth charging for.
                  </p>
                  {hourly >= 0 ? (
                    <button onClick={() => changeHours(hourly, 1)} style={{ marginTop: '8px', background: '#C9A96E', border: 'none', borderRadius: '8px', padding: '8px 12px', color: '#0D0F0F', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                      Add 1 hour of planning
                    </button>
                  ) : (
                    <button onClick={() => { setSelectionOpen(true); addPlanningAndSourcing() }} style={{ marginTop: '8px', background: '#C9A96E', border: 'none', borderRadius: '8px', padding: '8px 12px', color: '#0D0F0F', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                      Add planning time
                    </button>
                  )}
                </div>
              )}
            </div>
          )
        })()}
          </div>
          <div className="est-o4">
        {/* Event details */}
        <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', padding: '16px 18px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
            <p style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>Details</p>
            {!detailsOpen && (
              <button onClick={() => setDetailsOpen(true)} style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: 700 }}>
                <Pencil size={12} /> Edit
              </button>
            )}
          </div>

          {!detailsOpen && [
            ['Email', est.client_email], ['Phone', est.client_phone], ['Event', labelForEventType(est.event_type)],
            ['Date', est.event_date], ['Venue', est.venue],
            ['Valid Until', est.valid_until ? new Date(est.valid_until + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null],
            ['Notes', est.notes],
          ].filter(([, v]) => v).map(([label, value], i) => (
            <div key={i} style={{ display: 'flex', padding: '10px 0', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
              <p style={{ width: '90px', fontSize: '11px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', flexShrink: 0, margin: 0, textTransform: 'uppercase', letterSpacing: '0.08em' }}>{label}</p>
              <p style={{ fontSize: '13px', fontWeight: 500, color: 'var(--s-ink)', margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', minWidth: 0 }}>{value}</p>
            </div>
          ))}

          {detailsOpen && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '8px' }}>
              {[
                { label: 'Client Name', value: dName, set: setDName, type: 'text' },
                { label: 'Email', value: dEmail, set: setDEmail, type: 'email' },
                { label: 'Phone', value: dPhone, set: setDPhone, type: 'tel' },
                { label: 'Event Type', value: dEventType, set: setDEventType, type: 'select' },
                { label: 'Event Date', value: dEventDate, set: setDEventDate, type: 'date' },
                { label: 'Venue', value: dVenue, set: setDVenue, type: 'text' },
                { label: 'Valid Until (prices held until)', value: dValidUntil, set: setDValidUntil, type: 'date' },
                { label: 'Notes', value: dNotes, set: setDNotes, type: 'textarea' },
              ].map(f => (
                <div key={f.label}>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '4px' }}>{f.label}</label>
                  {f.type === 'select' ? (
                    <select
                      value={f.value} onChange={e => f.set(e.target.value)}
                      style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.85rem', color: 'var(--s-ink)', boxSizing: 'border-box', appearance: 'none' }}
                    >
                      <option value="" style={{ background: 'var(--s-bg)' }}>Select an event type…</option>
                      {CONFIGURATOR_EVENT_TYPES.map(et => (
                        <option key={et.id} value={et.id} style={{ background: 'var(--s-bg)' }}>{et.label}</option>
                      ))}
                    </select>
                  ) : f.type === 'textarea' ? (
                    // Notes can be long: a real note box that grows, 16px so iPhone doesn't zoom.
                    <textarea
                      value={f.value} onChange={e => f.set(e.target.value)} rows={6}
                      placeholder="Anything to remember about this event…"
                      style={{ width: '100%', minHeight: '140px', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '12px', fontSize: '16px', lineHeight: 1.5, color: 'var(--s-ink)', boxSizing: 'border-box', resize: 'vertical', fontFamily: 'inherit' }}
                    />
                  ) : (
                    <input
                      type={f.type} value={f.value} onChange={e => f.set(e.target.value)}
                      style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.85rem', color: 'var(--s-ink)', boxSizing: 'border-box' }}
                    />
                  )}
                </div>
              ))}
              <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                <button onClick={() => { setDetailsOpen(false); setDName(est.client_name); setDEmail(est.client_email); setDPhone(est.client_phone ?? ''); setDEventType(est.event_type ?? ''); setDEventDate(est.event_date ?? ''); setDVenue(est.venue ?? ''); setDNotes(est.notes ?? ''); setDValidUntil(est.valid_until ?? '') }} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={saveDetails} disabled={saving || !dName || !dEmail} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: '#5BBFBF', border: 'none', color: '#0D0F0F', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>Save</button>
              </div>
            </div>
          )}
        </div>
          </div>
          <div className="est-o7">
        {/* Payment ledger */}
        <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', overflow: 'hidden', marginBottom: '16px' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <p style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', margin: 0 }}>Payments</p>
            <button onClick={() => setPaymentOpen(o => !o)} style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.78rem', fontWeight: 700 }}>
              <Plus size={14} /> Add
            </button>
          </div>

          {payments.length === 0 && !paymentOpen && (
            <p style={{ padding: '16px 18px', fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.3)', margin: 0 }}>No payments recorded yet.</p>
          )}

          {payments.map(p => (
            <div key={p.id} style={{ padding: '12px 18px', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--s-ink)', marginBottom: '2px', textTransform: 'capitalize' }}>{p.method}{p.note ? ` — ${p.note}` : ''}</p>
                  <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.35)', margin: 0 }}>{new Date(p.created_at).toLocaleDateString()}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--s-accent)', margin: 0 }}>{fmt(Number(p.amount))}</p>
                  <button onClick={() => deletePayment(p.id)} disabled={saving} style={{ background: 'none', border: 'none', color: 'rgba(var(--s-fg), 0.25)', cursor: 'pointer', padding: '2px' }}>
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div style={{ marginTop: '8px' }}>
                <button
                  onClick={() => resendReceipt(p.id)}
                  disabled={receiptSendingId === p.id}
                  style={{ background: 'none', border: 'none', color: 'var(--s-accent)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.72rem', fontWeight: 600, padding: 0 }}
                >
                  <Mail size={11} /> {receiptSendingId === p.id ? 'Sending…' : 'Resend Receipt'}
                </button>
              </div>
              <div>
                {receiptSentId === p.id && (
                  <p style={{ fontSize: '0.72rem', color: 'var(--s-accent)', margin: '4px 0 0' }}>✓ Sent to {est.client_email}</p>
                )}
                {receiptErrorId === p.id && (
                  <p style={{ fontSize: '0.72rem', color: '#f87171', margin: '4px 0 0' }}>Couldn&apos;t send — check Resend is configured and try again.</p>
                )}
              </div>
            </div>
          ))}

          {paymentOpen && (
            <div style={{ padding: '16px 18px', background: 'rgba(0,0,0,0.15)' }}>
              <input
                type="number" placeholder="Amount" value={paymentAmount}
                onChange={e => setPaymentAmount(e.target.value)}
                style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.9rem', color: 'var(--s-ink)', marginBottom: '8px', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                {METHODS.map(m => (
                  <button key={m.id} onClick={() => setPaymentMethod(m.id)} style={{ flex: 1, padding: '8px 4px', borderRadius: '8px', border: paymentMethod === m.id ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: paymentMethod === m.id ? 'rgba(91,191,191,0.1)' : 'transparent', color: paymentMethod === m.id ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.72rem', fontWeight: 600, cursor: 'pointer' }}>{m.label}</button>
                ))}
              </div>
              <input
                type="text" placeholder="Note (optional)" value={paymentNote}
                onChange={e => setPaymentNote(e.target.value)}
                style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '8px', padding: '10px 12px', fontSize: '0.85rem', color: 'var(--s-ink)', marginBottom: '10px', boxSizing: 'border-box' }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={() => setPaymentOpen(false)} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>Cancel</button>
                <button onClick={addPayment} disabled={saving} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: '#5BBFBF', border: 'none', color: '#0D0F0F', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>Record Payment</button>
              </div>
            </div>
          )}
        </div>
          </div>
          <div className="est-o8">
        <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.25)', textAlign: 'center', marginBottom: '28px' }}>
          "Add" payments for Zelle, check, or cash Monica takes directly. Card payments through the client link record automatically.
        </p>
          </div>
          <div className="est-o3">
        {/* Activity — operational proof of what clients saw and what payment events ran. */}
        <div style={{ background: 'rgba(var(--s-fg), 0.03)', border: '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '14px', padding: '16px 18px', marginBottom: '16px' }}>
          <p style={{ fontSize: '11px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '10px' }}>Activity</p>
          {activity.length === 0 && (
            <p style={{ fontSize: '0.82rem', color: 'rgba(var(--s-fg), 0.3)', margin: 0 }}>No activity yet.</p>
          )}
          {activity.map(a => {
            const detail = activityDetail(a)
            return (
              <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(var(--s-fg), 0.06)' }}>
                <div>
                  <p style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{activityLabel(a.type)}</p>
                  {detail && <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.4)', margin: '2px 0 0' }}>{detail}</p>}
                </div>
                <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.35)', margin: 0, flexShrink: 0, marginLeft: '10px' }}>
                  {new Date(a.created_at).toLocaleDateString()} {new Date(a.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                </p>
              </div>
            )
          })}
        </div>
          </div>
          <div className="est-o9">
        {/* Delete — deliberately placed last, low-emphasis, and gated behind
            a confirm step since this destroys a real client record. The API
            itself also refuses to delete anything with recorded payments. */}
        <div style={{ borderTop: '1px solid rgba(var(--s-fg), 0.06)', paddingTop: '20px' }}>
          {!deleteConfirming ? (
            <button onClick={() => { setDeleteConfirming(true); setDeleteError(null) }} style={{ width: '100%', background: 'none', border: 'none', color: 'rgba(239,68,68,0.6)', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
              <Trash2 size={13} /> Delete Estimate
            </button>
          ) : (
            <div style={{ background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.25)', borderRadius: '12px', padding: '16px' }}>
              <p style={{ fontSize: '0.82rem', color: 'var(--s-ink)', marginBottom: '12px', textAlign: 'center' }}>
                Delete this estimate for {est.client_name}? This can't be undone.
              </p>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button onClick={() => setDeleteConfirming(false)} disabled={deleting} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'rgba(var(--s-fg), 0.06)', border: 'none', color: 'rgba(var(--s-fg), 0.6)', fontSize: '0.82rem', cursor: 'pointer' }}>
                  Cancel
                </button>
                <button onClick={deleteEstimate} disabled={deleting} style={{ flex: 1, padding: '10px', borderRadius: '8px', background: '#ef4444', border: 'none', color: 'white', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                  {deleting ? 'Deleting…' : 'Delete Estimate'}
                </button>
              </div>
            </div>
          )}
          {deleteError && (
            <p style={{ fontSize: '0.78rem', color: '#f87171', textAlign: 'center', marginTop: '10px' }}>{deleteError}</p>
          )}
        </div>
          </div>
        </div>
        </div>
      </div>

      {/* Add/Edit Item sheet — anchored to the viewport, not the page, so it can
          never open scrolled out of view no matter where in a long items list
          Monica taps Edit (the bug this replaced: the old inline form). */}
      {itemSheetOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 60 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={resetItemForm} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, maxHeight: '85vh', overflowY: 'auto', background: 'var(--s-surface)', borderTop: '2px solid var(--s-accent)', boxShadow: '0 -8px 32px rgba(0,0,0,0.5)', borderRadius: '24px 24px 0 0', padding: '20px 20px calc(env(safe-area-inset-bottom, 0px) + 32px)' }}>
            <div style={{ width: '36px', height: '4px', background: 'rgba(var(--s-fg), 0.12)', borderRadius: '2px', margin: '0 auto 20px' }} />
            <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', textAlign: 'center', margin: '0 0 20px' }}>
              {editingItemIndex !== null ? 'Edit Item' : 'Add Item'}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {catalogItems.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Pick from Price List (optional)</label>
                  <button
                    type="button" onClick={() => setCatalogPickerOpen(true)}
                    style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: selectedCatalogItem ? 'var(--s-ink)' : 'rgba(var(--s-fg), 0.4)', textAlign: 'left', cursor: 'pointer' }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {selectedCatalogItem ? `${selectedCatalogItem.label} — $${selectedCatalogItem.price}${selectedCatalogItem.pricing_type === 'per_unit' ? `/${selectedCatalogItem.unit}` : ''}` : 'Type a custom item instead'}
                    </span>
                    <ChevronDown size={16} style={{ color: 'rgba(var(--s-fg), 0.4)', flexShrink: 0 }} />
                  </button>
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Part of the Estimate</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '6px' }}>
                  {ESTIMATE_SECTIONS.map(sec => (
                    <button
                      key={sec.id} type="button" onClick={() => setNewItemSection(sec.id)}
                      style={{ padding: '10px 6px', borderRadius: '10px', border: newItemSection === sec.id ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: newItemSection === sec.id ? 'rgba(91,191,191,0.1)' : 'transparent', color: newItemSection === sec.id ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.65)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
                    >
                      {sec.short === 'Sourced' ? 'Sourced for them' : sec.short}
                    </button>
                  ))}
                </div>
                {newItemSection === 'sourced' && (
                  <p style={{ fontSize: '0.72rem', color: 'rgba(var(--s-fg), 0.4)', margin: '6px 0 0', lineHeight: 1.4 }}>Things you buy for the client. Enter your cost; the sourcing fee is added on top. Estimate-wide discounts never come off these.</p>
                )}
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Item Name</label>
                <input
                  type="text" placeholder="e.g. Extra floral arrangement" value={newItemLabel}
                  onChange={e => setNewItemLabel(e.target.value)}
                  style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Description (optional)</label>
                <textarea
                  placeholder="Any detail worth noting" value={newItemDescription} rows={3}
                  onChange={e => setNewItemDescription(e.target.value)}
                  style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box', fontFamily: 'inherit', resize: 'vertical' }}
                />
              </div>
              {selectedCatalogItem?.pricing_type === 'per_unit' && (
                <div>
                  <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>
                    Quantity ({selectedCatalogItem.unit}) — ${selectedCatalogItem.price}/{selectedCatalogItem.unit}
                  </label>
                  <input
                    type="number" inputMode="decimal" placeholder="e.g. 12" value={newItemQty}
                    onChange={e => updateQty(e.target.value)}
                    style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box' }}
                  />
                </div>
              )}
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Full Price / Value</label>
                <input
                  type="number" inputMode="decimal" placeholder="$" value={newItemPrice}
                  onChange={e => setNewItemPrice(e.target.value)}
                  style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box' }}
                />
              </div>

              {/* Optional per-line discount — leave blank for a full-price line */}
              <div>
                <label style={{ display: 'block', fontSize: '10px', fontWeight: 700, color: 'rgba(var(--s-fg), 0.35)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' }}>Discount This Line (optional)</label>
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <button type="button" onClick={() => setNewItemDiscType('percent')} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: newItemDiscType === 'percent' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: newItemDiscType === 'percent' ? 'rgba(91,191,191,0.1)' : 'transparent', color: newItemDiscType === 'percent' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>% off</button>
                  <button type="button" onClick={() => setNewItemDiscType('flat')} style={{ flex: 1, padding: '10px', borderRadius: '8px', border: newItemDiscType === 'flat' ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.12)', background: newItemDiscType === 'flat' ? 'rgba(91,191,191,0.1)' : 'transparent', color: newItemDiscType === 'flat' ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>$ off</button>
                </div>
                <input
                  type="number" inputMode="decimal" placeholder={newItemDiscType === 'percent' ? 'e.g. 20' : 'e.g. 100'} value={newItemDiscValue}
                  onChange={e => setNewItemDiscValue(e.target.value)}
                  style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box', marginBottom: '8px' }}
                />
                <input
                  type="text" placeholder="Reason — loyal client, package deal… (client sees this)" value={newItemDiscNote}
                  onChange={e => setNewItemDiscNote(e.target.value)}
                  style={{ width: '100%', background: 'rgba(var(--s-fg), 0.06)', border: '1px solid rgba(var(--s-fg), 0.12)', borderRadius: '10px', padding: '12px 14px', fontSize: '16px', color: 'var(--s-ink)', boxSizing: 'border-box' }}
                />
                {itemFormDiscValue > 0 && itemFormList > 0 && (
                  <p style={{ fontSize: '0.8rem', color: 'var(--s-accent)', margin: '10px 0 0', fontWeight: 600 }}>
                    Value {fmt(itemFormList)} · {newItemDiscType === 'percent' ? `${itemFormDiscValue}% off` : `${fmt(itemFormDiscValue)} off`} · Client pays {fmt(itemFormNet)}
                  </p>
                )}
              </div>
            </div>

            {!newItemCatalogId && newItemSection !== 'sourced' && (
              <button
                type="button" onClick={() => setSaveToPriceList(v => !v)}
                style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px', marginTop: '16px', background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', textAlign: 'left' }}
              >
                <span style={{ width: '22px', height: '22px', borderRadius: '6px', border: saveToPriceList ? 'none' : '1.5px solid rgba(var(--s-fg), 0.3)', background: saveToPriceList ? '#5BBFBF' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {saveToPriceList && <Check size={14} color="#0D0F0F" />}
                </span>
                <span style={{ fontSize: '0.85rem', color: 'rgba(var(--s-fg), 0.75)' }}>Also save to my Price List for next time</span>
              </button>
            )}

            <div style={{ display: 'flex', gap: '12px', marginTop: '20px' }}>
              <button onClick={resetItemForm} style={{ flex: 1, padding: '15px 0', borderRadius: '12px', border: '1px solid rgba(var(--s-fg), 0.12)', background: 'transparent', color: 'var(--s-ink)', fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer' }}>
                Cancel
              </button>
              <button
                onClick={saveItem}
                disabled={!newItemLabel.trim() || !newItemPrice}
                style={{
                  flex: 1, padding: '15px 0', borderRadius: '12px', border: 'none',
                  background: (!newItemLabel.trim() || !newItemPrice) ? 'rgba(91,191,191,0.3)' : '#5BBFBF',
                  color: '#0D0F0F', fontSize: '0.9rem', fontWeight: 700,
                  cursor: (!newItemLabel.trim() || !newItemPrice) ? 'not-allowed' : 'pointer',
                }}
              >
                {editingItemIndex !== null ? 'Save Changes' : 'Add Item'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Price List picker — replaces the native <select>, which renders as
          the squished default OS dropdown with zero branding control. This
          stacks above the item sheet (zIndex 70 > 60). */}
      {catalogPickerOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 70 }}>
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.8)' }} onClick={() => setCatalogPickerOpen(false)} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, maxHeight: '75vh', display: 'flex', flexDirection: 'column', background: 'var(--s-surface)', borderTop: '2px solid var(--s-accent)', boxShadow: '0 -8px 32px rgba(0,0,0,0.5)', borderRadius: '24px 24px 0 0' }}>
            <div style={{ padding: '20px 20px 0', flexShrink: 0 }}>
              <div style={{ width: '36px', height: '4px', background: 'rgba(var(--s-fg), 0.12)', borderRadius: '2px', margin: '0 auto 20px' }} />
              <p style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--s-ink)', textAlign: 'center', margin: '0 0 16px' }}>Price List</p>
            </div>
            <div style={{ overflowY: 'auto', padding: '0 20px calc(env(safe-area-inset-bottom, 0px) + 24px)' }}>
              <button
                onClick={() => { selectCatalogItem(''); setCatalogPickerOpen(false) }}
                style={{ width: '100%', textAlign: 'left', background: !newItemCatalogId ? 'rgba(91,191,191,0.1)' : 'rgba(var(--s-fg), 0.04)', border: !newItemCatalogId ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '10px', padding: '13px 16px', marginBottom: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <span style={{ fontSize: '0.88rem', fontWeight: 600, color: !newItemCatalogId ? 'var(--s-accent)' : 'rgba(var(--s-fg), 0.6)' }}>Type a custom item instead</span>
                {!newItemCatalogId && <Check size={16} style={{ color: 'var(--s-accent)' }} />}
              </button>
              {catalogItems.map(c => {
                const selected = newItemCatalogId === c.id
                return (
                  <button
                    key={c.id}
                    onClick={() => { selectCatalogItem(c.id); setCatalogPickerOpen(false) }}
                    style={{ width: '100%', textAlign: 'left', background: selected ? 'rgba(91,191,191,0.1)' : 'rgba(var(--s-fg), 0.04)', border: selected ? '1.5px solid var(--s-accent)' : '1px solid rgba(var(--s-fg), 0.08)', borderRadius: '10px', padding: '13px 16px', marginBottom: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--s-ink)', margin: 0 }}>{c.label}</p>
                      {c.description && <p style={{ fontSize: '0.75rem', color: 'rgba(var(--s-fg), 0.4)', margin: '2px 0 0' }}>{c.description}</p>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <p style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--s-accent)', margin: 0, whiteSpace: 'nowrap' }}>${c.price}{c.pricing_type === 'per_unit' ? `/${c.unit}` : ''}</p>
                      {selected && <Check size={16} style={{ color: 'var(--s-accent)' }} />}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <StudioNav />
    </div>
  )
}
