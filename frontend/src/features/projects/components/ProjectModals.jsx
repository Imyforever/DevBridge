// Modales de operación sobre un proyecto: editar solicitud, reportar problema y subir archivos entregados.
import { useState } from 'react';
import { Modal, SkillPicker } from '../../../shared/ui/index.js';

export { ApproveModal, AssignModal } from './ProjectAdminModals.jsx';

export function EditProjectModal({ p, busy, onClose, onSave }) {
  const [f, setF] = useState({
    title: p.title,
    description: p.description,
    budget: p.budget,
    deadline: p.deadline?.slice(0, 10),
    skills: p.skills,
  });

  return (
    <Modal title="Editar solicitud" onClose={onClose}>
      <div className="field">
        <label htmlFor="et">Nombre del proyecto</label>
        <input
          id="et"
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="ed">Descripción</label>
        <textarea
          id="ed"
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
        />
      </div>
      <div className="form-grid">
        <div className="field">
          <label htmlFor="eb">Presupuesto (MXN)</label>
          <input
            id="eb"
            type="number"
            min="1000"
            value={f.budget}
            onChange={(e) => setF({ ...f, budget: Number(e.target.value) })}
          />
        </div>
        <div className="field">
          <label htmlFor="edl">Fecha límite</label>
          <input
            id="edl"
            type="date"
            value={f.deadline}
            onChange={(e) => setF({ ...f, deadline: e.target.value })}
          />
        </div>
      </div>
      <div className="field">
        <label>Habilidades sugeridas</label>
        <SkillPicker value={f.skills} onChange={(skills) => setF({ ...f, skills })} />
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={busy}
        onClick={() => onSave({ ...f, ...(p.version != null ? { version: p.version } : {}) })}
      >
        {busy ? 'Guardando…' : 'Guardar cambios'}
      </button>
    </Modal>
  );
}

export function CreateTicketModal({ busy, onClose, onSave }) {
  const [f, setF] = useState({ title: '', description: '', severity: 'MEDIA' });
  return (
    <Modal title="Reportar un problema" onClose={onClose}>
      <div className="field">
        <label htmlFor="tt">¿Cuál es el problema?</label>
        <input
          id="tt"
          value={f.title}
          onChange={(e) => setF({ ...f, title: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="td">Cuéntanos qué ocurre</label>
        <textarea
          id="td"
          value={f.description}
          onChange={(e) => setF({ ...f, description: e.target.value })}
        />
      </div>
      <div className="field">
        <label htmlFor="ts">Urgencia</label>
        <select
          id="ts"
          value={f.severity}
          onChange={(e) => setF({ ...f, severity: e.target.value })}
        >
          <option value="BAJA">Baja</option>
          <option value="MEDIA">Media</option>
          <option value="ALTA">Alta</option>
        </select>
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={busy || f.title.length < 3 || f.description.length < 5}
        onClick={() => onSave(f)}
      >
        {busy ? 'Enviando…' : 'Enviar reporte'}
      </button>
    </Modal>
  );
}

export function DeliverModal({ busy, onClose, onSave }) {
  const [f, setF] = useState({ url: '', notes: '' });
  return (
    <Modal title="Subir archivos entregados" onClose={onClose}>
      <div className="field">
        <label htmlFor="du">Enlace a los archivos (repositorio, demo o carpeta)</label>
        <input
          id="du"
          type="url"
          value={f.url}
          onChange={(e) => setF({ ...f, url: e.target.value })}
          placeholder="https://github.com/…"
        />
      </div>
      <div className="field">
        <label htmlFor="dn">Notas para la revisión de calidad</label>
        <textarea
          id="dn"
          value={f.notes}
          onChange={(e) => setF({ ...f, notes: e.target.value })}
        />
      </div>
      <button
        type="button"
        className="btn-primary"
        disabled={busy || !/^https?:\/\//.test(f.url)}
        onClick={() => onSave(f)}
      >
        {busy ? 'Enviando…' : 'Enviar a revisión de calidad'}
      </button>
    </Modal>
  );
}
