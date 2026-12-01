// Configuración declarativa (OCP): fases, roles, navegación, pestañas, estados e historial de actividad.

export const HOME_BY_ROLE = {
  CLIENT: '/client',
  DEVELOPER: '/dev',
  ADMIN: '/admin',
};

export const ROLE_NAME = {
  CLIENT: 'Cliente',
  DEVELOPER: 'Programador',
  ADMIN: 'Administrador',
};

export const MODE_NAME = {
  CLIENT: 'Cliente',
  DEVELOPER: 'Programador',
  ADMIN: 'Administrador',
};

// Frases rotativas de la mesa de trabajo (portada, inicio de sesión y registro)
export const ROTATING_PHRASES = [
  'tu app',
  'tu página web',
  'tu tienda en línea',
  'tu software',
];

export const RULER_TOP = ['0', '5', '10', '15', '20', '25', '30', '35', '40', '45', '50 cm'];
export const RULER_LEFT = ['0', '5', '10', '15', '20', '25'];

// Secuencia de 5 fases explicada en lenguaje simple y directo
export const PHASES = [
  { key: 'SOLICITUD', step: 1, name: 'Solicitud', shortDesc: 'Nos cuentas tu idea, presupuesto y fecha.', desc: 'Describes qué necesitas, tu presupuesto estimado y para cuándo lo quieres listo.' },
  { key: 'PUBLICADO', step: 2, name: 'Publicado', shortDesc: 'Revisamos tu idea y buscamos al programador.', desc: 'La agencia ordena los detalles y publica tu proyecto disponible para programadores aprobados.' },
  { key: 'DESARROLLO', step: 3, name: 'Desarrollo', shortDesc: 'Un programador de confianza lo construye.', desc: 'Un programador con experiencia toma el proyecto y construye tu herramienta paso a paso.' },
  { key: 'QA', step: 4, name: 'Revisión de calidad', shortDesc: 'Probamos que todo funcione bien.', desc: 'El programador sube sus archivos entregados y nosotros verificamos que todo funcione sin fallas.' },
  { key: 'ENTREGADO', step: 5, name: 'Entregado', shortDesc: 'Recibes tu proyecto, pagas y calificas.', desc: 'Recibes tu sistema funcionando, realizas el pago de forma segura y calificas el resultado.' },
];

export const PHASE_MAP = {
  SOLICITUD: { key: 'SOLICITUD', name: 'Solicitud', step: 1 },
  PUBLICADO: { key: 'PUBLICADO', name: 'Publicado', step: 2 },
  DESARROLLO: { key: 'DESARROLLO', name: 'Desarrollo', step: 3 },
  QA: { key: 'QA', name: 'Revisión de calidad', step: 4 },
  ENTREGADO: { key: 'ENTREGADO', name: 'Entregado', step: 5 },
  CANCELADO: { key: 'CANCELADO', name: 'Cancelado', step: 0 },
};

export const SEVERITY_MAP = {
  BAJA: { key: 'BAJA', label: 'Baja' },
  MEDIA: { key: 'MEDIA', label: 'Media' },
  ALTA: { key: 'ALTA', label: 'Alta' },
};

export const STATUS_MAP = {
  ABIERTO: { key: 'ABIERTO', label: 'Abierto' },
  EN_PROCESO: { key: 'EN_PROCESO', label: 'En revisión' },
  RESUELTO: { key: 'RESUELTO', label: 'Resuelto' },
  PENDIENTE: { key: 'PENDIENTE', label: 'Pendiente' },
  PENDING: { key: 'PENDING', label: 'En revisión' },
  APROBADO: { key: 'APROBADO', label: 'Aprobado' },
  APPROVED: { key: 'APPROVED', label: 'Aprobado' },
  RECHAZADO: { key: 'RECHAZADO', label: 'Rechazado' },
  REJECTED: { key: 'REJECTED', label: 'Rechazado' },
  PAGADO: { key: 'PAGADO', label: 'Pagado' },
  REEMBOLSADO: { key: 'REEMBOLSADO', label: 'Reembolsado' },
  SOLICITADO: { key: 'SOLICITADO', label: 'Solicitado' },
  EN_CURSO: { key: 'EN_CURSO', label: 'En curso' },
  OK: { key: 'OK', label: 'Completado' },
  ERROR: { key: 'ERROR', label: 'Error' },
  ABONO: { key: 'ABONO', label: 'Abono' },
  RETIRO: { key: 'RETIRO', label: 'Retiro' },
  REVERSO: { key: 'REVERSO', label: 'Reverso' },
};

// Navegación del panel autenticado
export const NAV_BY_ROLE = {
  CLIENT: [
    { to: '/client', label: 'Mis proyectos', icon: 'FolderKanban' },
    { to: '/account', label: 'Mi cuenta', icon: 'UserCheck' },
  ],
  DEVELOPER: [
    { to: '/dev', label: 'Bolsa y proyectos', icon: 'Briefcase' },
    { to: '/account', label: 'Mi cuenta', icon: 'UserCheck' },
  ],
  ADMIN: [
    { to: '/admin', label: 'Panel general', icon: 'LayoutDashboard' },
    { to: '/account', label: 'Mi cuenta', icon: 'UserCheck' },
  ],
};

export const CLIENT_TABS = [
  { key: 'projects', label: 'Proyectos', icon: 'FolderKanban' },
  { key: 'new', label: 'Nueva solicitud', icon: 'PlusCircle' },
  { key: 'tickets', label: 'Reportes de problemas', icon: 'LifeBuoy' },
];

export const DEV_TABS = [
  { key: 'board', label: 'Bolsa de proyectos', icon: 'Coins' },
  { key: 'mine', label: 'Mis proyectos', icon: 'Code2' },
  { key: 'wallet', label: 'Mi billetera', icon: 'Wallet' },
  { key: 'tickets', label: 'Tickets', icon: 'LifeBuoy' },
  { key: 'growth', label: 'Crecimiento', icon: 'TrendingUp' },
  { key: 'profile', label: 'Mi perfil', icon: 'Sliders' },
];

export const ADMIN_TABS = [
  { key: 'summary', label: 'Dinero y avance', icon: 'BarChart3' },
  { key: 'finance', label: 'Finanzas', icon: 'Wallet' },
  { key: 'approvals', label: 'Por aprobar', icon: 'UserCheck' },
  { key: 'requests', label: 'Solicitudes', icon: 'Inbox' },
  { key: 'projects', label: 'Proyectos', icon: 'FolderKanban' },
  { key: 'qa', label: 'Revisión de calidad', icon: 'ShieldCheck' },
  { key: 'tickets', label: 'Reportes', icon: 'LifeBuoy' },
  { key: 'users', label: 'Usuarios', icon: 'Users' },
  { key: 'skills', label: 'Habilidades', icon: 'Cpu' },
  { key: 'graph', label: 'Mapa de conexiones', icon: 'Network' },
  { key: 'audit', label: 'Historial', icon: 'FileCheck2' },
  { key: 'backups', label: 'Respaldos', icon: 'HardDrive' },
  { key: 'connections', label: 'Conexiones', icon: 'Database' },
];

export const PROJECT_CATEGORIES = [
  { value: 'web', label: 'Página o sistema web' },
  { value: 'movil', label: 'App móvil' },
  { value: 'ecommerce', label: 'Tienda en línea' },
  { value: 'sistema', label: 'Software a la medida' },
  { value: 'automatizacion', label: 'Automatización' },
];

export const ESTIMATE_FEATURES = [
  ['login', 'Inicio de sesión'],
  ['pagos', 'Cobros con tarjeta'],
  ['panelAdmin', 'Panel de control'],
  ['api', 'Conexión con otros sistemas'],
  ['chat', 'Mensajes o avisos'],
  ['reportes', 'Resumen de ventas y datos'],
  ['multiIdioma', 'Varios idiomas'],
];

export const AUDIT_LABELS = {
  PROYECTO_APROBADO: 'Proyecto publicado',
  PROYECTO_RECHAZADO: 'Solicitud rechazada',
  PROYECTO_ASIGNADO: 'Programador asignado',
  PROYECTO_ELIMINADO: 'Proyecto eliminado',
  ENTREGABLE_APROBADO: 'Archivos aprobados',
  ENTREGABLE_RECHAZADO: 'Archivos con ajustes pedidos',
  PROGRAMADOR_APROBADO: 'Programador aprobado',
  PROGRAMADOR_RECHAZADO: 'Programador rechazado',
  RETIRO_SOLICITADO: 'Retiro solicitado',
  RETIRO_APROBADO: 'Retiro aprobado',
  RETIRO_RECHAZADO: 'Retiro rechazado',
  PAGO_REEMBOLSADO: 'Pago reembolsado',
  RESPALDO_INICIADO: 'Respaldo iniciado',
  INCONSISTENCIA_DUAL: 'Alerta de sincronización dual',
  SISTEMA_INICIALIZADO: 'Sistema inicializado',
  CV_ACTUALIZADO: 'CV actualizado',
  CV_ELIMINADO: 'CV eliminado',
  USUARIO_EDITADO: 'Usuario actualizado',
  USUARIO_ELIMINADO: 'Usuario eliminado',
  HABILIDAD_GUARDADA: 'Habilidad guardada',
  HABILIDAD_ELIMINADA: 'Habilidad eliminada',
  CUENTA_BLOQUEADA: 'Cuenta bloqueada por intentos',
  CONTRASENA_CAMBIADA: 'Contraseña cambiada',
  CONTRASENA_RESTABLECIDA: 'Contraseña restablecida',
  SESIONES_CERRADAS: 'Sesiones cerradas',
};

export const GRAPH_COLORS = {
  Client: '#0F5E63',
  Developer: '#2E8B57',
  Admin: '#C8423B',
  Project: '#F4B942',
  Skill: '#1A7F85',
  Phase: '#55606A',
  Ticket: '#B7791F',
  Deliverable: '#3B8C6E',
};
