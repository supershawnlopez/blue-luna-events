import type { SupabaseClient } from '@supabase/supabase-js'
import { computeLinePrice, customItemsNetTotal, type CustomItem } from './estimateBalance'

// Estimate updates keep the SAME client link (2026-12-12, Estimate Editor 2.0).
// When Monica sends (email, or copies the link) after changing lines, the
// estimate becomes "Version N" with a short plain-English list of what changed.

export type VersionEntry = { version: number; at: string; total: number; changes: string[] }

function money(n: number) {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`
}

function key(it: CustomItem) {
  return it.kind ? `kind:${it.kind}` : `label:${it.label.trim().toLowerCase()}`
}

export function diffItems(prev: CustomItem[], next: CustomItem[]): string[] {
  const changes: string[] = []
  const before = new Map(prev.map(it => [key(it), it]))
  const after = new Map(next.map(it => [key(it), it]))
  for (const [k, it] of Array.from(after)) {
    const old = before.get(k)
    if (!old) { changes.push(`Added ${it.label}`); continue }
    if (it.kind === 'hourly' && Number(old.hours) !== Number(it.hours)) {
      changes.push(`${it.label}: ${Number(old.hours)} → ${Number(it.hours)} hours`)
      continue
    }
    const a = computeLinePrice(old), b = computeLinePrice(it)
    if (a !== b) changes.push(`${it.label}: ${money(a)} → ${money(b)}`)
    else if ((old.description ?? '') !== (it.description ?? '')) changes.push(`Updated details: ${it.label}`)
  }
  for (const [k, it] of Array.from(before)) if (!after.has(k)) changes.push(`Removed ${it.label}`)
  return changes
}

// Call right before the client gets the link. First call just records what was
// sent; later calls bump the version only if the lines actually changed.
export async function publishVersion(supabase: SupabaseClient, estimateId: string) {
  const { data: est } = await supabase
    .from('estimates')
    .select('custom_items, sent_snapshot, version, version_history')
    .eq('id', estimateId)
    .single()
  if (!est) return null
  const items: CustomItem[] = est.custom_items ?? []
  if (!est.sent_snapshot) {
    await supabase.from('estimates').update({ sent_snapshot: items }).eq('id', estimateId)
    return { version: est.version ?? 1, changed: false }
  }
  const changes = diffItems(est.sent_snapshot as CustomItem[], items)
  if (changes.length === 0) return { version: est.version ?? 1, changed: false }
  const version = (est.version ?? 1) + 1
  const history: VersionEntry[] = [
    ...((est.version_history as VersionEntry[]) ?? []),
    { version, at: new Date().toISOString(), total: customItemsNetTotal(items), changes },
  ]
  await supabase.from('estimates').update({ version, version_history: history, sent_snapshot: items }).eq('id', estimateId)
  return { version, changed: true, changes }
}
