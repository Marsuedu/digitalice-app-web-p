import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  Filter,
  FileText,
  FileUp,
  FolderKanban,
  Grid3X3,
  Home,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Star,
  Table2,
  UploadCloud,
} from 'lucide-react';
import { api, Dashboard, DocumentItem, Project, User, WbsDependency, WbsItem } from './lib/api';

const statusLabel: Record<string, string> = {
  draft: 'Borrador',
  not_started: 'No iniciado',
  in_progress: 'En progreso',
  in_review: 'En revisión',
  observed: 'Observado',
  approved: 'Aprobado',
  completed: 'Completado',
  delayed: 'Retrasado',
  cancelled: 'Cancelado',
};

type LoadState = 'idle' | 'loading' | 'ready' | 'error';

export function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('projectdocs_user');
    try {
      return raw ? JSON.parse(raw) as User : null;
    } catch {
      localStorage.removeItem('projectdocs_user');
      localStorage.removeItem('projectdocs_token');
      return null;
    }
  });
  const [loginEmail, setLoginEmail] = useState('admin@example.com');
  const [loginPassword, setLoginPassword] = useState('Admin123!');
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [wbs, setWbs] = useState<WbsItem[]>([]);
  const [dependencies, setDependencies] = useState<WbsDependency[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<WbsItem | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState('');
  const [viewMode, setViewMode] = useState<'sheet' | 'gantt'>('sheet');
  const [zoom, setZoom] = useState<'day' | 'week' | 'month'>('week');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [state, setState] = useState<LoadState>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null;

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    try {
      const response = await api.login(loginEmail, loginPassword);
      localStorage.setItem('projectdocs_token', response.data.token);
      localStorage.setItem('projectdocs_user', JSON.stringify(response.data.user));
      setCurrentUser(response.data.user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    }
  }

  function handleLogout() {
    localStorage.removeItem('projectdocs_token');
    localStorage.removeItem('projectdocs_user');
    setCurrentUser(null);
    setProjects([]);
    setSelectedProjectId(null);
    setDashboard(null);
    setWbs([]);
    setDocuments([]);
  }

  async function loadInitial() {
    setState('loading');
    setMessage(null);
    try {
      const response = await api.getProjects();
      setProjects(response.data);
      setSelectedProjectId(response.data[0]?.id ?? null);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar la API.');
    }
  }

  async function loadProject(projectId: number) {
    setMessage(null);
    const [dashboardResponse, wbsResponse, documentResponse] = await Promise.all([
      api.getDashboard(projectId),
      api.getWbs(projectId),
      api.getDocuments(projectId),
    ]);
    setDashboard(dashboardResponse.data);
    setWbs(wbsResponse.data);
    setDependencies(wbsResponse.dependencies);
    setDocuments(documentResponse.data);
    setExpanded(new Set(wbsResponse.data.filter((item) => item.item_type === 'phase').map((item) => item.id)));
    setSelectedItem(wbsResponse.data[0] ?? null);
  }

  useEffect(() => {
    if (currentUser) {
      loadInitial();
    }
  }, [currentUser]);

  useEffect(() => {
    if (selectedProjectId) {
      loadProject(selectedProjectId).catch((error) => {
        setMessage(error instanceof Error ? error.message : 'No se pudo cargar el proyecto.');
      });
    }
  }, [selectedProjectId]);

  const visibleItems = useMemo(() => {
    const childrenByParent = new Map<number | null, WbsItem[]>();
    for (const item of wbs) {
      const key = item.parent_id ?? null;
      childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), item]);
    }

    const rows: Array<WbsItem & { level: number; hasChildren: boolean }> = [];
    const walk = (parentId: number | null, level: number) => {
      const children = childrenByParent.get(parentId) ?? [];
      for (const child of children) {
        const hasChildren = (childrenByParent.get(child.id) ?? []).length > 0;
        const matches = `${child.wbs_code ?? ''} ${child.title} ${child.owner_name ?? ''} ${child.status}`
          .toLowerCase()
          .includes(filter.toLowerCase());
        if (matches || !filter) {
          rows.push({ ...child, level, hasChildren });
        }
        if (expanded.has(child.id) || filter) {
          walk(child.id, level + 1);
        }
      }
    };
    walk(null, 0);
    return rows;
  }, [wbs, expanded, filter]);

  const timeline = useMemo(() => buildTimeline(visibleItems, selectedProject, zoom), [visibleItems, selectedProject, zoom]);

  function toggleExpanded(itemId: number) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProjectId) return;

    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set('project_id', String(selectedProjectId));
    if (selectedItem) {
      formData.set('wbs_item_id', String(selectedItem.id));
      formData.set('link_type', selectedItem.item_type);
    }

    try {
      await api.uploadDocument(formData);
      setMessage('Documento cargado en el storage configurado.');
      setUploadOpen(false);
      form.reset();
      await loadProject(selectedProjectId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar el documento.');
    }
  }

  if (!currentUser) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <div className="brand brand-large">
            <FolderKanban size={26} />
            <div>
              <strong>Project Docs</strong>
              <span>Seguimiento, Gantt y documentos</span>
            </div>
          </div>
          {message && <div className="notice">{message}</div>}
          <form className="login-form" onSubmit={handleLogin}>
            <label>
              Correo
              <input value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} type="email" autoComplete="email" />
            </label>
            <label>
              Contraseña
              <input value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} type="password" autoComplete="current-password" />
            </label>
            <button type="submit" className="primary-button">
              <ShieldCheck size={17} />
              Ingresar
            </button>
          </form>
          <div className="login-hint">
            <strong>Demo</strong>
            <span>admin@example.com / Admin123!</span>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="side-menu">
        <div className="rail-logo">
          <FolderKanban size={20} />
        </div>
        <nav>
          <button className="active" type="button"><Home size={18} /><span>Inicio</span></button>
          <button type="button"><Bell size={18} /><span>Alertas</span></button>
          <button type="button"><Search size={18} /><span>Buscar</span></button>
          <button type="button"><FolderKanban size={18} /><span>Explorar</span></button>
          <button type="button"><Grid3X3 size={18} /><span>Apps</span></button>
        </nav>
        <button className="logout-button" type="button" onClick={handleLogout}>
          <LogOut size={18} />
          <span>Salir</span>
        </button>
      </aside>

      <aside className="workspace-pane">
        <div className="workspace-head">
          <div className="workspace-icon"><FolderKanban size={18} /></div>
          <div className="workspace-actions">
            <Star size={16} />
            <MoreVertical size={16} />
          </div>
        </div>
        <h2>Proyectos Demo</h2>
        <button type="button" className="workspace-add"><Plus size={16} /> Agregar al espacio</button>
        <div className="workspace-tree">
          <span className="tree-title"><ChevronDown size={15} /> Elementos del espacio</span>
          {projects.map((project) => (
            <button
              type="button"
              key={project.id}
              className={selectedProjectId === project.id ? 'selected' : ''}
              onClick={() => setSelectedProjectId(project.id)}
            >
              <FileText size={16} />
              <span>{project.code}</span>
            </button>
          ))}
        </div>
      </aside>

      <header className="topbar">
        <span>Quedan 30 días de prueba del plan de Negocios.</span>
        <button type="button">Cambiar a una versión superior</button>
      </header>

      <section className="sheet-header">
        <div className="sheet-title">
          <div className="sheet-icon"><FileText size={18} /></div>
          <div>
            <h1>{selectedProject?.name ?? (state === 'loading' ? 'Cargando proyecto' : 'Sin proyectos')}</h1>
            <span>{selectedProject?.client_name ?? currentUser.organization_name ?? 'Cliente demo'}</span>
          </div>
        </div>
        <div className="user-chip">
          <div>
            <strong>{currentUser.name}</strong>
            <span>{currentUser.email}</span>
          </div>
        </div>
        <div className="topbar-actions">
          <select
            value={selectedProjectId ?? ''}
            onChange={(event) => setSelectedProjectId(Number(event.target.value))}
            aria-label="Proyecto"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.code} - {project.name}
              </option>
            ))}
          </select>
          <button type="button" className="icon-button" onClick={() => selectedProjectId && loadProject(selectedProjectId)} title="Actualizar">
            <RefreshCw size={18} />
          </button>
          <button type="button" className="share-button"><Share2 size={17} /> Compartir</button>
        </div>
      </section>

      {message && <div className="notice">{message}</div>}

      <section className="metrics-grid">
        <Metric label="Avance WBS" value={`${Math.round(Number(dashboard?.wbs.average_progress ?? selectedProject?.progress_percent ?? 0))}%`} />
        <Metric label="Elementos completados" value={`${dashboard?.wbs.completed_items ?? 0}/${dashboard?.wbs.total_items ?? 0}`} />
        <Metric label="Documentos pendientes" value={String(dashboard?.documents.pending_documents ?? 0)} />
        <Metric label="Comentarios abiertos" value={String(dashboard?.comments.open_comments ?? 0)} />
      </section>

      <section className="workbench">
        <div className="sheet-toolbar">
          <button type="button" className={viewMode === 'sheet' ? 'active' : ''} onClick={() => setViewMode('sheet')}><Table2 size={16} /> Tabla</button>
          <button type="button" className={viewMode === 'gantt' ? 'active' : ''} onClick={() => setViewMode('gantt')}><CalendarDays size={16} /> Gantt</button>
          <div className="search">
            <Search size={16} />
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Buscar WBS, responsable o estado" />
          </div>
          <button type="button"><Filter size={16} /> Filtro</button>
          <div className="segmented">
            {(['day', 'week', 'month'] as const).map((option) => (
              <button key={option} type="button" className={zoom === option ? 'active' : ''} onClick={() => setZoom(option)}>
                {option === 'day' ? 'Día' : option === 'week' ? 'Semana' : 'Mes'}
              </button>
            ))}
          </div>
          <button type="button" className="primary-button" onClick={() => setUploadOpen(true)}>
            <FileUp size={17} />
            Cargar
          </button>
        </div>

        {viewMode === 'sheet' ? (
          <div className="sheet-grid">
            <div className="sheet-row sheet-columns">
              <span>#</span>
              <span>Phase/Task</span>
              <span>Description</span>
              <span>Owner</span>
              <span>Status</span>
              <span>Start Date</span>
              <span>End Date</span>
              <span>Priority</span>
              <span>Docs</span>
            </div>
            {visibleItems.map((item, index) => (
              <button
                type="button"
                key={item.id}
                className={`sheet-row ${selectedItem?.id === item.id ? 'selected' : ''} row-${item.item_type}`}
                onClick={() => setSelectedItem(item)}
              >
                <span className="row-number">{index + 1}</span>
                <span className="sheet-task" style={{ paddingLeft: item.level * 22 }}>
                  {item.hasChildren && (
                    <span
                      className="tree-toggle"
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleExpanded(item.id);
                      }}
                    >
                      {expanded.has(item.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </span>
                  )}
                  <strong>{item.wbs_code}</strong>
                  {item.title}
                </span>
                <span>{item.item_type}</span>
                <span>{item.owner_name ?? '-'}</span>
                <span><StatusPill status={item.status} /></span>
                <span>{formatDate(item.start_date)}</span>
                <span>{formatDate(item.end_date)}</span>
                <span><PriorityMark priority={item.priority} /></span>
                <span>{documents.filter((document) => document.project_id === item.project_id).length}</span>
              </button>
            ))}
            <button type="button" className="sheet-add-row"><Plus size={16} /> Nueva fila</button>
          </div>
        ) : (
          <div className="gantt-layout">
            <div className="gantt-table">
              <div className="gantt-head grid-row">
                <span>WBS</span>
                <span>Nombre</span>
                <span>Resp.</span>
                <span>%</span>
              </div>
              {visibleItems.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`grid-row gantt-row ${selectedItem?.id === item.id ? 'selected' : ''}`}
                  onClick={() => setSelectedItem(item)}
                >
                  <span className="wbs-cell" style={{ paddingLeft: item.level * 18 }}>
                    {item.hasChildren && (
                      <span
                        className="tree-toggle"
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleExpanded(item.id);
                        }}
                      >
                        {expanded.has(item.id) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </span>
                    )}
                    {item.wbs_code}
                  </span>
                  <span className="title-cell">{item.title}</span>
                  <span>{item.owner_name ?? '-'}</span>
                  <span>{Math.round(Number(item.progress_percent))}%</span>
                </button>
              ))}
            </div>

            <div className="timeline" style={{ '--columns': timeline.headers.length } as React.CSSProperties}>
              <div className="timeline-head">
                {timeline.headers.map((header) => (
                  <span key={header}>{header}</span>
                ))}
              </div>
              {visibleItems.map((item) => (
                <button type="button" key={item.id} className="timeline-row" onClick={() => setSelectedItem(item)}>
                  <span
                    className={`bar bar-${item.status} type-${item.item_type}`}
                    style={barStyle(item, timeline.start, timeline.totalDays)}
                    title={`${item.title} ${formatDate(item.start_date)} - ${formatDate(item.end_date)}`}
                  >
                    <i style={{ width: `${Math.min(100, Number(item.progress_percent))}%` }} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <aside className="detail-panel">
        <div>
          <span className="eyebrow">Detalle</span>
          <h2>{selectedItem?.title ?? 'Selecciona un elemento'}</h2>
        </div>
        {selectedItem && (
          <div className="detail-grid">
            <Info label="Tipo" value={selectedItem.item_type} />
            <Info label="Estado" value={statusLabel[selectedItem.status] ?? selectedItem.status} />
            <Info label="Responsable" value={selectedItem.owner_name ?? '-'} />
            <Info label="Riesgo" value={selectedItem.risk_status} />
            <Info label="Inicio" value={formatDate(selectedItem.start_date)} />
            <Info label="Fin" value={formatDate(selectedItem.end_date)} />
            <Info label="Dependencias" value={dependencyText(selectedItem, dependencies)} />
          </div>
        )}
        <div className="document-list">
          <h3>Documentos del proyecto</h3>
          {documents.slice(0, 7).map((document) => (
            <a href={document.web_url ?? '#'} target="_blank" rel="noreferrer" key={document.id} className="document-row">
              <span>
                <strong>{document.document_code ?? `DOC-${document.id}`}</strong>
                {document.title}
              </span>
              <em>{document.storage_provider}</em>
            </a>
          ))}
        </div>
      </aside>

      {uploadOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setUploadOpen(false)}>
          <form className="upload-modal" onSubmit={handleUpload} onClick={(event) => event.stopPropagation()}>
            <header>
              <UploadCloud size={22} />
              <h2>Carga documental</h2>
            </header>
            <label>
              Nombre del documento
              <input name="title" required placeholder="Entregable técnico" />
            </label>
            <label>
              Código documental
              <input name="document_code" placeholder="DOC-CIV-015" />
            </label>
            <label>
              Tipo documental
              <input name="document_type" placeholder="entregable" />
            </label>
            <label>
              Fecha compromiso
              <input name="due_date" type="date" />
            </label>
            <label>
              Archivo
              <input name="file" type="file" required />
            </label>
            <label>
              Comentario de carga
              <textarea name="change_comment" rows={3} />
            </label>
            <footer>
              <button type="button" onClick={() => setUploadOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button">
                <UploadCloud size={17} />
                Subir
              </button>
            </footer>
          </form>
        </div>
      )}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  return <span className={`sheet-status status-${status}`}>{statusLabel[status] ?? status}</span>;
}

function PriorityMark({ priority }: { priority: string }) {
  const label = priority === 'critical' ? '!' : priority === 'high' ? '↑' : priority === 'medium' ? '–' : '↓';
  return <span className={`priority-mark priority-${priority}`}>{label}</span>;
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function buildTimeline(items: WbsItem[], project: Project | null, zoom: 'day' | 'week' | 'month') {
  const dates = [
    ...items.flatMap((item) => [item.start_date, item.end_date]),
    project?.start_date,
    project?.end_date,
  ]
    .filter(Boolean)
    .map((date) => new Date(`${date}T00:00:00`));

  const start = dates.length ? new Date(Math.min(...dates.map(Number))) : new Date();
  const end = dates.length ? new Date(Math.max(...dates.map(Number))) : new Date();
  const totalDays = Math.max(1, differenceInDays(start, end) + 1);
  const step = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 30;
  const headers: string[] = [];
  for (let index = 0; index < totalDays; index += step) {
    const current = addDays(start, index);
    headers.push(current.toLocaleDateString('es-PE', { day: '2-digit', month: 'short' }));
  }

  return { start, totalDays, headers };
}

function barStyle(item: WbsItem, timelineStart: Date, totalDays: number): React.CSSProperties {
  if (!item.start_date || !item.end_date) {
    return { left: '0%', width: '0%' };
  }

  const start = new Date(`${item.start_date}T00:00:00`);
  const end = new Date(`${item.end_date}T00:00:00`);
  const offset = Math.max(0, differenceInDays(timelineStart, start));
  const duration = Math.max(1, differenceInDays(start, end) + 1);
  return {
    left: `${(offset / totalDays) * 100}%`,
    width: `${Math.max(1.2, (duration / totalDays) * 100)}%`,
  };
}

function dependencyText(item: WbsItem, dependencies: WbsDependency[]) {
  const incoming = dependencies.filter((dependency) => Number(dependency.successor_item_id) === Number(item.id));
  if (!incoming.length) return 'Sin dependencias';
  return incoming.map((dependency) => `${dependency.dependency_type} #${dependency.predecessor_item_id}`).join(', ');
}

function differenceInDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  return new Date(`${value}T00:00:00`).toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
