// Servicio de respaldos y estado de conexiones a bases de datos (PostgreSQL y Neo4j).
import { api } from './http.js';

export const backupApi = {
  backupsPath: () => '/admin/backups',
  dbStatusPath: () => '/admin/db-status',

  triggerBackup: () => api('/admin/backups', { method: 'POST' }),
};
