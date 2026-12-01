// Hook de datos y acciones del detalle de un proyecto (/proyecto/:ref).
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { projectsApi } from '../../../services/projectsApi.js';
import { ticketsApi } from '../../../services/ticketsApi.js';
import { useAuth, useLive } from '../../../context/AuthContext.jsx';
import { confirm, promptText, showError } from '../../../shared/lib/alerts.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';

export function useProjectDetail() {
  const { ref } = useParams();
  const [params, setParams] = useSearchParams();
  const { user, notify, config } = useAuth();
  const nav = useNavigate();

  const { data: project, error, errorObj, reload } = useApi(projectsApi.byRefPath(ref));
  const id = project?.id;
  const { data: tickets, reload: reloadTickets } = useApi(
    id ? ticketsApi.listPath(id) : null
  );
  const [modal, setModal] = useState(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (errorObj) {
      showError(errorObj);
    }
  }, [errorObj]);

  useLive(['project:update', 'project:paid', 'ticket:new', 'ticket:update'], (d) => {
    if (!id || d.id === id || d.projectId === id || !d.id) {
      reload();
      if (id) reloadTickets();
    }
  });

  // Regreso desde Stripe Checkout
  useEffect(() => {
    const pago = params.get('pago');
    if (!pago) return;
    notify(
      pago === 'ok'
        ? 'Pago recibido. En unos segundos se verá reflejado.'
        : 'Pago cancelado.',
      pago === 'ok' ? 'success' : 'warn'
    );
    setParams({}, { replace: true });
    if (pago === 'ok') setTimeout(reload, 3000);
  }, [params, setParams, notify, reload]);

  const act = (fn, ok) =>
    run(async () => {
      await fn();
      setModal(null);
      if (ok) notify(ok, 'success');
      await reload();
      if (id) await reloadTickets();
    });

  async function pay() {
    if (!id) return;
    const res = await run(() => projectsApi.checkout(id));
    if (!res) return;
    if (res.mode === 'stripe') window.location.assign(res.url);
    else {
      notify('Pago registrado (modo de prueba)', 'success');
      reload();
    }
  }

  async function confirmDelete(message, after) {
    if (!id) return;
    const ok = await confirm({
      title: 'Eliminar proyecto',
      message,
      confirmLabel: 'Eliminar',
      danger: true,
    });
    if (ok) {
      act(() => projectsApi.remove(id).then(() => nav(after)));
    }
  }

  async function reject() {
    if (!id) return;
    const reason = await promptText({
      title: 'Rechazar solicitud',
      message: 'El cliente verá este motivo.',
      placeholder: 'Escribe por qué no procede la solicitud…',
      confirmLabel: 'Rechazar',
      required: true,
    });
    if (reason) act(() => projectsApi.reject(id, reason, project?.version), 'Solicitud rechazada');
  }

  return {
    id,
    ref,
    user,
    config,
    nav,
    project,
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
  };
}
