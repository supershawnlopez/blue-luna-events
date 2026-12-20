'use client'

import { useEffect, useState, useCallback, Suspense } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft, ChevronRight, Copy, Files, Check, ExternalLink, Download, Mail, Plus, Trash2, X, Eye, MoreHorizontal, Send, User, Balloon, ShoppingBag, Clock, Truck, Wallet, Smartphone, Laptop, FileText } from 'lucide-react'
import { AppearanceSwitch } from '@/components/studio/StudioFrame'
import { computeBalance, computeLinePrice, lineItemSavings, customItemsNetTotal, recalcItems, sectionOf, ESTIMATE_SECTIONS, DEFAULT_SOURCING_FEE_PERCENT, DEFAULT_COORDINATION_RATE, DEFAULT_COORDINATION_HOURS, FREE_CHANGE_ROUNDS, type EstimatePayment, type CustomItem, type EstimateSection } from '@/lib/estimateBalance'
import './workspace.css'
import { normalizeLink, linkShowOf, linkStoreName, linkButtonText, linkTextLabel, splitLinkFromText, LINK_SHOW_OPTIONS, type LinkShow } from '@/lib/itemLinks'
import { priceLine, type CatalogItem } from '@/lib/catalog'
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

// The estimate's containers, in the order Monica works through them.
type WsId = 'client' | EstimateSection | 'review' | 'payments'
const WS: { id: WsId; name: string; short: string; icon: typeof User; hint: string }[] = [
  { id: 'client', name: 'Client & Event', short: 'Client', icon: User, hint: 'Who it’s for, the date and the place.' },
  { id: 'decor', name: 'Your Décor', short: 'Décor', icon: Balloon, hint: 'Everything you design and build: garlands, columns, backdrops, rentals.' },
  { id: 'sourced', name: 'Sourced for You', short: 'Sourced', icon: ShoppingBag, hint: 'Things you buy for the client, at your cost. Your sourcing fee is added on top.' },
  { id: 'planning', name: 'Planning & Coordination', short: 'Planning', icon: Clock, hint: 'Your time: shopping, vendor calls, logistics. Charged by the hour.' },
  { id: 'delivery', name: 'Delivery, Setup & Cleanup', short: 'Delivery', icon: Truck, hint: 'Getting it there, setting it up, taking it down.' },
  { id: 'review', name: 'Review & Send', short: 'Review', icon: Send, hint: 'Check it the way the client will see it, then send.' },
  { id: 'payments', name: 'Payments', short: 'Payments', icon: Wallet, hint: 'Deposit, discount, and what’s been paid.' },
]
const STEPS = WS.slice(0, 6)
const PRICED: EstimateSection[] = ['decor', 'sourced', 'planning', 'delivery']
const SEC_COLOR: Record<EstimateSection, string> = { decor: 'var(--ew-teal)', sourced: 'var(--ew-gold)', planning: 'var(--ew-rose)', delivery: 'var(--ew-sage)' }
const wsOf = (id: WsId) => WS.find(w => w.id === id)!
const nextOf = (id: WsId): WsId | null => { const i = WS.findIndex(w => w.id === id); return i >= 0 && i < WS.length - 1 ? WS[i + 1].id : null }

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
  const [dName, setDName] = useState('')
  const [dEmail, setDEmail] = useState('')
  const [dPhone, setDPhone] = useState('')
  const [dEventType, setDEventType] = useState('')
  const [dEventDate, setDEventDate] = useState('')
  const [dVenue, setDVenue] = useState('')
  const [dNotes, setDNotes] = useState('')

  // Edit selection (package + add-ons + custom items)
  // Workspace: which container is open, phone map vs one container, and the
  // "ready" marks (kept on this device; guidance only, nothing depends on them).
  const [active, setActive] = useState<WsId | null>(null)
  const [phView, setPhView] = useState<'map' | 'sec'>(() => searchParams.get('build') === '1' ? 'sec' : 'map')
  const [ready, setReady] = useState<string[]>([])
  const [pv, setPv] = useState<{ tab: 'email' | 'page' | 'pdf'; dev: 'phone' | 'computer'; n: number } | null>(null)
  const [emailPv, setEmailPv] = useState<{ subject: string; html: string; to: string | null } | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [selCustomItems, setSelCustomItems] = useState<CustomItem[]>([])
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([])
  const [newItemCatalogId, setNewItemCatalogId] = useState<string>('')
  const [newItemSize, setNewItemSize] = useState<string>('')
  const [libAll, setLibAll] = useState(false)
  const [newItemLabel, setNewItemLabel] = useState('')
  const [newItemDescription, setNewItemDescription] = useState('')
  const [newItemPrice, setNewItemPrice] = useState('')
  const [newItemQty, setNewItemQty] = useState('')
  const [newItemDiscType, setNewItemDiscType] = useState<'percent' | 'flat'>('percent')
  const [newItemDiscValue, setNewItemDiscValue] = useState('')
  const [newItemDiscNote, setNewItemDiscNote] = useState('')
  const [newItemLink, setNewItemLink] = useState('')
  const [newItemLinkShow, setNewItemLinkShow] = useState<LinkShow>('private')
  // Planning / sourcing-fee lines with their "% off" row open.
  const [discOpen, setDiscOpen] = useState<number[]>([])
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null)
  const [itemSheetOpen, setItemSheetOpen] = useState(false)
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
    const cleanLink = normalizeLink(newItemLink)
    const linkPart = cleanLink ? { link: cleanLink, linkShow: newItemLinkShow } : {}
    if (!hasDiscount) {
      return { label, description, ...section, ...linkPart, price: Math.round(listPrice * 100) / 100 }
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
      ...linkPart,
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

  // "% off" on Planning or the sourcing fee. 0 removes it. The price is
  // worked out in recalcItems (here and on the server).
  function changeLineDiscount(index: number, pct: number, note: string) {
    if (!Number.isFinite(pct) || pct < 0) return
    const v = Math.min(100, pct)
    persistItems(selCustomItems.map((it, i) => i !== index ? it
      : v > 0 ? { ...it, discountType: 'percent' as const, discountValue: v, discountNote: note.trim() || null }
      : { ...it, discountType: null, discountValue: null, discountNote: null, listPrice: null }))
    if (v === 0) setDiscOpen(o => o.filter(x => x !== index))
  }

  function resetItemForm() {
    setNewItemCatalogId('')
    setNewItemSize('')
    setLibAll(false)
    setNewItemLabel('')
    setNewItemDescription('')
    setNewItemPrice('')
    setNewItemQty('')
    setNewItemDiscType('percent')
    setNewItemDiscValue('')
    setNewItemDiscNote('')
    setNewItemLink('')
    setNewItemLinkShow('private')
    setNewItemSection('decor')
    setSaveToPriceList(false)
    setEditingItemIndex(null)
    setItemSheetOpen(false)
  }

  function openAddItemSheet(section: EstimateSection = 'decor') {
    resetItemForm()
    setNewItemSection(section)
    setItemSheetOpen(true)
  }

  function selectCatalogItem(catalogId: string) {
    setNewItemCatalogId(catalogId)
    const item = catalogItems.find(c => c.id === catalogId)
    if (!item) { setNewItemLabel(''); setNewItemDescription(''); setNewItemPrice(''); setNewItemQty(''); return }
    setNewItemDiscValue(''); setNewItemDiscNote('')
    setNewItemSize('')
    setNewItemLabel(item.label)
    setNewItemDescription(item.description ?? '')
    if (item.options?.length) {
      // Sizes: price comes from the size she picks.
      setNewItemPrice('')
    } else if (item.pricing_type === 'per_unit') {
      setNewItemQty('')
      setNewItemPrice('')
    } else {
      setNewItemPrice(String(item.price))
    }
  }

  function chooseSize(label: string) {
    const item = catalogItems.find(c => c.id === newItemCatalogId)
    const opt = item?.options?.find(o => o.label === label)
    if (!item || !opt) return
    setNewItemSize(label)
    setNewItemLabel(`${item.label} (${opt.label})`)
    setNewItemPrice(String(opt.price))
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
        body: JSON.stringify({ label: item.label, description: item.description ?? null, pricing_type: 'flat', price: listPrice, section: newItemSection }),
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
    setNewItemLink(it.link ?? '')
    setNewItemLinkShow(linkShowOf(it))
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
  const formLink = normalizeLink(newItemLink)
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
  const first = (est.client_name || 'the client').trim().split(' ')[0]
  const eventLabel = est.event_type ? labelForEventType(est.event_type) : null
  const items = selCustomItems
  const linesOf = (sec: EstimateSection) => items.map((it, i) => ({ it, i })).filter(x => sectionOf(x.it) === sec)
  const subOf = (sec: EstimateSection) => Math.round(linesOf(sec).reduce((s, x) => s + Number(x.it.price || 0), 0) * 100) / 100
  const itemsTotal = Math.round(PRICED.reduce((s, sec) => s + subOf(sec), 0) * 100) / 100
  const statusWord = est.status === 'draft' ? 'Draft' : est.status === 'sent' ? 'Sent' : est.status.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
  const isSentOnce = est.status !== 'draft'
  const isReady = (id: WsId) => {
    if (id === 'review') return isSentOnce
    if (id === 'payments') return balance.isPaidInFull
    return ready.includes(id) || isSentOnce
  }
  const firstOpen = STEPS.find(s => !isReady(s.id))?.id ?? null
  const cur: WsId = active ?? (balance.totalPaid > 0 || accepted ? 'payments' : isSentOnce ? 'review' : searchParams.get('build') === '1' ? 'decor' : firstOpen ?? 'review')
  const curWs = wsOf(cur)
  const stepIdx = STEPS.findIndex(s => s.id === cur)
  const detailsDirty = dName !== (est.client_name ?? '') || dEmail !== (est.client_email ?? '') || dPhone !== (est.client_phone ?? '') ||
    dEventType !== (est.event_type ?? '') || dEventDate !== (est.event_date ?? '') || dVenue !== (est.venue ?? '') ||
    dNotes !== (est.notes ?? '') || dValidUntil !== (est.valid_until ?? '')

  function flash(msg: string) {
    setToast(msg)
    window.setTimeout(() => setToast(t => (t === msg ? null : t)), 2400)
  }
  function go(id: WsId) {
    setActive(id)
    setPhView('sec')
    if (typeof window !== 'undefined') {
      if (window.innerWidth <= 700) window.scrollTo(0, 0)
      else document.getElementById('ew-can')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }
  async function markReadyAndNext() {
    if (cur === 'client' && detailsDirty) {
      if (!dName.trim()) { flash('Add the client’s name first'); return }
      await saveDetails()
    }
    const next = ready.includes(cur) ? ready : [...ready, cur]
    setReady(next)
    try { localStorage.setItem(`bl-est-ready-${id}`, JSON.stringify(next)) } catch {}
    const nx = nextOf(cur)
    if (nx) go(nx)
  }
  function stepState(id: WsId): string {
    if (id === 'client') {
      const bits = [est!.event_date ? new Date(est!.event_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : null, est!.venue].filter(Boolean)
      return bits.length ? bits.join(' · ') : 'Add the date and place'
    }
    if (id === 'review') return isSentOnce ? `Sent to ${first}` : 'Last step'
    if (id === 'payments') return balance.isPaidInFull ? 'Paid in full' : balance.totalPaid > 0 ? `${fmt(balance.totalPaid)} paid` : `Deposit ${fmt(balance.suggestedDeposit)}`
    const n = linesOf(id).length + (id === 'decor' && est!.package_name ? 1 : 0)
    return n ? `${n} item${n > 1 ? 's' : ''}` : 'Nothing yet'
  }
  function openPreview() {
    setPv({ tab: 'email', dev: typeof window !== 'undefined' && window.innerWidth > 700 ? 'computer' : 'phone', n: Date.now() })
    setEmailPv(null)
    fetch(`/api/studio/estimates/${id}/email`).then(r => r.ok ? r.json() : null).then(d => d && setEmailPv(d))
  }

  const dotFor = (wid: WsId, size = 18) => {
    const W = wsOf(wid)
    return <span className={`ew-dot c-${wid}`}><W.icon size={size} strokeWidth={1.8} /></span>
  }

  // ---------- one line in a priced container ----------
  // Discount row for the two lines Studio prices (Planning, sourcing fee).
  const calcDiscount = (it: CustomItem, i: number) => {
    const pct = it.discountType === 'percent' ? Number(it.discountValue) || 0 : 0
    const saved = lineItemSavings(it)
    if (!pct && !discOpen.includes(i)) return (
      <div><button type="button" className="ew-link" style={{ marginTop: 10 }} onClick={() => setDiscOpen(o => [...o, i])}>Give a discount</button></div>
    )
    const noteId = `disc-note-${i}`
    return (
      <>
        {saved > 0 && <div className="sv">You save {fmt(saved)}{it.discountNote ? ` · ${it.discountNote}` : ''}</div>}
        <div className="ew-stepper">
          <input key={`dp-${i}-${pct}`} type="number" inputMode="decimal" aria-label="Percent off" placeholder="100" defaultValue={pct || ''}
            onBlur={e => { const v = parseFloat(e.target.value); const note = (document.getElementById(noteId) as HTMLInputElement | null)?.value ?? ''; if ((v || 0) !== pct) changeLineDiscount(i, v || 0, note) }} />
          <span>% off</span>
          <button type="button" className="wide" onClick={() => changeLineDiscount(i, 0, '')}>Remove</button>
        </div>
        <div className="ew-stepper" style={{ display: 'flex' }}>
          <input id={noteId} key={`dn-${i}-${it.discountNote ?? ''}`} type="text" aria-label={`Why (${first} sees it)`} placeholder={`Why (${first} sees it), e.g. Pro bono research`}
            style={{ width: '100%', flex: 1 }} defaultValue={it.discountNote ?? ''}
            onBlur={e => { if (pct > 0 && e.target.value.trim() !== (it.discountNote ?? '')) changeLineDiscount(i, pct, e.target.value) }} />
        </div>
      </>
    )
  }
  const calcPrice = (it: CustomItem, i: number) => (
    <div className="ew-price">
      {lineItemSavings(it) > 0 && <s>{fmt(Number(it.listPrice ?? it.price))}</s>}
      <b>{fmt(Number(it.price))}</b>
      <div className="x"><button type="button" className="ew-ibtn" aria-label="Remove line" onClick={() => removeCustomItem(i)}><Trash2 size={15} /></button></div>
    </div>
  )

  const lineRow = ({ it, i }: { it: CustomItem; i: number }) => {
    if (it.kind === 'hourly') return (
      <div key={i} className="ew-line">
        <div>
          <div className="n">{it.label}</div>
          {it.description && <div className="d">{it.description}</div>}
          <div className="ew-stepper">
            <button type="button" aria-label="Half hour less" onClick={() => changeHours(i, -0.5)}>−</button>
            <output>{Number(it.hours)} hrs</output>
            <button type="button" aria-label="Half hour more" onClick={() => changeHours(i, 0.5)}>+</button>
            <span>$/hr</span>
            <input key={`rate-${i}-${it.rate}`} type="number" inputMode="decimal" aria-label="Hourly rate" defaultValue={Number(it.rate)}
              onBlur={e => { const v = parseFloat(e.target.value); if (v !== Number(it.rate)) changeRate(i, v) }} />
          </div>
          {calcDiscount(it, i)}
        </div>
        {calcPrice(it, i)}
      </div>
    )
    if (it.kind === 'sourcing_fee') return (
      <div key={i} className="ew-line">
        <div>
          <div className="n">{it.label}</div>
          {it.description && <div className="d">{it.description}</div>}
          <div className="ew-stepper">
            {(['percent', 'flat'] as const).map(t => (
              <button key={t} type="button" className={`wide${it.feeType === t ? ' on' : ''}`}
                onClick={() => changeFee(i, t, t === 'percent' ? DEFAULT_SOURCING_FEE_PERCENT : Number(it.price) || 0)}>{t === 'percent' ? '% of sourced' : 'Flat $'}</button>
            ))}
            <input key={`fee-${i}-${it.feeType}-${it.feeValue}`} type="number" inputMode="decimal" aria-label="Sourcing fee" defaultValue={Number(it.feeValue)}
              onBlur={e => { const v = parseFloat(e.target.value); if (v !== Number(it.feeValue)) changeFee(i, it.feeType === 'flat' ? 'flat' : 'percent', v) }} />
            <span>{it.feeType === 'flat' ? 'dollars' : '%'}</span>
          </div>
          {calcDiscount(it, i)}
        </div>
        {calcPrice(it, i)}
      </div>
    )
    const saved = lineItemSavings(it)
    return (
      <button key={i} type="button" className="ew-line" onClick={() => editCustomItem(i)}>
        <div>
          <div className="n">{it.label}</div>
          {it.description && <div className="d">{it.description}</div>}
          {saved > 0 && <div className="sv">You save {fmt(saved)}{it.discountNote ? ` · ${it.discountNote}` : ''}</div>}
          {it.link && <div className="d" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><ExternalLink size={12} /> {linkStoreName(it.link)} · {linkShowOf(it) === 'private' ? 'only you see it' : linkShowOf(it) === 'button' ? `${first} sees a button` : `${first} sees a text link`}</div>}
        </div>
        <div className="ew-price">
          {saved > 0 && <s>{fmt(Number(it.listPrice ?? it.price))}</s>}
          <b>{fmt(Number(it.price))}</b>
        </div>
      </button>
    )
  }

  // ---------- the open container ----------
  function canvasBody() {
    if (cur === 'client') return (
      <div className="ew-fields">
        <div className="ew-f"><label htmlFor="f-name">Client name</label><input id="f-name" value={dName} onChange={e => setDName(e.target.value)} /></div>
        <div className="ew-f"><label htmlFor="f-email">Email</label><input id="f-email" type="email" value={dEmail} onChange={e => setDEmail(e.target.value)} /></div>
        <div className="ew-f"><label htmlFor="f-phone">Phone</label><input id="f-phone" type="tel" value={dPhone} onChange={e => setDPhone(e.target.value)} /></div>
        <div className="ew-f"><label htmlFor="f-type">Event</label>
          <select id="f-type" value={dEventType} onChange={e => setDEventType(e.target.value)}>
            <option value="">Pick the event…</option>
            {CONFIGURATOR_EVENT_TYPES.map(et => <option key={et.id} value={et.id}>{et.label}</option>)}
          </select>
        </div>
        <div className="ew-f"><label htmlFor="f-date">Event date</label><input id="f-date" type="date" value={dEventDate} onChange={e => setDEventDate(e.target.value)} /></div>
        <div className="ew-f"><label htmlFor="f-venue">Venue</label><input id="f-venue" value={dVenue} onChange={e => setDVenue(e.target.value)} /></div>
        <div className="ew-f"><label htmlFor="f-valid">Prices held until</label><input id="f-valid" type="date" value={dValidUntil} onChange={e => setDValidUntil(e.target.value)} /></div>
        <div className="ew-f wide"><label htmlFor="f-notes">Notes (only you see these)</label>
          <textarea id="f-notes" value={dNotes} onChange={e => setDNotes(e.target.value)} placeholder="Anything to remember about this event…" />
        </div>
      </div>
    )

    if (cur === 'review') {
      const history = est!.version_history ?? []
      const hourly = items.findIndex(it => it.kind === 'hourly')
      return (
        <div className="ew-pad">
          <div className="ew-sub2">Checklist</div>
          {STEPS.filter(s => s.id !== 'review').map(s => (
            <div key={s.id} className="ew-row"><span>{s.name}</span>
              <b>{isReady(s.id) ? '✓ Ready' : <button type="button" className="ew-link" onClick={() => go(s.id)}>Check it</button>}</b>
            </div>
          ))}
          {!est!.client_email && <div className="ew-warn">Add {first}’s email in Client &amp; Event so you can send it.</div>}

          <div className="ew-sub2">Link for {first}</div>
          <div className="ew-sharebox">
            <span>{shareUrl}</span>
            <button type="button" className="ew-btn" onClick={() => { copyLink(); flash('Link copied') }}>{copied ? <Check size={15} /> : <Copy size={15} />} {copied ? 'Copied' : 'Copy'}</button>
          </div>
          <p className="ew-note">Same link forever. {isSentOnce ? <>If you change something now, {first} sees “Version {(est!.version ?? 1) + 1} · What changed”.</> : <>If you change something after sending, {first} sees exactly what changed.</>}</p>
          {emailSent && <p className="ew-note" style={{ color: 'var(--ew-teal)', fontWeight: 600 }}>✓ Emailed to {emailSent}</p>}

          {(est!.version ?? 1) > 1 && (
            <>
              <div className="ew-sub2">Version {est!.version} · what {first} was told changed</div>
              {[...history].reverse().map(h => (
                <div key={h.version} className="ew-row" style={{ display: 'block' }}>
                  <b style={{ fontSize: '13px' }}>Version {h.version} · {new Date(h.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · {fmt(h.total)}</b>
                  {h.changes.map((c, ci) => <div key={ci} className="ew-note" style={{ margin: '2px 0 0' }}>• {c}</div>)}
                </div>
              ))}
              {history.length >= FREE_CHANGE_ROUNDS && (
                <div className="ew-warn">
                  {history.length} rounds of changes so far ({FREE_CHANGE_ROUNDS} included). Your time is worth charging for.{' '}
                  <button type="button" className="ew-link" style={{ color: 'inherit', textDecoration: 'underline' }}
                    onClick={() => hourly >= 0 ? changeHours(hourly, 1) : addPlanningAndSourcing()}>
                    {hourly >= 0 ? 'Add 1 hour of planning' : 'Add planning time'}
                  </button>
                </div>
              )}
            </>
          )}

          <div className="ew-sub2">What happened</div>
          {activity.length === 0 && <p className="ew-note" style={{ marginTop: 0 }}>Nothing yet. You’ll see it here when {first} opens it.</p>}
          {activity.slice(0, 12).map(a => {
            const detail = activityDetail(a)
            return (
              <div key={a.id} className="ew-row">
                <div><div style={{ fontWeight: 600 }}>{activityLabel(a.type)}</div>{detail && <div className="ew-note" style={{ margin: 0 }}>{detail}</div>}</div>
                <span style={{ fontSize: '12.5px', textAlign: 'right' }}>{new Date(a.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {new Date(a.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
              </div>
            )
          })}
        </div>
      )
    }

    if (cur === 'payments') {
      const depPreview = Math.round((depositType === 'flat' ? Math.min(parseFloat(depositValue) || 0, balance.finalTotal) : balance.finalTotal * ((parseFloat(depositValue) || 0) / 100)) * 100) / 100
      const depValid = Number.isFinite(parseFloat(depositValue)) && parseFloat(depositValue) > 0
      return (
        <div className="ew-pad">
          {balance.lineDiscountAmount > 0 && <div className="ew-row"><span>Item value</span><b>{fmt(balance.grossSubtotal)}</b></div>}
          {balance.lineDiscountAmount > 0 && <div className="ew-row"><span>Line savings</span><b style={{ color: 'var(--ew-teal)' }}>−{fmt(balance.lineDiscountAmount)}</b></div>}
          <div className="ew-row"><span>Subtotal</span><b>{fmt(balance.subtotal)}</b></div>
          {balance.discountAmount > 0 && (
            <div className="ew-row"><span>Discount{est!.discount_note ? ` · ${est!.discount_note}` : ''}</span>
              <b style={{ color: 'var(--ew-teal)', display: 'flex', alignItems: 'center', gap: '6px' }}>−{fmt(balance.discountAmount)}
                <button type="button" className="ew-ibtn" style={{ width: 32, height: 32 }} aria-label="Remove discount" onClick={clearDiscount} disabled={saving}><Trash2 size={14} /></button>
              </b>
            </div>
          )}
          {hasFullInvoiceDiscount && <div className="ew-warn">This discount removes the whole total. Change it before sending so {first} can pay.</div>}
          <div className="ew-row"><span style={{ color: 'var(--s-ink)', fontWeight: 700 }}>Total</span><b style={{ fontSize: '18px' }}>{fmt(balance.finalTotal)}</b></div>
          <div className="ew-row"><span>Paid so far</span><b>{fmt(balance.totalPaid)}</b></div>
          <div className="ew-row"><span style={{ color: 'var(--s-ink)', fontWeight: 700 }}>{balance.isPaidInFull ? 'Paid in full' : 'Still owed'}</span>
            <b style={{ color: balance.isPaidInFull ? '#22C55E' : 'var(--ew-gold)', fontSize: '18px' }}>{balance.isPaidInFull ? '✓' : fmt(balance.amountOwed)}</b>
          </div>

          <div className="ew-sub2">Deposit to book</div>
          {!depositOpen ? (
            <div className="ew-row"><span>{fmt(balance.suggestedDeposit)} {(!est!.deposit_type || !est!.deposit_value) ? '(50%)' : est!.deposit_type === 'percent' ? `(${est!.deposit_value}%)` : '(set amount)'}</span>
              <button type="button" className="ew-link" onClick={() => setDepositOpen(true)}>Change</button></div>
          ) : (
            <div className="ew-inline">
              <div className="ew-seg">
                {(['percent', 'flat'] as const).map(t => <button key={t} type="button" className={depositType === t ? 'on' : ''} onClick={() => setDepositType(t)}>{t === 'percent' ? '% of total' : 'Dollar amount'}</button>)}
              </div>
              {depositType === 'percent' && (
                <div className="ew-chips">
                  {DEPOSIT_PRESETS.map(pr => <button key={pr} type="button" className={Number(depositValue) === pr ? 'on' : ''} onClick={() => setDepositValue(String(pr))}>{pr}%</button>)}
                </div>
              )}
              <input type="number" inputMode="decimal" aria-label="Deposit" value={depositValue} placeholder={depositType === 'percent' ? 'Type a %' : '$'}
                onChange={e => setDepositValue(depositType === 'percent' && Number(e.target.value) > 100 ? '100' : e.target.value)} />
              <p className="ew-note" style={{ margin: 0 }}>Deposit would be <b style={{ color: 'var(--s-ink)' }}>{fmt(depPreview)}</b></p>
              <div className="ew-acts2">
                <button type="button" className="ew-btn" onClick={() => { setDepositOpen(false); setDepositType(est!.deposit_type === 'flat' ? 'flat' : 'percent'); setDepositValue(est!.deposit_value != null ? String(est!.deposit_value) : '50') }}>Cancel</button>
                <button type="button" className="ew-btn" onClick={resetDepositToDefault} disabled={saving}>Back to 50%</button>
                <button type="button" className="ew-btn pri" onClick={saveDeposit} disabled={saving || !depValid}>Save</button>
              </div>
            </div>
          )}

          <div className="ew-sub2">Discount on the whole estimate</div>
          {!discountOpen ? (
            <div className="ew-row"><span>{balance.discountAmount > 0 ? `${fmt(balance.discountAmount)} off` : 'None'}</span>
              <button type="button" className="ew-link" onClick={() => setDiscountOpen(true)}>{balance.discountAmount > 0 ? 'Change' : 'Add a discount'}</button></div>
          ) : (
            <div className="ew-inline">
              <div className="ew-seg">
                {(['percent', 'flat'] as const).map(t => <button key={t} type="button" className={discountType === t ? 'on' : ''} onClick={() => setDiscountType(t)}>{t === 'percent' ? '% off' : '$ off'}</button>)}
              </div>
              <input type="number" inputMode="decimal" aria-label="Discount" placeholder={discountType === 'percent' ? 'e.g. 10' : 'e.g. 50'} value={discountValue}
                onChange={e => setDiscountValue(discountType === 'percent' && Number(e.target.value) >= 100 ? '99' : e.target.value)} />
              <input type="text" aria-label="Reason" placeholder="Reason: birthday, friend, returning client…" value={discountNote} onChange={e => setDiscountNote(e.target.value)} />
              <p className="ew-note" style={{ margin: 0, color: discountWouldZeroInvoice ? 'var(--ew-gold)' : undefined }}>
                Discount would be <b>{fmt(discountPreview)}</b>{discountWouldZeroInvoice ? '. That’s the whole total, so it can’t be saved.' : '. Never comes off sourced items.'}
              </p>
              <div className="ew-acts2">
                <button type="button" className="ew-btn" onClick={() => setDiscountOpen(false)}>Cancel</button>
                <button type="button" className="ew-btn pri" onClick={saveDiscount} disabled={!canSaveDiscount}>Save</button>
              </div>
            </div>
          )}

          <div className="ew-sub2" style={{ display: 'flex', justifyContent: 'space-between' }}>Payments received
            {!paymentOpen && <button type="button" className="ew-link" onClick={() => setPaymentOpen(true)}>+ Record a payment</button>}
          </div>
          {paymentOpen && (
            <div className="ew-inline" style={{ marginBottom: 10 }}>
              <input type="number" inputMode="decimal" aria-label="Amount" placeholder="Amount $" value={paymentAmount} onChange={e => setPaymentAmount(e.target.value)} />
              <div className="ew-chips">
                {METHODS.map(m => <button key={m.id} type="button" className={paymentMethod === m.id ? 'on' : ''} onClick={() => setPaymentMethod(m.id)}>{m.label}</button>)}
              </div>
              <input type="text" aria-label="Note" placeholder="Note (only you see this)" value={paymentNote} onChange={e => setPaymentNote(e.target.value)} />
              <div className="ew-acts2">
                <button type="button" className="ew-btn" onClick={() => setPaymentOpen(false)}>Cancel</button>
                <button type="button" className="ew-btn pri" onClick={addPayment} disabled={saving || !(parseFloat(paymentAmount) > 0)}>Record payment</button>
              </div>
            </div>
          )}
          {payments.length === 0 && !paymentOpen && <p className="ew-note" style={{ marginTop: 0 }}>None yet. Card payments from {first}’s link show up here by themselves; record Zelle, cash or checks yourself.</p>}
          {payments.map(p => (
            <div key={p.id} className="ew-row" style={{ alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{p.method}{p.note ? ` · ${p.note}` : ''}</div>
                <div className="ew-note" style={{ margin: 0 }}>{new Date(p.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} ·{' '}
                  <button type="button" className="ew-link" style={{ fontSize: '13px' }} onClick={() => resendReceipt(p.id)} disabled={receiptSendingId === p.id}>
                    {receiptSendingId === p.id ? 'Sending…' : receiptSentId === p.id ? `✓ Sent to ${est!.client_email}` : 'Resend receipt'}
                  </button>
                  {receiptErrorId === p.id && <span style={{ color: '#E5484D' }}> Couldn’t send. Try again.</span>}
                </div>
              </div>
              <b style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>{fmt(Number(p.amount))}
                <button type="button" className="ew-ibtn" style={{ width: 32, height: 32 }} aria-label="Delete payment" onClick={() => deletePayment(p.id)} disabled={saving}><Trash2 size={14} /></button>
              </b>
            </div>
          ))}
        </div>
      )
    }

    // priced containers
    const sec = cur as EstimateSection
    const ls = linesOf(sec)
    const hasHourly = items.some(it => it.kind === 'hourly')
    const hasFee = items.some(it => it.kind === 'sourcing_fee')
    const sourcedItems = ls.filter(x => x.it.kind !== 'sourcing_fee')
    // Links typed into the details text (before the Link box existed).
    const pastedLinks = items.filter(it => !it.kind && !it.link && splitLinkFromText(it.description).link).length
    const moveLinks = (show: LinkShow) => persistItems(items.map(it => {
      if (it.kind || it.link) return it
      const { text, link } = splitLinkFromText(it.description)
      return link ? { ...it, description: text || undefined, link, linkShow: show } : it
    }))
    return (
      <>
        {pastedLinks > 0 && (
          <div className="ew-linkbanner">
            <b>{pastedLinks === 1 ? '1 link is' : `${pastedLinks} links are`} typed into item details</b>
            <span>{first} can&rsquo;t tap them there. Move each one into its item&rsquo;s Link box.</span>
            <div className="acts">
              <button type="button" className="ew-btn pri" onClick={() => moveLinks('button')}>Move and show as buttons</button>
              <button type="button" className="ew-btn" onClick={() => moveLinks('private')}>Move, only I see them</button>
            </div>
          </div>
        )}
        <div className="ew-lines">
          {sec === 'decor' && est!.package_name && (
            <div className="ew-line"><div><div className="n">{est!.package_name} Package</div><div className="legacy">From the old package builder{addOns.length ? ` · ${addOns.map(labelForAddOn).join(', ')}` : ''}</div></div><div /></div>
          )}
          {ls.length ? [...ls.filter(x => !x.it.kind), ...ls.filter(x => x.it.kind)].map(lineRow) : !(sec === 'decor' && est!.package_name) && (
            <div className="ew-empty">Nothing here yet. Add from your Price List or type your own.</div>
          )}
        </div>
        {sec === 'planning' && !hasHourly && (
          <button type="button" className="ew-add" onClick={() => {
            persistItems([...items, { label: 'Planning & Coordination', description: 'Shopping, vendor calls, delivery coordination and day-of logistics.', section: 'planning', kind: 'hourly', hours: DEFAULT_COORDINATION_HOURS, rate: DEFAULT_COORDINATION_RATE, price: 0 }])
          }}><Plus size={17} /> Add planning time ({DEFAULT_COORDINATION_HOURS} hrs × ${DEFAULT_COORDINATION_RATE})</button>
        )}
        {sec === 'sourced' && sourcedItems.length > 0 && !hasFee && (
          <button type="button" className="ew-add" onClick={() => {
            persistItems([...items, { label: 'Sourcing & Handling', description: 'Ordering, receiving, checking and bringing your sourced items.', section: 'sourced', kind: 'sourcing_fee', feeType: 'percent', feeValue: DEFAULT_SOURCING_FEE_PERCENT, price: 0 }])
          }}><Plus size={17} /> Add your sourcing fee ({DEFAULT_SOURCING_FEE_PERCENT}%)</button>
        )}
        <button type="button" className={`ew-add${sec === 'planning' && !hasHourly ? ' quiet' : ''}`} onClick={() => openAddItemSheet(sec)}>
          <Plus size={17} /> Add to {curWs.name}
        </button>
        {priceListNotice && <p className="ew-note" style={{ padding: '0 24px 12px', color: 'var(--ew-teal)' }}>✓ {priceListNotice}</p>}
      </>
    )
  }

  const nx = nextOf(cur)
  const canvas = (
    <div className="ew-box">
      <div className="ew-bhead">
        {dotFor(cur, 22)}
        <div className="mid">
          {stepIdx >= 0 && <div className="ew-stepno">Step {stepIdx + 1} of 6</div>}
          <h2>{curWs.name}</h2>
          <p>{cur === 'review' ? `Check it the way ${first} will see it, then send.` : curWs.hint}</p>
        </div>
        {PRICED.includes(cur as EstimateSection) && <div className="ew-stot"><b>{fmt(subOf(cur as EstimateSection))}</b><span>this section</span></div>}
      </div>
      {canvasBody()}
      {cur === 'review' ? (
        <div className="ew-bfoot">
          <span className="ew-hint">{emailSent ? `Sent to ${emailSent}.` : isSentOnce ? `${first} has the link. Sending again emails the newest version.` : `${first} gets an email with the link and a PDF.`}</span>
          <button type="button" className="ew-btn" onClick={openPreview}><Eye size={17} /> Preview as client</button>
          <button type="button" className="ew-btn pri" onClick={sendEmail} disabled={emailSending || !est.client_email}><Send size={17} /> {emailSending ? 'Sending…' : `${isSentOnce ? 'Send again' : 'Send'} to ${first}`}</button>
        </div>
      ) : cur === 'payments' ? null : (
        <div className="ew-bfoot steps">
          <span className="ew-hint">{saving ? <span className="ew-saving">Saving…</span> : cur === 'client' && detailsDirty ? 'Not saved yet.' : isReady(cur) ? 'Marked ready. Every change saves by itself.' : 'When this looks right, mark it ready.'}</span>
          {cur === 'client' && detailsDirty && <button type="button" className="ew-btn" onClick={saveDetails} disabled={saving || !dName.trim()}>Save</button>}
          {nx && <button type="button" className="ew-btn pri" onClick={markReadyAndNext}><Check size={17} /> Ready · Next: {wsOf(nx).name}</button>}
        </div>
      )}
    </div>
  )

  const shownSecs = PRICED.filter(s => subOf(s) > 0)
  const summary = (
    <div className="ew-card">
      <div>
        <h3 className="ew-h3" style={{ margin: 0 }}>Total</h3>
        <div className="ew-big">{fmt(balance.finalTotal)}</div>
        <div className="ew-prog">{STEPS.filter(s => isReady(s.id)).length} of 6 sections ready</div>
      </div>
      <div>
        <div className="ew-bar">{shownSecs.map(s => <i key={s} style={{ width: `${itemsTotal ? subOf(s) / itemsTotal * 100 : 0}%`, background: SEC_COLOR[s] }} />)}</div>
        <div className="ew-legend">{shownSecs.map(s => <div key={s}><em style={{ background: SEC_COLOR[s] }} />{wsOf(s).name}<b>{fmt(subOf(s))}</b></div>)}</div>
      </div>
      <div className="ew-rows">
        <div className="ew-row"><span>Deposit to book</span><b>{fmt(balance.suggestedDeposit)}</b></div>
        {balance.totalSavings > 0 && <div className="ew-row"><span>{first} saves</span><b>{fmt(balance.totalSavings)}</b></div>}
        {balance.totalPaid > 0 && <div className="ew-row"><span>{balance.isPaidInFull ? 'Paid in full' : 'Still owed'}</span><b>{balance.isPaidInFull ? '✓' : fmt(balance.amountOwed)}</b></div>}
      </div>
      <div className="ew-sumacts">
        <button type="button" className="ew-btn" onClick={openPreview}><Eye size={17} /> Preview as client</button>
        {cur !== 'review' && <button type="button" className="ew-btn pri" onClick={() => go('review')}><Send size={17} /> Review &amp; Send</button>}
      </div>
      <div className="ew-ver">Version {est.version ?? 1} · {isSentOnce ? 'sent' : 'not sent yet'}. Same link forever: changes show {first} what’s new.</div>
    </div>
  )

  const outline = (
    <nav className="ew-out" aria-label="Estimate sections">
      <h3 className="ew-h3">This estimate</h3>
      <div className="ew-list">
        {WS.map((w, wi) => (
          <div key={w.id} style={{ display: 'contents' }}>
            {wi === 6 && <h3 className="ew-h3 after ew-dnly">After it’s sent</h3>}
            <button type="button" className={`ew-step${cur === w.id ? ' on' : ''}${firstOpen === w.id ? ' next' : ''}`} onClick={() => go(w.id)}>
              {dotFor(w.id)}
              <span className="tx"><span className="t">{w.name}</span><span className="s">{firstOpen === w.id && phView === 'map' ? 'Up next · ' : ''}{stepState(w.id)}</span></span>
              {isReady(w.id) && w.id !== 'payments' ? <span className="ew-ok"><Check size={12} strokeWidth={3} /></span>
                : PRICED.includes(w.id as EstimateSection) ? <span className="r">{fmt(subOf(w.id as EstimateSection))}</span> : null}
              <ChevronRight size={16} className="chev" />
            </button>
          </div>
        ))}
      </div>
      <div className="ew-mapacts">
        {firstOpen && <button type="button" className="ew-btn pri" onClick={() => go(firstOpen)}>{firstOpen === 'review' ? 'Review & Send' : `Continue: ${wsOf(firstOpen).name}`} <ChevronRight size={17} /></button>}
        <button type="button" className="ew-btn" onClick={openPreview}><Eye size={17} /> Preview as client</button>
      </div>
    </nav>
  )

  // ---------- Add / edit item sheet ----------
  const sheetSec = newItemSection
  const itemSheet = itemSheetOpen && (
    <div className="ew-sheet ew-sheetroot" onClick={e => { if (e.target === e.currentTarget) resetItemForm() }}>
      <div className="in" role="dialog" aria-label={editingItemIndex !== null ? 'Edit item' : 'Add item'}>
        <h4>{editingItemIndex !== null ? 'Edit item' : `Add to ${wsOf(sheetSec).name}`}</h4>
        <p className="lead">{editingItemIndex !== null ? 'Change it, or move it to a different part of the estimate.' : 'It lands in this section, so it can’t end up in the wrong place.'}</p>

        {editingItemIndex === null && catalogItems.length > 0 && (() => {
          const inSec = catalogItems.filter(c => (c.section ?? 'decor') === sheetSec)
          const lib = libAll || inSec.length === 0 ? catalogItems : inSec
          return (
            <>
              <div className="ew-sub2">From your Price List{!libAll && inSec.length > 0 ? ` · ${wsOf(sheetSec).short}` : ''}</div>
              <div className="ew-lib">
                {lib.map(c => (
                  <button key={c.id} type="button" className={newItemCatalogId === c.id ? 'on' : ''} onClick={() => selectCatalogItem(newItemCatalogId === c.id ? '' : c.id)}>
                    <i className="th" style={c.photo_url ? undefined : { background: 'var(--ew-ink-soft)' }}>{c.photo_url && <img src={c.photo_url} alt="" loading="lazy" />}</i>
                    <span className="tx">{c.label}{c.description && <small>{c.description}</small>}</span>
                    <b style={{ whiteSpace: 'nowrap' }}>{priceLine(c)}</b>
                  </button>
                ))}
              </div>
              {inSec.length > 0 && inSec.length < catalogItems.length && (
                <button type="button" className="ew-link" style={{ marginTop: 8 }} onClick={() => setLibAll(v => !v)}>{libAll ? `Only ${wsOf(sheetSec).short} items` : 'Show everything in my Price List'}</button>
              )}
              {selectedCatalogItem && selectedCatalogItem.options?.length > 0 && (
                <>
                  <div className="ew-sub2">Pick a size</div>
                  <div className="ew-chips">
                    {selectedCatalogItem.options.map(o => (
                      <button key={o.label} type="button" className={newItemSize === o.label ? 'on' : ''} onClick={() => chooseSize(o.label)}>{o.label} · {fmt(Number(o.price))}</button>
                    ))}
                  </div>
                </>
              )}
              <div className="ew-sub2">{newItemCatalogId ? 'Check the details' : 'Or type your own'}</div>
            </>
          )
        })()}

        <div className="ew-fields" style={{ padding: 0 }}>
          <div className="ew-f wide"><label htmlFor="it-n">Item</label><input id="it-n" value={newItemLabel} placeholder="What is it?" onChange={e => setNewItemLabel(e.target.value)} /></div>
          <div className="ew-f wide"><label htmlFor="it-d">Details {first} sees (optional)</label><textarea id="it-d" style={{ minHeight: 70 }} value={newItemDescription} onChange={e => setNewItemDescription(e.target.value)} /></div>
          {selectedCatalogItem?.pricing_type === 'per_unit' && (
            <div className="ew-f wide"><label htmlFor="it-q">How many {selectedCatalogItem.unit} (${selectedCatalogItem.price} each)</label><input id="it-q" type="number" inputMode="decimal" value={newItemQty} onChange={e => updateQty(e.target.value)} /></div>
          )}
          <div className="ew-f"><label htmlFor="it-p">{sheetSec === 'sourced' ? 'Your cost' : 'Full price'}</label><input id="it-p" type="number" inputMode="decimal" placeholder="$" value={newItemPrice} onChange={e => setNewItemPrice(e.target.value)} /></div>
          <div className="ew-f"><label htmlFor="it-o">Discount ({newItemDiscType === 'percent' ? '% off' : '$ off'})</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input id="it-o" type="number" inputMode="decimal" placeholder="0" value={newItemDiscValue} onChange={e => setNewItemDiscValue(e.target.value)} />
              <button type="button" className="ew-btn" style={{ minWidth: 52, padding: '0 10px' }} onClick={() => setNewItemDiscType(t => t === 'percent' ? 'flat' : 'percent')} aria-label="Switch between percent and dollars">{newItemDiscType === 'percent' ? '%' : '$'}</button>
            </div>
          </div>
          {itemFormDiscValue > 0 && (
            <div className="ew-f wide"><label htmlFor="it-r">Reason {first} sees</label><input id="it-r" placeholder="First-time client, package deal…" value={newItemDiscNote} onChange={e => setNewItemDiscNote(e.target.value)} /></div>
          )}
        </div>
        <div className="ew-fields" style={{ padding: 0 }}>
          <div className="ew-f wide"><label htmlFor="it-l">Link (optional)</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input id="it-l" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="Paste a link: Amazon, a venue, a vendor…" value={newItemLink} onChange={e => setNewItemLink(e.target.value)} />
              {formLink && <a className="ew-btn" style={{ padding: '0 12px', display: 'inline-flex', alignItems: 'center', gap: 4, textDecoration: 'none' }} href={formLink} target="_blank" rel="noopener noreferrer">Open <ExternalLink size={14} /></a>}
            </div>
          </div>
        </div>
        {newItemLink.trim() && !formLink && <p className="ew-note" style={{ color: 'var(--ew-danger, #b42318)' }}>That doesn&rsquo;t look like a web address. Copy it again from the page.</p>}
        {formLink && (
          <>
            <div className="ew-sub2">How {first} sees it</div>
            <div className="ew-chips">
              {LINK_SHOW_OPTIONS.map(o => (
                <button key={o.id} type="button" className={newItemLinkShow === o.id ? 'on' : ''} onClick={() => setNewItemLinkShow(o.id)}>{o.label}</button>
              ))}
            </div>
            <p className="ew-note">{newItemLinkShow === 'button' ? `${first} sees a “${linkButtonText(formLink)}” button.` : newItemLinkShow === 'text' ? `${first} sees a small “${linkTextLabel(formLink)}” link.` : `Only you see it. ${first} sees the item without the link.`}</p>
          </>
        )}
        {itemFormDiscValue > 0 && itemFormList > 0 && <p className="ew-note" style={{ color: 'var(--ew-teal)', fontWeight: 600 }}>{fmt(itemFormList)} · {newItemDiscType === 'percent' ? `${itemFormDiscValue}% off` : `${fmt(itemFormDiscValue)} off`} · {first} pays {fmt(itemFormNet)}</p>}

        <div className="ew-sub2">Part of the estimate</div>
        <div className="ew-chips">
          {ESTIMATE_SECTIONS.map(s => (
            <button key={s.id} type="button" className={sheetSec === s.id ? 'on' : ''} onClick={() => setNewItemSection(s.id)}><em style={{ background: SEC_COLOR[s.id] }} />{s.short}</button>
          ))}
        </div>
        {sheetSec === 'sourced' && <p className="ew-note">Enter your cost. Your sourcing fee goes on top, and estimate-wide discounts never come off these.</p>}

        {!newItemCatalogId && sheetSec !== 'sourced' && editingItemIndex === null && (
          <button type="button" className={`ew-check${saveToPriceList ? ' on' : ''}`} onClick={() => setSaveToPriceList(v => !v)}>
            <i>{saveToPriceList && <Check size={14} />}</i> Also save to my Price List for next time
          </button>
        )}

        <div className="foot">
          {editingItemIndex !== null
            ? <button type="button" className="ew-btn danger" onClick={() => removeCustomItem(editingItemIndex)}>Remove</button>
            : <button type="button" className="ew-btn" onClick={resetItemForm}>Cancel</button>}
          <button type="button" className="ew-btn pri" onClick={() => {
            const moved = editingItemIndex !== null && sectionOf(selCustomItems[editingItemIndex]) !== newItemSection
            const target = wsOf(newItemSection).short
            saveItem()
            if (moved) flash(`Moved to ${target}`)
          }} disabled={!newItemLabel.trim() || !newItemPrice}>{editingItemIndex !== null ? 'Save' : 'Add'}</button>
        </div>
      </div>
    </div>
  )

  // ---------- More (⋯) ----------
  const moreSheet = moreOpen && (
    <div className="ew-sheet ew-sheetroot" onClick={e => { if (e.target === e.currentTarget) { setMoreOpen(false); setDeleteConfirming(false) } }}>
      <div className="in" role="dialog" aria-label="More">
        <h4>{est.client_name}</h4>
        <p className="lead">{[eventLabel, `${statusWord} · Version ${est.version ?? 1}`].filter(Boolean).join(' · ')}</p>
        <div style={{ display: 'grid', gap: 8 }}>
          <a className="ew-btn" href={studioPreviewUrl} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> Open {first}’s page in a new tab</a>
          <a className="ew-btn" href={`/api/studio/estimates/${est.id}/pdf`} target="_blank" rel="noopener noreferrer"><Download size={16} /> Download the PDF</a>
          <button type="button" className="ew-btn" onClick={duplicateEstimate} disabled={duplicating}><Files size={16} /> {duplicating ? 'Making a copy…' : 'Duplicate as a new estimate'}</button>
        </div>
        <div className="ew-sub2">Appearance</div>
        <AppearanceSwitch />
        <div className="ew-sub2">Delete</div>
        {!deleteConfirming ? (
          <button type="button" className="ew-btn danger" style={{ width: '100%' }} onClick={() => { setDeleteConfirming(true); setDeleteError(null) }}><Trash2 size={16} /> Delete this estimate</button>
        ) : (
          <div className="ew-inline">
            <p style={{ margin: 0 }}>Move {est.client_name}’s estimate to Trash? You can restore it from the Trash tab.</p>
            <div className="ew-acts2">
              <button type="button" className="ew-btn" onClick={() => setDeleteConfirming(false)} disabled={deleting}>Keep it</button>
              <button type="button" className="ew-btn danger" onClick={deleteEstimate} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete'}</button>
            </div>
          </div>
        )}
        {deleteError && <p className="ew-note" style={{ color: '#E5484D' }}>{deleteError}</p>}
        <div className="foot"><button type="button" className="ew-btn" onClick={() => { setMoreOpen(false); setDeleteConfirming(false) }}>Close</button></div>
      </div>
    </div>
  )

  // ---------- Preview as client (full screen) ----------
  const preview = pv && (
    <div className="ew-pv" role="dialog" aria-label="Client preview">
      <div className="ew-pvbar">
        <div className="ttl">What {first} sees<span>Exactly as {first} will get it</span></div>
        <div className="ew-seg">
          {([['email', 'Email', Mail], ['page', 'Estimate page', FileText], ['pdf', 'PDF', Download]] as const).map(([v, l, I]) => (
            <button key={v} type="button" className={pv.tab === v ? 'on' : ''} onClick={() => setPv({ ...pv, tab: v })}><I size={15} />{v === 'page' ? <><span className="ew-dnly">{l}</span><span className="ew-ponly">Page</span></> : l}</button>
          ))}
        </div>
        <div className="ew-seg devseg">
          {([['phone', 'Phone', Smartphone], ['computer', 'Computer', Laptop]] as const).map(([v, l, I]) => (
            <button key={v} type="button" className={pv.dev === v ? 'on' : ''} onClick={() => setPv({ ...pv, dev: v })}><I size={15} />{l}</button>
          ))}
        </div>
        <button type="button" className="ew-btn pri end" onClick={() => setPv(null)}>Done</button>
      </div>
      <div className="ew-pvstage">
        <div className={`ew-frame ${pv.dev}`}>
          {pv.dev === 'computer' && <div className="ew-browser"><i /><i /><i /><span>{pv.tab === 'email' ? 'Mail · Inbox' : pv.tab === 'pdf' ? 'Estimate PDF' : shareUrl.replace(/^https?:\/\//, '')}</span></div>}
          {pv.tab === 'email' && (
            <>
              <div className="ew-mailhd">
                <div className="from"><span className="av">M</span><div><b>Monica at Blue Luna Events</b><div className="meta">to {emailPv?.to ?? est.client_email ?? first} · when you send it</div></div></div>
                <div className="subj">{emailPv?.subject ?? '…'}</div>
                <span className="ew-att"><b>PDF</b>{`blue-luna-estimate-${est.client_name.replace(/\s+/g, '-').toLowerCase()}.pdf`}</span>
              </div>
              {emailPv ? <iframe key={`e${pv.n}`} title="Email preview" srcDoc={emailPv.html} sandbox="" /> : <div className="ew-pvload">Loading the email…</div>}
            </>
          )}
          {pv.tab === 'page' && <iframe key={`p${pv.n}`} title="Estimate page preview" src={studioPreviewUrl} />}
          {pv.tab === 'pdf' && <iframe key={`f${pv.n}`} title="PDF preview" src={`/api/studio/estimates/${est.id}/pdf`} />}
        </div>
        <div className="ew-pvtip">
          {pv.tab === 'email' ? `The email ${first} gets, with the PDF attached. Nothing is sent from here.`
            : pv.tab === 'pdf' ? <>The PDF attached to the email. <a href={`/api/studio/estimates/${est.id}/pdf`} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--ew-teal)' }}>Open it full size</a></>
            : `The page ${first}’s link opens. Opening it here doesn’t count as ${first} viewing it.`}
        </div>
      </div>
    </div>
  )

  const inSec = phView === 'sec'
  return (
    <div className={`ew ${inSec ? 'sec' : 'map'}`}>
      <header className="ew-top">
        {inSec
          ? <button type="button" className="ew-back" onClick={() => { setPhView('map'); window.scrollTo(0, 0) }}><ChevronLeft size={20} />Sections</button>
          : <Link href={backHref} className="ew-back"><ChevronLeft size={20} />Estimates</Link>}
        <div className="ew-ttl">
          <Link href={backHref} className="ew-crumb"><ChevronLeft size={14} /> Estimates</Link>
          <h1>{inSec && <span className="ew-ph">{curWs.name}</span>}<span className={inSec ? 'ew-dk' : ''}>{est.client_name}{eventLabel ? ` · ${eventLabel}` : ''}</span></h1>
          <div className="ew-sub">{inSec ? `${est.client_name}${eventLabel ? ` · ${eventLabel}` : ''}` : `${est.event_date ? new Date(est.event_date + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) + ' · ' : ''}${statusWord}`}</div>
        </div>
        <span className="ew-pill">{statusWord} · Version {est.version ?? 1}</span>
        <div className="ew-acts">
          <button type="button" className="ew-btn ew-dnly" onClick={openPreview}><Eye size={17} /> Preview as client</button>
          <button type="button" className="ew-ibtn ew-ponly" aria-label="Preview as client" onClick={openPreview}><Eye size={20} /></button>
          <button type="button" className="ew-ibtn" aria-label="More" onClick={() => setMoreOpen(true)}><MoreHorizontal size={20} /></button>
        </div>
      </header>

      {showDuplicatedBanner && (
        <div className="ew-warn" style={{ margin: '14px max(3cqi, 16px) 0', display: 'flex', gap: 10, justifyContent: 'space-between', color: 'var(--s-ink)', background: 'var(--ew-teal-soft)' }}>
          <span><b>This is a new, separate copy.</b> The original estimate is untouched.</span>
          <button type="button" className="ew-ibtn" style={{ width: 28, height: 28 }} aria-label="Dismiss" onClick={() => setShowDuplicatedBanner(false)}><X size={14} /></button>
        </div>
      )}

      <div className="ew-ws">
        {outline}
        <section className="ew-can" id="ew-can">{canvas}</section>
        <aside className="ew-sum">{summary}</aside>
      </div>

      <div className="ew-pbar">
        {cur === 'review'
          ? <>
              <button type="button" className="ew-btn sq" aria-label="Preview as client" onClick={openPreview}><Eye size={20} /></button>
              <button type="button" className="ew-btn pri" onClick={sendEmail} disabled={emailSending || !est.client_email}><Send size={18} /> {emailSending ? 'Sending…' : `${isSentOnce ? 'Send again' : 'Send'} to ${first}`}</button>
            </>
          : <>
              <div className="tt">Total<b>{fmt(balance.finalTotal)}</b></div>
              {nx
                ? <button type="button" className="ew-btn pri" onClick={markReadyAndNext}>Ready · Next: {wsOf(nx).short} <ChevronRight size={18} /></button>
                : <button type="button" className="ew-btn" onClick={() => { setPhView('map'); window.scrollTo(0, 0) }}>Back to sections</button>}
            </>}
      </div>

      {itemSheet}
      {moreSheet}
      {preview}
      {toast && <div className="ew-toast" role="status">{toast}</div>}
    </div>
  )
}
