// Servicio de analítica de grafo, bolsa de proyectos y cotizador público
import { badRequest } from '../utils/errors.js';
import { assertDeveloperApproved } from '../policies/roles.js';
import { defaultUrlTokens } from '../security/urlTokens.js';

// ---- Conversión a formato {nodes, links} para el visor del grafo ----
// Solo se exponen campos seguros (nunca passwordHash ni correos).
function nodeView(n) {
  const label = n._labels.find((l) => l !== 'User') || n._labels[0];
  const name = n.title || n.name || n.key || n.url || 'nodo';
  const key = n.id ?? (n._labels.includes('Phase') ? n.key : n.name);
  return { id: n._id, key, label, name };
}

function collect(rows) {
  const nodes = new Map();
  const links = new Map();
  const addNode = (n) => nodes.set(n._id, nodeView(n));
  const addRel = (r) => links.set(r._id, { id: r._id, source: r._start, target: r._end, type: r._type });
  for (const row of rows) {
    if (row.path) {
      addNode(row.path.start);
      for (const s of row.path.segments) {
        addNode(s.start);
        addNode(s.end);
        addRel(s.rel);
      }
    } else {
      addNode(row.n);
      addNode(row.m);
      addRel(row.r);
    }
  }
  return { nodes: [...nodes.values()], links: [...links.values()] };
}

// Cotizador público (lead magnet): estimación orientativa sin tocar la BD
const BASE = { web: 18000, movil: 35000, ecommerce: 40000, sistema: 50000, automatizacion: 15000 };
const EXTRA = {
  login: 4000,
  pagos: 9000,
  panelAdmin: 12000,
  api: 8000,
  chat: 7000,
  reportes: 6000,
  multiIdioma: 5000,
};

export function estimate({ type, features = [], urgency = 'normal' }) {
  const base = BASE[type] ?? 20000;
  const extras = features.reduce((sum, f) => sum + (EXTRA[f] ?? 0), 0);
  const factor = urgency === 'urgente' ? 1.3 : 1;
  const total = Math.round((base + extras) * factor);
  const weeks = Math.max(2, Math.round((base + extras) / 9000));
  return { min: Math.round(total * 0.85), max: Math.round(total * 1.2), weeks };
}

export function createAnalyticsService({
  analyticsRepo,
  userRepo = null,
  urlTokens = defaultUrlTokens,
} = {}) {
  async function resolveApprovedDevId(devOrId) {
    const devId = typeof devOrId === 'string' ? devOrId : devOrId?.id ?? devOrId?.sub;
    if (userRepo?.findById && devId) {
      const dbUser = await userRepo.findById(devId);
      if (dbUser) {
        const status = dbUser.user ? dbUser.user.status : dbUser.status;
        assertDeveloperApproved({ status });
        return devId;
      }
    }
    if (typeof devOrId === 'object' && devOrId !== null) {
      assertDeveloperApproved(devOrId);
    }
    return devId;
  }

  function attachRefs(rows, uid) {
    if (!Array.isArray(rows) || !uid || !urlTokens?.sign) return rows;
    return rows.map((row) => {
      if (!row || typeof row !== 'object') return row;
      if (row.project?.id) {
        const ref = urlTokens.sign({ pid: row.project.id, uid });
        return {
          ...row,
          ref,
          project: { ...row.project, ref },
        };
      }
      if (row.id) {
        const ref = urlTokens.sign({ pid: row.id, uid });
        return { ...row, ref };
      }
      return row;
    });
  }

  async function recommendedBounties(devOrId) {
    const devId = await resolveApprovedDevId(devOrId);
    const rows = await analyticsRepo.recommendedBounties(devId);
    return attachRefs(rows, devId);
  }

  async function collaborative(devOrId) {
    const devId = await resolveApprovedDevId(devOrId);
    const rows = await analyticsRepo.collaborative(devId);
    return attachRefs(rows, devId);
  }

  async function skillGap(devOrId) {
    const devId = await resolveApprovedDevId(devOrId);
    return analyticsRepo.skillGap(devId);
  }

  const bottlenecks = () => analyticsRepo.bottlenecks();
  const topDevelopers = () => analyticsRepo.topDevelopers();
  const profitability = () => analyticsRepo.profitability();
  const publicStats = () => analyticsRepo.publicStats();

  async function neighborhood(id, depth = 2) {
    const d = Number(depth);
    if (!Number.isInteger(d) || d < 1 || d > 3) throw badRequest('La profundidad debe ser 1, 2 o 3');
    return collect(await analyticsRepo.neighborhood(id, d));
  }

  const overview = async () => collect(await analyticsRepo.overview());

  async function connectionPath(from, to) {
    const rows = await analyticsRepo.connectionPath(from, to);
    const graph = collect(rows);
    const path = rows[0]?.path;
    const steps = path ? [path.start, ...path.segments.map((s) => s.end)].map((n) => nodeView(n).name) : [];
    return { ...graph, steps, hops: path ? path.segments.length : null };
  }

  return {
    recommendedBounties,
    collaborative,
    skillGap,
    bottlenecks,
    topDevelopers,
    profitability,
    publicStats,
    neighborhood,
    overview,
    connectionPath,
    estimate,
  };
}
