// Página de detalle de un proyecto (/proyecto/:ref): compone etapas, detalles, chat, archivos y reportes.
import { projectsApi } from '../../../services/projectsApi.js';
import { ticketsApi } from '../../../services/ticketsApi.js';
import {
  EmptyState,
  PhaseBadge,
  PhaseStepper,
  Skeleton,
} from '../../../shared/ui/index.js';
import { useProjectDetail } from '../hooks/useProjectDetail.js';
import { ProjectOverviewCard } from '../components/ProjectOverviewCard.jsx';
import { ProjectTimelineCard } from '../components/ProjectTimelineCard.jsx';
import { ProjectChatCard } from '../components/ProjectChatCard.jsx';
import { ProjectDeliverablesCard } from '../components/ProjectDeliverablesCard.jsx';
import { ProjectTicketsCard } from '../components/ProjectTicketsCard.jsx';
import {
  EditProjectModal,
  CreateTicketModal,
  DeliverModal,
  ApproveModal,
  AssignModal,
} from '../components/ProjectModals.jsx';
import '../projects.css';

export default function ProjectDetailPage() {
  const {
    user,
    config,
    nav,
    project: p,
    tickets,
    error,
    busy,
    modal,
    setModal,
    reload,
    act,
    pay,
    confirmDelete,
    reject,
  } = useProjectDetail();

  if (error) {
    return (
      <div className="card">
        <EmptyState
          icon="AlertTriangle"
          title="No pudimos abrir este proyecto"
          description={error}
          action={
            <button type="button" className="btn-primary" onClick={() => nav(-1)}>
              Volver
            </button>
          }
        />
      </div>
    );
  }

  if (!p) {
    return <Skeleton rows={6} height={24} />;
  }

  const mine = user.role === 'DEVELOPER' && p.developer?.id === user.id;
  const participant = user.role === 'ADMIN' || user.role === 'CLIENT' || mine;
  const titleWords = String(p.title || '').trim().split(/\s+/);
  const firstWord = titleWords[0] || 'Proyecto';
  const restTitle = titleWords.slice(1).join(' ');

  return (
    <div className="stack">
      <div className="project-header">
        <h1 style={{ marginBottom: '0.2rem' }}>
          <span className="hl-gold">{firstWord}</span>
          {restTitle ? ` ${restTitle}` : ''}
        </h1>
        <div className="row">
          <PhaseBadge phase={p.phase} />
          <span className="muted">
            {p.client.company || p.client.name} · {p.category}
          </span>
        </div>
      </div>

      <div className="card" aria-label="Etapas del proyecto">
        <PhaseStepper currentPhase={p.phase} />
      </div>

      <div className="grid grid-2">
        <ProjectOverviewCard
          p={p}
          user={user}
          config={config}
          busy={busy}
          onModal={setModal}
          onPay={pay}
          onDelete={confirmDelete}
          onReject={reject}
          onAct={act}
          onReload={reload}
        />
        <ProjectTimelineCard p={p} />
      </div>

      <div className="grid grid-2">
        {participant && <ProjectChatCard projectId={p.id} />}
        <div className="stack">
          <ProjectDeliverablesCard deliverables={p.deliverables} />
          <ProjectTicketsCard tickets={tickets} userRole={user.role} onAct={act} />
        </div>
      </div>

      {modal === 'edit' && (
        <EditProjectModal
          p={p}
          busy={busy}
          onClose={() => setModal(null)}
          onSave={(body) => act(() => projectsApi.update(p.id, body), 'Solicitud actualizada')}
        />
      )}
      {modal === 'ticket' && (
        <CreateTicketModal
          busy={busy}
          onClose={() => setModal(null)}
          onSave={(body) =>
            act(() => ticketsApi.create({ ...body, projectId: p.id }), 'Problema reportado')
          }
        />
      )}
      {modal === 'deliver' && (
        <DeliverModal
          busy={busy}
          onClose={() => setModal(null)}
          onSave={(body) =>
            act(
              () => projectsApi.createDeliverable(p.id, body),
              'Archivos enviados a revisión de calidad'
            )
          }
        />
      )}
      {modal === 'approve' && (
        <ApproveModal
          p={p}
          busy={busy}
          onClose={() => setModal(null)}
          onSave={(body) =>
            act(
              () => projectsApi.approve(p.id, body),
              'Proyecto publicado como disponible'
            )
          }
        />
      )}
      {modal === 'assign' && (
        <AssignModal
          id={p.id}
          busy={busy}
          onClose={() => setModal(null)}
          onSave={(devId) =>
            act(() => projectsApi.assign(p.id, devId), 'Programador asignado')
          }
        />
      )}
    </div>
  );
}
