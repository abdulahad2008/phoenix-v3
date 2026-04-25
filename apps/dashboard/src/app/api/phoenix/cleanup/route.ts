import { NextRequest } from 'next/server'
import { phoenixProxy } from '@/lib/phoenix-proxy'

export async function POST(request: NextRequest) {
  return phoenixProxy(request, '/api/cleanup', { minRole: 'admin' })
}
