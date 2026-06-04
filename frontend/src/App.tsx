import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  Camera,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  FileText,
  FileUp,
  FolderKanban,
  Home,
  Info as InfoCircle,
  LockKeyhole,
  LogOut,
  Mail,
  MessageSquareText,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Phone,
  PieChart,
  Plus,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  ShieldAlert,
  Star,
  Table2,
  Trash2,
  UploadCloud,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { api, AdminOverview, CreateProjectPayload, CreateWbsPayload, Dashboard, DocumentItem, documentOpenUrl, Organization, Project, ProjectMember, Role, User, WbsDependency, WbsHistoryItem, WbsItem } from './lib/api';

declare global {
  interface Window {
    grecaptcha?: {
      ready: (callback: () => void) => void;
      execute: (siteKey: string, options: { action: string }) => Promise<string>;
    };
  }
}

const statusLabel: Record<string, string> = {
  draft: 'Borrador',
  not_started: 'No iniciado',
  in_progress: 'En progreso',
  in_review: 'En revisión',
  observed: 'Observado',
  approved: 'Aprobado',
  completed: 'Completado',
  delayed: 'Retrasado',
  reprogrammed: 'Reprogramado',
  cancelled: 'Cancelado',
};

const statusOptions = [
  'not_started',
  'in_progress',
  'in_review',
  'observed',
  'completed',
  'delayed',
  'reprogrammed',
  'cancelled',
];

const activityTabs = ['comments', 'history'] as const;
const activityTabLabel: Record<(typeof activityTabs)[number], string> = {
  comments: 'Comentarios',
  history: 'Historial',
};

const documentUploadExtensions = ['PDF', 'DOC', 'DOCX', 'XLS', 'XLSX', 'PPT', 'PPTX', 'ZIP'];
const documentUploadAccept = '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip';
const documentUploadMaxBytes = 100 * 1024 * 1024;
const documentUploadMaxLabel = '100 MB';
const documentUploadFormatsLabel = documentUploadExtensions.join(', ');
const documentStatusOptions = ['in_review', 'observed', 'approved', 'rejected'];
const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY ?? '';
const documentKanbanColumns = [
  {
    id: 'todo',
    title: 'Por Hacer',
    caption: 'Pendientes',
    statuses: ['pending_upload', 'uploaded', 'rejected', 'expired'],
    accent: 'todo',
  },
  {
    id: 'review',
    title: 'En Revisión',
    caption: 'En curso',
    statuses: ['in_review'],
    accent: 'review',
  },
  {
    id: 'observed',
    title: 'Observado',
    caption: 'Con comentarios',
    statuses: ['observed'],
    accent: 'observed',
  },
  {
    id: 'approved',
    title: 'Aprobado',
    caption: 'Liberados',
    statuses: ['approved'],
    accent: 'approved',
  },
] as const;
type DocumentKanbanColumnId = (typeof documentKanbanColumns)[number]['id'];
const itemTypeOptions: Array<{ value: WbsItem['item_type']; label: string }> = [
  { value: 'phase', label: 'Fase' },
  { value: 'milestone', label: 'Hito' },
  { value: 'activity', label: 'Actividad' },
  { value: 'task', label: 'Tarea' },
  { value: 'subtask', label: 'Subtarea' },
];
const projectImportHeaders = ['project_code', 'project_name', 'client_name', 'project_description', 'project_start_date', 'project_end_date', 'project_priority'] as const;
const wbsImportHeaders = ['wbs_code', 'parent_wbs_code', 'item_type', 'title', 'description', 'owner_email', 'start_date', 'end_date', 'progress_percent', 'status', 'priority'] as const;
const projectImportTemplateHeaders = [...projectImportHeaders, ...wbsImportHeaders] as const;

type LoadState = 'idle' | 'loading' | 'ready' | 'error';
type DependencyDraft = {
  predecessor_item_id: string;
  dependency_type: 'FS' | 'SS' | 'FF' | 'SF';
  lag_days: string;
};
type ProjectImportRow = Record<(typeof projectImportHeaders)[number], string>;
type WbsImportRow = Record<(typeof wbsImportHeaders)[number], string>;
type ProjectImportDraft = {
  project: ProjectImportRow;
  wbsRows: WbsImportRow[];
};

const emptyDependencyDraft = (): DependencyDraft => ({
  predecessor_item_id: '',
  dependency_type: 'FS',
  lag_days: '0',
});

const brandLogo = '/brand/impacto-positivo-logo.png';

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
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [recaptchaReady, setRecaptchaReady] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [adminOverview, setAdminOverview] = useState<AdminOverview | null>(null);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [activePage, setActivePage] = useState<'home' | 'projects' | 'admin' | 'profile'>('home');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [projectDashboards, setProjectDashboards] = useState<Record<number, Dashboard>>({});
  const [dashboardScope, setDashboardScope] = useState<'all' | number>('all');
  const [workspaceCollapsed, setWorkspaceCollapsed] = useState(false);
  const [wbs, setWbs] = useState<WbsItem[]>([]);
  const [dependencies, setDependencies] = useState<WbsDependency[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [activityDocuments, setActivityDocuments] = useState<DocumentItem[]>([]);
  const [documentWbsFilter, setDocumentWbsFilter] = useState<'all' | string>('all');
  const [previewDocument, setPreviewDocument] = useState<DocumentItem | null>(null);
  const [documentToDelete, setDocumentToDelete] = useState<DocumentItem | null>(null);
  const [selectedItem, setSelectedItem] = useState<WbsItem | null>(null);
  const [history, setHistory] = useState<WbsHistoryItem[]>([]);
  const [activityTab, setActivityTab] = useState<(typeof activityTabs)[number]>('comments');
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [filter, setFilter] = useState('');
  const [viewMode, setViewMode] = useState<'sheet' | 'gantt' | 'progress' | 'documents'>('sheet');
  const [zoom, setZoom] = useState<'weeks' | 'months' | 'quarters'>('months');
  const [ganttSidebarWidth, setGanttSidebarWidth] = useState(400);
  const isResizingRef = useRef(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFileMeta, setUploadFileMeta] = useState<{ name: string; size: string } | null>(null);
  const [quickUploadFileMeta, setQuickUploadFileMeta] = useState<{ name: string; size: string } | null>(null);
  const uploadFileInputRef = useRef<HTMLInputElement | null>(null);
  const quickUploadFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [rowOpen, setRowOpen] = useState(false);
  const [projectOpen, setProjectOpen] = useState(false);
  const [projectEditOpen, setProjectEditOpen] = useState(false);
  const [documentEditOpen, setDocumentEditOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<DocumentItem | null>(null);
  const [projectImportDraft, setProjectImportDraft] = useState<ProjectImportDraft | null>(null);
  const [projectImportFileMeta, setProjectImportFileMeta] = useState<{ name: string; count: number } | null>(null);
  const projectImportInputRef = useRef<HTMLInputElement | null>(null);
  const [rowDependencies, setRowDependencies] = useState<DependencyDraft[]>([emptyDependencyDraft()]);
  const [rowItemType, setRowItemType] = useState<WbsItem['item_type']>('activity');
  const [rowParentId, setRowParentId] = useState<string>('');
  const [rowWbsCode, setRowWbsCode] = useState('');
  const [editDependencies, setEditDependencies] = useState<DependencyDraft[]>([]);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());
  const [state, setState] = useState<LoadState>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const selectedProject = projects.find((project) => project.id === selectedProjectId) ?? null;
  const canAdmin = Boolean(currentUser?.is_global_admin || currentUser?.email === 'admin@example.com');
  const selectedProjectPermissions = selectedProject?.permissions ?? [];
  const selectedProjectRoles = selectedProject?.user_roles ?? [];
  const isProjectReadOnlyRole = !canAdmin && selectedProjectRoles.some((role) => role === 'viewer' || role === 'external_client');
  const canCreateProject = canAdmin;
  const canEditWbs = !isProjectReadOnlyRole && (canAdmin || selectedProjectPermissions.includes('wbs.write'));
  const canUpdateProgress = !isProjectReadOnlyRole && (canAdmin || selectedProjectPermissions.includes('wbs.progress'));
  const canUploadDocuments = !isProjectReadOnlyRole && (canAdmin || selectedProjectPermissions.includes('documents.upload'));
  const canReviewDocuments = !isProjectReadOnlyRole && (canAdmin || selectedProjectPermissions.includes('documents.review'));
  const canComment = !isProjectReadOnlyRole && (canAdmin || selectedProjectPermissions.includes('comments.write'));
  const visibleActivity = history.filter((event) => {
    if (activityTab === 'comments') return event.event_type === 'comment';
    return event.event_type === activityTab;
  });
  const generatedRowWbsCode = useMemo(() => generateNextWbsCode(wbs, rowItemType, rowParentId), [wbs, rowItemType, rowParentId]);

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      setGanttSidebarWidth(Math.min(Math.max(e.clientX - 64, 250), 800));
    };
    const handleMouseUp = () => {
      isResizingRef.current = false;
      document.body.style.cursor = '';
    };
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  useEffect(() => {
    setMessage(null);
    setProfileMenuOpen(false);
  }, [activePage, selectedProjectId, viewMode]);

  useEffect(() => {
    if (currentUser || !recaptchaSiteKey) return;

    const markReady = () => {
      window.grecaptcha?.ready(() => setRecaptchaReady(true));
    };

    if (window.grecaptcha) {
      markReady();
      return;
    }

    const existingScript = document.getElementById('google-recaptcha-v3');
    if (existingScript) {
      existingScript.addEventListener('load', markReady, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = 'google-recaptcha-v3';
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(recaptchaSiteKey)}`;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', markReady, { once: true });
    script.addEventListener('error', () => {
      setRecaptchaReady(false);
      setMessage('No se pudo cargar reCAPTCHA. Revisa la conexion e intenta nuevamente.');
    }, { once: true });
    document.head.appendChild(script);
  }, [currentUser]);

  useEffect(() => {
    setDocumentWbsFilter('all');
    setPreviewDocument(null);
    setDocumentToDelete(null);
  }, [selectedProjectId]);

  useEffect(() => {
    if (!rowOpen) return;
    setRowWbsCode(generatedRowWbsCode);
  }, [generatedRowWbsCode, rowOpen]);

  async function getRecaptchaLoginToken(): Promise<string> {
    if (!recaptchaSiteKey || !window.grecaptcha) {
      throw new Error('reCAPTCHA no esta listo. Recarga la pagina e intenta nuevamente.');
    }

    return new Promise((resolve, reject) => {
      window.grecaptcha?.ready(() => {
        window.grecaptcha
          ?.execute(recaptchaSiteKey, { action: 'login' })
          .then(resolve)
          .catch(() => reject(new Error('No se pudo validar reCAPTCHA.')));
      });
    });
  }

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    if (!recaptchaSiteKey) {
      setMessage('Falta configurar la clave publica de reCAPTCHA.');
      return;
    }
    if (!recaptchaReady) {
      setMessage('reCAPTCHA aun se esta cargando. Intenta nuevamente en unos segundos.');
      return;
    }

    setLoginSubmitting(true);
    try {
      const recaptchaToken = await getRecaptchaLoginToken();
      const response = await api.login(loginEmail, loginPassword, recaptchaToken);
      localStorage.setItem('projectdocs_token', response.data.token);
      localStorage.setItem('projectdocs_user', JSON.stringify(response.data.user));
      setCurrentUser(response.data.user);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo iniciar sesión.');
    } finally {
      setLoginSubmitting(false);
    }
  }

  function handleLogout() {
    localStorage.removeItem('projectdocs_token');
    localStorage.removeItem('projectdocs_user');
    setCurrentUser(null);
    setUsers([]);
    setProjects([]);
    setAdminOverview(null);
    setSelectedProjectId(null);
    setDashboard(null);
    setWbs([]);
    setDocuments([]);
  }

  async function handleAvatarUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const formData = new FormData();
    formData.set('avatar', file);
    try {
      const response = await api.uploadAvatar(formData);
      localStorage.setItem('projectdocs_user', JSON.stringify(response.data.user));
      setCurrentUser(response.data.user);
      const usersResponse = await api.getUsers();
      setUsers(usersResponse.data);
      setMessage('Foto de usuario actualizada.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo subir la foto.');
    }
  }

  async function handleProfileUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const formData = new FormData(event.currentTarget);

    try {
      const response = await api.updateProfile({
        name: String(formData.get('name') ?? ''),
        email: String(formData.get('email') ?? ''),
        phone: String(formData.get('phone') ?? ''),
      });
      localStorage.setItem('projectdocs_user', JSON.stringify(response.data.user));
      setCurrentUser(response.data.user);
      const usersResponse = await api.getUsers();
      setUsers(usersResponse.data);
      setMessage('Tus datos fueron actualizados.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar tu perfil.');
    }
  }

  async function handlePasswordUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const formData = new FormData(event.currentTarget);
    const currentPassword = String(formData.get('current_password') ?? '');
    const password = String(formData.get('password') ?? '');
    const passwordConfirmation = String(formData.get('password_confirmation') ?? '');

    try {
      await api.updatePassword({
        current_password: currentPassword,
        password,
        password_confirmation: passwordConfirmation,
      });
      setPasswordModalOpen(false);
      setMessage('Contraseña actualizada correctamente.');
      event.currentTarget.reset();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cambiar la contraseña.');
    }
  }

  async function loadInitial() {
    setState('loading');
    setMessage(null);
    try {
      const [response, usersResponse] = await Promise.all([api.getProjects(), api.getUsers()]);
      setUsers(usersResponse.data);
      setProjects(response.data);
      setSelectedProjectId(response.data[0]?.id ?? null);
      setDashboardScope('all');
      const dashboardEntries = await Promise.all(response.data.map(async (project) => {
        const dashboardResponse = await api.getDashboard(project.id);
        return [project.id, dashboardResponse.data] as const;
      }));
      setProjectDashboards(Object.fromEntries(dashboardEntries));
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar la API.');
    }
  }

  async function loadAdminOverview() {
    if (!canAdmin) return;

    setMessage(null);
    try {
      const response = await api.getAdminOverview();
      setAdminOverview(response.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar administración.');
    }
  }

  function isSectionCollapsed(section: string): boolean {
    return collapsedSections.has(section);
  }

  function toggleSection(section: string): void {
    setCollapsedSections((current) => {
      const next = new Set(current);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  }

  async function loadProject(projectId: number) {
    setMessage(null);
    const [dashboardResponse, wbsResponse, documentResponse] = await Promise.all([
      api.getDashboard(projectId),
      api.getWbs(projectId),
      api.getDocuments(projectId),
    ]);
    setDashboard(dashboardResponse.data);
    setProjectDashboards((current) => ({ ...current, [projectId]: dashboardResponse.data }));
    setWbs(wbsResponse.data);
    setDependencies(wbsResponse.dependencies);
    setDocuments(documentResponse.data);
    setExpanded(new Set(
      wbsResponse.data
        .map((item) => item.parent_id)
        .filter((parentId): parentId is number => parentId !== null && parentId !== undefined),
    ));
    setSelectedItem(wbsResponse.data[0] ?? null);
    return { items: wbsResponse.data, dependencies: wbsResponse.dependencies };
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

  useEffect(() => {
    if (activePage === 'admin' && canAdmin) {
      loadAdminOverview();
    }
  }, [activePage, canAdmin]);

  useEffect(() => {
    if (projectOpen && canAdmin && !adminOverview) {
      loadAdminOverview();
    }
  }, [projectOpen, canAdmin, adminOverview]);

  useEffect(() => {
    let ignore = false;
    if (!selectedItem) {
      setActivityDocuments([]);
      setHistory([]);
      return;
    }

    Promise.all([
      api.getWbsDocuments(selectedItem.id),
      api.getWbsHistory(selectedItem.id),
    ])
      .then(([documentResponse, historyResponse]) => {
        if (!ignore) {
          setActivityDocuments(documentResponse.data);
          setHistory(historyResponse.data);
        }
      })
      .catch((error) => {
        if (!ignore) {
          setActivityDocuments([]);
          setHistory([]);
          setMessage(error instanceof Error ? error.message : 'No se pudieron cargar los documentos de la actividad.');
        }
      });

    return () => {
      ignore = true;
    };
  }, [selectedItem?.id]);

  const visibleItems = useMemo(() => {
    const childrenByParent = new Map<number | null, WbsItem[]>();
    for (const item of wbs) {
      const key = item.parent_id ?? null;
      childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), item]);
    }

    const rows: Array<WbsItem & { level: number; hasChildren: boolean; outlineNumber: string }> = [];
    const walk = (parentId: number | null, level: number, prefix: string) => {
      const children = childrenByParent.get(parentId) ?? [];
      children.forEach((child, index) => {
        const hasChildren = (childrenByParent.get(child.id) ?? []).length > 0;
        const outlineNumber = prefix ? `${prefix}.${index + 1}` : String(index + 1);
        const matches = `${child.wbs_code ?? ''} ${child.title} ${child.owner_name ?? ''} ${child.status}`
          .toLowerCase()
          .includes(filter.toLowerCase());
        if (matches || !filter) {
          rows.push({ ...child, level, hasChildren, outlineNumber });
        }
        if (expanded.has(child.id) || filter) {
          walk(child.id, level + 1, outlineNumber);
        }
      });
    };
    walk(null, 0, '');
    return rows;
  }, [wbs, expanded, filter]);

  const visibleDocuments = useMemo(() => {
    const term = filter.trim().toLowerCase();
    const filteredByTask = documentWbsFilter === 'all'
      ? documents
      : documents.filter((document) => String(document.wbs_item_id ?? '') === documentWbsFilter);
    const ordered = [...filteredByTask].sort((a, b) => documentDateTime(b.created_at) - documentDateTime(a.created_at));
    if (!term) return ordered;

    return ordered.filter((document) => `${document.title} ${document.document_code ?? ''} ${document.wbs_code ?? ''} ${document.wbs_title ?? ''} ${document.owner_name ?? ''} ${document.created_by_name ?? ''} ${document.status} ${document.storage_provider}`
      .toLowerCase()
      .includes(term));
  }, [documents, documentWbsFilter, filter]);
  const documentFilterItems = useMemo(() => wbs
    .filter((item) => item.item_type !== 'phase' && item.item_type !== 'milestone')
    .sort((a, b) => (a.wbs_code ?? '').localeCompare(b.wbs_code ?? '', 'es') || a.title.localeCompare(b.title, 'es')),
  [wbs]);
  const documentsByKanbanColumn = useMemo(() => {
    const grouped = documentKanbanColumns.reduce((accumulator, column) => {
      accumulator[column.id] = [];
      return accumulator;
    }, {} as Record<DocumentKanbanColumnId, DocumentItem[]>);

    visibleDocuments.forEach((document) => {
      const column = documentKanbanColumns.find((candidate) => (candidate.statuses as readonly string[]).includes(document.status)) ?? documentKanbanColumns[0];
      grouped[column.id].push(document);
    });

    return grouped;
  }, [visibleDocuments]);

  const userAvatarByName = useMemo(() => {
    const map = new Map<string, string | null | undefined>();
    users.forEach((user) => map.set(user.name.toLowerCase(), user.avatar_url));
    return map;
  }, [users]);

  const uploadActivityOptions = useMemo(() => {
    const childrenByParent = new Map<number | null, WbsItem[]>();
    for (const item of wbs) {
      const key = item.parent_id ?? null;
      childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), item]);
    }

    const rows: Array<WbsItem & { level: number }> = [];
    const walk = (parentId: number | null, level: number) => {
      for (const child of childrenByParent.get(parentId) ?? []) {
        rows.push({ ...child, level });
        walk(child.id, level + 1);
      }
    };
    walk(null, 0);

    return rows;
  }, [wbs]);

  const progressItems = useMemo(() => {
    const childrenByParent = new Map<number | null, WbsItem[]>();
    for (const item of wbs) {
      const key = item.parent_id ?? null;
      childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), item]);
    }

    const rows: Array<WbsItem & { level: number; hasChildren: boolean; outlineNumber: string }> = [];
    const term = filter.trim().toLowerCase();
    const walk = (parentId: number | null, level: number, prefix: string) => {
      const children = childrenByParent.get(parentId) ?? [];
      children.forEach((child, index) => {
        const hasChildren = (childrenByParent.get(child.id) ?? []).length > 0;
        const outlineNumber = prefix ? `${prefix}.${index + 1}` : String(index + 1);
        const matches = `${child.wbs_code ?? ''} ${child.title} ${child.owner_name ?? ''} ${child.status} ${itemTypeLabel(child.item_type)}`
          .toLowerCase()
          .includes(term);
        if (matches || !term) {
          rows.push({ ...child, level, hasChildren, outlineNumber });
        }
        walk(child.id, level + 1, outlineNumber);
      });
    };
    walk(null, 0, '');
    return rows;
  }, [wbs, filter]);
  const timeline = useMemo(() => buildTimeline(progressItems, selectedProject, zoom), [progressItems, selectedProject, zoom]);
  const progressComparisons = useMemo(() => progressItems.map((item) => ({
    item,
    metrics: getProgressComparison(item, wbs),
  })), [progressItems, wbs]);

  const dependencyOptions = useMemo(() => wbs.map((item) => ({
    id: item.id,
    label: `${item.wbs_code ?? 'WBS'} - ${item.title}`,
  })), [wbs]);

  function toggleExpanded(itemId: number) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function openItemEditor(item: WbsItem) {
    setSelectedItem(item);
    setEditDependencies(dependencyDraftsForItem(item.id, dependencies));
    setEditOpen(true);
  }

  async function openProjectFromDashboard(projectId: number, focusAttention = false) {
    setActivePage('projects');
    setViewMode('sheet');
    setSelectedProjectId(projectId);

    if (!focusAttention) {
      return;
    }

    try {
      const loaded = await loadProject(projectId);
      const focusItem = pickAttentionItem(loaded.items);
      if (focusItem) {
        setSelectedItem(focusItem);
        setEditDependencies(dependencyDraftsForItem(focusItem.id, loaded.dependencies));
        setEditOpen(true);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo abrir la actividad relacionada.');
    }
  }

  function openCreateRowModal() {
    setRowDependencies([emptyDependencyDraft()]);
    setRowItemType('activity');
    setRowParentId('');
    setRowWbsCode(generateNextWbsCode(wbs, 'activity', ''));
    setRowOpen(true);
  }

  function updateDependencyDraft(
    mode: 'row' | 'edit',
    index: number,
    key: keyof DependencyDraft,
    value: string,
  ) {
    const setter = mode === 'row' ? setRowDependencies : setEditDependencies;
    setter((current) => current.map((dependency, dependencyIndex) => (
      dependencyIndex === index ? { ...dependency, [key]: value } : dependency
    )));
  }

  function addDependencyDraft(mode: 'row' | 'edit') {
    const setter = mode === 'row' ? setRowDependencies : setEditDependencies;
    setter((current) => [...current, emptyDependencyDraft()]);
  }

  function removeDependencyDraft(mode: 'row' | 'edit', index: number) {
    const setter = mode === 'row' ? setRowDependencies : setEditDependencies;
    setter((current) => {
      const next = current.filter((_, dependencyIndex) => dependencyIndex !== index);
      return next.length ? next : [emptyDependencyDraft()];
    });
  }

  function dependencyPayload(drafts: DependencyDraft[]) {
    return drafts
      .filter((dependency) => dependency.predecessor_item_id)
      .map((dependency) => ({
        predecessor_item_id: Number(dependency.predecessor_item_id),
        dependency_type: dependency.dependency_type,
        lag_days: Number(dependency.lag_days || 0),
      }));
  }

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProjectId) return;
    if (!canUploadDocuments) {
      setMessage('No tienes permiso para subir documentos en este proyecto.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const file = formData.get('file');
    if (file instanceof File) {
      const fileError = validateDocumentUploadFile(file);
      if (fileError) {
        setMessage(fileError);
        return;
      }
    }
    formData.set('project_id', String(selectedProjectId));
    const wbsItemId = String(formData.get('wbs_item_id') ?? '');
    if (wbsItemId) {
      const linkedItem = wbs.find((item) => Number(item.id) === Number(wbsItemId));
      formData.set('link_type', linkedItem?.item_type ?? 'task');
    } else {
      formData.delete('wbs_item_id');
      formData.delete('link_type');
    }

    try {
      await api.uploadDocument(formData);
      setMessage('Documento cargado en el storage configurado.');
      setUploadOpen(false);
      setUploadFileMeta(null);
      setQuickUploadFileMeta(null);
      if (uploadFileInputRef.current) uploadFileInputRef.current.value = '';
      if (quickUploadFileInputRef.current) quickUploadFileInputRef.current.value = '';
      form.reset();
      const projectDocuments = await api.getDocuments(selectedProjectId);
      setDocuments(projectDocuments.data);
      if (wbsItemId && selectedItem && Number(wbsItemId) === Number(selectedItem.id)) {
        const [activityDocumentResponse, historyResponse] = await Promise.all([
          api.getWbsDocuments(selectedItem.id),
          api.getWbsHistory(selectedItem.id),
        ]);
        setActivityDocuments(activityDocumentResponse.data);
        setHistory(historyResponse.data);
        setActivityTab('history');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo cargar el documento.');
    }
  }

  async function handleCreateProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const projectPayload = projectPayloadFromForm(formData);

    try {
      const response = await api.createProject(projectPayload);
      let createdWbsCount = 0;
      if (projectImportDraft?.wbsRows.length) {
        const createdByCode = new Map<string, number>();
        for (const row of projectImportDraft.wbsRows) {
          if (row.parent_wbs_code && !createdByCode.has(row.parent_wbs_code)) {
            throw new Error(`No se encontró la actividad padre ${row.parent_wbs_code}. Coloca la fila padre antes que sus hijas.`);
          }
          const parentId = row.parent_wbs_code ? createdByCode.get(row.parent_wbs_code) ?? null : null;
          const owner = users.find((user) => user.email.toLowerCase() === row.owner_email.toLowerCase());
          const wbsResponse = await api.createWbsItem(response.data.id, wbsPayloadFromImportRow(row, parentId, owner?.id ?? null));
          if (row.wbs_code) {
            createdByCode.set(row.wbs_code, wbsResponse.data.id);
          }
          createdWbsCount += 1;
        }
      }
      setProjectOpen(false);
      setProjectImportDraft(null);
      setProjectImportFileMeta(null);
      if (projectImportInputRef.current) projectImportInputRef.current.value = '';
      form.reset();
      await loadInitial();
      setSelectedProjectId(response.data.id);
      if (createdWbsCount > 0) {
        await loadProject(response.data.id);
      }
      setMessage(createdWbsCount > 0
        ? `Proyecto creado con ${createdWbsCount} actividades importadas.`
        : 'Espacio creado correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo crear el espacio.');
    }
  }

  function downloadProjectTemplate() {
    const rows = [
      projectImportTemplateHeaders,
      ['PRJ-HIST-001', 'Proyecto histórico ejemplo', 'Cliente ejemplo', 'Proyecto cargado desde plantilla', '2024-01-15', '2024-06-30', 'medium', '1', '', 'phase', 'Inicio y planificación', 'Fase inicial del proyecto', 'pm@example.com', '2024-01-15', '2024-01-31', '100', 'completed', 'high'],
      ['PRJ-HIST-001', 'Proyecto histórico ejemplo', 'Cliente ejemplo', 'Proyecto cargado desde plantilla', '2024-01-15', '2024-06-30', 'medium', '1.1', '1', 'activity', 'Levantamiento de información', 'Carga histórica de actividades', 'owner@example.com', '2024-02-01', '2024-02-20', '100', 'completed', 'medium'],
      ['PRJ-HIST-001', 'Proyecto histórico ejemplo', 'Cliente ejemplo', 'Proyecto cargado desde plantilla', '2024-01-15', '2024-06-30', 'medium', '1.2', '1', 'task', 'Validación con cliente', 'Revisión y aprobación del cliente', 'client@example.com', '2024-02-21', '2024-03-05', '75', 'in_progress', 'medium'],
    ];
    const blob = createXlsxWorkbook(rows, 'Proyectos');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-importacion-proyectos.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleProjectImportFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const draft = await parseProjectImportFile(file);
      if (draft.wbsRows.length === 0) {
        setMessage('La plantilla no contiene actividades válidas para importar.');
        return;
      }
      setProjectImportDraft(draft);
      setProjectImportFileMeta({ name: file.name, count: draft.wbsRows.length });
      setMessage(`Proyecto listo para crear con ${draft.wbsRows.length} actividades.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo leer la plantilla.');
    }
  }

  function clearProjectImport() {
    setProjectImportDraft(null);
    setProjectImportFileMeta(null);
    if (projectImportInputRef.current) projectImportInputRef.current.value = '';
  }

  async function handleUpdateProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProject) return;

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await api.updateProject(selectedProject.id, {
        code: String(formData.get('code') ?? ''),
        name: String(formData.get('name') ?? ''),
        client_name: optionalString(formData.get('client_name')),
        description: optionalString(formData.get('description')),
        project_manager_id: optionalNumber(formData.get('project_manager_id')),
        start_date: optionalString(formData.get('start_date')),
        end_date: optionalString(formData.get('end_date')),
        baseline_start_date: optionalString(formData.get('baseline_start_date')),
        baseline_end_date: optionalString(formData.get('baseline_end_date')),
        status: String(formData.get('status') ?? 'draft'),
        priority: String(formData.get('priority') ?? 'medium'),
        risk_status: String(formData.get('risk_status') ?? 'green'),
      });
      setProjectEditOpen(false);
      await loadInitial();
      setSelectedProjectId(response.data.id);
      setMessage('Datos del proyecto actualizados correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el proyecto.');
    }
  }

  async function handleDeleteProject() {
    if (!selectedProject) return;
    const confirmed = window.confirm(`¿Eliminar el proyecto ${selectedProject.code} - ${selectedProject.name}?`);
    if (!confirmed) return;

    try {
      await api.deleteProject(selectedProject.id);
      setProjectEditOpen(false);
      setWbs([]);
      setDocuments([]);
      setDependencies([]);
      setSelectedItem(null);
      const refreshedProjects = await api.getProjects();
      setProjects(refreshedProjects.data);
      const nextProjectId = refreshedProjects.data[0]?.id ?? null;
      setSelectedProjectId(nextProjectId);
      if (nextProjectId) {
        await loadProject(nextProjectId);
      }
      if (activePage === 'admin') {
        await loadAdminOverview();
      }
      setMessage('Proyecto eliminado correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo eliminar el proyecto.');
    }
  }

  async function handleUpdateDocument(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProjectId || !selectedDocument) return;
    if (!canReviewDocuments) {
      setMessage('No tienes permiso para editar documentos en este proyecto.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      await api.updateDocument(selectedDocument.id, {
        title: String(formData.get('title') ?? ''),
        document_type: optionalString(formData.get('document_type')) ?? null,
        description: optionalString(formData.get('description')) ?? null,
        status: String(formData.get('status') ?? selectedDocument.status),
        owner_user_id: optionalNumber(formData.get('owner_user_id')),
        visibility: String(formData.get('visibility') ?? 'project'),
      });
      const projectDocuments = await api.getDocuments(selectedProjectId);
      setDocuments(projectDocuments.data);
      if (selectedItem) {
        const activityDocumentResponse = await api.getWbsDocuments(selectedItem.id);
        setActivityDocuments(activityDocumentResponse.data);
      }
      setDocumentEditOpen(false);
      setSelectedDocument(null);
      setMessage('Documento actualizado correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el documento.');
    }
  }

  async function handleDocumentStatusChange(document: DocumentItem, status: string) {
    if (!selectedProjectId || document.status === status) return;
    if (!canReviewDocuments) {
      setMessage('No tienes permiso para editar documentos en este proyecto.');
      return;
    }

    try {
      await api.updateDocument(document.id, {
        title: document.title,
        document_type: document.document_type ?? null,
        description: document.description ?? null,
        status,
        owner_user_id: document.owner_user_id ?? null,
        visibility: document.visibility ?? 'project',
      });
      const projectDocuments = await api.getDocuments(selectedProjectId);
      setDocuments(projectDocuments.data);
      if (selectedItem) {
        const activityDocumentResponse = await api.getWbsDocuments(selectedItem.id);
        setActivityDocuments(activityDocumentResponse.data);
      }
      setMessage('Estado documental actualizado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el estado del documento.');
    }
  }

  function requestDeleteDocument(document: DocumentItem) {
    if (!canReviewDocuments) {
      setMessage('No tienes permiso para eliminar documentos en este proyecto.');
      return;
    }
    setDocumentToDelete(document);
  }

  async function handleDeleteDocument(document: DocumentItem) {
    if (!selectedProjectId) return;
    if (!canReviewDocuments) {
      setMessage('No tienes permiso para eliminar documentos en este proyecto.');
      return;
    }
    try {
      await api.deleteDocument(document.id);
      const projectDocuments = await api.getDocuments(selectedProjectId);
      setDocuments(projectDocuments.data);
      if (selectedItem) {
        const [activityDocumentResponse, historyResponse] = await Promise.all([
          api.getWbsDocuments(selectedItem.id),
          api.getWbsHistory(selectedItem.id),
        ]);
        setActivityDocuments(activityDocumentResponse.data);
        setHistory(historyResponse.data);
      }
      if (previewDocument?.id === document.id) {
        setPreviewDocument(null);
      }
      setDocumentToDelete(null);
      setMessage('Documento eliminado correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo eliminar el documento.');
    }
  }

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await api.createUser({
        name: String(formData.get('name') ?? ''),
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? 'Admin123!'),
        organization_id: optionalNumber(formData.get('organization_id')),
        phone: optionalString(formData.get('phone')),
        status: String(formData.get('status') ?? 'active'),
      });
      const projectId = optionalNumber(formData.get('initial_project_id'));
      const roleId = optionalNumber(formData.get('initial_role_id'));
      if (roleId) {
        await api.assignProjectRole({
          project_id: projectId ?? 0,
          user_id: response.data.id,
          role_id: roleId,
        });
      }
      form.reset();
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage(roleId ? 'Usuario creado y rol asignado correctamente.' : 'Usuario creado correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo crear el usuario.');
    }
  }

  async function handleAssignProjectRole(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      await api.assignProjectRole({
        project_id: Number(formData.get('project_id')),
        user_id: Number(formData.get('user_id')),
        role_id: Number(formData.get('role_id')),
      });
      form.reset();
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage('Proyecto y rol asignados correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo asignar el proyecto.');
    }
  }

  async function handleToggleProjectMember(member: ProjectMember) {
    try {
      await api.updateProjectMember(member.id, { status: member.status === 'active' ? 'inactive' : 'active' });
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage(member.status === 'active' ? 'Asignación desactivada.' : 'Asignación reactivada.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar la asignación.');
    }
  }

  async function handleUpdateUserStatus(userId: number, status: 'active' | 'inactive' | 'blocked') {
    try {
      await api.updateUser(userId, { status });
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage('Estado del usuario actualizado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el usuario.');
    }
  }

  async function handleCreateOrganization(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      await api.createOrganization({
        name: String(formData.get('name') ?? ''),
        tax_id: optionalString(formData.get('tax_id')) ?? null,
        status: String(formData.get('status') ?? 'active') as 'active' | 'inactive',
      });
      form.reset();
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage('Organización creada correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo crear la organización.');
    }
  }

  async function handleUpdateOrganization(organization: Organization, payload: { name?: string; tax_id?: string | null; status: 'active' | 'inactive' }) {
    try {
      await api.updateOrganization(organization.id, {
        name: payload.name ?? organization.name,
        tax_id: payload.tax_id ?? organization.tax_id,
        status: payload.status,
      });
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage('Organización actualizada correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar la organización.');
    }
  }

  async function handleUpdateProjectMemberRole(member: ProjectMember, roleId: number) {
    try {
      await api.updateProjectMember(member.id, { status: member.status, role_id: roleId });
      await Promise.all([loadAdminOverview(), loadInitial()]);
      setMessage('Rol de la asignación actualizado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el rol.');
    }
  }

  async function handleCreateRow(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProjectId) return;
    if (!canEditWbs) {
      setMessage('No tienes permiso para crear actividades en este proyecto.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const parentValue = String(formData.get('parent_id') ?? '');
    const itemType = String(formData.get('item_type') ?? 'activity') as WbsItem['item_type'];
    const parentId = effectiveCreateParentId(wbs, itemType, parentValue);
    const nextWbsCode = optionalString(formData.get('wbs_code')) ?? generateNextWbsCode(wbs, itemType, parentValue);
    const startDate = optionalString(formData.get('start_date'));
    const endDate = optionalString(formData.get('end_date'));

    if (!isDateWithinProject(startDate, selectedProject) || !isDateWithinProject(endDate, selectedProject)) {
      setMessage('Las fechas de la actividad deben estar dentro del inicio y fin del proyecto.');
      return;
    }

    try {
      const response = await api.createWbsItem(selectedProjectId, {
        parent_id: parentId,
        dependencies: dependencyPayload(rowDependencies),
        item_type: itemType,
        owner_user_id: optionalNumber(formData.get('owner_user_id')),
        wbs_code: nextWbsCode,
        title: String(formData.get('title') ?? ''),
        description: optionalString(formData.get('description')),
        start_date: startDate,
        end_date: endDate,
        baseline_start_date: optionalString(formData.get('baseline_start_date')),
        baseline_end_date: optionalString(formData.get('baseline_end_date')),
        progress_percent: Number(formData.get('progress_percent') ?? 0),
        status: String(formData.get('status') ?? 'not_started'),
        risk_status: String(formData.get('risk_status') ?? 'green'),
        priority: String(formData.get('priority') ?? 'medium'),
      });
      setRowOpen(false);
      form.reset();
      await loadProject(selectedProjectId);
      const refreshedProjects = await api.getProjects();
      setProjects(refreshedProjects.data);
      const dependencyMessage = response.meta?.dependency_created ? ' Dependencia registrada.' : '';
      setMessage(response.meta?.schedule_changed
        ? `Nueva fila agregada. Se alteró el plazo del proyecto y se recalcularon hitos, fases y fechas.${dependencyMessage}`
        : `Nueva fila agregada al cronograma.${dependencyMessage}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo agregar la fila.');
    }
  }

  async function handleStatusChange(item: WbsItem, status: string) {
    if (!selectedProjectId) return;
    if (!canUpdateProgress) {
      setMessage('No tienes permiso para actualizar avances en este proyecto.');
      return;
    }
    try {
      const response = await api.updateWbsStatus(item.id, status);
      await loadProject(selectedProjectId);
      const refreshedProjects = await api.getProjects();
      setProjects(refreshedProjects.data);
      if (response.meta?.schedule_changed) {
        setMessage('Estado actualizado. Se recalculó en cascada el cronograma por dependencias.');
      } else {
        setMessage('Estado actualizado correctamente.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar el estado.');
    }
  }

  async function handleUpdateItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedProjectId || !selectedItem) return;
    if (!canEditWbs) {
      setMessage('No tienes permiso para editar actividades en este proyecto.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const parentValue = String(formData.get('parent_id') ?? '');
    const parentId = parentValue ? Number(parentValue) : null;
    const itemType = String(formData.get('item_type') ?? selectedItem.item_type) as WbsItem['item_type'];
    const dependencies = dependencyPayload(editDependencies);
    try {
      const response = await api.updateWbsItem(selectedItem.id, {
        parent_id: parentId,
        item_type: itemType,
        owner_user_id: optionalNumber(formData.get('owner_user_id')),
        wbs_code: optionalString(formData.get('wbs_code')),
        title: String(formData.get('title') ?? ''),
        description: optionalString(formData.get('description')),
        start_date: optionalString(formData.get('start_date')),
        end_date: optionalString(formData.get('end_date')),
        baseline_start_date: optionalString(formData.get('baseline_start_date')),
        baseline_end_date: optionalString(formData.get('baseline_end_date')),
        progress_percent: Number(formData.get('progress_percent') ?? 0),
        status: String(formData.get('status') ?? 'not_started'),
        risk_status: String(formData.get('risk_status') ?? 'green'),
        priority: String(formData.get('priority') ?? 'medium'),
        acceptance_criteria: optionalString(formData.get('acceptance_criteria')),
        dependencies,
        comment: optionalString(formData.get('comment')),
      });
      setEditOpen(false);
      await loadProject(selectedProjectId);
      const refreshedProjects = await api.getProjects();
      setProjects(refreshedProjects.data);
      setSelectedItem(response.data);
      const historyResponse = await api.getWbsHistory(selectedItem.id);
      setHistory(historyResponse.data);
      setMessage(response.meta?.schedule_changed
        ? 'Actividad actualizada. Se alteró el plazo y se recalculó el cronograma.'
        : 'Actividad actualizada correctamente.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo actualizar la actividad.');
    }
  }

  async function handleAddActivityComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedItem) return;
    if (!canComment) {
      setMessage('No tienes permiso para comentar en este proyecto.');
      return;
    }

    const form = event.currentTarget;
    const formData = new FormData(form);
    const comment = optionalString(formData.get('comment'));
    if (!comment) {
      setMessage('Ingresa un comentario para la actividad.');
      return;
    }

    try {
      await api.addWbsComment(selectedItem.id, comment);
      form.reset();
      const historyResponse = await api.getWbsHistory(selectedItem.id);
      setHistory(historyResponse.data);
      setActivityTab('comments');
      setMessage('Comentario agregado a la actividad.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'No se pudo agregar el comentario.');
    }
  }

  function exportToExcel() {
    const blob = viewMode === 'gantt' ? createGanttWorkbook(visibleItems, selectedProject, zoom) : createTableWorkbook(visibleItems);
    const suffix = viewMode === 'gantt' ? 'gantt' : 'tabla';
    downloadBlob(blob, `${selectedProject?.code ?? 'project'}-${suffix}.xlsx`);
  }

  function createTableWorkbook(items: WbsItem[]) {
    const headers = ['#', 'WBS', 'Tarea', 'Tipo', 'Responsable', 'Estado', 'Inicio', 'Fin', 'Prioridad', 'Avance real', 'Avance planificado', 'Plazo'];
    const rows = items.map((item, index) => {
      const progress = getProgressInfo(item);
      return [
        String(index + 1),
        item.wbs_code ?? '',
        item.title,
        itemTypeLabel(item.item_type),
        item.owner_name ?? '',
        statusLabel[item.status] ?? item.status,
        item.start_date ?? '',
        item.end_date ?? '',
        priorityLabel(item.priority),
        `${Math.round(Number(item.progress_percent))}%`,
        `${progress.planned}%`,
        progress.scheduleLabel,
      ];
    });

    return createXlsxWorkbook([headers, ...rows], 'Tabla WBS', (rowIndex, columnIndex, value) => {
      if (rowIndex === 0) return 1;
      const item = items[rowIndex - 1];
      if (item?.item_type === 'phase' && columnIndex <= 3) return 7;
      if (columnIndex === 5) return statusExcelStyle(String(value));
      if (columnIndex === 8) return priorityExcelStyle(String(value));
      if (columnIndex === 11) return String(value) === 'Reprogramada' ? 8 : 7;
      return rowIndex % 2 === 0 ? 2 : 0;
    });
  }

  function createGanttWorkbook(items: WbsItem[], project: Project | null, currentZoom: 'weeks' | 'months' | 'quarters') {
    const currentTimeline = buildTimeline(items, project, currentZoom);
    const headers = ['WBS', 'Nombre', 'Responsable', '%', ...currentTimeline.bottomBands.map((b) => b.label)];
    const rows = items.map((item) => {
      const itemStart = item.start_date ? parseDateValue(item.start_date) : null;
      const itemEnd = item.end_date ? parseDateValue(item.end_date) : null;
      const progress = Math.min(100, Number(item.progress_percent) || 0);
      return [
        item.wbs_code ?? '',
        item.title,
        item.owner_name ?? '',
        `${Math.round(progress)}%`,
        ...currentTimeline.bottomBands.map((band) => {
          if (!itemStart || !itemEnd) return '';
          const slotStart = addDays(currentTimeline.start, band.left / currentTimeline.dayWidth);
          const slotEnd = addDays(slotStart, Math.round(band.width / currentTimeline.dayWidth) - 1);
          return itemStart <= slotEnd && itemEnd >= slotStart ? '■' : '';
        }),
      ];
    });

    return createXlsxWorkbook([headers, ...rows], 'Gantt', (rowIndex, columnIndex, value) => {
      if (rowIndex === 0) return 1;
      const item = items[rowIndex - 1];
      if (columnIndex >= 4 && value === '■') return item ? wbsStatusExcelStyle(item.status) : 9;
      if (item?.item_type === 'phase' && columnIndex <= 3) return 7;
      return rowIndex % 2 === 0 ? 2 : 0;
    });
  }

  function downloadBlob(blob: Blob, fileName: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!currentUser) {
    return (
      <main className="login-shell">
        <section className="login-panel">
          <div className="brand brand-large">
            <img src={brandLogo} alt="Impacto Positivo" />
            <div>
              <strong>Impacto Positivo</strong>
              <span>Seguimiento, Gantt y documentos</span>
            </div>
          </div>
          {message && (
            <div className="login-message">
              <Notice message={message} onDismiss={() => setMessage(null)} />
            </div>
          )}
          <form className="login-form" onSubmit={handleLogin} autoComplete="off">
            <label>
              Correo
              <input value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} type="email" autoComplete="off" required />
            </label>
            <label>
              Contraseña
              <input value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} type="password" autoComplete="new-password" required />
            </label>
            {recaptchaSiteKey ? (
              <p className="login-recaptcha-note">Protegido por reCAPTCHA.</p>
            ) : (
              <p className="login-recaptcha-warning">Configura VITE_RECAPTCHA_SITE_KEY para habilitar el inicio de sesion.</p>
            )}
            <button type="submit" className="primary-button" disabled={!recaptchaReady || !recaptchaSiteKey || loginSubmitting}>
              <ShieldCheck size={17} />
              {loginSubmitting ? 'Validando...' : 'Ingresar'}
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className={`app-shell ${activePage === 'home' || activePage === 'admin' || activePage === 'profile' ? 'dashboard-shell' : ''} ${workspaceCollapsed ? 'workspace-collapsed' : ''}`}>
      <aside className="side-menu">
        <div className="rail-logo">
          <img src={brandLogo} alt="Impacto Positivo" />
        </div>
        <nav>
          <button className={activePage === 'home' ? 'active' : ''} type="button" onClick={() => setActivePage('home')}>
            <Home size={18} />
            <span>Inicio</span>
          </button>
          <button className={activePage === 'projects' ? 'active' : ''} type="button" onClick={() => { setActivePage('projects'); setViewMode('sheet'); }}>
            <FolderKanban size={18} />
            <span>Proyectos</span>
          </button>
          {canAdmin && (
            <button className={activePage === 'admin' ? 'active' : ''} type="button" onClick={() => setActivePage('admin')}>
              <UsersRound size={18} />
              <span>Admin</span>
            </button>
          )}
        </nav>
        <div className="sidebar-profile">
          {profileMenuOpen && (
            <div className="sidebar-profile-menu">
              <button type="button" onClick={() => { setActivePage('profile'); setProfileMenuOpen(false); }}>
                <UsersRound size={16} />
                <span>Ir a mis datos</span>
              </button>
              <button type="button" onClick={handleLogout}>
                <LogOut size={16} />
                <span>Salir</span>
              </button>
            </div>
          )}
          <button
            className="sidebar-profile-trigger"
            type="button"
            onClick={() => setProfileMenuOpen((current) => !current)}
            aria-haspopup="menu"
            aria-expanded={profileMenuOpen}
          >
            <UserAvatar name={currentUser.name} avatarUrl={currentUser.avatar_url ?? null} />
            <span>
              <strong>{currentUser.name}</strong>
              <em>{currentUser.email}</em>
            </span>
            <ChevronDown size={15} />
          </button>
        </div>
      </aside>

      {activePage === 'home' ? (
        <DashboardHome
          projects={projects}
          dashboards={projectDashboards}
          scope={dashboardScope}
          onScopeChange={setDashboardScope}
          onOpenProject={openProjectFromDashboard}
          message={message}
          onDismissMessage={() => setMessage(null)}
        />
      ) : activePage === 'admin' ? (
        <AdminPage
          overview={adminOverview}
          message={message}
          onDismissMessage={() => setMessage(null)}
          onCreateUser={handleCreateUser}
          onAssignProjectRole={handleAssignProjectRole}
          onUpdateUserStatus={handleUpdateUserStatus}
          onCreateOrganization={handleCreateOrganization}
          onUpdateOrganization={handleUpdateOrganization}
          onToggleProjectMember={handleToggleProjectMember}
          onUpdateProjectMemberRole={handleUpdateProjectMemberRole}
        />
      ) : activePage === 'profile' ? (
        <ProfilePage
          user={currentUser}
          message={message}
          onSubmit={handleProfileUpdate}
          onAvatarUpload={handleAvatarUpload}
          onOpenPasswordModal={() => setPasswordModalOpen(true)}
          onDismissMessage={() => setMessage(null)}
        />
      ) : (
        <>
      <aside className={`workspace-pane ${workspaceCollapsed ? 'collapsed' : ''}`}>
        <div className="workspace-head">
          <div className="workspace-icon"><FolderKanban size={18} /></div>
          <div className="workspace-actions">
            <Star size={16} />
            <button
              type="button"
              className="workspace-toggle"
              onClick={() => setWorkspaceCollapsed((current) => !current)}
              title={workspaceCollapsed ? 'Mostrar proyectos' : 'Ocultar proyectos'}
              aria-label={workspaceCollapsed ? 'Mostrar proyectos' : 'Ocultar proyectos'}
            >
              {workspaceCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </button>
          </div>
        </div>
        {!workspaceCollapsed && (
          <>
        <h2>Proyectos</h2>
        {canCreateProject && <button type="button" className="workspace-add" onClick={() => setProjectOpen(true)}><Plus size={16} /> Agregar al espacio</button>}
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
          </>
        )}
      </aside>

      <section className="sheet-header">
        <div className="sheet-title">
          <div className="sheet-icon"><FileText size={18} /></div>
          <div>
            <h1>{selectedProject?.name ?? (state === 'loading' ? 'Cargando proyecto' : 'Sin proyectos')}</h1>
            <span>{selectedProject?.client_name ?? currentUser.organization_name ?? 'Cliente demo'}</span>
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
          {canAdmin && (
            <button
              type="button"
              className="icon-button"
              onClick={() => setProjectEditOpen(true)}
              disabled={!selectedProject}
              title="Editar datos del proyecto"
              aria-label="Editar datos del proyecto"
            >
              <Pencil size={17} />
            </button>
          )}
        </div>
      </section>

      {message && <Notice message={message} onDismiss={() => setMessage(null)} />}

      <section className="metrics-grid">
        <Metric
          type="progress"
          icon={<BarChart3 size={26} />}
          label="Avance WBS"
          value={`${Math.round(Number(dashboard?.wbs.average_progress ?? selectedProject?.progress_percent ?? 0))}%`}
          caption="Progreso general del plan de trabajo"
          progress={Math.round(Number(dashboard?.wbs.average_progress ?? selectedProject?.progress_percent ?? 0))}
        />
        <Metric
          type="completed"
          icon={<ClipboardCheck size={26} />}
          label="Elementos completados"
          value={`${dashboard?.wbs.completed_items ?? 0}/${dashboard?.wbs.total_items ?? 0}`}
          caption={`${Math.max(0, Number(dashboard?.wbs.total_items ?? 0) - Number(dashboard?.wbs.completed_items ?? 0))} pendientes`}
          progress={Number(dashboard?.wbs.total_items ?? 0) ? Math.round((Number(dashboard?.wbs.completed_items ?? 0) / Number(dashboard?.wbs.total_items ?? 1)) * 100) : 0}
        />
        <Metric
          type="documents"
          icon={<FolderKanban size={26} />}
          label="Documentos del proyecto"
          value={padCount(dashboard?.documents.total_documents ?? documents.length)}
          progress={Number(dashboard?.documents.total_documents ?? documents.length) ? Math.round((Number(dashboard?.documents.approved_documents ?? 0) / (Number(dashboard?.documents.total_documents ?? documents.length) || 1)) * 100) : 0}
        />
      </section>

      <section className="workbench">
        <div className="sheet-toolbar">
          <button type="button" className={viewMode === 'sheet' ? 'active' : ''} onClick={() => setViewMode('sheet')}><Table2 size={16} /> Tabla</button>
          <button type="button" className={viewMode === 'gantt' ? 'active' : ''} onClick={() => setViewMode('gantt')}><CalendarDays size={16} /> Gantt</button>
          <button type="button" className={viewMode === 'progress' ? 'active' : ''} onClick={() => setViewMode('progress')}><BarChart3 size={16} /> Avance</button>
          <button type="button" className={viewMode === 'documents' ? 'active' : ''} onClick={() => setViewMode('documents')}><FileText size={16} /> Docs</button>
          <div className="search">
            <Search size={16} />
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Buscar WBS, responsable o estado" />
          </div>
          {(viewMode === 'gantt' || viewMode === 'progress') && (
            <div className="segmented">
              {(['weeks', 'months', 'quarters'] as const).map((option) => (
                <button key={option} type="button" className={zoom === option ? 'active' : ''} onClick={() => setZoom(option)}>
                  {option === 'weeks' ? 'Semanas' : option === 'months' ? 'Meses' : 'Trimestres'}
                </button>
              ))}
            </div>
          )}
          <div className="toolbar-actions">
            {(viewMode === 'sheet' || viewMode === 'gantt') && (
              <button type="button" className="primary-button export-button" onClick={exportToExcel}><FileText size={16} /> Exportar Excel</button>
            )}
            {viewMode === 'documents' && canUploadDocuments && (
              <button type="button" className="primary-button" onClick={() => setUploadOpen(true)}>
                <UploadCloud size={16} /> Subir archivo
              </button>
            )}
          </div>
        </div>

        {viewMode === 'sheet' ? (
          <div className="sheet-grid">
            <div className="sheet-row sheet-columns">
              <span>#</span>
              <span>Actividades</span>
              <span>Tipo</span>
              <span>Responsable</span>
              <span>Status</span>
              <span>Dependencias</span>
              <span>Inicio</span>
              <span>Fin</span>
              <span>Priority</span>
              <span>Plazo</span>
              <span>Docs</span>
              <span />
            </div>
            {visibleItems.map((item, index) => (
              <div
                role="button"
                tabIndex={0}
                key={item.id}
                className={`sheet-row ${selectedItem?.id === item.id ? 'selected' : ''} row-${item.item_type}`}
                onClick={() => setSelectedItem(item)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') setSelectedItem(item);
                }}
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
                  <strong>{item.wbs_code ?? '-'}</strong>
                  {item.title}
                </span>
                <span>{hierarchyTypeLabel(item.level)}</span>
                <span className="owner-cell">
                  <UserAvatar name={item.owner_name ?? '-'} avatarUrl={item.owner_avatar_url ?? null} />
                  {item.owner_name ?? '-'}
                </span>
                <span>
                  {canUpdateProgress ? (
                    <select
                      className={`status-select status-${item.status}`}
                      value={item.status}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => handleStatusChange(item, event.target.value)}
                      aria-label={`Estado de ${item.title}`}
                    >
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>{statusLabel[status]}</option>
                      ))}
                    </select>
                  ) : (
                    <GanttStatusPill status={item.status} />
                  )}
                </span>
                <span className="dependency-cell">{dependencyReferenceText(item.id, dependencies, wbs)}</span>
                <span>{formatDate(item.start_date)}</span>
                <span>{formatDate(item.end_date)}</span>
                <span><PriorityMark priority={item.priority} /></span>
                <span><SchedulePill item={item} /></span>
                <span>{documents.filter((document) => Number(document.wbs_item_id) === Number(item.id)).length}</span>
                <span>
                  {canEditWbs && (
                    <button
                      type="button"
                      className="row-edit-button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openItemEditor(item);
                      }}
                      aria-label={`Editar ${item.title}`}
                      title="Editar fila"
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </span>
              </div>
            ))}
            {canEditWbs && <button type="button" className="sheet-add-row" onClick={openCreateRowModal}><Plus size={16} /> Nueva fila</button>}
          </div>
        ) : viewMode === 'progress' ? (
          <div className="progress-view">
            <div className="progress-head">
              <div>
                <h2>Avance real vs planificado</h2>
                <span>El planificado se calcula por días calendario de la línea base y el real usa el avance registrado.</span>
              </div>
              <div className="progress-legend">
                <span><i className="planned-dot" /> Planificado</span>
                <span><i className="actual-dot" /> Real</span>
                <strong>{formatDate(new Date().toISOString())}</strong>
              </div>
            </div>
            <div
              className="progress-gantt-layout"
              style={{
                '--timeline-width': `${timeline.width}px`,
              } as React.CSSProperties}
            >
              <div className="progress-gantt-table">
                <div className="progress-grid-row progress-gantt-head">
                  <span>#</span>
                  <span>WBS</span>
                  <span>Actividad</span>
                  <span>Responsable</span>
                  <span>Real</span>
                  <span>Plan.</span>
                  <span>Dif.</span>
                </div>
                {progressComparisons.map(({ item, metrics }, index) => {
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`progress-grid-row progress-activity-row row-${item.item_type} ${selectedItem?.id === item.id ? 'selected' : ''}`}
                      onClick={() => setSelectedItem(item)}
                    >
                      <span className="row-number">{index + 1}</span>
                      <span className="wbs-cell">{item.wbs_code ?? '-'}</span>
                      <span className="title-cell" style={{ paddingLeft: item.level * 16 }}>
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
                        {item.item_type === 'phase' && <em className="milestone-chip phase-chip">Fase</em>}
                        {item.item_type === 'milestone' && <em className="milestone-chip">Hito</em>}
                        {item.title}
                      </span>
                      <span className="owner-cell">
                        <UserAvatar name={item.owner_name ?? '-'} avatarUrl={item.owner_avatar_url ?? null} />
                        {item.owner_name ?? '-'}
                      </span>
                      <span>{metrics.actual}%</span>
                      <span>{metrics.planned}%</span>
                      <span className={`progress-delta ${metrics.delta < 0 ? 'negative' : metrics.delta > 0 ? 'positive' : ''}`}>
                        <strong>{metrics.delta > 0 ? '+' : ''}{metrics.delta}%</strong>
                        <i>{metrics.delta > 0 ? '↑' : metrics.delta < 0 ? '↓' : '•'}</i>
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="progress-timeline">
                <div className="progress-timeline-head">
                  <div className="progress-month-row" style={{ width: `${timeline.width}px`, position: 'relative', height: '28px' }}>
                    {timeline.topBands.map((band) => (
                      <span key={band.key} style={{ position: 'absolute', left: `${band.left}px`, width: `${band.width}px`, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: '1px solid #e2e8f0', color: '#475569', fontSize: '12px', fontWeight: 600 }}>
                        {band.label}
                      </span>
                    ))}
                  </div>
                  <div className="progress-date-row" style={{ position: 'relative', height: '28px' }}>
                    {timeline.bottomBands.map((band) => <span key={band.key} style={{ position: 'absolute', left: `${band.left}px`, width: `${band.width}px`, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRight: '1px solid #e2e8f0', color: '#64748b', fontSize: '11px' }}>{band.label}</span>)}
                  </div>
                </div>
                <span className="progress-today-line" style={todayLineStyle(timeline)}>
                  <b>Hoy</b>
                </span>
                <span className="progress-project-end-line" style={projectEndLineStyle(selectedProject, timeline)}>
                  <b>Fin de proyecto</b>
                  <em>{formatDate(selectedProject?.end_date ?? null)}</em>
                </span>
                {progressComparisons.map(({ item, metrics }) => {
                  return (
                    <button
                      type="button"
                      key={item.id}
                      className={`progress-timeline-row row-${item.item_type} ${selectedItem?.id === item.id ? 'selected' : ''}`}
                      onClick={() => setSelectedItem(item)}
                    >
                      <span className="progress-lane progress-lane-planned">
                        <i className="progress-plan-bar" style={rangeBarStyle(metrics.plannedStart, metrics.plannedEnd, timeline)}>
                          <em>Planificado · {metrics.planned}%</em>
                        </i>
                      </span>
                      <span className="progress-lane progress-lane-real">
                        <i
                          className={`progress-real-bar ${metrics.delta < 0 ? 'negative' : metrics.delta > 0 ? 'positive' : ''}`}
                          style={actualProgressBarStyle(metrics.actualStart, metrics.actualEnd, metrics.actual, timeline)}
                        >
                          <em>Real · {metrics.actual}%</em>
                        </i>
                      </span>
                    </button>
                  );
                })}
              </div>
              {progressComparisons.length === 0 && (
                <div className="empty-documents">No hay actividades para comparar con el criterio actual.</div>
              )}
            </div>
            <div className="progress-bottom-legend">
              <span><i className="planned-dot" /> Planificado</span>
              <span><i className="actual-dot" /> Real</span>
              <span><i className="today-dot" /> Hoy</span>
              <span><i className="project-end-dot" /> Fin de proyecto</span>
              <span><i className="critical-dot" /> Ruta crítica</span>
            </div>
          </div>
        ) : viewMode === 'documents' ? (
          <div className="documents-view">
            <div className="documents-head">
              <div>
                <h2>Documentos del proyecto</h2>
                <span>{selectedProject?.code} · {documents.length} documentos asociados</span>
              </div>
              <label className="documents-wbs-filter">
                Filtrar por tarea
                <select value={documentWbsFilter} onChange={(event) => setDocumentWbsFilter(event.target.value)}>
                  <option value="all">Ver Todas las Tareas</option>
                  {documentFilterItems.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.wbs_code ? `${item.wbs_code} - ${item.title}` : item.title}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="documents-kanban" aria-label="Tablero Kanban de documentos">
              {documentKanbanColumns.map((column) => {
                const columnDocuments = documentsByKanbanColumn[column.id];
                return (
                  <section className={`documents-kanban-column documents-kanban-column-${column.accent}`} key={column.id}>
                    <div className="documents-kanban-column-head">
                      <div>
                        <h3>{column.title}</h3>
                        <span>{column.caption}</span>
                      </div>
                      <strong className="documents-kanban-count">{columnDocuments.length}</strong>
                    </div>
                    <div className="documents-kanban-lane">
                      {columnDocuments.map((document) => (
                        <DocumentKanbanCard
                          key={document.id}
                          document={document}
                          canReviewDocuments={canReviewDocuments}
                          userAvatarByName={userAvatarByName}
                          onStatusChange={handleDocumentStatusChange}
                          onPreview={setPreviewDocument}
                          onEdit={(targetDocument) => {
                            setSelectedDocument(targetDocument);
                            setDocumentEditOpen(true);
                          }}
                          onDelete={requestDeleteDocument}
                        />
                      ))}
                      {columnDocuments.length === 0 && <div className="documents-kanban-empty">Sin documentos</div>}
                    </div>
                  </section>
                );
              })}
            </div>
            {visibleDocuments.length === 0 && <div className="empty-documents documents-kanban-search-empty">No se encontraron documentos con ese criterio.</div>}
          </div>
        ) : (
          <div className="gantt-layout jira-gantt-layout" style={{ display: 'flex', width: '100%', flex: 1, overflow: 'hidden', borderTop: '1px solid #e2e8f0' }}>
            <div className="gantt-table-pane" style={{ width: `${ganttSidebarWidth}px`, minWidth: '250px', flexShrink: 0, overflowX: 'auto', overflowY: 'hidden', backgroundColor: '#fff', borderRight: '1px solid #e2e8f0' }}>
              <div className="gantt-table">
                <div className="gantt-head grid-row">
                  <span>#</span>
                  <span>WBS</span>
                  <span>Nombre</span>
                  <span>Responsable</span>
                  <span>%</span>
                  <span>Estado</span>
                </div>
                {visibleItems.map((item, index) => (
                  <button
                    type="button"
                    key={item.id}
                    className={`grid-row gantt-row ${selectedItem?.id === item.id ? 'selected' : ''}`}
                    onClick={() => canEditWbs ? openItemEditor(item) : setSelectedItem(item)}
                  >
                    <span className="row-number">{index + 1}</span>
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
                    <span className="owner-cell">
                      <UserAvatar name={item.owner_name ?? '-'} avatarUrl={item.owner_avatar_url ?? null} />
                      {item.owner_name ?? '-'}
                    </span>
                    <span>{Math.round(Number(item.progress_percent))}%</span>
                    <span><GanttStatusPill status={item.status} /></span>
                  </button>
                ))}
              </div>
            </div>

            <div
              className="gantt-resizer"
              style={{ width: '4px', cursor: 'col-resize', backgroundColor: '#cbd5e1', zIndex: 10 }}
              onMouseDown={(e) => {
                e.preventDefault();
                isResizingRef.current = true;
                document.body.style.cursor = 'col-resize';
              }}
            />

            <div
              className="timeline-pane"
              style={{ flex: 1, overflowX: 'auto', overflowY: 'auto', backgroundColor: '#f8fafc', position: 'relative' }}
            >
              <div className="timeline-wrapper" style={{ width: `${timeline.width}px`, position: 'relative' }}>
                <div className="timeline-head-jira" style={{ height: '56px', borderBottom: '1px solid #e2e8f0', position: 'sticky', top: 0, backgroundColor: '#fff', zIndex: 5 }}>
                  <div className="timeline-band-top" style={{ height: '28px', position: 'relative', borderBottom: '1px solid #e2e8f0' }}>
                    {timeline.topBands.map((band) => (
                      <span key={band.key} style={{ position: 'absolute', left: `${band.left}px`, width: `${band.width}px`, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 600, color: '#475569', borderRight: '1px solid #e2e8f0' }}>{band.label}</span>
                    ))}
                  </div>
                  <div className="timeline-band-bottom" style={{ height: '28px', position: 'relative' }}>
                    {timeline.bottomBands.map((band) => (
                      <span key={band.key} style={{ position: 'absolute', left: `${band.left}px`, width: `${band.width}px`, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#64748b', borderRight: '1px solid #e2e8f0' }}>{band.label}</span>
                    ))}
                  </div>
                </div>
                <span
                  className="gantt-timeline-marker gantt-timeline-marker-today"
                  style={timelineDateMarkerStyle(startOfDay(new Date()), timeline)}
                  aria-hidden="true"
                >
                  <b>Hoy</b>
                </span>
                <span
                  className="gantt-timeline-marker gantt-timeline-marker-project-end"
                  style={projectEndLineStyle(selectedProject, timeline)}
                  aria-hidden="true"
                >
                  <b>Fin de Proyecto</b>
                </span>
                <div className="timeline-body-jira" style={{ position: 'relative' }}>
                  {visibleItems.map((item) => (
                    <button type="button" key={item.id} className="timeline-row-jira" style={{ height: '37px', width: '100%', position: 'relative', display: 'block', borderBottom: '1px solid #e2e8f0', background: 'transparent', borderLeft: 'none', borderRight: 'none', borderTop: 'none', cursor: 'pointer', padding: 0 }} onClick={() => canEditWbs ? openItemEditor(item) : setSelectedItem(item)}>
                      <span
                        className={`bar bar-${item.status} type-${item.item_type}`}
                        style={{ ...barStyle(item, timeline), position: 'absolute', top: '8px', height: '20px', borderRadius: '4px', minWidth: '4px' }}
                        title={`${item.title}\n${formatDate(item.start_date)} - ${formatDate(item.end_date)}`}
                      >
                        <i style={{ width: `${Math.min(100, Number(item.progress_percent))}%`, height: '100%', display: 'block', borderRadius: '4px', backgroundColor: 'rgba(0,0,0,0.2)' }} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {previewDocument && (
        <DocumentPreviewModal
          document={previewDocument}
          onClose={() => setPreviewDocument(null)}
        />
      )}

      {documentToDelete && (
        <div className="modal-backdrop confirm-backdrop document-delete-backdrop" role="presentation" onClick={() => setDocumentToDelete(null)}>
          <div className="confirm-modal document-delete-modal" role="dialog" aria-modal="true" aria-label="Confirmar eliminacion de documento" onClick={(event) => event.stopPropagation()}>
            <header>
              <span className="modal-title-icon danger-icon"><Trash2 size={22} /></span>
              <div>
                <h2>Eliminar documento</h2>
                <p>Esta accion quitara el documento del tablero y del historial visible del proyecto.</p>
              </div>
            </header>
            <div className="confirm-copy">
              <span>Documento seleccionado</span>
              <strong>{documentToDelete.title}</strong>
              <b>{documentToDelete.document_code ?? 'Sin codigo documental'}</b>
            </div>
            <footer>
              <button type="button" onClick={() => setDocumentToDelete(null)}>Cancelar</button>
              <button type="button" className="danger-button" onClick={() => handleDeleteDocument(documentToDelete)}>
                <Trash2 size={16} />
                Eliminar
              </button>
            </footer>
          </div>
        </div>
      )}

      {editOpen && selectedItem && (
        <div className="modal-backdrop" role="presentation" onClick={() => setEditOpen(false)}>
          <div className="upload-modal edit-modal" key={selectedItem.id} onClick={(event) => event.stopPropagation()}>
            <header className="edit-modal-header">
              <div className="edit-title">
                <span className="modal-title-icon"><FileText size={20} /></span>
                <div>
                  <h2>Editar actividad</h2>
                  <span>{selectedItem.title} · WBS {selectedItem.wbs_code ?? '-'}</span>
                </div>
              </div>
              <div className="edit-badges">
                <span className={`edit-badge priority-badge priority-badge-${selectedItem.priority}`}>
                  <PriorityMark priority={selectedItem.priority} />
                  {priorityLabel(selectedItem.priority)}
                </span>
                <span className={`edit-badge risk-badge risk-chip-${selectedItem.risk_status}`}>
                  Riesgo {riskLabel(selectedItem.risk_status)}
                </span>
                <span className="edit-badge progress-badge">
                  <BarChart3 size={14} />
                  {Math.round(Number(selectedItem.progress_percent))}% avance
                </span>
                <button type="button" className="modal-close" onClick={() => setEditOpen(false)} aria-label="Cerrar modal">
                  <X size={18} />
                </button>
              </div>
            </header>
            <div className="edit-modal-body">
              <form id="edit-activity-form" className="edit-main" onSubmit={handleUpdateItem}>
                <section className={`modal-section form-section section-hierarchy ${isSectionCollapsed('edit-hierarchy') ? 'collapsed' : ''}`}>
                  <div className="section-head">
                    <span className="section-icon"><Network size={16} /></span>
                    <div>
                      <h3>Jerarquía WBS</h3>
                      <p>Define si esta fila vive en la raíz o dentro de otra actividad.</p>
                    </div>
                    <SectionToggle collapsed={isSectionCollapsed('edit-hierarchy')} onToggle={() => toggleSection('edit-hierarchy')} />
                  </div>
                  {!isSectionCollapsed('edit-hierarchy') && (
                    <div className="section-body">
                      <div className="form-grid">
                        <label>Tipo
                          <select name="item_type" defaultValue={selectedItem.item_type}>
                            {itemTypeOptions.map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </label>
                        <label>Padre
                          <SearchableSelect
                            name="parent_id"
                            options={wbs
                              .filter((item) => Number(item.id) !== Number(selectedItem.id))
                              .map((item) => ({ value: item.id, label: `${item.wbs_code} - ${item.title}` }))}
                            defaultValue={selectedItem.parent_id ?? ''}
                            placeholder="Sin padre"
                          />
                        </label>
                      </div>
                      <p className="form-hint">Usa tipo para definir si esta fila es fase, hito, actividad, tarea o subtarea.</p>
                    </div>
                  )}
                </section>

                <section className={`modal-section form-section section-hierarchy ${isSectionCollapsed('edit-dependencies') ? 'collapsed' : ''}`}>
                  <div className="section-head">
                    <span className="section-icon"><Network size={16} /></span>
                    <div>
                      <h3>Dependencias</h3>
                      <p>Registra predecesoras que condicionan fechas o secuencia, sin cambiar la jerarquía.</p>
                    </div>
                    <SectionToggle collapsed={isSectionCollapsed('edit-dependencies')} onToggle={() => toggleSection('edit-dependencies')} />
                  </div>
                  {!isSectionCollapsed('edit-dependencies') && (
                    <div className="section-body">
                      <DependencyEditor
                        mode="edit"
                        dependencies={editDependencies}
                        options={dependencyOptions.filter((option) => Number(option.id) !== Number(selectedItem.id))}
                        onChange={updateDependencyDraft}
                        onAdd={addDependencyDraft}
                        onRemove={removeDependencyDraft}
                      />
                    </div>
                  )}
                </section>

                <section className={`modal-section form-section section-general ${isSectionCollapsed('edit-general') ? 'collapsed' : ''}`}>
                  <div className="section-head">
                    <span className="section-icon"><FileText size={16} /></span>
                    <h3>Información general</h3>
                    <SectionToggle collapsed={isSectionCollapsed('edit-general')} onToggle={() => toggleSection('edit-general')} />
                  </div>
                  {!isSectionCollapsed('edit-general') && (
                    <div className="section-body">
                      <div className="form-grid">
                        <label>Código WBS<input name="wbs_code" defaultValue={selectedItem.wbs_code ?? ''} /></label>
                        <label>Responsable
                          <SearchableSelect
                            name="owner_user_id"
                            options={users.map((user) => ({ value: user.id, label: user.name }))}
                            defaultValue={selectedItem.owner_user_id ?? ''}
                            placeholder="Sin responsable"
                          />
                        </label>
                      </div>
                      <label>Nombre<input name="title" required defaultValue={selectedItem.title} /></label>
                      <label>Descripción<textarea name="description" rows={2} defaultValue={selectedItem.description ?? ''} /></label>
                    </div>
                  )}
                </section>

                <section className={`modal-section form-section section-planning ${isSectionCollapsed('edit-planning') ? 'collapsed' : ''}`}>
                  <div className="section-head">
                    <span className="section-icon"><CalendarDays size={16} /></span>
                    <h3>Planificación</h3>
                    <p>Define el inicio y fin de la actividad.</p>
                    <SectionToggle collapsed={isSectionCollapsed('edit-planning')} onToggle={() => toggleSection('edit-planning')} />
                  </div>
                  {!isSectionCollapsed('edit-planning') && (
                    <div className="section-body form-grid">
                      <label>Inicio<input name="start_date" type="date" defaultValue={selectedItem.start_date ?? ''} /></label>
                      <label>Fin<input name="end_date" type="date" defaultValue={selectedItem.end_date ?? ''} /></label>
                    </div>
                  )}
                </section>

                <section className={`modal-section form-section section-tracking ${isSectionCollapsed('edit-tracking') ? 'collapsed' : ''}`}>
                  <div className="section-head">
                    <span className="section-icon"><BarChart3 size={16} /></span>
                    <h3>Seguimiento</h3>
                    <SectionToggle collapsed={isSectionCollapsed('edit-tracking')} onToggle={() => toggleSection('edit-tracking')} />
                  </div>
                  {!isSectionCollapsed('edit-tracking') && (
                    <div className="section-body">
                      <div className="form-grid">
                        <label>Avance %<input name="progress_percent" type="number" min="0" max="100" defaultValue={Math.round(Number(selectedItem.progress_percent))} /></label>
                        <label>Estado
                          <select className="state-select" name="status" defaultValue={selectedItem.status}>
                            {statusOptions.map((status) => (
                              <option key={status} value={status}>{statusLabel[status]}</option>
                            ))}
                          </select>
                        </label>
                        <label>Prioridad
                          <select name="priority" defaultValue={selectedItem.priority}>
                            <option value="low">Baja</option>
                            <option value="medium">Media</option>
                            <option value="high">Alta</option>
                            <option value="critical">Crítica</option>
                          </select>
                        </label>
                        <label>Riesgo
                          <select className="risk-select" name="risk_status" defaultValue={selectedItem.risk_status}>
                            <option value="green">Verde</option>
                            <option value="amber">Ámbar</option>
                            <option value="red">Rojo</option>
                          </select>
                        </label>
                      </div>
                      <label>Criterio de aceptación<textarea name="acceptance_criteria" rows={2} defaultValue={selectedItem.acceptance_criteria ?? ''} /></label>
                      <label>Comentario para historial<textarea name="comment" rows={3} placeholder="Describe el motivo del cambio o una nota para el equipo" /></label>
                    </div>
                  )}
                </section>
              </form>

              <aside className="edit-side">
                <section className="modal-section">
                  <div className="document-list-head">
                    <div className="section-head compact">
                      <span className="section-icon"><FolderKanban size={16} /></span>
                      <h3>Documentos de la actividad</h3>
                    </div>
                    <button type="button" onClick={() => { setViewMode('documents'); setEditOpen(false); }}>Ver todos</button>
                  </div>
                  {activityDocuments.length === 0 && (
                    <div className="empty-documents large-empty">
                      <FileText size={34} />
                      <strong>No hay documentos asociados</strong>
                      <span>Aún no se han subido documentos para esta actividad.</span>
                    </div>
                  )}
                  {activityDocuments.slice(0, 5).map((document) => (
                    <a href={documentOpenUrl(document.id)} target="_blank" rel="noreferrer" key={document.id} className="document-row">
                      <span>
                        <strong>{document.document_code ?? `DOC-${document.id}`}</strong>
                        {document.title}
                      </span>
                      <em>{document.status}</em>
                    </a>
                  ))}
                </section>

                {canUploadDocuments && (
                  <form className="quick-upload" onSubmit={handleUpload}>
                  <div className="document-upload-section-head compact-upload-head">
                    <span><UploadCloud size={18} /></span>
                    <div>
                      <h3>Archivo y comentarios</h3>
                      <p>Adjunta el archivo del documento y agrega comentarios adicionales.</p>
                    </div>
                  </div>
                  <input type="hidden" name="wbs_item_id" value={selectedItem.id} />
                  <label>Nombre<input name="title" required placeholder="Entregable técnico" /></label>
                  <label className="required-field">
                    Archivo *
                    <span className="document-dropzone compact-dropzone">
                      <input
                        ref={quickUploadFileInputRef}
                        name="file"
                        type="file"
                        required
                        accept={documentUploadAccept}
                        onChange={(event) => {
                          const file = event.target.files?.[0] ?? null;
                          const fileError = file ? validateDocumentUploadFile(file) : null;
                          if (fileError) {
                            setMessage(fileError);
                            event.currentTarget.value = '';
                            setQuickUploadFileMeta(null);
                            return;
                          }
                          setQuickUploadFileMeta(file ? { name: file.name, size: formatFileSize(file.size) } : null);
                        }}
                      />
                      <UploadCloud size={24} />
                      <strong>Arrastra tu archivo aquí o haz clic para seleccionarlo</strong>
                      <em>Formatos permitidos: {documentUploadFormatsLabel}</em>
                      <small>Tamaño máximo: {documentUploadMaxLabel}</small>
                    </span>
                  </label>
                  {quickUploadFileMeta && (
                    <div className="selected-document-file">
                      <span><FileText size={17} /></span>
                      <strong>{quickUploadFileMeta.name}</strong>
                      <em>{quickUploadFileMeta.size}</em>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickUploadFileMeta(null);
                          if (quickUploadFileInputRef.current) quickUploadFileInputRef.current.value = '';
                        }}
                        aria-label="Quitar archivo"
                      >
                        <X size={17} />
                      </button>
                    </div>
                  )}
                  <label>Comentario<textarea name="change_comment" rows={2} placeholder="Agrega un comentario (opcional)..." /></label>
                  <button type="submit" className="primary-button"><UploadCloud size={17} /> Subir y vincular</button>
                  </form>
                )}

                <section className="activity-panel">
                  <div className="section-head">
                    <span className="section-icon"><MessageSquareText size={16} /></span>
                    <h3>Actividad</h3>
                  </div>
                  <div className="activity-tabs" role="tablist" aria-label="Actividad de la tarea">
                    {activityTabs.map((tab) => (
                      <button key={tab} type="button" className={activityTab === tab ? 'active' : ''} onClick={() => setActivityTab(tab)}>
                        {activityTabLabel[tab]}
                      </button>
                    ))}
                  </div>
                  {activityTab === 'comments' && canComment && (
                    <form className="activity-comment" onSubmit={handleAddActivityComment}>
                      <textarea name="comment" rows={3} placeholder="Agregar un comentario..." />
                      <button type="submit">Comentar</button>
                    </form>
                  )}
                  <div className="activity-events">
                    {visibleActivity.length === 0 && (
                      <div className="empty-documents">
                        {activityTab === 'comments' ? 'Sin comentarios registrados.' : 'Sin cambios registrados en el historial.'}
                      </div>
                    )}
                    {visibleActivity.map((event, index) => (
                      <div className={`history-event history-${event.event_type}`} key={`${event.created_at}-${index}`}>
                        <strong>{event.user_name ?? 'Sistema'}</strong>
                        <span>{formatDateTime(event.created_at)}</span>
                        <p>{renderActivityMessage(event)}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </aside>
            </div>
            <footer>
              <button type="button" onClick={() => setEditOpen(false)}>Cancelar</button>
              {canEditWbs && <button type="submit" form="edit-activity-form" className="primary-button"><FileText size={17} /> Guardar cambios</button>}
            </footer>
          </div>
        </div>
      )}

      {uploadOpen && canUploadDocuments && (
        <div className="modal-backdrop document-upload-backdrop" role="presentation" onClick={() => { setUploadOpen(false); setUploadFileMeta(null); }}>
          <form className="upload-modal document-upload-modal" onSubmit={handleUpload} onClick={(event) => event.stopPropagation()}>
            <header className="document-upload-header">
              <span className="document-upload-icon"><UploadCloud size={28} /></span>
              <div>
                <h2>Carga documental</h2>
                <p>Adjunta un documento asociado a una actividad del proyecto.</p>
              </div>
              <button type="button" className="modal-close" onClick={() => { setUploadOpen(false); setUploadFileMeta(null); }} aria-label="Cerrar modal">
                <X size={20} />
              </button>
            </header>

            <section className="document-upload-section">
              <div className="document-upload-section-head">
                <span><FileText size={18} /></span>
                <div>
                  <h3>Datos del documento</h3>
                  <p>Completa la información básica del documento.</p>
                </div>
              </div>
              <label className="full-field required-field">
                Nombre del documento *
                <input name="title" required placeholder="Entregable técnico" />
              </label>
              <div className="document-upload-grid">
                <label className="required-field">
                  Actividad relacionada *
                  <SearchableSelect
                    name="wbs_item_id"
                    options={uploadActivityOptions.map((item) => ({
                      value: item.id,
                      label: `${'  '.repeat(item.level)}${item.wbs_code ?? 'WBS'} - ${item.title}`,
                    }))}
                    defaultValue=""
                    placeholder="Buscar y seleccionar actividad"
                    required
                  />
                </label>
                <label className="required-field">
                  Tipo documental *
                  <select name="document_type" defaultValue="entregable" required>
                    <option value="entregable">entregable</option>
                    <option value="plano">plano</option>
                    <option value="acta">acta</option>
                    <option value="dossier">dossier</option>
                    <option value="protocolo">protocolo</option>
                  </select>
                </label>
              </div>
            </section>

            <section className="document-upload-section">
              <div className="document-upload-section-head">
                <span><UploadCloud size={18} /></span>
                <div>
                  <h3>Archivo y comentarios</h3>
                  <p>Adjunta el archivo del documento y agrega comentarios adicionales.</p>
                </div>
              </div>
              <label className="required-field">
                Archivo *
                <span className="document-dropzone">
                  <input
                    ref={uploadFileInputRef}
                    name="file"
                    type="file"
                    required
                    accept={documentUploadAccept}
                    onChange={(event) => {
                      const file = event.target.files?.[0] ?? null;
                      const fileError = file ? validateDocumentUploadFile(file) : null;
                      if (fileError) {
                        setMessage(fileError);
                        event.currentTarget.value = '';
                        setUploadFileMeta(null);
                        return;
                      }
                      setUploadFileMeta(file ? { name: file.name, size: formatFileSize(file.size) } : null);
                    }}
                  />
                  <UploadCloud size={26} />
                  <strong>Arrastra tu archivo aquí o haz clic para seleccionarlo</strong>
                  <em>Formatos permitidos: {documentUploadFormatsLabel}</em>
                  <small>Tamaño máximo: {documentUploadMaxLabel}</small>
                </span>
              </label>
              {uploadFileMeta && (
                <div className="selected-document-file">
                  <span><FileText size={17} /></span>
                  <strong>{uploadFileMeta.name}</strong>
                  <em>{uploadFileMeta.size}</em>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadFileMeta(null);
                      if (uploadFileInputRef.current) uploadFileInputRef.current.value = '';
                    }}
                    aria-label="Quitar archivo"
                  >
                    <X size={17} />
                  </button>
                </div>
              )}
              <label>
                Comentario de carga
                <textarea name="change_comment" rows={3} placeholder="Escribe un comentario (opcional)" />
              </label>
            </section>

            <footer className="document-upload-footer">
              <button type="button" onClick={() => { setUploadOpen(false); setUploadFileMeta(null); }}>Cancelar</button>
              <button type="submit" className="primary-button">
                <UploadCloud size={17} />
                Subir documento
              </button>
            </footer>
          </form>
        </div>
      )}

      {rowOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setRowOpen(false)}>
          <form className="upload-modal row-modal" onSubmit={handleCreateRow} onClick={(event) => event.stopPropagation()}>
            <header className="row-modal-header">
              <div className="edit-title">
                <span className="modal-title-icon create-icon"><CalendarDays size={20} /></span>
                <div>
                  <h2>Nueva actividad</h2>
                  <span>Crea una actividad y agrégala al cronograma del proyecto</span>
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => setRowOpen(false)} aria-label="Cerrar modal">
                <X size={18} />
              </button>
            </header>

            <section className={`modal-section form-section section-hierarchy ${isSectionCollapsed('row-dependencies') ? 'collapsed' : ''}`}>
              <div className="section-head">
                <span className="section-icon green-icon"><Network size={17} /></span>
                <div>
                  <h3><b>3.</b> Dependencias <small>(opcional)</small></h3>
                  <p>Vincula predecesoras para una planificación secuencial.</p>
                </div>
                <SectionToggle collapsed={isSectionCollapsed('row-dependencies')} onToggle={() => toggleSection('row-dependencies')} />
              </div>
              {!isSectionCollapsed('row-dependencies') && (
                <div className="section-body">
                  <DependencyEditor
                    mode="row"
                    dependencies={rowDependencies}
                    options={dependencyOptions}
                    onChange={updateDependencyDraft}
                    onAdd={addDependencyDraft}
                    onRemove={removeDependencyDraft}
                  />
                </div>
              )}
            </section>

            <section className={`modal-section form-section section-general ${isSectionCollapsed('row-general') ? 'collapsed' : ''}`}>
              <div className="section-head">
                <span className="section-icon green-icon"><InfoCircle size={17} /></span>
                <div>
                  <h3><b>1.</b> Datos principales</h3>
                  <p>Define la información general de la actividad.</p>
                </div>
                <SectionToggle collapsed={isSectionCollapsed('row-general')} onToggle={() => toggleSection('row-general')} />
              </div>
              {!isSectionCollapsed('row-general') && (
                <div className="section-body">
                  <div className="form-grid">
                    <label>Tipo de actividad
                      <select
                        name="item_type"
                        value={rowItemType}
                        onChange={(event) => {
                          const nextType = event.target.value as WbsItem['item_type'];
                          setRowItemType(nextType);
                          if (nextType === 'phase' || nextType === 'milestone') {
                            setRowParentId('');
                          }
                        }}
                      >
                        {itemTypeOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>Hito / WBS padre
                      <SearchableSelect
                        key={`row-parent-${rowItemType}-${rowParentId}`}
                        name="parent_id"
                        options={wbs.map((item) => ({ value: item.id, label: `${item.wbs_code} - ${item.title}` }))}
                        defaultValue={rowParentId}
                        placeholder={rowItemType === 'phase' || rowItemType === 'milestone' ? 'No aplica para hitos raíz' : 'Selecciona hito o fase'}
                        onValueChange={setRowParentId}
                        disabled={rowItemType === 'phase' || rowItemType === 'milestone'}
                      />
                    </label>
                    <label>Código WBS<input name="wbs_code" value={rowWbsCode} readOnly placeholder="Generado automáticamente" /></label>
                    <label>Nombre de la actividad<input name="title" required placeholder="Ej. Instalación de estructuras metálicas" /></label>
                    <label>Responsable
                      <SearchableSelect
                        name="owner_user_id"
                        options={users.map((user) => ({ value: user.id, label: user.name }))}
                        defaultValue={currentUser?.id ?? ''}
                        placeholder="Selecciona responsable"
                      />
                    </label>
                  </div>
                  <label>Descripción<textarea name="description" rows={3} placeholder="Agrega una descripción opcional..." /></label>
                </div>
              )}
            </section>

            <section className={`modal-section form-section section-planning ${isSectionCollapsed('row-planning') ? 'collapsed' : ''}`}>
              <div className="section-head">
                <span className="section-icon green-icon"><CalendarDays size={17} /></span>
                <div>
                  <h3><b>2.</b> Planificación</h3>
                  <p>Define el inicio, fin planificado y duración.</p>
                </div>
                <SectionToggle collapsed={isSectionCollapsed('row-planning')} onToggle={() => toggleSection('row-planning')} />
              </div>
              {!isSectionCollapsed('row-planning') && (
                <div className="section-body form-grid">
                  <label>Inicio planificado<input name="start_date" type="date" min={selectedProject?.start_date ?? undefined} max={selectedProject?.end_date ?? undefined} required /></label>
                  <label>Fin planificado<input name="end_date" type="date" min={selectedProject?.start_date ?? undefined} max={selectedProject?.end_date ?? undefined} required /></label>
                </div>
              )}
            </section>

            <section className={`modal-section form-section section-tracking ${isSectionCollapsed('row-tracking') ? 'collapsed' : ''}`}>
              <div className="section-head">
                <span className="section-icon green-icon"><BarChart3 size={17} /></span>
                <div>
                  <h3><b>4.</b> Seguimiento</h3>
                  <p>Estado actual y avance de la actividad.</p>
                </div>
                <SectionToggle collapsed={isSectionCollapsed('row-tracking')} onToggle={() => toggleSection('row-tracking')} />
              </div>
              {!isSectionCollapsed('row-tracking') && (
                <div className="section-body form-grid">
                  <label>Estado actual
                    <select className="state-select" name="status" defaultValue="not_started">
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>{statusLabel[status]}</option>
                      ))}
                    </select>
                  </label>
                  <label>Avance real (%)<input name="progress_percent" type="number" min="0" max="100" defaultValue="0" /></label>
                  <label>Prioridad
                    <select name="priority" defaultValue="medium">
                      <option value="low">Baja</option>
                      <option value="medium">Media</option>
                      <option value="high">Alta</option>
                      <option value="critical">Crítica</option>
                    </select>
                  </label>
                  <label>Riesgo
                    <select className="risk-select" name="risk_status" defaultValue="green">
                      <option value="green">Verde</option>
                      <option value="amber">Ámbar</option>
                      <option value="red">Rojo</option>
                    </select>
                  </label>
                </div>
              )}
            </section>
            <footer className="row-modal-footer">
              <button type="button" onClick={() => setRowOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button"><Save size={17} /> Crear actividad</button>
            </footer>
          </form>
        </div>
      )}

      {projectOpen && (
        <div className="modal-backdrop project-create-backdrop" role="presentation" onClick={() => setProjectOpen(false)}>
          <form className="upload-modal project-create-modal" key={projectImportDraft?.project.project_code ?? 'manual-project'} onSubmit={handleCreateProject} onClick={(event) => event.stopPropagation()}>
            <header className="project-create-head">
              <span className="project-create-title-icon"><FolderKanban size={20} /></span>
              <h2>Nuevo espacio</h2>
              <button type="button" className="modal-close" onClick={() => setProjectOpen(false)} aria-label="Cerrar modal">
                <X size={20} />
              </button>
            </header>
            <section className="project-import-module">
              <div>
                <span><Table2 size={18} /></span>
                <div>
                  <strong>Importar proyectos pasados</strong>
                  <p>Descarga la estructura base, complétala en Excel y vuelve a cargar un solo proyecto con sus actividades.</p>
                </div>
              </div>
              <div className="project-import-actions">
                <button type="button" onClick={downloadProjectTemplate}><FileText size={16} /> Plantilla</button>
                <label className="file-button">
                  <UploadCloud size={16} />
                  Importar
                  <input ref={projectImportInputRef} type="file" accept=".xlsx,.csv,.tsv,.txt,.xls" onChange={handleProjectImportFile} />
                </label>
              </div>
              {projectImportFileMeta && (
                <div className="project-import-preview">
                  <span>{projectImportFileMeta.name}</span>
                  <strong>{projectImportFileMeta.count} actividad{projectImportFileMeta.count === 1 ? '' : 'es'}</strong>
                  <button type="button" className="icon-button" onClick={clearProjectImport} aria-label="Quitar importación">
                    <X size={16} />
                  </button>
                </div>
              )}
            </section>
            <div className="project-create-grid">
              <label>Código<input name="code" required placeholder="PRJ-NUEVO-003" defaultValue={projectImportDraft?.project.project_code ?? ''} /></label>
              <label>Nombre<input name="name" required placeholder="Nuevo proyecto sostenible" defaultValue={projectImportDraft?.project.project_name ?? ''} /></label>
            </div>
            <label>Cliente
              <SearchableSelect
                key={`project-client-${projectImportDraft?.project.client_name ?? 'manual'}`}
                name="client_name"
                options={(adminOverview?.organizations ?? []).filter((organization) => organization.status === 'active').map((organization) => ({ value: organization.name, label: organization.name }))}
                defaultValue={projectImportDraft?.project.client_name ?? ''}
                placeholder="Seleccionar organización"
              />
            </label>
            <label>Descripción<textarea name="description" rows={3} defaultValue={projectImportDraft?.project.project_description ?? ''} /></label>
            <div className="project-create-grid">
              <label>Inicio<input name="start_date" type="date" required defaultValue={projectImportDraft?.project.project_start_date ?? ''} /></label>
              <label>Fin<input name="end_date" type="date" required defaultValue={projectImportDraft?.project.project_end_date ?? ''} /></label>
            </div>
            <label className="project-priority-field">Prioridad
              <select name="priority" defaultValue={projectImportDraft?.project.project_priority || 'medium'}>
                <option value="low">Baja</option>
                <option value="medium">Media</option>
                <option value="high">Alta</option>
                <option value="critical">Crítica</option>
              </select>
            </label>
            <footer>
              <button type="button" onClick={() => setProjectOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button">
                <Plus size={17} />
                {projectImportDraft?.wbsRows.length ? `Crear proyecto y ${projectImportDraft.wbsRows.length} actividades` : 'Crear espacio'}
              </button>
            </footer>
          </form>
        </div>
      )}

      {projectEditOpen && selectedProject && canAdmin && (
        <div className="modal-backdrop" role="presentation" onClick={() => setProjectEditOpen(false)}>
          <form className="upload-modal project-edit-modal" onSubmit={handleUpdateProject} onClick={(event) => event.stopPropagation()}>
            <header className="edit-modal-header">
              <div className="edit-title">
                <span className="modal-title-icon"><FolderKanban size={20} /></span>
                <div>
                  <h2>Editar proyecto</h2>
                  <span>{selectedProject.code} · {selectedProject.name}</span>
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => setProjectEditOpen(false)} aria-label="Cerrar modal">
                <X size={18} />
              </button>
            </header>

            <section className="modal-section form-section">
              <div className="section-head">
                <span className="section-icon"><InfoCircle size={16} /></span>
                <div>
                  <h3>Datos generales</h3>
                  <p>Edita el código, nombre y responsable del proyecto.</p>
                </div>
              </div>
              <div className="section-body">
                <div className="form-grid">
                  <label>Código<input name="code" required defaultValue={selectedProject.code} /></label>
                  <label>Nombre<input name="name" required defaultValue={selectedProject.name} /></label>
                  <label>Cliente<input name="client_name" defaultValue={selectedProject.client_name ?? ''} /></label>
                  <label>Project manager
                    <SearchableSelect
                      name="project_manager_id"
                      options={users.map((user) => ({ value: user.id, label: user.name }))}
                      defaultValue={selectedProject.project_manager_id ?? ''}
                      placeholder="Sin project manager"
                    />
                  </label>
                </div>
                <label>Descripción<textarea name="description" rows={3} defaultValue={selectedProject.description ?? ''} /></label>
              </div>
            </section>

            <section className="modal-section form-section">
              <div className="section-head">
                <span className="section-icon"><CalendarDays size={16} /></span>
                <div>
                  <h3>Planificación y estado</h3>
                  <p>Actualiza fechas, línea base, prioridad y riesgo.</p>
                </div>
              </div>
              <div className="section-body form-grid">
                <label>Inicio<input name="start_date" type="date" defaultValue={selectedProject.start_date ?? ''} /></label>
                <label>Fin<input name="end_date" type="date" defaultValue={selectedProject.end_date ?? ''} /></label>
                <label>Inicio línea base<input name="baseline_start_date" type="date" defaultValue={selectedProject.baseline_start_date ?? ''} /></label>
                <label>Fin línea base<input name="baseline_end_date" type="date" defaultValue={selectedProject.baseline_end_date ?? ''} /></label>
                <label>Estado
                  <select name="status" defaultValue={selectedProject.status}>
                    <option value="draft">Borrador</option>
                    <option value="not_started">No iniciado</option>
                    <option value="in_progress">En progreso</option>
                    <option value="in_review">En revisión</option>
                    <option value="observed">Observado</option>
                    <option value="completed">Completado</option>
                    <option value="delayed">Retrasado</option>
                    <option value="cancelled">Cancelado</option>
                    <option value="archived">Archivado</option>
                  </select>
                </label>
                <label>Prioridad
                  <select name="priority" defaultValue={selectedProject.priority}>
                    <option value="low">Baja</option>
                    <option value="medium">Media</option>
                    <option value="high">Alta</option>
                    <option value="critical">Crítica</option>
                  </select>
                </label>
                <label>Riesgo
                  <select className="risk-select" name="risk_status" defaultValue={selectedProject.risk_status}>
                    <option value="green">Verde</option>
                    <option value="amber">Ámbar</option>
                    <option value="red">Rojo</option>
                  </select>
                </label>
              </div>
            </section>

            <footer>
              <button type="button" className="danger-button" onClick={handleDeleteProject}>Eliminar proyecto</button>
              <button type="button" onClick={() => setProjectEditOpen(false)}>Cancelar</button>
              <button type="submit" className="primary-button"><Save size={17} /> Guardar proyecto</button>
            </footer>
          </form>
        </div>
      )}

      {documentEditOpen && selectedDocument && canReviewDocuments && (
        <div className="modal-backdrop" role="presentation" onClick={() => { setDocumentEditOpen(false); setSelectedDocument(null); }}>
          <form className="upload-modal project-edit-modal" onSubmit={handleUpdateDocument} onClick={(event) => event.stopPropagation()}>
            <header className="edit-modal-header">
              <div className="edit-title">
                <span className="modal-title-icon"><FileText size={20} /></span>
                <div>
                  <h2>Editar documento</h2>
                  <span>{selectedDocument.document_code ?? `DOC-${selectedDocument.id}`} · cargado por {selectedDocument.created_by_name ?? '-'}</span>
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => { setDocumentEditOpen(false); setSelectedDocument(null); }} aria-label="Cerrar modal">
                <X size={18} />
              </button>
            </header>
            <section className="modal-section form-section">
              <div className="form-grid">
                <label>Título<input name="title" required defaultValue={selectedDocument.title} /></label>
                <label>Tipo<input name="document_type" defaultValue={selectedDocument.document_type ?? ''} /></label>
                <label>Estado
                  <select name="status" defaultValue={selectedDocument.status}>
                    {documentStatusOptions.map((status) => (
                      <option key={status} value={status}>{documentStatusLabel(status)}</option>
                    ))}
                  </select>
                </label>
                <label>Cargado por<input value={selectedDocument.created_by_name ?? '-'} readOnly /></label>
                <label>Responsable
                  <SearchableSelect
                    name="owner_user_id"
                    options={users.map((user) => ({ value: user.id, label: user.name }))}
                    defaultValue={selectedDocument.owner_user_id ?? ''}
                    placeholder="Sin responsable"
                  />
                </label>
                <label className="full-field">Descripción<textarea name="description" rows={3} defaultValue={selectedDocument.description ?? ''} /></label>
                <input type="hidden" name="visibility" value={selectedDocument.visibility ?? 'project'} />
              </div>
            </section>
            <footer>
              <button type="button" onClick={() => { setDocumentEditOpen(false); setSelectedDocument(null); }}>Cancelar</button>
              <button type="submit" className="primary-button"><Save size={17} /> Guardar documento</button>
            </footer>
          </form>
        </div>
      )}
        </>
      )}
      {passwordModalOpen && (
        <PasswordModal
          message={message}
          onSubmit={handlePasswordUpdate}
          onClose={() => setPasswordModalOpen(false)}
          onDismissMessage={() => setMessage(null)}
        />
      )}
    </main>
  );
}

function SectionToggle({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className="section-toggle"
      onClick={onToggle}
      aria-expanded={!collapsed}
      title={collapsed ? 'Expandir sección' : 'Contraer sección'}
    >
      {collapsed ? <ChevronRight size={17} /> : <ChevronDown size={17} />}
    </button>
  );
}

function SearchableSelect({
  name,
  options,
  defaultValue = '',
  placeholder = 'Buscar...',
  required = false,
  onValueChange,
  disabled = false,
}: {
  name?: string;
  options: Array<{ value: string | number; label: string }>;
  defaultValue?: string | number | null;
  placeholder?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
}) {
  const defaultOption = options.find((option) => String(option.value) === String(defaultValue));
  const [text, setText] = useState(defaultOption?.label ?? '');
  const [value, setValue] = useState(defaultOption ? String(defaultOption.value) : '');
  const [open, setOpen] = useState(false);
  const filteredOptions = options.filter((option) => option.label.toLowerCase().includes(text.toLowerCase()));

  function selectOption(option: { value: string | number; label: string }) {
    const nextValue = String(option.value);
    setText(option.label);
    setValue(nextValue);
    setOpen(false);
    onValueChange?.(nextValue);
  }

  return (
    <div className="searchable-select-wrap" onBlur={() => window.setTimeout(() => setOpen(false), 120)}>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="searchable-select-control">
        <input
          className="searchable-select"
          value={text}
          disabled={disabled}
          onFocus={() => !disabled && setOpen(true)}
          onClick={() => !disabled && setOpen(true)}
          onChange={(event) => {
            if (disabled) return;
            setText(event.target.value);
            setValue('');
            setOpen(true);
            onValueChange?.('');
          }}
          placeholder={placeholder}
          required={required && !value}
        />
        <button type="button" disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={() => setOpen((current) => !current)} aria-label="Mostrar opciones">
          <ChevronDown size={16} />
        </button>
      </div>
      {open && !disabled && (
        <div className="searchable-select-menu">
          {filteredOptions.map((option) => (
            <button
              type="button"
              key={option.value}
              className={String(option.value) === value ? 'selected' : ''}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => selectOption(option)}
            >
              {option.label}
            </button>
          ))}
          {filteredOptions.length === 0 && <span>Sin resultados</span>}
        </div>
      )}
    </div>
  );
}

function UserAvatar({ name, avatarUrl }: { name: string; avatarUrl?: string | null }) {
  return (
    <span className="user-avatar">
      {avatarUrl ? <img src={avatarUrl} alt={name} /> : userInitials(name)}
    </span>
  );
}

function Notice({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, 4000);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  return (
    <div className="notice" role="status">
      <span>{message}</span>
      <button type="button" onClick={onDismiss} aria-label="Cerrar mensaje">
        <X size={15} />
      </button>
    </div>
  );
}

function GanttStatusPill({ status }: { status: string }) {
  return <span className={`gantt-status-pill gantt-status-${status}`}>{statusLabel[status] ?? status}</span>;
}

function userInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

function DependencyEditor({
  mode,
  dependencies,
  options,
  onChange,
  onAdd,
  onRemove,
}: {
  mode: 'row' | 'edit';
  dependencies: DependencyDraft[];
  options: Array<{ id: number; label: string }>;
  onChange: (mode: 'row' | 'edit', index: number, key: keyof DependencyDraft, value: string) => void;
  onAdd: (mode: 'row' | 'edit') => void;
  onRemove: (mode: 'row' | 'edit', index: number) => void;
}) {
  return (
    <div className="dependency-editor">
      {dependencies.map((dependency, index) => (
        <div className="dependency-editor-row" key={`${mode}-dependency-${index}`}>
          <label>Depende de
            <SearchableSelect
              options={options.map((option) => ({ value: option.id, label: option.label }))}
              defaultValue={dependency.predecessor_item_id}
              placeholder="Sin dependencia"
              onValueChange={(value) => onChange(mode, index, 'predecessor_item_id', value)}
            />
          </label>
          <label>Tipo de dependencia
            <select
              value={dependency.dependency_type}
              onChange={(event) => onChange(mode, index, 'dependency_type', event.target.value)}
            >
              <option value="FS">FS - Fin a inicio</option>
              <option value="SS">SS - Inicio a inicio</option>
              <option value="FF">FF - Fin a fin</option>
              <option value="SF">SF - Inicio a fin</option>
            </select>
          </label>
          <label>Retraso días
            <input
              type="number"
              value={dependency.lag_days}
              onChange={(event) => onChange(mode, index, 'lag_days', event.target.value)}
            />
          </label>
          <button type="button" className="remove-dependency" onClick={() => onRemove(mode, index)} aria-label="Eliminar dependencia">
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button type="button" className="add-dependency" onClick={() => onAdd(mode)}>
        <PlusCircle size={16} />
        Agregar dependencia
      </button>
    </div>
  );
}

function ProfilePage({
  user,
  message,
  onSubmit,
  onAvatarUpload,
  onOpenPasswordModal,
  onDismissMessage,
}: {
  user: User;
  message: string | null;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onAvatarUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenPasswordModal: () => void;
  onDismissMessage: () => void;
}) {
  return (
    <section className="profile-page">
      {message && <Notice message={message} onDismiss={onDismissMessage} />}
      <header className="dashboard-header profile-header">
        <div className="dashboard-title">
          <span className="dashboard-title-icon"><UsersRound size={28} /></span>
          <div>
            <h1>Mis datos</h1>
            <p>Actualiza tu información de acceso, datos de contacto y foto de perfil.</p>
          </div>
        </div>
      </header>

      <section className="profile-panel">
        <div className="profile-photo-card">
          <div className="profile-avatar-wrap">
            <label className="profile-avatar-upload" title="Cambiar foto de usuario">
              {user.avatar_url
                ? <img src={user.avatar_url} alt={user.name} />
                : <span>{userInitials(user.name)}</span>}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onAvatarUpload} />
            </label>
            <label className="profile-camera-button" title="Cambiar foto">
              <Camera size={18} />
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onAvatarUpload} />
            </label>
          </div>
          <div>
            <h2>{user.name}</h2>
            <p>{user.email}</p>
            <span>JPG, PNG o WEBP hasta 2 MB</span>
          </div>
          <label className="secondary-button profile-photo-button">
            <Camera size={16} />
            Cambiar foto
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onAvatarUpload} />
          </label>
          <div className="profile-role-card">
            <Briefcase size={18} />
            <span><strong>Rol: Administrador</strong><em>{user.organization_name ?? 'Sin organización'}</em></span>
          </div>
        </div>

        <form className="profile-form" onSubmit={onSubmit}>
          <div className="dashboard-card-head admin-section-head">
            <span className="admin-section-icon"><Pencil size={18} /></span>
            <div>
              <h2>Información del usuario</h2>
              <span>Edita los datos que usas dentro de la plataforma.</span>
            </div>
          </div>
          <div className="form-grid">
            <label>Nombre
              <span className="input-with-icon">
                <UsersRound size={16} />
                <input name="name" required defaultValue={user.name} placeholder="Nombre completo" />
              </span>
            </label>
            <label>Correo
              <span className="input-with-icon">
                <Mail size={16} />
                <input name="email" required type="email" defaultValue={user.email} placeholder="usuario@empresa.com" />
              </span>
            </label>
            <label>Teléfono
              <span className="input-with-icon">
                <Phone size={16} />
                <input name="phone" defaultValue={user.phone ?? ''} placeholder="+51 123 456 789" />
              </span>
            </label>
            <label>Organización
              <span className="input-with-icon">
                <Building2 size={16} />
                <input value={user.organization_name ?? 'Sin organización'} disabled />
              </span>
            </label>
          </div>
          <div className="profile-form-actions">
            <button type="reset" className="secondary-button"><X size={16} /> Cancelar</button>
            <button type="reset" className="secondary-button"><RotateCcw size={16} /> Restablecer</button>
            <button type="submit" className="primary-button"><Save size={17} /> Guardar mis datos</button>
          </div>
        </form>
      </section>

      <section className="profile-security-card">
        <div className="profile-security-title">
          <span className="dashboard-title-icon"><ShieldCheck size={28} /></span>
          <div>
            <h2>Seguridad y acceso</h2>
            <p>Gestiona tu contraseña y preferencias de acceso.</p>
          </div>
        </div>
        <div className="profile-password-action">
          <span className="admin-section-icon"><LockKeyhole size={18} /></span>
          <div>
            <h3>Cambiar contraseña</h3>
            <p>Actualiza tu contraseña periódicamente para mantener tu cuenta segura.</p>
            <button type="button" className="secondary-button" onClick={onOpenPasswordModal}>Cambiar contraseña</button>
          </div>
        </div>
      </section>
    </section>
  );
}

function PasswordModal({
  message,
  onSubmit,
  onClose,
  onDismissMessage,
}: {
  message: string | null;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  onDismissMessage: () => void;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <form className="password-modal" onSubmit={onSubmit} onClick={(event) => event.stopPropagation()}>
        <header className="password-modal-head">
          <span className="dashboard-title-icon"><LockKeyhole size={28} /></span>
          <div>
            <h2>Cambiar contraseña</h2>
            <p>Actualiza tu contraseña para mantener tu cuenta segura.</p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar modal">
            <X size={18} />
          </button>
        </header>
        {message && <Notice message={message} onDismiss={onDismissMessage} />}
        <div className="password-fields">
          <label>Contraseña actual
            <span className="input-with-icon">
              <LockKeyhole size={16} />
              <input name="current_password" type="password" required autoComplete="current-password" placeholder="Ingresa tu contraseña actual" />
            </span>
          </label>
          <label>Nueva contraseña
            <span className="input-with-icon">
              <LockKeyhole size={16} />
              <input name="password" type="password" required minLength={8} autoComplete="new-password" placeholder="Ingresa tu nueva contraseña" />
            </span>
          </label>
          <label>Confirmar nueva contraseña
            <span className="input-with-icon">
              <LockKeyhole size={16} />
              <input name="password_confirmation" type="password" required minLength={8} autoComplete="new-password" placeholder="Repite tu nueva contraseña" />
            </span>
          </label>
        </div>
        <div className="password-rules">
          <ShieldCheck size={28} />
          <span>Mínimo 8 caracteres</span>
          <span>Al menos una mayúscula</span>
          <span>Al menos un número</span>
          <span>Al menos un carácter especial</span>
        </div>
        <p className="password-note"><InfoCircle size={16} /> Por seguridad, usa una contraseña distinta a la anterior.</p>
        <footer>
          <button type="button" className="secondary-button" onClick={onClose}><X size={16} /> Cancelar</button>
          <button type="submit" className="primary-button"><LockKeyhole size={16} /> Actualizar contraseña</button>
        </footer>
      </form>
    </div>
  );
}

function AdminPage({
  overview,
  message,
  onDismissMessage,
  onCreateUser,
  onAssignProjectRole,
  onUpdateUserStatus,
  onCreateOrganization,
  onUpdateOrganization,
  onToggleProjectMember,
  onUpdateProjectMemberRole,
}: {
  overview: AdminOverview | null;
  message: string | null;
  onDismissMessage: () => void;
  onCreateUser: (event: React.FormEvent<HTMLFormElement>) => void;
  onAssignProjectRole: (event: React.FormEvent<HTMLFormElement>) => void;
  onUpdateUserStatus: (userId: number, status: 'active' | 'inactive' | 'blocked') => void;
  onCreateOrganization: (event: React.FormEvent<HTMLFormElement>) => void;
  onUpdateOrganization: (organization: Organization, payload: { name?: string; tax_id?: string | null; status: 'active' | 'inactive' }) => void;
  onToggleProjectMember: (member: ProjectMember) => void;
  onUpdateProjectMemberRole: (member: ProjectMember, roleId: number) => void;
}) {
  const [adminSection, setAdminSection] = useState<'users' | 'organizations'>('users');
  const [permissionUserId, setPermissionUserId] = useState<number | null>(null);
  const [memberToRevoke, setMemberToRevoke] = useState<ProjectMember | null>(null);
  const [editingOrganizationId, setEditingOrganizationId] = useState<number | null>(null);
  const [createRoleId, setCreateRoleId] = useState<string>('');
  const [usersPage, setUsersPage] = useState(1);
  const [membersPage, setMembersPage] = useState(1);
  const users = overview?.users ?? [];
  const roles = overview?.roles ?? [];
  const projects = overview?.projects ?? [];
  const organizations = overview?.organizations ?? [];
  const activeOrganizations = organizations.filter((organization) => organization.status === 'active');
  const members = overview?.members ?? [];
  const usersPagination = paginate(users, usersPage, 5);
  const membersPagination = paginate(members, membersPage, 4);
  const projectRoles = roles.filter((role) => role.scope === 'project');
  const defaultRoleId = projectRoles[0]?.id ?? roles[0]?.id ?? '';
  const effectiveCreateRoleId = createRoleId || String(defaultRoleId);
  const createRole = roles.find((role) => String(role.id) === effectiveCreateRoleId);
  const createNeedsProject = createRole?.name !== 'admin_global';
  const selectedPermissionUser = users.find((user) => Number(user.id) === Number(permissionUserId)) ?? null;
  const selectedPermissionMembers = selectedPermissionUser
    ? members.filter((member) => Number(member.user_id) === Number(selectedPermissionUser.id))
    : [];
  const selectedPrimaryRole = selectedPermissionMembers.find((member) => member.status === 'active')?.role_name
    ?? selectedPermissionUser?.role_names.find((role) => role !== 'admin_global')
    ?? selectedPermissionUser?.role_names[0]
    ?? null;
  const selectedPrimaryRoleData = roles.find((role) => role.name === selectedPrimaryRole) ?? null;
  const displayedPermissionMembers = selectedPrimaryRole === 'admin_global' ? [] : selectedPermissionMembers;
  const availableProjectsForUser = selectedPermissionUser
    ? projects.filter((project) => !selectedPermissionMembers.some((member) => (
      Number(member.project_id) === Number(project.id) && member.status === 'active'
    )))
    : [];

  function confirmRevokeProjectAccess() {
    if (!memberToRevoke) return;
    onToggleProjectMember(memberToRevoke);
    setMemberToRevoke(null);
  }

  function handleOrganizationEditSubmit(event: React.FormEvent<HTMLFormElement>, organization: Organization) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    onUpdateOrganization(organization, {
      name: String(formData.get('name') ?? organization.name),
      tax_id: optionalString(formData.get('tax_id')) ?? null,
      status: String(formData.get('status') ?? organization.status) as 'active' | 'inactive',
    });
    setEditingOrganizationId(null);
  }

  return (
    <section className="admin-page">
      {message && <Notice message={message} onDismiss={onDismissMessage} />}
      <header className="dashboard-header admin-header">
        <div className="dashboard-title">
          <span className="dashboard-title-icon"><UsersRound size={28} /></span>
          <div>
            <h1>Administración</h1>
            <p>Gestiona usuarios, roles, proyectos asignados y operaciones disponibles por perfil.</p>
          </div>
        </div>
        <div className="admin-stats">
          <span><UsersRound size={22} /><strong>{users.length}</strong><em>Usuarios</em></span>
          <span><ShieldCheck size={22} /><strong>{roles.length}</strong><em>Roles</em></span>
          <span><Building2 size={22} /><strong>{activeOrganizations.length}</strong><em>Organizaciones</em></span>
        </div>
      </header>

      <div className="admin-subnav" role="tablist" aria-label="Secciones de administración">
        <button type="button" className={adminSection === 'users' ? 'active' : ''} onClick={() => setAdminSection('users')}>
          <UsersRound size={16} /> Usuarios
        </button>
        <button type="button" className={adminSection === 'organizations' ? 'active' : ''} onClick={() => setAdminSection('organizations')}>
          <Building2 size={16} /> Organizaciones
        </button>
      </div>

      {adminSection === 'organizations' ? (
        <section className="admin-grid">
          <article className="admin-panel admin-full">
            <div className="dashboard-card-head admin-section-head">
              <span className="admin-section-icon"><Building2 size={18} /></span>
              <div>
                <h2>Crear organización</h2>
                <span>Agrega clientes u organizaciones para asignarlas a usuarios y proyectos.</span>
              </div>
            </div>
            <form className="organization-form" onSubmit={onCreateOrganization}>
              <label>Nombre<input name="name" required placeholder="Nombre de la organización" /></label>
              <label>RUC / Tax ID<input name="tax_id" placeholder="Opcional" /></label>
              <label>Estado
                <select name="status" defaultValue="active">
                  <option value="active">Activo</option>
                  <option value="inactive">Inactivo</option>
                </select>
              </label>
              <button type="submit" className="primary-button"><Save size={17} /> Crear organización</button>
            </form>
          </article>

          <article className="admin-panel admin-full">
            <div className="dashboard-card-head admin-section-head">
              <span className="admin-section-icon"><Building2 size={18} /></span>
              <div>
                <h2>Organizaciones registradas</h2>
                <span>Activa o pausa una organización sin borrar su historial.</span>
              </div>
            </div>
            <div className="organization-table">
              <div className="organization-row organization-head">
                <span>Organización</span>
                <span>RUC / Tax ID</span>
                <span>Estado</span>
                <span>Acciones</span>
              </div>
              {organizations.map((organization) => (
                editingOrganizationId === organization.id ? (
                  <form className="organization-row organization-edit-row" key={organization.id} onSubmit={(event) => handleOrganizationEditSubmit(event, organization)}>
                    <span><input name="name" required defaultValue={organization.name} aria-label="Nombre de organización" /></span>
                    <span><input name="tax_id" defaultValue={organization.tax_id ?? ''} aria-label="RUC o Tax ID" /></span>
                    <span>
                      <select name="status" defaultValue={organization.status} aria-label="Estado de organización">
                        <option value="active">Activo</option>
                        <option value="inactive">Inactivo</option>
                      </select>
                    </span>
                    <span className="organization-actions">
                      <button type="submit" className="primary-button"><Save size={15} /> Guardar</button>
                      <button type="button" onClick={() => setEditingOrganizationId(null)}>Cancelar</button>
                    </span>
                  </form>
                ) : (
                  <div className="organization-row" key={organization.id}>
                    <span><strong>{organization.name}</strong></span>
                    <span>{organization.tax_id ?? '-'}</span>
                    <span><StatusBadge status={organization.status} /></span>
                    <span className="organization-actions">
                      <button type="button" onClick={() => setEditingOrganizationId(organization.id)}>
                        <Pencil size={15} /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateOrganization(organization, { status: organization.status === 'active' ? 'inactive' : 'active' })}
                      >
                        {organization.status === 'active' ? 'Desactivar' : 'Activar'}
                      </button>
                    </span>
                  </div>
                )
              ))}
              {organizations.length === 0 && <div className="empty-documents">Aún no hay organizaciones registradas.</div>}
            </div>
          </article>
        </section>
      ) : (
        <>
      <section className="admin-layout admin-layout-single">
        <form className="admin-panel admin-create-panel" onSubmit={onCreateUser}>
          <div className="dashboard-card-head admin-section-head">
            <span className="admin-section-icon"><UserPlus size={18} /></span>
            <div>
              <h2>Crear usuario</h2>
              <span>Registra credenciales y asigna el proyecto, rol y permisos iniciales.</span>
            </div>
          </div>
          <div className="form-grid">
            <label>Nombre<input name="name" required placeholder="Nombre del usuario" /></label>
            <label>Correo<input name="email" required type="email" placeholder="usuario@empresa.com" /></label>
            <label>Contraseña<input name="password" type="password" minLength={8} defaultValue="Admin123!" /></label>
            <label>Organización
              <SearchableSelect
                name="organization_id"
                options={activeOrganizations.map((organization) => ({ value: organization.id, label: organization.name }))}
                placeholder="Sin organización"
              />
            </label>
            <label>Teléfono<input name="phone" placeholder="+51..." /></label>
            <label>Estado
              <select name="status" defaultValue="active">
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
                <option value="blocked">Bloqueado</option>
              </select>
            </label>
            <label>Proyecto inicial
              <SearchableSelect
                name="initial_project_id"
                options={projects.map((project) => ({ value: project.id, label: `${project.code} - ${project.name}` }))}
                placeholder="Seleccionar proyecto"
                required={createNeedsProject}
              />
            </label>
            <label>Rol y permisos
              <select
                name="initial_role_id"
                required
                value={effectiveCreateRoleId}
                onChange={(event) => setCreateRoleId(event.target.value)}
              >
                {roles.map((role) => (
                  <option key={role.id} value={role.id}>{roleLabel(role.name)} · {role.permission_codes.length} permisos</option>
                ))}
              </select>
            </label>
          </div>
          <button type="submit" className="primary-button"><Save size={17} /> Crear usuario y asignar rol</button>
        </form>

      </section>

      <section className="admin-grid">
        <article className="admin-panel">
          <div className="dashboard-card-head admin-section-head">
            <span className="admin-section-icon"><UserPlus size={18} /></span>
            <div>
              <h2>Usuarios y roles actuales</h2>
              <span>Resumen de perfiles registrados.</span>
            </div>
          </div>
          <div className="admin-users-table">
            <div className="admin-users-row admin-users-head">
              <span>Usuario</span>
              <span>Organización</span>
              <span>Roles</span>
              <span>Estado</span>
              <span>Acciones</span>
            </div>
            {usersPagination.items.map((user) => (
              <div className="admin-users-row" key={user.id}>
                <span className="admin-person-cell">
                  <UserAvatar name={user.name} avatarUrl={user.avatar_url ?? null} />
                  <span><strong>{user.name}</strong><em>{user.email}</em></span>
                </span>
                <span>{user.organization_name ?? '-'}</span>
                <span className="role-pills">
                  {user.role_names.length
                    ? user.role_names.map((role) => <b key={role}>{roleLabel(role)}</b>)
                    : <em>Sin rol</em>}
                </span>
                <span>
                  <select
                    className="inline-admin-select"
                    value={user.status}
                    onChange={(event) => onUpdateUserStatus(user.id, event.target.value as 'active' | 'inactive' | 'blocked')}
                    aria-label={`Estado de ${user.name}`}
                  >
                    <option value="active">Activo</option>
                    <option value="inactive">Inactivo</option>
                    <option value="blocked">Bloqueado</option>
                  </select>
                </span>
                <span>
                  <button type="button" className="permissions-button" onClick={() => setPermissionUserId(user.id)}>
                    Ver permisos
                  </button>
                </span>
              </div>
            ))}
          </div>
          <PaginationControls
            label="usuarios"
            page={usersPagination.page}
            totalPages={usersPagination.totalPages}
            totalItems={users.length}
            onPageChange={setUsersPage}
          />
        </article>

        <article className="admin-panel admin-full">
          <div className="dashboard-card-head admin-section-head">
            <span className="admin-section-icon"><Briefcase size={18} /></span>
            <div>
              <h2>Asignaciones por proyecto</h2>
              <span>Activa o pausa el acceso sin borrar el historial.</span>
            </div>
          </div>
          <div className="member-table">
            <div className="member-row member-head">
              <span>Proyecto</span>
              <span>Usuario</span>
              <span>Rol</span>
              <span>Estado</span>
              <span>Acciones</span>
            </div>
            {membersPagination.items.map((member) => {
              const memberUser = users.find((user) => Number(user.id) === Number(member.user_id));
              return (
                <div className="member-row" key={member.id}>
                  <span><strong>{member.project_code}</strong><em>{member.project_name}</em></span>
                  <span className="admin-person-cell">
                    <UserAvatar name={member.user_name} avatarUrl={memberUser?.avatar_url ?? null} />
                    <span><strong>{member.user_name}</strong><em>{member.user_email}</em></span>
                  </span>
                  <span>
                    <select
                      className="inline-admin-select admin-role-select"
                      value={member.role_id}
                      onChange={(event) => onUpdateProjectMemberRole(member, Number(event.target.value))}
                      aria-label={`Rol de ${member.user_name} en ${member.project_code}`}
                    >
                      {projectRoles.map((role) => (
                        <option key={role.id} value={role.id}>{roleLabel(role.name)}</option>
                      ))}
                    </select>
                  </span>
                  <span><StatusBadge status={member.status} /></span>
                  <span>
                    <button type="button" onClick={() => onToggleProjectMember(member)}>
                      {member.status === 'active' ? 'Desactivar' : 'Activar'}
                    </button>
                  </span>
                </div>
              );
            })}
            {members.length === 0 && <div className="empty-documents">Aún no hay asignaciones registradas.</div>}
          </div>
          <PaginationControls
            label="asignaciones"
            page={membersPagination.page}
            totalPages={membersPagination.totalPages}
            totalItems={members.length}
            onPageChange={setMembersPage}
          />
        </article>
      </section>
        </>
      )}

      {selectedPermissionUser && (
        <div className="modal-backdrop" role="presentation" onClick={() => setPermissionUserId(null)}>
          <div className="permissions-modal" onClick={(event) => event.stopPropagation()}>
            <header className="permissions-modal-head">
              <div>
                <span className="modal-title-icon"><ShieldCheck size={22} /></span>
                <div>
                  <h2>Permisos de {selectedPermissionUser.name}</h2>
                  <p>{selectedPermissionUser.email}</p>
                </div>
              </div>
              <button type="button" className="modal-close" onClick={() => setPermissionUserId(null)} aria-label="Cerrar modal">
                <X size={18} />
              </button>
            </header>

            <section className="permissions-summary">
              <span>
                <strong>Rol base</strong>
                {selectedPrimaryRole ? roleLabel(selectedPrimaryRole) : 'Sin rol'}
              </span>
              <span>
                <strong>Proyectos asignados</strong>
                {selectedPrimaryRole === 'admin_global'
                  ? 'Todos'
                  : displayedPermissionMembers.filter((member) => member.status === 'active').length}
              </span>
              <span>
                <strong>Operaciones del rol</strong>
                {selectedPrimaryRoleData?.permission_codes.length ?? 0}
              </span>
            </section>

            <section className="permissions-section">
              <div className="dashboard-card-head">
                <div>
                  <h3>Proyectos con acceso</h3>
                  <span>Los permisos se heredan del rol asignado, no se editan individualmente.</span>
                </div>
              </div>
              <div className="permission-project-list">
                {displayedPermissionMembers.map((member) => {
                  const role = roles.find((item) => item.id === member.role_id);
                  return (
                    <div className="permission-project-row" key={member.id}>
                      <span>
                        <strong>{member.project_code}</strong>
                        {member.project_name}
                      </span>
                      <span><b>{roleLabel(member.role_name)}</b>{role?.permission_codes.length ?? 0} permisos</span>
                      <span>Otorgado por <strong>{member.assigned_by_name ?? 'Sistema / carga demo'}</strong></span>
                      <StatusBadge status={member.status} />
                      <button
                        type="button"
                        className="revoke-project-access"
                        onClick={() => setMemberToRevoke(member)}
                        aria-label={`Revocar acceso a ${member.project_code}`}
                        title="Revocar acceso"
                      >
                        <X size={17} />
                      </button>
                    </div>
                  );
                })}
                {displayedPermissionMembers.length === 0 && selectedPrimaryRole !== 'admin_global' && (
                  <div className="empty-documents">Este usuario aún no tiene proyectos asignados.</div>
                )}
                {selectedPrimaryRole === 'admin_global' && (
                  <div className="global-permission-note">
                    <ShieldCheck size={18} />
                    Admin global tiene acceso completo sin asignación explícita por proyecto.
                  </div>
                )}
              </div>
            </section>

            <section className="permissions-section">
              <div className="dashboard-card-head">
                <div>
                  <h3>Operaciones permitidas</h3>
                  <span>Definidas por el tipo de rol.</span>
                </div>
              </div>
              <div className="permission-chip-list">
                {(selectedPrimaryRoleData?.permission_codes ?? []).map((permission) => (
                  <em key={permission}>{permissionLabel(permission)}</em>
                ))}
                {!selectedPrimaryRoleData && <span className="empty-documents">Sin permisos para mostrar.</span>}
              </div>
            </section>

            {selectedPrimaryRole && selectedPrimaryRole !== 'admin_global' && selectedPrimaryRoleData && (
              <form className="permissions-section add-project-permission" onSubmit={onAssignProjectRole}>
                <input type="hidden" name="user_id" value={selectedPermissionUser.id} />
                <input type="hidden" name="role_id" value={selectedPrimaryRoleData.id} />
                <label>Asignar otro proyecto
                  <SearchableSelect
                    name="project_id"
                    options={availableProjectsForUser.map((project) => ({ value: project.id, label: `${project.code} - ${project.name}` }))}
                    placeholder="Seleccionar proyecto"
                    required
                  />
                </label>
                <button type="submit" className="primary-button" disabled={availableProjectsForUser.length === 0}>
                  <Plus size={17} />
                  Asignar proyecto
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {memberToRevoke && (
        <div className="modal-backdrop confirm-backdrop" role="presentation" onClick={() => setMemberToRevoke(null)}>
          <div className="confirm-modal" onClick={(event) => event.stopPropagation()}>
            <header>
              <span className="modal-title-icon danger-icon"><ShieldAlert size={22} /></span>
              <div>
                <h2>Revocar acceso al proyecto</h2>
                <p>Esta acción quitará el acceso del usuario al proyecto seleccionado.</p>
              </div>
            </header>
            <div className="confirm-copy">
              <strong>{memberToRevoke.user_name}</strong>
              <span>Perderá acceso a <b>{memberToRevoke.project_code} - {memberToRevoke.project_name}</b>.</span>
            </div>
            <footer>
              <button type="button" onClick={() => setMemberToRevoke(null)}>Cancelar</button>
              <button type="button" className="danger-button" onClick={confirmRevokeProjectAccess}>
                Revocar permiso
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}

function PaginationControls({
  label,
  page,
  totalPages,
  totalItems,
  onPageChange,
}: {
  label: string;
  page: number;
  totalPages: number;
  totalItems: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) {
    return (
      <div className="pagination-controls">
        <span>{totalItems} {label}</span>
      </div>
    );
  }

  return (
    <div className="pagination-controls">
      <span>Página {page} de {totalPages} · {totalItems} {label}</span>
      <div>
        <button type="button" onClick={() => onPageChange(Math.max(1, page - 1))} disabled={page <= 1}>
          Anterior
        </button>
        <button type="button" onClick={() => onPageChange(Math.min(totalPages, page + 1))} disabled={page >= totalPages}>
          Siguiente
        </button>
      </div>
    </div>
  );
}

function paginate<T>(items: T[], page: number, pageSize: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;

  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
  };
}

function DashboardHome({
  projects,
  dashboards,
  scope,
  onScopeChange,
  onOpenProject,
  message,
  onDismissMessage,
}: {
  projects: Project[];
  dashboards: Record<number, Dashboard>;
  scope: 'all' | number;
  onScopeChange: (scope: 'all' | number) => void;
  onOpenProject: (projectId: number, focusAttention?: boolean) => void;
  message: string | null;
  onDismissMessage: () => void;
}) {
  const [documentsPage, setDocumentsPage] = useState(1);

  const scopedProjects = useMemo(() => {
    return scope === 'all' ? projects : projects.filter((project) => Number(project.id) === Number(scope));
  }, [projects, scope]);

  const summary = useMemo(() => {
    const totals = {
      activeProjects: scopedProjects.filter((project) => project.status !== 'completed' && project.status !== 'cancelled').length,
      totalWbs: 0,
      completedWbs: 0,
      delayedWbs: 0,
      inReviewDocs: 0,
      approvedDocs: 0,
      observedDocs: 0,
      rejectedDocs: 0,
      totalDocs: 0,
      openComments: 0,
      averageProgress: 0,
      risk: { green: 0, amber: 0, red: 0 },
      status: new Map<string, number>(),
    };

    let progressSum = 0;
    scopedProjects.forEach((project) => {
      const dashboard = dashboards[project.id];
      progressSum += Number(dashboard?.wbs.average_progress ?? project.progress_percent ?? 0);
      totals.totalWbs += Number(dashboard?.wbs.total_items ?? 0);
      totals.completedWbs += Number(dashboard?.wbs.completed_items ?? 0);
      totals.delayedWbs += Number(dashboard?.wbs.delayed_items ?? 0);
      totals.inReviewDocs += Number(dashboard?.documents.in_review_documents ?? 0);
      totals.approvedDocs += Number(dashboard?.documents.approved_documents ?? 0);
      totals.observedDocs += Number(dashboard?.documents.observed_documents ?? 0);
      totals.rejectedDocs += Number(dashboard?.documents.rejected_documents ?? 0);
      totals.totalDocs += Number(dashboard?.documents.total_documents ?? 0);
      totals.openComments += Number(dashboard?.comments.open_comments ?? 0);
      const risk = project.risk_status as keyof typeof totals.risk;
      if (risk in totals.risk) totals.risk[risk] += 1;
      for (const item of dashboard?.status_breakdown ?? []) {
        totals.status.set(item.status, (totals.status.get(item.status) ?? 0) + Number(item.total));
      }
    });

    totals.averageProgress = scopedProjects.length ? Math.round(progressSum / scopedProjects.length) : 0;
    return totals;
  }, [dashboards, scopedProjects]);

  const recentDocuments = scopedProjects
    .flatMap((project) => (dashboards[project.id]?.recent_documents ?? []).map((document) => ({ ...document, project })))
    .sort((a, b) => documentDateTime(b.created_at) - documentDateTime(a.created_at));
  const documentsPagination = paginate(recentDocuments, documentsPage, 6);

  const statusRows = Array.from(summary.status.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const documentsByProject = scopedProjects
    .map((project) => ({
      project,
      total: Number(dashboards[project.id]?.documents.total_documents ?? 0),
    }))
    .sort((a, b) => b.total - a.total);
  const maxProjectDocuments = Math.max(1, ...documentsByProject.map((item) => item.total));

  return (
    <section className="dashboard-page">
      {message && <Notice message={message} onDismiss={onDismissMessage} />}
      <header className="dashboard-header">
        <div className="dashboard-title">
          <span className="dashboard-title-icon"><BarChart3 size={28} /></span>
          <div>
            <h1>Dashboard de proyectos</h1>
            <p>Seguimiento ejecutivo del portafolio de proyectos en tiempo real.</p>
          </div>
        </div>
        <div className="dashboard-actions">
          <select
            value={scope}
            onChange={(event) => onScopeChange(event.target.value === 'all' ? 'all' : Number(event.target.value))}
            aria-label="Dashboard de proyecto"
          >
            <option value="all">Todos los proyectos</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>{project.code} - {project.name}</option>
            ))}
          </select>
        </div>
      </header>

      <section className="dashboard-kpis">
        <DashboardKpi icon={<FolderKanban size={22} />} label="Proyectos activos" value={String(summary.activeProjects)} caption={`${scopedProjects.length} en el dashboard`} tone="blue" />
        <DashboardKpi icon={<BarChart3 size={22} />} label="Avance promedio" value={`${summary.averageProgress}%`} caption="Promedio ponderado" tone="green" />
        <DashboardKpi icon={<ClipboardCheck size={22} />} label="WBS completados" value={`${summary.completedWbs}/${summary.totalWbs}`} caption={`${summary.delayedWbs} elementos retrasados`} tone="purple" />
      </section>

      <section className="dashboard-grid">
        <article className="dashboard-card dashboard-wide">
          <div className="dashboard-card-head">
            <div>
              <h2>Cartera de proyectos</h2>
              <span>Avance, plazo, riesgo y fecha objetivo</span>
            </div>
            <button type="button" onClick={() => scopedProjects[0] && onOpenProject(scopedProjects[0].id)}>
              Ver todos los proyectos
              <ExternalLink size={15} />
            </button>
          </div>
          <div className="portfolio-table">
            <div className="portfolio-head">
              <span>Cód. proyecto</span>
              <span>Avance</span>
              <span>Plazo</span>
              <span>Riesgo</span>
              <span>Fecha objetivo</span>
            </div>
            {scopedProjects.map((project) => {
              const dashboard = dashboards[project.id];
              const progress = Math.round(Number(dashboard?.wbs.average_progress ?? project.progress_percent ?? 0));
              const schedule = projectSchedule(project);
              return (
                <button type="button" className="portfolio-row" key={project.id} onClick={() => onOpenProject(project.id)}>
                  <span className="portfolio-name">
                    <strong>{project.code}</strong>
                    {project.name}
                    <em>{project.client_name ?? 'Cliente sin asignar'}</em>
                  </span>
                  <span className="portfolio-progress">
                    <i style={{ width: `${progress}%` }} />
                    <b>{progress}%</b>
                  </span>
                  <span className={`portfolio-schedule schedule-${schedule.code}`}><i />{schedule.label}</span>
                  <span className={`risk-chip risk-chip-${project.risk_status}`}>{riskLabel(project.risk_status)}</span>
                  <span className="portfolio-date">{formatDate(project.end_date)}</span>
                </button>
              );
            })}
            {scopedProjects.length === 0 && <div className="empty-documents">Aún no hay proyectos para mostrar.</div>}
          </div>
          <div className="portfolio-footer">
            <span><i className="dot dot-green" /> En plazo</span>
            <span><i className="dot dot-red" /> Retrasado</span>
            <strong>1-{scopedProjects.length} de {scopedProjects.length} proyectos</strong>
          </div>
        </article>

        <article className="dashboard-card">
          <div className="dashboard-card-head">
            <div>
              <h2>Archivos por proyecto</h2>
              <span>Cantidad de documentos cargados</span>
            </div>
            <FileText size={18} />
          </div>
          <div className="project-file-chart">
            {documentsByProject.map(({ project, total }) => (
              <div className="project-file-row" key={project.id}>
                <span>
                  <strong>{project.code}</strong>
                  {project.name}
                </span>
                <b><i style={{ width: `${Math.round((total / maxProjectDocuments) * 100)}%` }} /></b>
                <em>{total}</em>
              </div>
            ))}
            {documentsByProject.length === 0 && <div className="empty-documents">Sin proyectos para graficar.</div>}
            <div className="project-file-total">
              <span>Total archivos</span>
              <strong>{summary.totalDocs}</strong>
            </div>
          </div>
        </article>

        <article className="dashboard-card">
          <div className="dashboard-card-head">
            <div>
              <h2>Estados WBS</h2>
              <span>Distribución de actividades</span>
            </div>
            <PieChart size={18} />
          </div>
          <div className="status-panel">
            <StatusDonut rows={statusRows} total={summary.totalWbs} />
            <div className="status-breakdown">
            {statusRows.map(([status, total]) => (
              <div key={status}>
                <span><i className={`status-dot status-dot-${status}`} />{statusLabel[status] ?? status}</span>
                <b><i style={{ width: `${summary.totalWbs ? Math.round((total / summary.totalWbs) * 100) : 0}%` }} /></b>
                <strong>{total}</strong>
                <em>{summary.totalWbs ? Math.round((total / summary.totalWbs) * 100) : 0}%</em>
              </div>
            ))}
            {statusRows.length === 0 && <div className="empty-documents">Sin actividades cargadas.</div>}
            </div>
          </div>
        </article>

        <article className="dashboard-card dashboard-documents-full">
          <div className="dashboard-card-head">
            <div>
              <h2>Documentos recientes</h2>
              <span>Últimos entregables registrados</span>
            </div>
            <button type="button">Ver todos</button>
          </div>
          <div className="dashboard-docs">
            <div className="dashboard-docs-head">
              <span>Tipo</span>
              <span>Documento</span>
              <span>Responsable</span>
              <span>Fecha registro</span>
              <span>Proyecto</span>
            </div>
            {documentsPagination.items.map((document) => (
              <a href={documentOpenUrl(document.id)} target="_blank" rel="noreferrer" key={`${document.project.id}-${document.id}`}>
                <FileTypeIcon document={document} />
                <span>{document.title}</span>
                <span>{document.owner_name ?? '-'}</span>
                <span>{formatDate(document.created_at ?? null)}</span>
                <strong className="document-project-code">{document.project.code}</strong>
              </a>
            ))}
            {recentDocuments.length === 0 && (
              <div className="empty-documents">Sin documentos recientes.</div>
            )}
          </div>
          <PaginationControls
            label="documentos"
            page={documentsPagination.page}
            totalPages={documentsPagination.totalPages}
            totalItems={recentDocuments.length}
            onPageChange={setDocumentsPage}
          />
        </article>

      </section>
    </section>
  );
}

function DashboardKpi({
  icon,
  label,
  value,
  caption,
  tone = 'neutral',
  children,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  caption: string;
  tone?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`dashboard-kpi kpi-${tone}`}>
      <span className="kpi-icon">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <em>{caption}</em>
      </div>
      {children}
    </div>
  );
}

function StatusDonut({ rows, total }: { rows: Array<[string, number]>; total: number }) {
  const colors: Record<string, string> = {
    not_started: '#a7b0be',
    in_progress: '#4c8fe8',
    completed: '#65c980',
    in_review: '#9559df',
    observed: '#f1a64b',
    delayed: '#f04848',
  };
  let cursor = 0;
  const gradient = rows.map(([status, value]) => {
    const start = total ? (cursor / total) * 100 : 0;
    cursor += value;
    const end = total ? (cursor / total) * 100 : 100;
    return `${colors[status] ?? '#bdc5d1'} ${start}% ${end}%`;
  }).join(', ');

  return (
    <div className="status-donut" style={{ background: `conic-gradient(${gradient || '#e5e9f0 0 100%'})` }}>
      <span><strong>{total}</strong>Total WBS</span>
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  caption,
  progress,
  type,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  caption?: string;
  progress: number;
  type: 'progress' | 'completed' | 'documents';
}) {
  return (
    <div className={`metric metric-${type}`}>
      <div className="metric-head">
        <span className="metric-icon">{icon}</span>
        <h3>{label}</h3>
      </div>
      <div className="metric-body">
        <strong>{value}</strong>
        {type === 'completed' ? (
          <span className="metric-ring" style={{ '--metric-progress': `${Math.max(0, Math.min(100, progress)) * 3.6}deg` } as React.CSSProperties}>
            <b>{progress}%</b>
            <em>completado</em>
          </span>
        ) : null}
      </div>
      {type === 'progress' && (
        <span className="metric-progress-bar">
          <i style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
        </span>
      )}
      {caption ? <p>{caption}</p> : null}
    </div>
  );
}

function PriorityMark({ priority }: { priority: string }) {
  const label = priority === 'critical' ? '!' : priority === 'high' ? '↑' : priority === 'medium' ? '–' : '↓';
  return <span className={`priority-mark priority-${priority}`}>{label}</span>;
}

function priorityLabel(priority: string) {
  return {
    low: 'Baja',
    medium: 'Media',
    high: 'Alta',
    critical: 'Crítica',
  }[priority] ?? priority;
}

function SchedulePill({ item }: { item: WbsItem }) {
  const progress = getProgressInfo(item);
  return <span className={`schedule-pill schedule-${progress.scheduleCode}`}>{progress.scheduleLabel}</span>;
}

function pickAttentionItem(items: WbsItem[]) {
  return items.find((item) => getProgressInfo(item).scheduleCode === 'late')
    ?? items.find((item) => item.status === 'delayed' || item.status === 'observed')
    ?? items.find((item) => item.risk_status === 'red')
    ?? items.find((item) => item.risk_status === 'amber')
    ?? items.find((item) => Number(item.progress_percent) < 100 && item.item_type !== 'phase')
    ?? items.find((item) => Number(item.progress_percent) < 100)
    ?? items[0]
    ?? null;
}

function DocumentStatus({ status }: { status: string }) {
  return <span className={`doc-status doc-status-${status}`}>{documentStatusLabel(status)}</span>;
}

function DocumentKanbanCard({
  document,
  canReviewDocuments,
  userAvatarByName,
  onStatusChange,
  onPreview,
  onEdit,
  onDelete,
}: {
  document: DocumentItem;
  canReviewDocuments: boolean;
  userAvatarByName: Map<string, string | null | undefined>;
  onStatusChange: (document: DocumentItem, status: string) => void;
  onPreview: (document: DocumentItem) => void;
  onEdit: (document: DocumentItem) => void;
  onDelete: (document: DocumentItem) => void;
}) {
  return (
    <article className="document-kanban-card">
      <div className="document-card-top">
        <FileTypeIcon document={document} />
        <DocumentStatus status={document.status} />
      </div>
      <div className="document-card-title">
        <strong>{document.title}</strong>
        <span>{document.wbs_code ? `${document.wbs_code} ${document.wbs_title ?? ''}` : 'Proyecto'}</span>
      </div>
      <div className="document-card-meta">
        <span>{document.document_code ?? document.storage_provider}</span>
        <span>{document.visibility === 'client' ? 'Cliente' : 'Proyecto'}</span>
      </div>
      <div className="document-card-owner">
        <UserAvatar name={document.owner_name ?? '-'} avatarUrl={avatarForName(document.owner_name, userAvatarByName)} />
        <div>
          <small>Responsable</small>
          <span>{document.owner_name ?? '-'}</span>
        </div>
      </div>
      <div className="document-card-date">
        <CalendarDays size={14} />
        <span>Ultima modificacion: {formatIsoDate(document.updated_at ?? document.created_at ?? '')}</span>
      </div>
      <div className="document-card-actions">
        {canReviewDocuments && (
          <select
            className="document-card-status-select"
            value={documentStatusOptions.includes(document.status) ? document.status : ''}
            aria-label={`Cambiar estado de ${document.title}`}
            onChange={(event) => onStatusChange(document, event.target.value)}
          >
            {!documentStatusOptions.includes(document.status) && (
              <option value="" disabled>{documentStatusLabel(document.status)}</option>
            )}
            {documentStatusOptions.map((status) => (
              <option key={status} value={status}>{documentStatusLabel(status)}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          className="document-card-open"
          onClick={() => onPreview(document)}
        >
          <ExternalLink size={14} />
          Abrir
        </button>
        {canReviewDocuments && (
          <button
            type="button"
            className="document-card-edit"
            aria-label={`Editar ${document.title}`}
            onClick={() => onEdit(document)}
          >
            <Pencil size={14} />
          </button>
        )}
        {canReviewDocuments && (
          <button
            type="button"
            className="document-card-delete"
            aria-label={`Eliminar ${document.title}`}
            onClick={() => onDelete(document)}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </article>
  );
}

function DocumentPreviewModal({ document, onClose }: { document: DocumentItem; onClose: () => void }) {
  const previewUrl = document.web_url?.trim() || documentOpenUrl(document.id);

  return (
    <div className="modal-backdrop document-preview-backdrop" role="presentation" onClick={onClose}>
      <section className="document-preview-modal" role="dialog" aria-modal="true" aria-label={`Previsualizacion de ${document.title}`} onClick={(event) => event.stopPropagation()}>
        <header className="document-preview-head">
          <div>
            <FileTypeIcon document={document} />
            <div>
              <h2>{document.title}</h2>
              <span>{document.wbs_code ? `${document.wbs_code} ${document.wbs_title ?? ''}` : 'Documento del proyecto'}</span>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Cerrar previsualizacion">
            <X size={20} />
          </button>
        </header>
        <div className="document-preview-frame-shell">
          <iframe
            src={previewUrl}
            title={`Previsualizacion de ${document.title}`}
            className="document-preview-frame"
          />
        </div>
      </section>
    </div>
  );
}

function FileTypeIcon({ document }: { document: DocumentItem }) {
  const type = documentFileType(document);
  return (
    <span className={`file-type-icon file-type-${type}`}>
      <FileText size={15} />
      {type.toUpperCase()}
    </span>
  );
}

function documentFileType(document: DocumentItem) {
  const extension = document.storage_path?.split('.').pop()?.toLowerCase()
    ?? document.web_url?.split('?')[0]?.split('.').pop()?.toLowerCase()
    ?? '';
  const mimeType = document.mime_type?.toLowerCase() ?? '';
  if (extension === 'pdf' || mimeType.includes('pdf')) return 'pdf';
  if (['xls', 'xlsx', 'csv'].includes(extension) || mimeType.includes('spreadsheet') || mimeType.includes('excel')) return 'xlsx';
  if (['doc', 'docx'].includes(extension) || mimeType.includes('word')) return 'docx';
  if (['ppt', 'pptx'].includes(extension) || mimeType.includes('presentation')) return 'pptx';
  if (['zip', 'rar', '7z'].includes(extension) || mimeType.includes('zip')) return 'zip';
  return extension || 'file';
}

function documentStatusLabel(status: string) {
  return {
    pending_upload: 'En revisión',
    uploaded: 'En revisión',
    in_review: 'En revisión',
    observed: 'Observado',
    approved: 'Aprobado',
    rejected: 'Rechazado',
    expired: 'Rechazado',
  }[status] ?? status;
}

function StatusBadge({ status }: { status: string }) {
  const label = {
    active: 'Activo',
    inactive: 'Inactivo',
    blocked: 'Bloqueado',
  }[status] ?? status;

  return <span className={`status-badge status-badge-${status}`}>{label}</span>;
}

function roleLabel(role: string) {
  return {
    admin_global: 'Admin global',
    project_manager: 'Jefe de proyecto',
    viewer: 'Visualizador',
    external_client: 'Cliente externo',
  }[role] ?? role;
}

function permissionLabel(permission: string) {
  return {
    'projects.read': 'Ver proyectos',
    'projects.write': 'Crear/editar proyectos',
    'wbs.read': 'Ver WBS',
    'wbs.write': 'Editar WBS',
    'wbs.progress': 'Actualizar avances',
    'documents.read': 'Ver docs',
    'documents.upload': 'Subir docs',
    'documents.review': 'Revisar docs',
    'comments.read': 'Ver comentarios',
    'comments.write': 'Comentar',
    'admin.users': 'Administrar usuarios',
    'admin.settings': 'Configurar plataforma',
  }[permission] ?? permission;
}

function statusExcelStyle(status: string) {
  if (['Completado', 'Aprobado'].includes(status)) return 3;
  if (['En progreso', 'En revisión'].includes(status)) return 4;
  if (['Retrasado', 'Observado', 'Rechazado'].includes(status)) return 5;
  return 6;
}

function wbsStatusExcelStyle(status: string) {
  if (status === 'completed' || status === 'approved') return 3;
  if (status === 'in_progress' || status === 'in_review') return 4;
  if (status === 'delayed' || status === 'observed' || status === 'rejected') return 5;
  if (status === 'reprogrammed') return 8;
  return 9;
}

function priorityExcelStyle(priority: string) {
  if (priority === 'Crítica') return 5;
  if (priority === 'Alta') return 7;
  if (priority === 'Media') return 8;
  return 6;
}

function projectSchedule(project: Project) {
  if (project.baseline_end_date && project.end_date) {
    const baseline = new Date(`${project.baseline_end_date}T00:00:00`);
    const current = new Date(`${project.end_date}T00:00:00`);
    if (current.getTime() > baseline.getTime()) {
      return { code: 'reprogrammed', label: 'Reprogramado' };
    }
  }

  return { code: 'on_time', label: 'En plazo' };
}

function isDateWithinProject(value: string | null | undefined, project: Project | null) {
  if (!value || !project?.start_date || !project?.end_date) return true;
  return value >= project.start_date && value <= project.end_date;
}

function riskLabel(risk: string) {
  return {
    green: 'Verde',
    amber: 'Ámbar',
    red: 'Rojo',
  }[risk] ?? risk;
}

function getProgressInfo(item: WbsItem) {
  const actual = Math.round(Number(item.progress_percent) || 0);
  const planned = getPlannedProgress(item);
  const baselineEnd = item.baseline_end_date ? new Date(`${item.baseline_end_date}T00:00:00`) : null;
  const currentEnd = item.end_date ? new Date(`${item.end_date}T00:00:00`) : null;
  const today = startOfDay(new Date());
  const isReprogrammed = Boolean(baselineEnd && currentEnd && currentEnd.getTime() > baselineEnd.getTime());
  const isLate = item.end_date ? new Date(`${item.end_date}T00:00:00`) < today && actual < 100 : false;

  if (isReprogrammed) {
    return { actual, planned, delta: actual - planned, scheduleCode: 'reprogrammed', scheduleLabel: 'Reprogramada' };
  }
  if (item.status === 'reprogrammed') {
    return { actual, planned, delta: actual - planned, scheduleCode: 'reprogrammed', scheduleLabel: 'Reprogramada' };
  }
  if (isLate) {
    return { actual, planned, delta: actual - planned, scheduleCode: 'late', scheduleLabel: 'Fuera de plazo' };
  }
  return { actual, planned, delta: actual - planned, scheduleCode: 'on_time', scheduleLabel: 'En plazo' };
}

function getProgressComparison(item: WbsItem, items: WbsItem[]) {
  const descendants = ['phase', 'milestone'].includes(item.item_type) ? descendantActivityItems(item, items) : [];
  const sourceItems = descendants.length ? descendants : [item];
  const actual = averageProgress(sourceItems, (entry) => Number(entry.progress_percent) || 0);
  const planned = averageProgress(sourceItems, getPlannedProgress);
  const plannedRange = aggregateDateRange(sourceItems, 'baseline');
  const actualRange = aggregateDateRange(sourceItems, 'actual');

  return {
    actual,
    planned,
    delta: actual - planned,
    plannedStart: plannedRange.start,
    plannedEnd: plannedRange.end,
    actualStart: actualRange.start,
    actualEnd: actualRange.end,
  };
}

function descendantActivityItems(parent: WbsItem, items: WbsItem[]) {
  const childrenByParent = new Map<number | null, WbsItem[]>();
  items.forEach((item) => {
    const key = item.parent_id ?? null;
    childrenByParent.set(key, [...(childrenByParent.get(key) ?? []), item]);
  });

  const descendants: WbsItem[] = [];
  const walk = (parentId: number) => {
    for (const child of childrenByParent.get(parentId) ?? []) {
      if (!['phase', 'milestone'].includes(child.item_type)) {
        descendants.push(child);
      }
      walk(child.id);
    }
  };
  walk(parent.id);
  return descendants;
}

function averageProgress(items: WbsItem[], resolver: (item: WbsItem) => number) {
  if (!items.length) return 0;
  const total = items.reduce((sum, item) => sum + resolver(item), 0);
  return Math.round(total / items.length);
}

function aggregateDateRange(items: WbsItem[], mode: 'baseline' | 'actual') {
  const dates = items.flatMap((item) => {
    const startValue = mode === 'baseline' ? (item.baseline_start_date ?? item.start_date) : (item.start_date ?? item.baseline_start_date);
    const endValue = mode === 'baseline' ? (item.baseline_end_date ?? item.end_date) : (item.end_date ?? item.baseline_end_date);
    return [startValue, endValue];
  })
    .filter(Boolean)
    .map((date) => parseLocalDate(String(date)))
    .filter((date): date is Date => Boolean(date));

  if (!dates.length) return { start: null, end: null };
  return {
    start: new Date(Math.min(...dates.map(Number))),
    end: new Date(Math.max(...dates.map(Number))),
  };
}

function getPlannedProgress(item: WbsItem) {
  const startValue = item.baseline_start_date ?? item.start_date;
  const endValue = item.baseline_end_date ?? item.end_date;
  if (!startValue || !endValue) return 0;

  const today = startOfDay(new Date());
  const start = new Date(`${startValue}T00:00:00`);
  const end = new Date(`${endValue}T00:00:00`);
  if (today <= start) return 0;
  if (today >= end) return 100;

  const total = Math.max(1, differenceInDays(start, end));
  const elapsed = Math.max(0, differenceInDays(start, today));
  return Math.min(100, Math.round((elapsed / total) * 100));
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function createXlsxWorkbook(
  rows: readonly (readonly string[])[],
  sheetName: string,
  styleForCell?: (rowIndex: number, columnIndex: number, value: string) => number,
) {
  const sharedStrings = Array.from(new Set(rows.flat().map((cell) => String(cell ?? ''))));
  const sharedStringIndex = new Map(sharedStrings.map((value, index) => [value, index]));
  const worksheetRows = rows.map((row, rowIndex) => {
    const rowNumber = rowIndex + 1;
    const cells = row.map((cell, columnIndex) => {
      const reference = `${columnName(columnIndex + 1)}${rowNumber}`;
      const value = String(cell ?? '');
      const styleId = styleForCell?.(rowIndex, columnIndex, value) ?? (rowIndex === 0 ? 1 : 0);
      return `<c r="${reference}" t="s" s="${styleId}"><v>${sharedStringIndex.get(value) ?? 0}</v></c>`;
    }).join('');
    return `<row r="${rowNumber}">${cells}</row>`;
  }).join('');
  const dimension = `A1:${columnName(Math.max(1, rows[0]?.length ?? 1))}${Math.max(1, rows.length)}`;

  const files: Record<string, string> = {
    '[Content_Types].xml': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
        <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
        <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
        <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
      </Types>`),
    '_rels/.rels': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
      </Relationships>`),
    'xl/workbook.xml': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
        xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
        <sheets>
          <sheet name="${escapeXml(sheetName)}" sheetId="1" r:id="rId1"/>
        </sheets>
      </workbook>`),
    'xl/_rels/workbook.xml.rels': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
        <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
        <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
      </Relationships>`),
    'xl/worksheets/sheet1.xml': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <dimension ref="${dimension}"/>
        <sheetViews><sheetView workbookViewId="0"/></sheetViews>
        <sheetData>${worksheetRows}</sheetData>
      </worksheet>`),
    'xl/sharedStrings.xml': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${rows.flat().length}" uniqueCount="${sharedStrings.length}">
        ${sharedStrings.map((value) => `<si><t>${escapeXml(value)}</t></si>`).join('')}
      </sst>`),
    'xl/styles.xml': xml(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
      <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <fonts count="2">
          <font><sz val="11"/><name val="Calibri"/></font>
          <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
        </fonts>
        <fills count="11">
          <fill><patternFill patternType="none"/></fill>
          <fill><patternFill patternType="gray125"/></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FF263443"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFD9F99D"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFFD966"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFF8D7DA"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFE2E8F0"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFDDEBFF"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FFFFF0BF"/><bgColor indexed="64"/></patternFill></fill>
          <fill><patternFill patternType="solid"><fgColor rgb="FF6B8FB8"/><bgColor indexed="64"/></patternFill></fill>
        </fills>
        <borders count="1"><border><left style="thin"><color rgb="FFE5EAF2"/></left><right style="thin"><color rgb="FFE5EAF2"/></right><top style="thin"><color rgb="FFE5EAF2"/></top><bottom style="thin"><color rgb="FFE5EAF2"/></bottom><diagonal/></border></borders>
        <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
        <cellXfs count="10">
          <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
          <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="3" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="4" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="5" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="6" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="7" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="8" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="9" borderId="0" xfId="0" applyFill="1"/>
          <xf numFmtId="0" fontId="0" fillId="10" borderId="0" xfId="0" applyFill="1"/>
        </cellXfs>
      </styleSheet>`),
  };

  return new Blob([createZip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function createZip(files: Record<string, string>) {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const centralDirectory: Uint8Array[] = [];
  let offset = 0;

  Object.entries(files).forEach(([path, content]) => {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    const crc = crc32(data);
    const localHeader = zipHeader([
      [0x04034b50, 4], [20, 2], [0, 2], [0, 2], [0, 2], [0, 2],
      [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2],
    ]);
    chunks.push(localHeader, name, data);

    const centralHeader = zipHeader([
      [0x02014b50, 4], [20, 2], [20, 2], [0, 2], [0, 2], [0, 2], [0, 2],
      [crc, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2],
      [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4],
    ]);
    centralDirectory.push(centralHeader, name);
    offset += localHeader.length + name.length + data.length;
  });

  const centralDirectorySize = centralDirectory.reduce((total, part) => total + part.length, 0);
  const fileCount = Object.keys(files).length;
  const endRecord = zipHeader([
    [0x06054b50, 4], [0, 2], [0, 2], [fileCount, 2], [fileCount, 2],
    [centralDirectorySize, 4], [offset, 4], [0, 2],
  ]);

  return concatUint8Arrays([...chunks, ...centralDirectory, endRecord]);
}

function zipHeader(fields: Array<[number, 2 | 4]>) {
  const size = fields.reduce((total, [, bytes]) => total + bytes, 0);
  const view = new DataView(new ArrayBuffer(size));
  let offset = 0;
  fields.forEach(([value, bytes]) => {
    if (bytes === 2) {
      view.setUint16(offset, value, true);
      offset += 2;
    } else {
      view.setUint32(offset, value, true);
      offset += 4;
    }
  });
  return new Uint8Array(view.buffer);
}

function concatUint8Arrays(parts: Uint8Array[]) {
  const output = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let offset = 0;
  parts.forEach((part) => {
    output.set(part, offset);
    offset += part.length;
  });
  return output;
}

function crc32(data: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let index = 0; index < 8; index += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function columnName(index: number) {
  let name = '';
  let value = index;
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function columnIndexFromName(name: string) {
  return name.split('').reduce((total, char) => (total * 26) + char.charCodeAt(0) - 64, 0);
}

function xml(value: string) {
  return value.replace(/>\s+</g, '><').trim();
}

function escapeXml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function decodeXml(value: string) {
  return value
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&');
}

function extractXmlPart(rawZipText: string, partName: string) {
  const partIndex = rawZipText.indexOf(partName);
  if (partIndex < 0) return null;
  const xmlStart = rawZipText.indexOf('<?xml', partIndex + partName.length);
  if (xmlStart < 0) return null;
  const nextPart = rawZipText.indexOf('PK\u0003\u0004', xmlStart);
  return rawZipText.slice(xmlStart, nextPart > xmlStart ? nextPart : undefined);
}

function projectPayloadFromForm(formData: FormData): CreateProjectPayload {
  return {
    code: String(formData.get('code') ?? '').trim(),
    name: String(formData.get('name') ?? '').trim(),
    client_name: optionalString(formData.get('client_name')),
    description: optionalString(formData.get('description')),
    start_date: optionalString(formData.get('start_date')),
    end_date: optionalString(formData.get('end_date')),
    status: 'draft',
    priority: String(formData.get('priority') ?? 'medium'),
    risk_status: 'green',
  };
}

function wbsPayloadFromImportRow(row: WbsImportRow, parentId: number | null, ownerUserId: number | null): CreateWbsPayload {
  return {
    parent_id: parentId,
    item_type: normalizeItemType(row.item_type),
    owner_user_id: ownerUserId,
    wbs_code: optionalText(row.wbs_code),
    title: row.title.trim(),
    description: optionalText(row.description),
    start_date: optionalText(row.start_date),
    end_date: optionalText(row.end_date),
    baseline_start_date: optionalText(row.start_date),
    baseline_end_date: optionalText(row.end_date),
    progress_percent: normalizePercent(row.progress_percent),
    status: normalizeWbsStatus(row.status),
    risk_status: 'green',
    priority: normalizePriority(row.priority),
  };
}

async function parseProjectImportFile(file: File): Promise<ProjectImportDraft> {
  const text = file.name.toLowerCase().endsWith('.xlsx')
    ? await xlsxFileToDelimitedText(file)
    : await file.text();
  const plainText = htmlTableToDelimitedText(text);
  const delimiter = plainText.includes('\t') ? '\t' : ',';
  const rows = parseDelimitedRows(plainText, delimiter).filter((row) => row.some((cell) => cell.trim() !== ''));
  if (rows.length < 2) {
    throw new Error('La plantilla no contiene filas para importar.');
  }

  const headers = rows[0].map(normalizeHeader);
  const requiredHeaders = [...projectImportHeaders, ...wbsImportHeaders];
  if (requiredHeaders.some((header) => !headers.includes(header))) {
    throw new Error('La plantilla no tiene la estructura esperada. Descarga la plantilla base e intenta nuevamente.');
  }

  const valueFor = (row: string[], header: string) => row[headers.indexOf(header)]?.trim() ?? '';
  const firstDataRow = rows.slice(1).find((row) => valueFor(row, 'project_code') && valueFor(row, 'project_name'));
  if (!firstDataRow) {
    throw new Error('La plantilla debe incluir código y nombre del proyecto.');
  }

  const project = Object.fromEntries(projectImportHeaders.map((header) => [
    header,
    valueFor(firstDataRow, header),
  ])) as ProjectImportRow;
  project.project_priority = normalizePriority(project.project_priority);

  const wbsRows = rows.slice(1)
    .map((row) => Object.fromEntries(wbsImportHeaders.map((header) => [header, valueFor(row, header)])) as WbsImportRow)
    .filter((row) => row.wbs_code && row.title && row.start_date && row.end_date)
    .map((row) => ({
      ...row,
      item_type: normalizeItemType(row.item_type),
      status: normalizeWbsStatus(row.status),
      priority: normalizePriority(row.priority),
      progress_percent: String(normalizePercent(row.progress_percent)),
    }));

  return { project, wbsRows };
}

async function xlsxFileToDelimitedText(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const raw = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const sharedStringsXml = extractXmlPart(raw, 'xl/sharedStrings.xml');
  const sheetXml = extractXmlPart(raw, 'xl/worksheets/sheet1.xml');
  if (!sharedStringsXml || !sheetXml) {
    throw new Error('No se pudo leer el XLSX. Usa la plantilla descargada desde la aplicación.');
  }

  const sharedStrings = [...sharedStringsXml.matchAll(/<si><t[^>]*>([\s\S]*?)<\/t><\/si>/g)]
    .map((match) => decodeXml(match[1]));
  const rowTexts = [...sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((rowMatch) => {
    const cells = [...rowMatch[1].matchAll(/<c[^>]*r="([A-Z]+)\d+"[^>]*(?:t="([^"]+)")?[^>]*>(?:<v>([\s\S]*?)<\/v>)?<\/c>/g)];
    const values: string[] = [];
    for (const cell of cells) {
      const columnIndex = columnIndexFromName(cell[1]) - 1;
      const rawValue = cell[3] ?? '';
      values[columnIndex] = cell[2] === 's' ? sharedStrings[Number(rawValue)] ?? '' : decodeXml(rawValue);
    }
    return values.map((value) => value ?? '').join('\t');
  });
  return rowTexts.join('\n');
}

function htmlTableToDelimitedText(text: string) {
  if (!/<table[\s>]/i.test(text)) return text;
  return text
    .replace(/<\/tr>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'");
}

function parseDelimitedRows(text: string, delimiter: ',' | '\t') {
  if (delimiter === '\t') {
    return text.split(/\r?\n/).map((line) => line.split('\t').map((cell) => cell.trim()));
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (char === '"' && next === '"') {
      cell += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') index += 1;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  row.push(cell.trim());
  rows.push(row);
  return rows;
}

function normalizeHeader(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, '_');
}

function normalizePriority(value: string) {
  const priority = value.trim().toLowerCase();
  return ['low', 'medium', 'high', 'critical'].includes(priority) ? priority : 'medium';
}

function normalizeItemType(value: string): WbsItem['item_type'] {
  const itemType = value.trim().toLowerCase();
  if (['phase', 'milestone', 'activity', 'task', 'subtask'].includes(itemType)) {
    return itemType as WbsItem['item_type'];
  }
  return 'task';
}

function normalizeWbsStatus(value: string) {
  const status = value.trim().toLowerCase();
  return statusOptions.includes(status) ? status : 'not_started';
}

function normalizePercent(value: string) {
  const percent = Number(value);
  if (!Number.isFinite(percent)) return 0;
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function optionalText(value: string): string | undefined {
  const text = value.trim();
  return text === '' ? undefined : text;
}

function csvCell(value: unknown) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

function optionalString(value: FormDataEntryValue | null): string | undefined {
  const text = String(value ?? '').trim();
  return text === '' ? undefined : text;
}

function optionalNumber(value: FormDataEntryValue | null): number | null {
  const text = String(value ?? '').trim();
  const parsed = Number(text);
  return text === '' || !Number.isFinite(parsed) ? null : parsed;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes.toFixed(1)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

function validateDocumentUploadFile(file: File) {
  const extension = file.name.split('.').pop()?.toUpperCase() ?? '';
  if (!documentUploadExtensions.includes(extension)) {
    return `Formato no permitido. Usa: ${documentUploadFormatsLabel}.`;
  }

  if (file.size > documentUploadMaxBytes) {
    return `El archivo supera el tamaño máximo permitido de ${documentUploadMaxLabel}.`;
  }

  return null;
}

function formatDateTime(value: string) {
  if (!value) return '-';
  const date = parseDateValue(value);
  if (!date) return '-';
  return date.toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function describeHistoryChange(event: WbsHistoryItem) {
  const labels: Record<string, string> = {
    title: 'nombre',
    description: 'descripción',
    item_type: 'tipo',
    wbs_code: 'código WBS',
    start_date: 'inicio',
    end_date: 'fin',
    baseline_start_date: 'inicio estimado',
    baseline_end_date: 'fin estimado',
    progress_percent: 'avance',
    status: 'estado',
    risk_status: 'riesgo',
    priority: 'prioridad',
    acceptance_criteria: 'criterio de aceptación',
  };

  try {
    const oldValues = JSON.parse(event.old_values ?? '{}') as Record<string, unknown>;
    const newValues = JSON.parse(event.new_values ?? '{}') as Record<string, unknown>;
    const changes = Object.keys(newValues).map((key) => {
      const label = labels[key] ?? key;
      return `${label}: ${oldValues[key] ?? '-'} → ${newValues[key] ?? '-'}`;
    });
    return changes.length ? changes.join('; ') : event.message;
  } catch {
    return event.message;
  }
}

function renderActivityMessage(event: WbsHistoryItem) {
  if (event.event_type === 'comment') {
    return event.message;
  }

  if (event.message === 'Documento cargado') {
    try {
      const values = JSON.parse(event.new_values ?? '{}') as Record<string, unknown>;
      return `Subió el documento ${values.document_code ? `${values.document_code} - ` : ''}${values.title ?? 'sin título'}.`;
    } catch {
      return event.message;
    }
  }

  return describeHistoryChange(event);
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="info">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

type TimeBand = { label: string; left: number; width: number; key: string };

function buildTimeline(items: WbsItem[], project: Project | null, zoom: 'weeks' | 'months' | 'quarters') {
  const dates = [
    ...items.flatMap((item) => [item.start_date, item.end_date, item.baseline_start_date, item.baseline_end_date]),
    project?.start_date,
    project?.end_date,
    project?.baseline_start_date,
    project?.baseline_end_date,
  ]
    .filter(Boolean)
    .map((date) => parseLocalDate(String(date)))
    .filter((date): date is Date => Boolean(date));

  let start = dates.length ? new Date(Math.min(...dates.map(Number))) : new Date();

  if (zoom === 'weeks') {
    const day = start.getDay();
    const diff = start.getDate() - day + (day === 0 ? -6 : 1);
    start.setDate(diff);
  } else if (zoom === 'months') {
    start = new Date(start.getFullYear(), start.getMonth(), 1);
  } else if (zoom === 'quarters') {
    const q = Math.floor(start.getMonth() / 3);
    start = new Date(start.getFullYear(), q * 3, 1);
  }

  const rawEnd = dates.length ? new Date(Math.max(...dates.map(Number))) : new Date();
  const minimumVisibleDays = zoom === 'weeks' ? 42 : zoom === 'months' ? 180 : 365;
  const end = addDays(start, Math.max(differenceInDays(start, rawEnd), minimumVisibleDays - 1));
  const totalDays = Math.max(1, differenceInDays(start, end) + 1);

  const dayWidth = zoom === 'weeks' ? 34 : zoom === 'months' ? 8 : 2;
  const width = totalDays * dayWidth;

  const topBands: TimeBand[] = [];
  const bottomBands: TimeBand[] = [];

  let cursor = 0;
  const monthShort = (m: number) => ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'][m];
  const monthLong = (m: number) => ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][m];

  if (zoom === 'weeks') {
    while (cursor < totalDays) {
      const current = addDays(start, cursor);
      const weekLabel = `Semana del ${current.getDate()} ${monthShort(current.getMonth())}`;
      topBands.push({ label: weekLabel, left: cursor * dayWidth, width: 7 * dayWidth, key: `w-${cursor}` });
      for (let i = 0; i < 7 && cursor + i < totalDays; i++) {
        const d = addDays(start, cursor + i);
        bottomBands.push({ label: String(d.getDate()).padStart(2, '0'), left: (cursor + i) * dayWidth, width: dayWidth, key: `d-${cursor + i}` });
      }
      cursor += 7;
    }
  } else if (zoom === 'months') {
    while (cursor < totalDays) {
      const current = addDays(start, cursor);
      const m = current.getMonth();
      const y = current.getFullYear();
      let daysInMonth = 0;
      while (cursor + daysInMonth < totalDays) {
        const d = addDays(start, cursor + daysInMonth);
        if (d.getMonth() !== m || d.getFullYear() !== y) break;
        daysInMonth++;
      }
      topBands.push({ label: `${monthLong(m)} ${y}`, left: cursor * dayWidth, width: daysInMonth * dayWidth, key: `m-${y}-${m}` });
      cursor += daysInMonth;
    }

    let weekCursor = 0;
    while (weekCursor < totalDays) {
      const currentWeek = addDays(start, weekCursor);
      const daysLeft = Math.min(7, totalDays - weekCursor);
      bottomBands.push({
        label: `${currentWeek.getDate()} ${monthShort(currentWeek.getMonth())}`,
        left: weekCursor * dayWidth,
        width: daysLeft * dayWidth,
        key: `bw-${weekCursor}`
      });
      weekCursor += 7;
    }
  } else if (zoom === 'quarters') {
    while (cursor < totalDays) {
      const current = addDays(start, cursor);
      const q = Math.floor(current.getMonth() / 3);
      const y = current.getFullYear();
      let daysInQuarter = 0;
      while (cursor + daysInQuarter < totalDays) {
        const d = addDays(start, cursor + daysInQuarter);
        if (Math.floor(d.getMonth() / 3) !== q || d.getFullYear() !== y) break;
        daysInQuarter++;
      }
      topBands.push({ label: `Q${q + 1} ${y}`, left: cursor * dayWidth, width: daysInQuarter * dayWidth, key: `q-${y}-${q}` });
      cursor += daysInQuarter;
    }

    let monthCursor = 0;
    while (monthCursor < totalDays) {
      const currentMonth = addDays(start, monthCursor);
      const m = currentMonth.getMonth();
      const y = currentMonth.getFullYear();
      let daysInMonth = 0;
      while (monthCursor + daysInMonth < totalDays) {
        const d = addDays(start, monthCursor + daysInMonth);
        if (d.getMonth() !== m || d.getFullYear() !== y) break;
        daysInMonth++;
      }
      bottomBands.push({ label: monthShort(m), left: monthCursor * dayWidth, width: daysInMonth * dayWidth, key: `bm-${y}-${m}` });
      monthCursor += daysInMonth;
    }
  }

  return { start, totalDays, dayWidth, width, zoom, topBands, bottomBands };
}

function todayLineStyle(timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  return timelineDateMarkerStyle(startOfDay(new Date()), timeline);
}

function projectEndLineStyle(project: Project | null, timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  if (!project?.end_date) {
    return { display: 'none' };
  }

  const end = parseLocalDate(project.end_date);
  if (!end) {
    return { display: 'none' };
  }

  return timelineDateMarkerStyle(end, timeline);
}

function timelineDateMarkerStyle(date: Date, timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  const offset = differenceInDays(timeline.start, startOfDay(date));
  if (offset < 0 || offset > timeline.totalDays) {
    return { display: 'none' };
  }

  return { left: `${offset * timeline.dayWidth}px` };
}

function barStyle(item: WbsItem, timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  if (!item.start_date || !item.end_date) {
    return { left: '0%', width: '0%' };
  }

  const start = parseLocalDate(item.start_date);
  const end = parseLocalDate(item.end_date);
  if (!start || !end) {
    return { left: '0px', width: '0px' };
  }

  const offset = Math.max(0, differenceInDays(timeline.start, start));
  const duration = Math.max(1, differenceInDays(start, end) + 1);
  return {
    left: `${offset * timeline.dayWidth}px`,
    width: `${Math.max(8, duration * timeline.dayWidth)}px`,
  };
}

function rangeBarStyle(start: Date | null, end: Date | null, timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  if (!start || !end) {
    return { left: '0px', width: '0px' };
  }

  const offset = Math.max(0, differenceInDays(timeline.start, start));
  const duration = Math.max(1, differenceInDays(start, end) + 1);
  return {
    left: `${offset * timeline.dayWidth}px`,
    width: `${Math.max(8, duration * timeline.dayWidth)}px`,
  };
}

function actualProgressBarStyle(start: Date | null, end: Date | null, actualProgress: number, timeline: ReturnType<typeof buildTimeline>): React.CSSProperties {
  const actual = Math.max(0, Math.min(100, Math.round(actualProgress)));
  if (!start || !end || actual <= 0) {
    return { left: '0px', width: '0px' };
  }

  const totalDays = Math.max(1, differenceInDays(start, end) + 1);
  const progressDays = actual >= 100 ? totalDays : Math.max(1, Math.round((totalDays * actual) / 100));
  const offset = Math.max(0, differenceInDays(timeline.start, start));
  return {
    left: `${offset * timeline.dayWidth}px`,
    width: `${Math.max(8, progressDays * timeline.dayWidth)}px`,
  };
}

function generateNextWbsCode(items: WbsItem[], itemType: WbsItem['item_type'], parentValue: string) {
  const parent = resolveCreateParent(items, itemType, parentValue);
  if (!parent) {
    return String(nextRootWbsNumber(items));
  }

  return `${parent.wbs_code ?? nextRootWbsNumber(items)}.${nextChildWbsNumber(items, parent.id)}`;
}

function effectiveCreateParentId(items: WbsItem[], itemType: WbsItem['item_type'], parentValue: string) {
  return resolveCreateParent(items, itemType, parentValue)?.id ?? null;
}

function resolveCreateParent(items: WbsItem[], itemType: WbsItem['item_type'], parentValue: string) {
  if (itemType === 'phase' || itemType === 'milestone') {
    return null;
  }

  if (parentValue) {
    return items.find((item) => Number(item.id) === Number(parentValue)) ?? null;
  }

  return lastRootWbsItem(items);
}

function nextRootWbsNumber(items: WbsItem[]) {
  const rootNumbers = items
    .filter((item) => item.parent_id === null)
    .map((item) => firstWbsNumber(item.wbs_code))
    .filter((value): value is number => value !== null);

  return (rootNumbers.length ? Math.max(...rootNumbers) : 0) + 1;
}

function nextChildWbsNumber(items: WbsItem[], parentId: number) {
  const childNumbers = items
    .filter((item) => Number(item.parent_id) === Number(parentId))
    .map((item) => lastWbsNumber(item.wbs_code))
    .filter((value): value is number => value !== null);

  return (childNumbers.length ? Math.max(...childNumbers) : 0) + 1;
}

function lastRootWbsItem(items: WbsItem[]) {
  return [...items]
    .filter((item) => item.parent_id === null)
    .sort((a, b) => {
      const aNumber = firstWbsNumber(a.wbs_code) ?? 0;
      const bNumber = firstWbsNumber(b.wbs_code) ?? 0;
      if (aNumber !== bNumber) return bNumber - aNumber;
      return Number(b.sort_order ?? 0) - Number(a.sort_order ?? 0);
    })[0] ?? null;
}

function firstWbsNumber(code: string | null) {
  const value = Number(String(code ?? '').split('.')[0]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function lastWbsNumber(code: string | null) {
  const parts = String(code ?? '').split('.');
  const value = Number(parts[parts.length - 1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function dependencyDraftsForItem(itemId: number, dependencies: WbsDependency[]): DependencyDraft[] {
  const incoming = dependencies.filter((dependency) => Number(dependency.successor_item_id) === Number(itemId));
  if (!incoming.length) return [emptyDependencyDraft()];

  return incoming.map((dependency) => ({
    predecessor_item_id: String(dependency.predecessor_item_id),
    dependency_type: dependency.dependency_type as DependencyDraft['dependency_type'],
    lag_days: String(dependency.lag_days ?? 0),
  }));
}

function dependencyReferenceText(itemId: number, dependencies: WbsDependency[], items: WbsItem[]) {
  const incoming = dependencies.filter((dependency) => Number(dependency.successor_item_id) === Number(itemId));
  if (!incoming.length) return 'Sin dependencia';

  return incoming.map((dependency) => {
    const predecessor = items.find((item) => Number(item.id) === Number(dependency.predecessor_item_id));
    return predecessor?.wbs_code ?? `#${dependency.predecessor_item_id}`;
  }).join(', ');
}

function differenceInDays(start: Date, end: Date) {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function formatDate(value?: string | null) {
  if (!value) return '-';
  const date = parseDateValue(value);
  if (!date) return '-';
  return date.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatIsoDate(value?: string | null) {
  if (!value) return '-';
  const date = parseDateValue(value);
  if (!date) return '-';
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}

function padCount(value?: number | string | null) {
  const count = Math.max(0, Number(value ?? 0));
  return String(count).padStart(2, '0');
}

function documentDateTime(value?: string | null) {
  if (!value) return 0;
  return parseDateValue(value)?.getTime() ?? 0;
}

function avatarForName(name: string | null | undefined, avatarMap: Map<string, string | null | undefined>) {
  if (!name) return null;
  return avatarMap.get(name.toLowerCase()) ?? null;
}

function hierarchyTypeLabel(level: number) {
  if (level <= 0) return 'Fase';
  if (level === 1) return 'Actividad';
  if (level === 2) return 'Tarea';
  return 'Subtarea';
}

function itemTypeLabel(type: WbsItem['item_type']) {
  return {
    phase: 'Fase',
    milestone: 'Hito',
    activity: 'Actividad',
    task: 'Tarea',
    subtask: 'Subtarea',
  }[type] ?? type;
}

function hierarchyItemType(parentId: number | null, items: WbsItem[]): WbsItem['item_type'] {
  if (!parentId) return 'phase';

  let level = 1;
  let current = items.find((item) => Number(item.id) === Number(parentId));
  while (current?.parent_id) {
    level += 1;
    current = items.find((item) => Number(item.id) === Number(current?.parent_id));
  }

  if (level === 1) return 'activity';
  if (level === 2) return 'task';
  return 'subtask';
}

function parseDateValue(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  const normalized = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parseLocalDate(value: string) {
  const [datePart] = value.split(/[ T]/);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isFinite(part))) {
    return parseDateValue(value);
  }

  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}
