// Caja de calificación del programador al concluir un proyecto.
import { useState } from 'react';
import { projectsApi } from '../../../services/projectsApi.js';
import { success } from '../../../shared/lib/alerts.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { Stars } from '../../../shared/ui/index.js';

export function ProjectRateBox({ p, onDone }) {
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');
  const { busy, run } = useAction();

  if (p.rating) {
    return (
      <div className="review">
        <strong>Tu calificación:</strong> <Stars value={p.rating.score} size={14} />{' '}
        {p.rating.comment}
      </div>
    );
  }

  return (
    <div className="card-inset stack">
      <h3 style={{ margin: 0 }}>Califica a {p.developer.name}</h3>
      <Stars value={score} onChange={setScore} size={26} />
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Comentario (opcional)"
        maxLength={500}
        aria-label="Comentario"
      />
      <button
        type="button"
        className="btn-primary"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await projectsApi.rate(p.id, score, comment);
            await success('¡Gracias por tu calificación!');
            onDone();
          })
        }
      >
        {busy ? 'Enviando…' : 'Enviar calificación'}
      </button>
    </div>
  );
}
