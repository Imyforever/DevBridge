// Panel general del administrador (/admin): pestañas en una sola fila con scroll horizontal.
import { useSearchParams } from 'react-router-dom';
import { ADMIN_TABS } from '../../../shared/lib/constants.js';
import { Tabs } from '../../../shared/ui/index.js';
import { AdminSummaryTab } from '../components/AdminSummaryTab.jsx';
import { AdminFinanceTab } from '../components/AdminFinanceTab.jsx';
import { AdminApprovalsTab } from '../components/AdminApprovalsTab.jsx';
import { AdminProjectsTab } from '../components/AdminProjectsTab.jsx';
import { AdminQaTab } from '../components/AdminQaTab.jsx';
import { AdminTicketsTab } from '../components/AdminTicketsTab.jsx';
import { AdminUsersTab } from '../components/AdminUsersTab.jsx';
import { AdminSkillsTab } from '../components/AdminSkillsTab.jsx';
import { AdminGraphTab } from '../components/AdminGraphTab.jsx';
import { AdminAuditTab } from '../components/AdminAuditTab.jsx';
import { AdminBackupsTab } from '../components/AdminBackupsTab.jsx';
import { AdminConnectionsTab } from '../components/AdminConnectionsTab.jsx';
import '../admin.css';

export default function AdminDashboardPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'summary';
  const setTab = (next) => setParams(next === 'summary' ? {} : { tab: next });

  return (
    <div className="stack admin-tabs-wrap">
      <Tabs items={ADMIN_TABS} active={tab} onChange={setTab} ariaLabel="Secciones de administración" />

      {tab === 'summary' && <AdminSummaryTab />}
      {tab === 'finance' && <AdminFinanceTab />}
      {tab === 'approvals' && <AdminApprovalsTab />}
      {tab === 'requests' && (
        <AdminProjectsTab phase="SOLICITUD" empty="No hay solicitudes nuevas por revisar." />
      )}
      {tab === 'projects' && <AdminProjectsTab />}
      {tab === 'qa' && <AdminQaTab />}
      {tab === 'tickets' && <AdminTicketsTab />}
      {tab === 'users' && <AdminUsersTab />}
      {tab === 'skills' && <AdminSkillsTab />}
      {tab === 'graph' && <AdminGraphTab />}
      {tab === 'audit' && <AdminAuditTab />}
      {tab === 'backups' && <AdminBackupsTab />}
      {tab === 'connections' && <AdminConnectionsTab />}
    </div>
  );
}
