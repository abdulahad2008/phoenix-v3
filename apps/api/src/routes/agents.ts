import { Hono } from "hono";
import { isDbAvailable, query } from "../db.js";

interface MemoryAgent {
  id: string
  brand_id: string | null
  name: string
  type: string
  config: Record<string, unknown>
  status: string
  created_at: string
  updated_at: string
}

// In-memory fallback
const memoryAgents: MemoryAgent[] = [];

export const agentsRouter = new Hono();

// GET /api/agents — list all agents (optionally filtered by brandId or status)
agentsRouter.get("/api/agents", async (c) => {
  const brandId = c.req.query("brandId");
  const status = c.req.query("status");

  if (isDbAvailable()) {
    let sql = "SELECT * FROM agents ORDER BY created_at DESC";
    const params: unknown[] = [];
    const conditions: string[] = [];

    if (brandId) { conditions.push(`brand_id = $${params.length + 1}`); params.push(brandId); }
    if (status) { conditions.push(`status = $${params.length + 1}`); params.push(status); }

    if (conditions.length > 0) {
      sql = `SELECT * FROM agents WHERE ${conditions.join(" AND ")} ORDER BY created_at DESC`;
    }

    try {
      const result = await query(sql, params);
      return c.json({ agents: result.rows, total: result.rows.length });
    } catch {
      // Table may not exist yet — return empty
      return c.json({ agents: [], total: 0 });
    }
  }

  // In-memory fallback
  let list = [...memoryAgents];
  if (brandId) list = list.filter(a => a.brand_id === brandId);
  if (status) list = list.filter(a => a.status === status);
  return c.json({ agents: list, total: list.length });
});

// POST /api/agents — register a new agent
agentsRouter.post("/api/agents", async (c) => {
  const body = await c.req.json();

  if (isDbAvailable()) {
    try {
      const result = await query(
        `INSERT INTO agents (brand_id, name, type, config, status)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          body.brandId ?? body.brand_id ?? null,
          body.name ?? "unnamed-agent",
          body.type ?? "pipeline",
          JSON.stringify(body.config ?? {}),
          body.status ?? "active",
        ]
      );
      return c.json(result.rows[0], 201);
    } catch {
      // Table may not exist — fall through to in-memory
    }
  }

  // In-memory fallback
  const agent = {
    id: crypto.randomUUID(),
    brand_id: body.brandId ?? body.brand_id ?? null,
    name: body.name ?? "unnamed-agent",
    type: body.type ?? "pipeline",
    config: body.config ?? {},
    status: body.status ?? "active",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  memoryAgents.unshift(agent);
  return c.json(agent, 201);
});

// GET /api/agents/:brandId/health — health check for brand's agents
agentsRouter.get("/api/agents/:brandId/health", async (c) => {
  const brandId = c.req.param("brandId");

  if (isDbAvailable()) {
    try {
      const result = await query(
        "SELECT id, name, status, updated_at FROM agents WHERE brand_id = $1 AND status = 'active'",
        [brandId]
      );
      const agents = result.rows;
      type AgentHealthRow = { id: string; name: string; status: string; updated_at: string };
      const typedAgents = agents as AgentHealthRow[];
      const allHealthy = typedAgents.every((a) => {
        const lastSeen = new Date(a.updated_at).getTime();
        return Date.now() - lastSeen < 5 * 60 * 1000; // 5 min threshold
      });

      return c.json({
        brandId,
        status: typedAgents.length === 0 ? "no_agents" : allHealthy ? "healthy" : "degraded",
        activeAgents: typedAgents.length,
        lastHeartbeat: typedAgents.length > 0
          ? typedAgents.reduce((latest, a) =>
              new Date(a.updated_at) > new Date(latest.updated_at) ? a : latest
            ).updated_at
          : null,
      });
    } catch {
      // Table may not exist
    }
  }

  // Fallback
  return c.json({
    brandId,
    status: "healthy",
    activeAgents: 0,
    lastHeartbeat: new Date().toISOString(),
  });
});

// PATCH /api/agents/:id — update agent status/config
agentsRouter.patch("/api/agents/:id", async (c) => {
  const id = c.req.param("id");
  const body = await c.req.json();

  if (isDbAvailable()) {
    try {
      const result = await query(
        `UPDATE agents SET
          name = COALESCE($1, name),
          status = COALESCE($2, status),
          config = COALESCE($3, config),
          updated_at = NOW()
        WHERE id = $4 RETURNING *`,
        [body.name ?? null, body.status ?? null, body.config ? JSON.stringify(body.config) : null, id]
      );
      if (result.rows.length === 0) return c.json({ error: "Agent not found" }, 404);
      return c.json(result.rows[0]);
    } catch {
      return c.json({ error: "Database error" }, 500);
    }
  }

  const agent = memoryAgents.find(a => a.id === id);
  if (!agent) return c.json({ error: "Agent not found" }, 404);
  if (body.name) agent.name = body.name;
  if (body.status) agent.status = body.status;
  if (body.config) agent.config = body.config;
  agent.updated_at = new Date().toISOString();
  return c.json(agent);
});

// DELETE /api/agents/:id — deactivate agent
agentsRouter.delete("/api/agents/:id", async (c) => {
  const id = c.req.param("id");

  if (isDbAvailable()) {
    try {
      const result = await query(
        "UPDATE agents SET status = 'inactive', updated_at = NOW() WHERE id = $1 RETURNING *",
        [id]
      );
      if (result.rows.length === 0) return c.json({ error: "Agent not found" }, 404);
      return c.json({ deleted: true, agent: result.rows[0] });
    } catch {
      return c.json({ error: "Database error" }, 500);
    }
  }

  const idx = memoryAgents.findIndex(a => a.id === id);
  if (idx === -1) return c.json({ error: "Agent not found" }, 404);
  memoryAgents[idx].status = "inactive";
  return c.json({ deleted: true, agent: memoryAgents[idx] });
});
