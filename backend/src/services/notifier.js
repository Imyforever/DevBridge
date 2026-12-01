// Servicio de notificaciones (guarda en Neo4j, envía por SSE y adjunta ref a proyectos)
import { defaultUrlTokens } from '../security/urlTokens.js';

const PROJECT_LINK_REGEX = /^\/(?:projects|proyecto)\/([^/?#]+)/;

function extractProjectId(n) {
  if (!n || typeof n !== 'object') return null;
  if (typeof n.projectId === 'string' && n.projectId) return n.projectId;
  if (typeof n.project?.id === 'string' && n.project.id) return n.project.id;
  if (typeof n.link === 'string') {
    const match = n.link.match(PROJECT_LINK_REGEX);
    if (match && match[1] && match[1].split('.').length !== 3) {
      return match[1];
    }
  }
  return null;
}

export function createNotifier({ notificationRepo, realtime, urlTokens = defaultUrlTokens }) {
  function enrichItem(item, userId) {
    if (!item || typeof item !== 'object' || !userId || !urlTokens?.sign) return item;
    if (item.notification && typeof item.notification === 'object') {
      const inner = enrichItem(item.notification, userId);
      return inner.ref ? { ...item, notification: inner, ref: inner.ref } : { ...item, notification: inner };
    }
    const pid = extractProjectId(item);
    if (!pid) return item;
    const ref = urlTokens.sign({ pid, uid: userId });
    return {
      ...item,
      projectId: pid,
      ref,
      link: `/proyecto/${ref}`,
      ...(item.project && typeof item.project === 'object'
        ? { project: { ...item.project, ref } }
        : {}),
    };
  }

  return {
    async notify({ event, data, to = {}, text = null, link = null, exclude = null }) {
      const userIds = (to.userIds ?? []).filter((id) => id && id !== exclude);
      const roles = to.roles ?? [];
      if (text && notificationRepo) {
        try {
          await notificationRepo.create({ userIds, roles, exclude, type: event, text, link });
        } catch (e) {
          console.error('No se pudo guardar la notificación:', e.message);
        }
      }
      let payload = { ...data, text, link };
      // Si el evento va dirigido a un único usuario y contiene un proyecto, firmamos su ref
      if (userIds.length === 1 && roles.length === 0 && urlTokens?.sign) {
        const pid = data?.projectId ?? (event?.startsWith('project:') || event?.startsWith('bounty:') ? data?.id : null) ?? extractProjectId({ link });
        if (pid) {
          const ref = urlTokens.sign({ pid, uid: userIds[0] });
          payload = { ...payload, ref, link: `/proyecto/${ref}` };
        }
      }
      realtime?.push(event, payload, { userIds, roles, exclude });
    },

    push(event, data, to = {}) {
      realtime?.push(event, data, to);
    },

    async list(userId) {
      const rows = await notificationRepo.listByUser(userId);
      if (!Array.isArray(rows)) return rows;
      return rows.map((r) => enrichItem(r, userId));
    },

    unread(userId) {
      return notificationRepo.countUnread(userId);
    },

    markRead(userId, id = null) {
      return notificationRepo.markRead(userId, id);
    },

    trim() {
      return notificationRepo.trim();
    },
  };
}
