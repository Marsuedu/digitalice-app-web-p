function defaultApiBaseUrl() {
  const host = window.location.hostname || 'localhost';
  return `${window.location.protocol}//${host}:8090/api`;
}

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? defaultApiBaseUrl();

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('projectdocs_token');
  const headers = new Headers(options?.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options?.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error?.message ?? `Error ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ data: { token: string; user: User } }>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  getProjects: () => request<{ data: Project[] }>('/projects'),
  getDashboard: (projectId: number) => request<{ data: Dashboard }>(`/projects/${projectId}/dashboard`),
  getWbs: (projectId: number) => request<{ data: WbsItem[]; dependencies: WbsDependency[] }>(`/projects/${projectId}/wbs`),
  getDocuments: (projectId: number) => request<{ data: DocumentItem[] }>(`/projects/${projectId}/documents`),
  uploadDocument: (formData: FormData) =>
    request<{ data: DocumentItem }>('/documents/upload', {
      method: 'POST',
      body: formData,
    }),
};

export type User = {
  id: number;
  name: string;
  email: string;
  organization_name: string | null;
};

export type Project = {
  id: number;
  code: string;
  name: string;
  client_name: string | null;
  project_manager_name: string | null;
  start_date: string | null;
  end_date: string | null;
  progress_percent: string;
  status: string;
  priority: string;
  risk_status: string;
};

export type WbsItem = {
  id: number;
  project_id: number;
  parent_id: number | null;
  item_type: 'phase' | 'milestone' | 'activity' | 'task' | 'subtask';
  wbs_code: string | null;
  title: string;
  owner_name: string | null;
  start_date: string | null;
  end_date: string | null;
  progress_percent: string;
  status: string;
  risk_status: string;
  priority: string;
  sort_order: number;
};

export type WbsDependency = {
  id: number;
  predecessor_item_id: number;
  successor_item_id: number;
  dependency_type: string;
  lag_days: number;
};

export type DocumentItem = {
  id: number;
  project_id: number;
  title: string;
  document_code: string | null;
  document_type: string | null;
  status: string;
  storage_provider: string;
  storage_container: string | null;
  storage_path: string | null;
  web_url: string | null;
  file_size_bytes: number | null;
  due_date: string | null;
  owner_name?: string | null;
};

export type Dashboard = {
  wbs: {
    total_items: number;
    completed_items: number;
    delayed_items: number;
    average_progress: string;
  };
  documents: {
    total_documents: number;
    approved_documents: number;
    observed_documents: number;
    pending_documents: number;
  };
  comments: {
    open_comments: number;
  };
  status_breakdown: Array<{ status: string; total: number }>;
  recent_documents: DocumentItem[];
};
