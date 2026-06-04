export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export function documentOpenUrl(documentId: number): string {
  const token = localStorage.getItem('projectdocs_token');
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  return `${API_BASE_URL}/documents/${documentId}/open${query}`;
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('projectdocs_token');
  const headers = new Headers(options?.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (options?.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  } catch {
    throw new Error('No se pudo conectar con el servidor. Verifica que Docker esté activo y vuelve a intentar.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error?.message ?? `Error ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string, recaptchaToken: string) =>
    request<{ data: { token: string; user: User } }>('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, recaptcha_token: recaptchaToken }),
    }),
  getProjects: () => request<{ data: Project[] }>('/projects'),
  getUsers: () => request<{ data: User[] }>('/users'),
  uploadAvatar: (formData: FormData) =>
    request<{ data: { user: User } }>('/auth/avatar', {
      method: 'POST',
      body: formData,
    }),
  updateProfile: (payload: UpdateProfilePayload) =>
    request<{ data: { user: User } }>('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updatePassword: (payload: UpdatePasswordPayload) =>
    request<{ data: { password_changed: boolean } }>('/auth/password', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getAdminOverview: () => request<{ data: AdminOverview }>('/admin/overview'),
  createUser: (payload: CreateUserPayload) =>
    request<{ data: User }>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateUser: (id: number, payload: UpdateUserPayload) =>
    request<{ data: User }>(`/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createOrganization: (payload: CreateOrganizationPayload) =>
    request<{ data: Organization }>('/admin/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateOrganization: (id: number, payload: UpdateOrganizationPayload) =>
    request<{ data: Organization }>(`/admin/organizations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  assignProjectRole: (payload: AssignProjectRolePayload) =>
    request<{ data: ProjectMember }>('/admin/project-members', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProjectMember: (id: number, payload: UpdateProjectMemberPayload) =>
    request<{ data: ProjectMember }>(`/admin/project-members/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  createProject: (payload: CreateProjectPayload) =>
    request<{ data: Project }>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateProject: (id: number, payload: UpdateProjectPayload) =>
    request<{ data: Project }>(`/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: number) =>
    request<{ data: { deleted: boolean } }>(`/projects/${id}`, {
      method: 'DELETE',
    }),
  getDashboard: (projectId: number) => request<{ data: Dashboard }>(`/projects/${projectId}/dashboard`),
  getWbs: (projectId: number) => request<{ data: WbsItem[]; dependencies: WbsDependency[] }>(`/projects/${projectId}/wbs`),
  getWbsDocuments: (wbsId: number) => request<{ data: DocumentItem[] }>(`/wbs/${wbsId}/documents`),
  createWbsItem: (projectId: number, payload: CreateWbsPayload) =>
    request<{ data: WbsItem; meta?: { schedule_changed?: boolean; dependency_created?: boolean } }>(`/projects/${projectId}/wbs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateWbsItem: (id: number, payload: UpdateWbsPayload) =>
    request<{ data: WbsItem; meta?: { schedule_changed?: boolean } }>(`/wbs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  updateWbsStatus: (id: number, status: string) =>
    request<{ data: WbsItem; meta?: { schedule_changed?: boolean } }>(`/wbs/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  getWbsHistory: (id: number) => request<{ data: WbsHistoryItem[] }>(`/wbs/${id}/history`),
  addWbsComment: (id: number, comment: string) =>
    request<{ data: WbsItem }>(`/wbs/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),
  getDocuments: (projectId: number) => request<{ data: DocumentItem[] }>(`/projects/${projectId}/documents`),
  uploadDocument: (formData: FormData) =>
    request<{ data: DocumentItem }>('/documents/upload', {
      method: 'POST',
      body: formData,
    }),
  updateDocument: (id: number, payload: UpdateDocumentPayload) =>
    request<{ data: DocumentItem }>(`/documents/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteDocument: (id: number) =>
    request<{ data: { deleted: boolean } }>(`/documents/${id}`, {
      method: 'DELETE',
    }),
};

export type CreateProjectPayload = {
  code: string;
  name: string;
  client_name?: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  status?: string;
  priority?: string;
  risk_status?: string;
};

export type UpdateProjectPayload = CreateProjectPayload & {
  project_manager_id?: number | null;
  baseline_start_date?: string;
  baseline_end_date?: string;
};

export type CreateWbsPayload = {
  parent_id?: number | null;
  predecessor_item_id?: number | null;
  dependency_type?: 'FS' | 'SS' | 'FF' | 'SF';
  lag_days?: number;
  dependencies?: Array<{
    predecessor_item_id: number;
    dependency_type: 'FS' | 'SS' | 'FF' | 'SF';
    lag_days?: number;
  }>;
  item_type: WbsItem['item_type'];
  owner_user_id?: number | null;
  wbs_code?: string;
  title: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  baseline_start_date?: string;
  baseline_end_date?: string;
  progress_percent?: number;
  status?: string;
  risk_status?: string;
  priority?: string;
};

export type UpdateWbsPayload = CreateWbsPayload & {
  comment?: string;
  risk_status?: string;
  acceptance_criteria?: string;
};

export type UpdateDocumentPayload = {
  title: string;
  document_type?: string | null;
  description?: string | null;
  status: string;
  owner_user_id?: number | null;
  visibility?: string;
};

export type User = {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  organization_name: string | null;
  avatar_url?: string | null;
  is_global_admin?: boolean;
};

export type AdminUser = User & {
  organization_id: number | null;
  phone: string | null;
  status: string;
  created_at: string;
  role_names: string[];
};

export type Organization = {
  id: number;
  name: string;
  tax_id: string | null;
  status: string;
};

export type Role = {
  id: number;
  name: string;
  scope: 'global' | 'project';
  description: string | null;
  permission_codes: string[];
};

export type ProjectMember = {
  id: number;
  project_id: number;
  project_code: string;
  project_name: string;
  user_id: number;
  user_name: string;
  user_email: string;
  role_id: number;
  role_name: string;
  role_description: string | null;
  status: 'active' | 'inactive';
  created_at: string;
  assigned_by_name: string | null;
};

export type AdminOverview = {
  users: AdminUser[];
  roles: Role[];
  organizations: Organization[];
  projects: Project[];
  members: ProjectMember[];
};

export type CreateUserPayload = {
  name: string;
  email: string;
  password: string;
  organization_id?: number | null;
  phone?: string;
  status?: string;
};

export type UpdateUserPayload = {
  status: 'active' | 'inactive' | 'blocked';
};

export type CreateOrganizationPayload = {
  name: string;
  tax_id?: string | null;
  status?: 'active' | 'inactive';
};

export type UpdateOrganizationPayload = CreateOrganizationPayload & {
  status: 'active' | 'inactive';
};

export type UpdateProfilePayload = {
  name: string;
  email: string;
  phone?: string;
};

export type UpdatePasswordPayload = {
  current_password: string;
  password: string;
  password_confirmation: string;
};

export type AssignProjectRolePayload = {
  project_id: number;
  user_id: number;
  role_id: number;
};

export type UpdateProjectMemberPayload = {
  status: 'active' | 'inactive';
  role_id?: number;
};

export type Project = {
  id: number;
  code: string;
  name: string;
  client_name: string | null;
  description?: string | null;
  project_manager_id?: number | null;
  project_manager_name: string | null;
  start_date: string | null;
  end_date: string | null;
  baseline_start_date: string | null;
  baseline_end_date: string | null;
  progress_percent: string;
  status: string;
  priority: string;
  risk_status: string;
  user_roles?: string[];
  permissions?: string[];
};

export type WbsItem = {
  id: number;
  project_id: number;
  parent_id: number | null;
  item_type: 'phase' | 'milestone' | 'activity' | 'task' | 'subtask';
  wbs_code: string | null;
  title: string;
  description: string | null;
  owner_user_id: number | null;
  owner_name: string | null;
  owner_avatar_url?: string | null;
  start_date: string | null;
  end_date: string | null;
  baseline_start_date: string | null;
  baseline_end_date: string | null;
  progress_percent: string;
  status: string;
  risk_status: string;
  priority: string;
  acceptance_criteria: string | null;
  sort_order: number;
};

export type WbsHistoryItem = {
  event_type: 'comment' | 'history';
  message: string;
  old_values: string | null;
  new_values: string | null;
  created_at: string;
  user_name: string | null;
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
  description?: string | null;
  storage_provider: string;
  storage_container: string | null;
  storage_path: string | null;
  web_url: string | null;
  mime_type?: string | null;
  file_size_bytes: number | null;
  due_date: string | null;
  owner_name?: string | null;
  owner_user_id?: number | null;
  created_by_name?: string | null;
  updated_by_name?: string | null;
  created_at?: string;
  updated_at?: string | null;
  wbs_item_id?: number | null;
  link_type?: string | null;
  visibility?: string | null;
  wbs_code?: string | null;
  wbs_title?: string | null;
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
    in_review_documents: number;
    rejected_documents: number;
    pending_documents: number;
  };
  comments: {
    open_comments: number;
  };
  status_breakdown: Array<{ status: string; total: number }>;
  recent_documents: DocumentItem[];
};
