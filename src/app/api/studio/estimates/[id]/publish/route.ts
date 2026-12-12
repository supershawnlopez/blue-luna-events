import { NextRequest, NextResponse } from 'next/server'
import { serverClient } from '@/lib/supabase'
import { publishVersion } from '@/lib/estimateVersions'

export const dynamic = 'force-dynamic'

// Monica copied the client link: record this as what the client now sees.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const result = await publishVersion(serverClient(), params.id)
  if (!result) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(result)
}
