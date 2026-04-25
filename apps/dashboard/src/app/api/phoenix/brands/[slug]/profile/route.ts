import { NextRequest } from 'next/server'
import { phoenixProxy, validateBrandParam } from '@/lib/phoenix-proxy'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile`)
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid
  return phoenixProxy(request, `/api/brands/${slug}/profile`, { minRole: 'operator' })
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params
  const invalid = validateBrandParam(slug)
  if (invalid) return invalid

  const { searchParams } = new URL(request.url)
  const section = searchParams.get('section')
  if (!section) {
    return phoenixProxy(request, `/api/brands/${slug}/profile`, { minRole: 'operator' })
  }
  return phoenixProxy(request, `/api/brands/${slug}/profile/${section}`, { minRole: 'operator' })
}
