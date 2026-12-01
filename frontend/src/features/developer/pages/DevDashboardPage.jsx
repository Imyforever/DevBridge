// Tablero de programadores (/dev): pantalla "Tu cuenta está en revisión" para PENDING o bolsa y proyectos para APPROVED.
import { Link, useSearchParams } from 'react-router-dom';
import { adminApi } from '../../../services/adminApi.js';
import { projectsApi } from '../../../services/projectsApi.js';
import { ticketsApi } from '../../../services/ticketsApi.js';
import { useAuth, useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { money } from '../../../shared/lib/format.js';
import { DEV_TABS } from '../../../shared/lib/constants.js';
import { Icon, Stat, Tabs } from '../../../shared/ui/index.js';
import { BountyBoard } from '../components/BountyBoard.jsx';
import { DevProjectsList } from '../components/DevProjectsList.jsx';
import { DevTicketsTable } from '../components/DevTicketsTable.jsx';
import { DevGrowthPanel } from '../components/DevGrowthPanel.jsx';
import { DevSkillsProfile } from '../components/DevSkillsProfile.jsx';
import { DevWalletTab } from '../components/DevWalletTab.jsx';
import '../developer.css';

export default function DevDashboardPage() {
  const { user, notify, refresh } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'board';
  const setTab = (next) => setParams(next === 'board' ? {} : { tab: next });

  const isApproved = !user?.status || user.status === 'APPROVED';

  const bounties = useApi(isApproved ? adminApi.bountiesPath() : null);
  const mine = useApi(isApproved ? projectsApi.listPath() : null);
  const tickets = useApi(isApproved ? ticketsApi.listPath() : null);
  const { busy, run } = useAction();

  useLive(['bounty:new', 'bounty:claimed'], () => isApproved && bounties.reload());
  useLive(['project:update', 'project:assigned'], () => isApproved && mine.reload());
  useLive(['ticket:new', 'ticket:update'], () => isApproved && tickets.reload());

  if (!isApproved) {
    const hasProfile = Boolean(user?.bio && user?.skills?.length);
    return (
      <div className="stack">
        <div className="card pending-banner stack">
          <div className="row">
            <Icon name="Clock" size={24} />
            <h2 style={{ margin: 0 }}>
              Tu cuenta está en <span className="hl-gold">revisión</span>
            </h2>
          </div>
          <p className="muted" style={{ margin: 0 }}>
            Completa estos pasos para que nuestro equipo verifique tu perfil y habilite el acceso a
            la bolsa de proyectos:
          </p>

          <div className="pending-steps">
            <div className={`pending-step-card ${user?.hasCv ? 'done' : ''}`}>
              <div className="row between">
                <strong>1. Sube tu CV</strong>
                {user?.hasCv && <Icon name="CheckCircle2" size={18} />}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                {user?.hasCv
                  ? `CV recibido (${user.cvName || 'curriculum.pdf'}).`
                  : 'Sube tu currículum en PDF (máximo 5 MB) en la sección Sobre ti.'}
              </p>
              <Link to="/account" className="btn btn-sm btn-primary" style={{ marginTop: 'auto' }}>
                {user?.hasCv ? 'Ver mi CV en Mi cuenta' : 'Subir CV en Mi cuenta'}
              </Link>
            </div>

            <div className={`pending-step-card ${hasProfile ? 'done' : ''}`}>
              <div className="row between">
                <strong>2. Completa tu perfil</strong>
                {hasProfile && <Icon name="CheckCircle2" size={18} />}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Escribe tu experiencia en &ldquo;Sobre ti&rdquo; y selecciona tus habilidades abajo.
              </p>
              <Link to="/account" className="btn btn-sm" style={{ marginTop: 'auto' }}>
                Editar Sobre ti
              </Link>
            </div>

            <div className="pending-step-card">
              <div className="row between">
                <strong>3. Espera la aprobación</strong>
                <Icon name="ShieldCheck" size={18} />
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Revisaremos tu CV y habilidades. Te llegará una notificación en cuanto tu cuenta
                quede aprobada.
              </p>
            </div>
          </div>
        </div>

        <DevSkillsProfile onSaved={refresh} />
      </div>
    );
  }

  const claim = (id) =>
    run(async () => {
      await projectsApi.claim(id);
      notify('¡Proyecto reclamado! Ya está en tus proyectos.', 'success');
      bounties.reload();
      mine.reload();
    });

  const myList = mine.data ?? [];
  const inProgress = myList.filter((p) => ['DESARROLLO', 'QA'].includes(p.phase.key)).length;
  const delivered = myList.filter((p) => p.phase.key === 'ENTREGADO').length;
  const earned = myList
    .filter((p) => p.phase.key === 'ENTREGADO')
    .reduce((s, p) => s + (p.netPay ?? 0), 0);

  return (
    <div className="stack">
      <div className="grid grid-4">
        <Stat label="Proyectos disponibles" value={bounties.data?.length ?? 0} icon="Briefcase" />
        <Stat label="En curso" value={inProgress} icon="Code2" />
        <Stat label="Entregados" value={delivered} icon="CheckCircle2" />
        <Stat label="Ganado" value={money(earned)} icon="Coins" gold={earned > 0} />
      </div>

      <Tabs items={DEV_TABS} active={tab} onChange={setTab} ariaLabel="Secciones del programador" />

      {tab === 'board' && (
        <BountyBoard
          bounties={bounties.data}
          loading={bounties.loading}
          error={bounties.error}
          onRetry={bounties.reload}
          busy={busy}
          onClaim={claim}
        />
      )}
      {tab === 'mine' && (
        <DevProjectsList
          projects={mine.data}
          loading={mine.loading}
          error={mine.error}
          onRetry={mine.reload}
          onExploreBoard={() => setTab('board')}
        />
      )}
      {tab === 'wallet' && <DevWalletTab />}
      {tab === 'tickets' && (
        <DevTicketsTable
          tickets={tickets.data}
          loading={tickets.loading}
          error={tickets.error}
          busy={busy}
          run={run}
          onReload={tickets.reload}
        />
      )}
      {tab === 'growth' && <DevGrowthPanel />}
      {tab === 'profile' && (
        <DevSkillsProfile
          onSaved={() => {
            refresh();
            bounties.reload();
          }}
        />
      )}
    </div>
  );
}
