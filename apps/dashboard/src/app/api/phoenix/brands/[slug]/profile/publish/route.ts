import { NextRequest } from 'next/server'
import { phoenixProxy, validateBrandParam } from '@/lib/phoenix-proxy'

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile/publish`, { minRole: 'operator' })
}
