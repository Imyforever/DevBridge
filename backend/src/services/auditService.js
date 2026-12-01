// Bitácora de auditoría en PostgreSQL: si falla al guardar no interrumpe la petición principal
export function createAuditService({ auditRepo }) {
  async function audit(req, action, target = '', detail = '') {
    try {
      await auditRepo.log({
        userId: req?.user?.id ?? null,
        actor: req?.user?.name ?? '',
        action,
        target: String(target ?? '').slice(0, 200),
        detail: String(detail ?? '').slice(0, 300),
        ip: req?.ip ?? '',
      });
    } catch (e) {
      console.error('Auditoría:', e.message);
    }
  }

  const listAudit = (action = null) => auditRepo.list(action);

  return {
    audit,
    listAudit,
  };
}
