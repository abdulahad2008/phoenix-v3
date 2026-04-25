import { NextRequest } from 'next/server'
import { phoenixProxy, validateConversationId } from '@/lib/phoenix-proxy'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const invalid = validateConversationId(id)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/conversations/${id}/takeover`, { minRole: 'operator' })
}
