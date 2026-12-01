// Conversación en tiempo real del proyecto entre cliente, programador y agencia.
import { useEffect, useRef, useState } from 'react';
import { projectsApi } from '../../../services/projectsApi.js';
import { useAuth, useLive } from '../../../context/AuthContext.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { useAction } from '../../../shared/hooks/useAction.js';
import { dateTime } from '../../../shared/lib/format.js';
import { ErrorState, Skeleton } from '../../../shared/ui/index.js';

export function ProjectChatCard({ projectId }) {
  const { user } = useAuth();
  const { data, loading, error, reload, setData } = useApi(projectsApi.messagesPath(projectId));
  const [text, setText] = useState('');
  const { busy, run } = useAction();
  const end = useRef(null);

  useLive('message:new', (d) => d.projectId === projectId && reload());

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [data]);

  const send = (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    run(async () => {
      const msg = await projectsApi.sendMessage(projectId, text);
      setData((d) => [...(d ?? []), msg]);
      setText('');
    });
  };

  if (error && !data) {
    return (
      <div className="card">
        <h2>Conversación</h2>
        <ErrorState
          title="No pudimos cargar la conversación"
          message={error}
          onRetry={reload}
        />
      </div>
    );
  }

  return (
    <div className="card chat">
      <h2>Conversación</h2>
      <div className="chat-log" aria-live="polite">
        {loading && !data ? (
          <Skeleton rows={3} />
        ) : data?.length ? (
          data.map(({ message: m, author }) => (
            <div key={m.id} className={`msg ${author.id === user.id ? 'me' : ''}`}>
              <div className="msg-meta">
                {author.name} ·{' '}
                {author.role === 'ADMIN'
                  ? 'Agencia'
                  : author.role === 'CLIENT'
                  ? 'Cliente'
                  : 'Programador'}{' '}
                · {dateTime(m.createdAt)}
              </div>
              <div className="msg-text">{m.text}</div>
            </div>
          ))
        ) : (
          <p className="muted small">Todavía no hay mensajes. Escribe el primero.</p>
        )}
        <div ref={end} />
      </div>
      <form className="row" onSubmit={send}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Escribe un mensaje…"
          maxLength={2000}
          aria-label="Mensaje"
          style={{ flex: 1 }}
        />
        <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>
          Enviar
        </button>
      </form>
    </div>
  );
}
