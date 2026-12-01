// Controlador administrativo de respaldos y estado de conexiones a bases de datos
export function createBackupController({ backupService, auditService = null }) {
  return {
    listBackups: async (_req, res) => {
      res.json(await backupService.listBackups());
    },

    triggerBackups: async (req, res) => {
      const result = await backupService.triggerBackups();
      await auditService?.audit(req, 'RESPALDO_INICIADO', result.ids.join(','), 'PostgreSQL + Neo4j');
      res.status(202).json(result);
    },

    dbStatus: async (_req, res) => {
      res.json(await backupService.getDbStatus());
    },
  };
}
