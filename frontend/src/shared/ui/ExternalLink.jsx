// Enlace seguro a un sitio externo con confirmación SweetAlert2 antes de salir de DevBridge.
import { confirm } from '../lib/alerts.js';
import { Icon } from './Icon.jsx';

export function ExternalLink({ href, children }) {
  let host = href;
  try {
    host = new URL(href).hostname;
  } catch {
    /* enlace inválido */
  }

  async function open(e) {
    e.preventDefault();
    const ok = await confirm({
      title: 'Vas a salir de DevBridge',
      message: `Se abrirá ${host} en una pestaña nueva. Verifica que sea un sitio de confianza antes de descargar archivos.`,
      confirmLabel: 'Abrir enlace',
    });
    if (ok) window.open(href, '_blank', 'noopener,noreferrer');
  }

  return (
    <a
      href={href}
      onClick={open}
      rel="noopener noreferrer nofollow"
      className="row"
      style={{ display: 'inline-flex', gap: '0.3rem' }}
    >
      <span>{children ?? href}</span>
      <Icon name="ExternalLink" size={14} />
    </a>
  );
}
