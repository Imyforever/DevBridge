// Portal de clientes (/client): métricas con CountUp, proyectos, asistente de nueva solicitud y reportes.
import { useSearchParams } from 'react-router-dom';
import { projectsApi } from '../../../services/projectsApi.js';
import { ticketsApi } from '../../../services/ticketsApi.js';
import { useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { money } from '../../../shared/lib/format.js';
import { CLIENT_TABS } from '../../../shared/lib/constants.js';
import { Stat, Tabs } from '../../../shared/ui/index.js';
import { ClientProjectList } from '../components/ClientProjectList.jsx';
import { NewRequestForm } from '../components/NewRequestForm.jsx';
import { ClientTicketsTable } from '../components/ClientTicketsTable.jsx';
import '../client.css';

export default function ClientDashboardPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'projects';
  const setTab = (next) => setParams(next === 'projects' ? {} : { tab: next });

  const {
    data: projects,
    loading: loadingProjects,
    error: errorProjects,
    reload,
  } = useApi(projectsApi.listPath());
  const {
    data: tickets,
    loading: loadingTickets,
    error: errorTickets,
    reload: reloadTickets,
  } = useApi(ticketsApi.listPath());

  useLive(['project:update', 'project:paid'], () => reload());
  useLive(['ticket:new', 'ticket:update'], () => reloadTickets());

  const list = projects ?? [];
  const active = list.filter((p) => ['PUBLICADO', 'DESARROLLO', 'QA'].includes(p.phase.key)).length;
  const delivered = list.filter((p) => p.phase.key === 'ENTREGADO').length;
  const toPay = list
    .filter((p) => p.phase.key === 'ENTREGADO' && !p.paid)
    .reduce((s, p) => s + p.budget, 0);

  return (
    <div className="stack">
      <div className="grid grid-4">
        <Stat label="Mis proyectos" value={list.length} icon="FolderKanban" />
        <Stat label="En avance" value={active} icon="Clock" />
        <Stat label="Entregados" value={delivered} icon="CheckCircle2" />
        <Stat label="Por pagar" value={money(toPay)} icon="Coins" gold={toPay > 0} />
      </div>

      <Tabs items={CLIENT_TABS} active={tab} onChange={setTab} ariaLabel="Secciones del cliente" />

      {tab === 'projects' && (
        <ClientProjectList
          projects={projects}
          loading={loadingProjects}
          error={errorProjects}
          onRetry={reload}
          onNewRequest={() => setTab('new')}
        />
      )}
      {tab === 'new' && (
        <NewRequestForm
          onCreated={() => {
            reload();
            setTab('projects');
          }}
        />
      )}
      {tab === 'tickets' && (
        <ClientTicketsTable
          tickets={tickets}
          loading={loadingTickets}
          error={errorTickets}
          onRetry={reloadTickets}
        />
      )}
    </div>
  );
}
