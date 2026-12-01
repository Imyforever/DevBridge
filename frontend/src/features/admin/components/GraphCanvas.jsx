// Lienzo interactivo del mapa de conexiones con paleta Mesa de trabajo (verde tapete y dorado).
import { useMemo, useRef, useEffect, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';
import { GRAPH_COLORS } from '../../../shared/lib/constants.js';

const LEGEND_LABELS = {
  User: 'Persona',
  Project: 'Proyecto',
  Skill: 'Habilidad',
  Phase: 'Etapa',
  Ticket: 'Problema',
  Deliverable: 'Archivo entregado',
};

export default function GraphCanvas({ data, highlight = [], onNodeClick }) {
  const box = useRef(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  // react-force-graph muta los objetos: se clonan para no afectar el estado
  const graph = useMemo(
    () => ({
      nodes: data.nodes.map((n) => ({ ...n })),
      links: data.links.map((l) => ({ ...l })),
    }),
    [data]
  );
  const hl = new Set(highlight);

  return (
    <div>
      <div className="legend" style={{ marginBottom: '0.6rem' }}>
        {Object.entries(GRAPH_COLORS).map(([k, c]) => (
          <span key={k}>
            <i style={{ background: c }} />
            {LEGEND_LABELS[k] || k}
          </span>
        ))}
      </div>
      <div className="graph-box" ref={box}>
        <ForceGraph2D
          graphData={graph}
          width={width}
          height={558}
          nodeId="id"
          nodeLabel={(n) => `${LEGEND_LABELS[n.label] || n.label}: ${n.name}`}
          linkLabel="type"
          linkDirectionalArrowLength={4}
          linkDirectionalArrowRelPos={1}
          linkColor={(l) => (hl.has(l.id) ? '#0F5E63' : '#9AA6AF')}
          linkWidth={(l) => (hl.has(l.id) ? 3 : 1)}
          cooldownTicks={120}
          onNodeClick={onNodeClick}
          nodeCanvasObject={(node, ctx, scale) => {
            const r = node.label === 'Phase' ? 7 : node.label === 'Project' ? 6 : 5;
            ctx.beginPath();
            ctx.arc(node.x, node.y, r, 0, 2 * Math.PI);
            ctx.fillStyle = GRAPH_COLORS[node.label] || '#55606A';
            ctx.fill();
            if (scale > 1.4 || node.label === 'Phase') {
              ctx.font = `${10 / scale + 2}px "Atkinson Hyperlegible", sans-serif`;
              ctx.fillStyle = '#0F5E63';
              ctx.textAlign = 'center';
              ctx.fillText(String(node.name).slice(0, 28), node.x, node.y + r + 9 / scale + 2);
            }
          }}
        />
      </div>
    </div>
  );
}
