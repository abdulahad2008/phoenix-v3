import { NextRequest } from 'next/server'
import { phoenixProxy } from '@/lib/phoenix-proxy'

export async function GET(request: NextRequest) {
  return phoenixProxy(request, '/api/analytics/cost')
}
