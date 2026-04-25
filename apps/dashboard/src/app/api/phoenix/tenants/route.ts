import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { getDatabase, logAuditEvent } from '@/lib/db'
import { logger } from '@/lib/logger'

/**
 * GET /api/phoenix/tenants — list all tenants (organizations)
 */
export async function GET(request: NextRequest) {
  const auth = requireRole(request, 'admin')
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })

  const db = getDatabase()
  const tenants = db.prepare('SELECT * FROM tenants ORDER BY created_at DESC').all()
  return NextResponse.json({ tenants })
}

/**
 * POST /api/phoenix/tenants — create a DB-only tenant (no OS user)
 * For Docker deployments where OS user creation is not possible.
 */
export async function POST(request: NextRequest) {
  const auth = requireRole(request, 'admin')
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status })

  let body: any
  try { body = await request.json() } catch {
    return NextResponse.json({ error: 'Request body required' }, { status: 400 })
  }

  const slug = String(body.slug || body.username || '').trim().toLowerCase()
  const displayName = String(body.display_name || '').trim()

  if (!/^[a-z][a-z0-9_-]{1,30}[a-z0-9]$/.test(slug)) {
    return NextResponse.json({ error: 'Invalid slug. Use lowercase letters, numbers, dashes (3-32 chars).' }, { status: 400 })
  }
  if (!displayName) {
    return NextResponse.json({ error: 'display_name is required' }, { status: 400 })
  }

  const db = getDatabase()

  const existing = db.prepare('SELECT id FROM tenants WHERE slug = ?').get(slug) as any
  if (existing) {
    return NextResponse.json({ error: 'Organization already exists' }, { status: 409 })
  }

  try {
    const result = db.prepare(`
      INSERT INTO tenants (slug, display_name, linux_user, plan_tier, status, openclaw_home, workspace_root, gateway_port, dashboard_port, config, created_by, owner_gateway)
      VALUES (?, ?, ?, 'docker', 'active', '', '', NULL, NULL, '{}', ?, 'local')
    `).run(slug, displayName, slug, auth.user.username || 'admin')

    const tenantId = Number(result.lastInsertRowid)

    logAuditEvent({
      action: 'tenant_docker_created',
      actor: auth.user.username || 'admin',
      target_type: 'tenant',
      target_id: tenantId,
      detail: { slug, display_name: displayName, mode: 'docker' },
    })

    const tenant = db.prepare('SELECT * FROM tenants WHERE id = ?').get(tenantId)

    logger.info({ tenantId, slug }, 'Docker tenant created')
    return NextResponse.json(tenant, { status: 201 })
  } catch (error) {
    logger.error({ err: error }, 'Failed to create tenant')
    return NextResponse.json({ error: 'Failed to create organization' }, { status: 500 })
  }
}
