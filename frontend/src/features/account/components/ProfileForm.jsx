// Formulario de perfil y sección "Sobre ti" con carga, validación cliente, descarga y borrado de CV en PDF.
import { useRef, useState } from 'react';
import { usersApi } from '../../../services/usersApi.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { confirm, showError, success } from '../../../shared/lib/alerts.js';
import { date } from '../../../shared/lib/format.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { Icon, StatusBadge } from '../../../shared/ui/index.js';

const MAX_CV_BYTES = 5 * 1024 * 1024;

async function validatePdfClient(file) {
  if (!file) return false;
  if (file.size > MAX_CV_BYTES) {
    await showError({
      code: 'FILE_TOO_LARGE',
      message: 'Tu archivo supera los 5 MB permitidos. Elige un PDF más ligero.',
    });
    return false;
  }
  const isPdfType =
    file.type === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf');
  const header = await file.slice(0, 5).text().catch(() => '');
  if (!isPdfType || !header.startsWith('%PDF-')) {
    await showError({
      code: 'FILE_INVALID',
      message: 'Solo puedes subir un archivo PDF válido.',
    });
    return false;
  }
  return true;
}

export function ProfileForm() {
  const { user, refresh, notify } = useAuth();
  const [f, setF] = useState({
    name: user.name ?? '',
    company: user.company ?? '',
    bio: user.bio ?? '',
  });
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef(null);
  const { busy, run } = useAction();

  const save = (e) => {
    e.preventDefault();
    run(async () => {
      const body = { name: f.name, bio: f.bio };
      if (user.role === 'CLIENT') body.company = f.company;
      await usersApi.updateMe(body);
      await refresh();
      notify('Datos guardados', 'success');
    });
  };

  async function handleFile(file) {
    if (!(await validatePdfClient(file))) return;
    run(async () => {
      await usersApi.uploadCv(file);
      await refresh();
      await success('CV guardado', 'Tu currículum en PDF se subió correctamente.');
    });
  }

  async function handleRemoveCv() {
    const ok = await confirm({
      title: 'Quitar CV',
      message: '¿Quieres eliminar tu currículum actual de tu perfil?',
      confirmLabel: 'Quitar CV',
      danger: true,
    });
    if (!ok) return;
    run(async () => {
      await usersApi.deleteCv();
      await refresh();
      notify('CV eliminado', 'info');
    });
  }

  return (
    <div className="card stack">
      <form onSubmit={save}>
        <div className="row between" style={{ marginBottom: '0.5rem' }}>
          <h2 style={{ margin: 0 }}>
            Sobre <span className="hl-gold">ti</span>
          </h2>
          {user.role === 'DEVELOPER' && user.status && <StatusBadge value={user.status} />}
        </div>
        <div className="field">
          <label htmlFor="pname">Nombre</label>
          <input id="pname" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} />
        </div>
        <div className="field">
          <label htmlFor="pemail">Correo electrónico</label>
          <input id="pemail" value={user.email} disabled />
        </div>
        {user.role === 'CLIENT' && (
          <div className="field">
            <label htmlFor="pco">Empresa o negocio</label>
            <input id="pco" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
          </div>
        )}
        <div className="field">
          <label htmlFor="pbio">Cuéntanos sobre ti y tu experiencia</label>
          <textarea
            id="pbio"
            value={f.bio}
            onChange={(e) => setF({ ...f, bio: e.target.value })}
            maxLength={300}
            placeholder="Describe tu experiencia, proyectos que te gustan o tu giro…"
          />
        </div>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar perfil'}
        </button>
      </form>

      {user.role !== 'ADMIN' && (<div style={{ paddingTop: '1rem', borderTop: '1px solid var(--line)' }}>
        <h3>Tu currículum (PDF, máximo 5 MB)</h3>
        {user.hasCv && (
          <div className="cv-file-card">
            <div className="row">
              <Icon name="FileText" size={20} />
              <div>
                <strong>{user.cvName || 'curriculum.pdf'}</strong>
                <div className="muted small">
                  {user.cvUploadedAt ? `Subido el ${date(user.cvUploadedAt)}` : 'Archivo PDF listo'}
                </div>
              </div>
            </div>
            <div className="row">
              <button type="button" className="btn-sm" disabled={busy} onClick={() => run(() => usersApi.downloadCv(user.id, user.cvName))}>
                <Icon name="Download" size={15} />
                <span>Descargar</span>
              </button>
              <button type="button" className="btn-sm btn-danger" disabled={busy} onClick={handleRemoveCv}>
                <Icon name="Trash2" size={15} />
                <span>Quitar</span>
              </button>
            </div>
          </div>
        )}

        <div
          className={`cv-dropzone ${dragging ? 'dragging' : ''}`.trim()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
          onClick={() => fileRef.current?.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            style={{ display: 'none' }}
            onChange={(e) => { handleFile(e.target.files?.[0]); e.target.value = ''; }}
          />
          <div className="row" style={{ justifyContent: 'center', marginBottom: '0.3rem' }}>
            <Icon name="Upload" size={18} />
            <strong>{user.hasCv ? 'Reemplazar CV en PDF' : 'Arrastra tu CV aquí o elige un archivo'}</strong>
          </div>
          <span className="muted small">Solo formato PDF · Tamaño máximo 5 MB</span>
        </div>
      </div>)}
    </div>
  );
}
