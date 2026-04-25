import { NextRequest } from 'next/server'
import { phoenixProxy, withQuery } from '@/lib/phoenix-proxy'

export async function GET(request: NextRequest) {
  return phoenixProxy(request, withQuery('/api/conversations', request))
}

export async function POST(request: NextRequest) {
  return phoenixProxy(request, '/api/conversations', { minRole: 'operator' })
}
