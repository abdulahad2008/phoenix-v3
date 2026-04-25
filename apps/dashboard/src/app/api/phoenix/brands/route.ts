import { NextRequest } from 'next/server'
import { phoenixProxy } from '@/lib/phoenix-proxy'

export async function GET(request: NextRequest) {
  return phoenixProxy(request, '/api/brands')
}

export async function POST(request: NextRequest) {
  return phoenixProxy(request, '/api/brands', { minRole: 'operator' })
}
