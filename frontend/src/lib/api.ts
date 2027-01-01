import type {
  Announcement,
  Attendance,
  Exam,
  FeeStructure,
  Invoice,
  Mark,
  Payment,
  Profile,
  EmailProvider,
  PlatformAdmin,
  PlatformAdminAccount,
  PlatformAuditEvent,
  PlatformOverview,
  PlatformEmailSettings,
  PlatformUploadScanningSettings,
  PlatformSystemHealth,
  SchoolEvent,
  TimetableEntry,
  StudentLifecycleSummary,
  SupportRequest,
  SupportRequestStatus,
  PlatformSchool,
  School,
  DashboardSummary,
  SchoolClass,
  StudentPortalSummary,
  Staff,
  StaffAccessRequest,
  StaffAccessStatus,
  Student,
  LibraryBook,
  LibraryLoan,
  AdmissionApplication,
  MessageRecipient,
  MessageStudent,
  StudentMessage,
  UserNotification,
  Subject,
  TaxRate,
  Term,
} from './models';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface AuthContext {
  profile: Profile;
  school: School;
}

export interface ResourcePage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PushSubscriptionInput {
  endpoint: string;
  expirationTime?: number | null;
  keys: { p256dh: string; auth: string };
}

function mutationSuccessMessage(method: string, path: string, payload: unknown): string | null {
  const route = path.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
  if (method === 'GET' || method === 'HEAD') return null;

  const silentPrefixes = [
    '/notifications/inbox',
    '/notifications/push/subscription',
    '/notifications/visitor-push/subscription',
    '/newsletter/',
  ];
  if (
    silentPrefixes.some((prefix) => route.startsWith(prefix)) ||
    route === '/auth/forgot-password' ||
    route === '/auth/reset-password' ||
    route === '/platform/push/send' ||
    route === '/platform/newsletter/send'
  ) return null;

  const fixedMessages: Record<string, string> = {
    'POST /auth/login': 'Signed in to your school account.',
    'POST /auth/register': 'Your school account has been created.',
    'POST /auth/logout': 'You have signed out.',
    'PATCH /auth/preferences': 'Language preference saved.',
    'PATCH /auth/profile': 'Profile photo updated.',
    'POST /auth/accept-invitation': 'Staff account activated.',
    'POST /portal/accept-invitation': 'Portal account activated.',
    'POST /auth/change-password': 'Password updated.',
    'POST /platform-auth/login': 'Signed in to the platform console.',
    'POST /platform-auth/logout': 'You have signed out of the platform console.',
    'POST /platform-auth/change-password': 'Platform password updated.',
    'PATCH /platform/upload-scanning': 'Upload scanning settings saved.',
    'PATCH /platform/email-settings': 'Email delivery settings saved.',
    'POST /platform/admins': 'Platform administrator created.',
    'POST /platform/backups/restore': 'Full-system restore queued.',
    'PATCH /schools/me': 'School settings saved.',
    'DELETE /schools/audit': 'School activity history cleared.',
    'POST /staff-access': 'Staff access invitation sent.',
    'POST /support/requests': 'Support request sent.',
    'POST /messages': 'Message sent.',
    'POST /attendance/batch': 'Attendance records saved.',
    'POST /marks/batch': 'Exam results saved.',
    'POST /admissions/promote': 'Student progression updated.',
    'POST /library/loans': 'Book checked out.',
    'POST /library/reservations': 'Book reservation placed.',
    'PATCH /library/settings': 'Library settings saved.',
    'POST /payments': 'Payment recorded.',
    'POST /invoices': 'Invoice created.',
  };
  const fixedMessage = fixedMessages[`${method} ${route}`];
  if (fixedMessage) return fixedMessage;

  if (method === 'POST' && route === '/portal/access') {
    if (typeof payload === 'object' && payload !== null && 'linked_existing' in payload && payload.linked_existing === true) {
      return 'Portal access linked to the existing account.';
    }
    if (typeof payload === 'object' && payload !== null && 'invitation_sent' in payload && payload.invitation_sent === true) {
      return 'Portal invitation sent.';
    }
    return 'Portal access updated.';
  }
  if (method === 'POST' && /^\/staff-access\/[^/]+$/.test(route)) return 'Staff access invitation sent.';
  if (method === 'PATCH' && /^\/platform\/support-requests\/[^/]+\/status$/.test(route)) return 'Support request status updated.';
  if (method === 'POST' && /^\/platform\/support-requests\/[^/]+\/replies$/.test(route)) return 'Reply sent to the school.';
  if (method === 'PATCH' && /^\/platform\/schools\/[^/]+\/status$/.test(route)) return 'School account status updated.';
  if (method === 'PATCH' && /^\/platform\/admins\/[^/]+\/status$/.test(route)) return 'Platform administrator access updated.';
  if (method === 'PATCH' && /^\/platform\/admins\/[^/]+\/password$/.test(route)) return 'Platform administrator password reset.';
  if (method === 'POST' && /^\/support\/requests\/[^/]+\/replies$/.test(route)) return 'Reply sent.';
  if (method === 'POST' && /^\/admissions\/applications\/[^/]+\/enroll$/.test(route)) return 'Student enrolled.';
  if (method === 'POST' && /^\/admissions\/applications\/[^/]+\/documents$/.test(route)) return 'Application document attached.';
  if (method === 'PATCH' && /^\/admissions\/applications\/[^/]+$/.test(route)) return 'Admission application updated.';
  if (method === 'POST' && route === '/admissions/applications') return 'Admission application received.';
  if (method === 'PATCH' && /^\/library\/loans\/[^/]+\/return$/.test(route)) return 'Book return recorded.';
  if (method === 'PATCH' && /^\/library\/loans\/[^/]+\/renew$/.test(route)) return 'Book loan renewed.';
  if (method === 'PATCH' && /^\/library\/loans\/[^/]+\/fine-payment$/.test(route)) return 'Fine payment recorded.';
  if (method === 'PATCH' && /^\/library\/reservations\/[^/]+\/cancel$/.test(route)) return 'Reservation canceled.';

  const resources: Record<string, string> = {
    '/students': 'Student record',
    '/staff': 'Staff account',
    '/classes': 'Class',
    '/subjects': 'Subject',
    '/academic-terms': 'Academic term',
    '/school-events': 'School event',
    '/class-timetable': 'Timetable entry',
    '/exams': 'Exam',
    '/fee-structures': 'Fee structure',
    '/tax-rates': 'Tax rate',
    '/announcements': 'Announcement',
    '/files': 'File',
    '/library/books': 'Book record',
  };
  const resourcePath = Object.keys(resources).find((prefix) => route === prefix || route.startsWith(`${prefix}/`));
  const resource = resourcePath ? resources[resourcePath] : null;
  if (!resource) return null;
  if (method === 'POST') return `${resource} created.`;
  if (method === 'PATCH' || method === 'PUT') return `${resource} updated.`;
  if (method === 'DELETE') return `${resource} removed.`;
  return null;
}

function responseErrorMessage(status: number, payload: unknown): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof payload.error === 'string' &&
    payload.error.trim()
  ) return payload.error;
  return status >= 500
    ? 'The service is temporarily unavailable. Please try again shortly.'
    : 'We could not process this request. Please check the details and try again.';
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const method = (init.method ?? 'GET').toUpperCase();
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch {
    const message = 'Connection problem. Check your internet connection and try again.';
    window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'error', message } }));
    throw new ApiError(message, 0);
  }
  let payload: unknown;
  if (response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      if (response.ok) throw new ApiError('The server returned an invalid response. Please try again.', response.status);
    }
  }
  if (!response.ok) {
    const message = responseErrorMessage(response.status, payload);
    if (response.status !== 401) {
      window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'error', message } }));
    }
    throw new ApiError(message, response.status);
  }
  const message = mutationSuccessMessage(method, path, payload);
  if (message) {
    window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'success', message } }));
  }
  return payload as T;
}

async function download(path: string) {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api${path}`, {
      credentials: 'include',
    });
  } catch {
    const message = 'Connection problem. Check your internet connection and try again.';
    window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'error', message } }));
    throw new ApiError(message, 0);
  }
  if (!response.ok) {
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }
    const message = responseErrorMessage(response.status, payload);
    if (response.status !== 401) {
      window.dispatchEvent(new CustomEvent('sap:toast', { detail: { kind: 'error', message } }));
    }
    throw new ApiError(message, response.status);
  }
  const filename = response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/i)?.[1]
    ?? 'sapsms-full-backup.tar.gz';
  return { blob: await response.blob(), filename };
}

export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  return error instanceof Error ? error.message : fallback;
}

function queryString(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  const value = query.toString();
  return value ? `?${value}` : '';
}

async function listAllPages<T>(path: string, filters: Record<string, string | number | undefined>) {
  const items: T[] = [];
  let page = 1;
  let total = 0;
  do {
    const result = await request<ResourcePage<T>>(
      `${path}${queryString({ ...filters, page, limit: 1000 })}`
    );
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
    page += 1;
  } while (items.length < total);
  return items;
}

export const api = {
  auth: {
    me: () => request<AuthContext>('/auth/me'),
    login: (school_code: string, email: string, password: string) =>
      request<AuthContext>('/auth/login', { method: 'POST', body: JSON.stringify({ school_code, email, password }) }),
    requestPasswordReset: (school_code: string, email: string) =>
      request<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ school_code, email }),
      }),
    resetPassword: (school_code: string, token: string, password: string) =>
      request<void>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ school_code, token, password }),
      }),
    register: (input: {
      email: string;
      password: string;
      full_name: string;
      school_name: string;
      country: string;
      currency: string;
      timezone: string;
      preferred_language: string;
    }) => request<AuthContext>('/auth/register', { method: 'POST', body: JSON.stringify(input) }),
    updateLanguage: (preferred_language: Profile['preferred_language']) =>
      request<AuthContext>('/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferred_language }),
      }),
    updateProfilePhoto: (photo_url: string | null) => request<AuthContext>('/auth/profile', { method: 'PATCH', body: JSON.stringify({ photo_url }) }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    acceptInvitation: (school_code: string, token: string, password: string) =>
      request<AuthContext>('/auth/accept-invitation', {
        method: 'POST',
        body: JSON.stringify({ school_code, token, password }),
      }),
    acceptPortalInvitation: (school_code: string, token: string, password: string) =>
      request<AuthContext>('/portal/accept-invitation', {
        method: 'POST',
        body: JSON.stringify({ school_code, token, password }),
      }),
    changePassword: (current_password: string, new_password: string) =>
      request<AuthContext>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password }),
      }),
  },
  platformAuth: {
    me: () => request<PlatformAdmin>('/platform-auth/me'),
    login: (email: string, password: string) =>
      request<PlatformAdmin>('/platform-auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      }),
    logout: () => request<void>('/platform-auth/logout', { method: 'POST' }),
    changePassword: (current_password: string, new_password: string) =>
      request<void>('/platform-auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password }),
      }),
  },
  platform: {
    overview: () => request<PlatformOverview>('/platform/overview'),
    systemHealth: () => request<PlatformSystemHealth>('/platform/system-health'),
    backupInfo: () => request<{
      restore_enabled: boolean;
      latest_backup_at: string | null;
      latest_backup_available: boolean;
    }>('/platform/backups'),
    downloadLatestBackup: () => download('/platform/backups/latest'),
    startBackupRestore: (file: File, mode: 'replace' | 'merge') => {
      const body = new FormData();
      body.append('file', file);
      body.append('mode', mode);
      return request<{ job_id: string; status_token: string; state: 'queued' }>('/platform/backups/restore', {
        method: 'POST',
        body,
      });
    },
    backupRestoreStatus: (jobId: string, statusToken: string) =>
      request<{
        id: string;
        mode: 'replace' | 'merge';
        state: 'queued' | 'processing' | 'completed' | 'failed';
        submitted_at: string;
        started_at?: string;
        completed_at?: string;
        message?: string;
      }>(`/platform/backups/jobs/${encodeURIComponent(jobId)}`, {
        headers: { 'X-Backup-Status-Token': statusToken },
      }),
    uploadScanningSettings: () => request<PlatformUploadScanningSettings>('/platform/upload-scanning'),
    updateUploadScanningSettings: (enabled: boolean) =>
      request<PlatformUploadScanningSettings>('/platform/upload-scanning', {
        method: 'PATCH',
        body: JSON.stringify({ enabled }),
      }),
    supportRequests: (filters: Record<string, string | number | undefined> = {}) => request<ResourcePage<SupportRequest>>(`/platform/support-requests${queryString(filters)}`),
    updateSupportRequestStatus: (id: string, status: SupportRequestStatus) => request<{ id: string; status: SupportRequestStatus }>(`/platform/support-requests/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
    replySupportRequest: (id: string, message: string) => request<{ id: string; status: SupportRequestStatus }>(`/platform/support-requests/${id}/replies`, { method: 'POST', body: JSON.stringify({ message }) }),
    schools: (filters: Record<string, string | number | undefined> = {}) =>
      request<ResourcePage<PlatformSchool>>(`/platform/schools${queryString(filters)}`),
    school: (id: string) => request<PlatformSchool>(`/platform/schools/${id}`),
    setSchoolStatus: (id: string, status: 'active' | 'suspended') =>
      request<{ changed: boolean; school_name: string | null; status: string }>(`/platform/schools/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
    admins: () => request<PlatformAdminAccount[]>('/platform/admins'),
    createAdmin: (input: {
      email: string;
      full_name: string;
      password: string;
      role: PlatformAdmin['role'];
    }) => request<PlatformAdmin>('/platform/admins', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
    setAdminActive: (id: string, active: boolean) =>
      request<{ changed: boolean; email: string; active: boolean }>(`/platform/admins/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      }),
    resetAdminPassword: (id: string, password: string) =>
      request<{ email: string; active: boolean }>(`/platform/admins/${id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password }),
      }),
    emailSettings: () => request<PlatformEmailSettings>('/platform/email-settings'),
    emailTemplates: () => request<Array<{ id: string; name: string }>>('/platform/email-templates'),
    updateEmailSettings: (primary_provider: EmailProvider, fallback_provider: Exclude<EmailProvider, 'disabled'> | null) =>
      request<PlatformEmailSettings>('/platform/email-settings', {
        method: 'PATCH',
        body: JSON.stringify({ primary_provider, fallback_provider }),
      }),
    emailDeliveries: (page = 1) => request<ResourcePage<{
      provider: string; status: string; created_at: string; updated_at: string;
    }>>(`/platform/email-deliveries${queryString({ page, limit: 50 })}`),
    pushCampaigns: () => request<Array<{
      id: string; title: string; body: string; target_audience: string; school_code: string | null;
      sent_count: number; failed_count: number; expired_count: number; created_at: string;
    }>>('/platform/push/campaigns'),
    saveAdminPushSubscription: (input: PushSubscriptionInput) => request<void>('/platform/push/subscription', { method: 'POST', body: JSON.stringify(input) }),
    removeAdminPushSubscription: (endpoint: string) => request<void>('/platform/push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
    sendPush: (input: { title: string; body: string; url: string; target_audience: string; school_code?: string }) =>
      request<{ id: string; attempted: number; sent: number; failed: number; expired: number; target_audience: string; school_code: string | null; created_at: string }>('/platform/push/send', {
        method: 'POST', body: JSON.stringify(input),
      }),
    newsletter: () => request<{ active_subscribers: number; campaigns: Array<{ id: string; subject: string; attempted_count: number; sent_count: number; failed_count: number; created_at: string }> }>('/platform/newsletter'),
    sendNewsletter: (input: { subject: string; body: string }) => request<{ id: string; attempted: number; sent: number; failed: number }>('/platform/newsletter/send', { method: 'POST', body: JSON.stringify(input) }),
    audit: (filters: Record<string, string | number | undefined> = {}) =>
      request<ResourcePage<PlatformAuditEvent>>(`/platform/audit${queryString(filters)}`),
  },
  list: {
    students: (filters: Record<string, string | number | undefined> = {}) =>
      listAllPages<Student>('/students', filters),
    studentsPage: (filters: Record<string, string | number | undefined>) =>
      request<ResourcePage<Student>>(`/students${queryString(filters)}`),
    staff: (filters: Record<string, string | undefined> = {}) => request<Staff[]>(`/staff${queryString(filters)}`),
    classes: () => request<SchoolClass[]>('/classes'),
    subjects: () => request<Subject[]>('/subjects'),
    terms: () => request<Term[]>('/academic-terms'),
    schoolEvents: () => request<SchoolEvent[]>('/school-events'),
    timetable: () => request<TimetableEntry[]>('/class-timetable'),
    studentLifecycle: (id: string) => request<StudentLifecycleSummary>(`/students/${id}/lifecycle`),
    attendance: (filters: Record<string, string | undefined>) =>
      request<Attendance[]>(`/attendance${queryString(filters)}`),
    attendancePage: (filters: Record<string, string | number | undefined>) =>
      request<ResourcePage<Attendance>>(`/attendance${queryString(filters)}`),
    attendanceAll: () => listAllPages<Attendance>('/attendance', {}),
    exams: () => request<Exam[]>('/exams'),
    marks: (filters: Record<string, string | undefined>) => request<Mark[]>(`/marks${queryString(filters)}`),
    marksAll: () => listAllPages<Mark>('/marks', {}),
    feeStructures: () => request<FeeStructure[]>('/fee-structures'),
    taxRates: () => request<TaxRate[]>('/tax-rates'),
    invoices: () => request<Invoice[]>('/invoices'),
    invoicesAll: () => listAllPages<Invoice>('/invoices', {}),
    payments: () => request<Payment[]>('/payments'),
    paymentsAll: () => listAllPages<Payment>('/payments', {}),
    announcements: () => request<Announcement[]>('/announcements'),
    users: () => request<Pick<Profile, 'id' | 'full_name'>[]>('/users'),
    staffAccess: () => request<StaffAccessStatus[]>('/staff-access'),
  },
  create: {
    student: (body: Partial<Student>) => request<Student>('/students', { method: 'POST', body: JSON.stringify(body) }),
    staff: (body: Partial<Staff>) => request<Staff>('/staff', { method: 'POST', body: JSON.stringify(body) }),
    class: (body: Partial<SchoolClass>) => request<SchoolClass>('/classes', { method: 'POST', body: JSON.stringify(body) }),
    subject: (body: Partial<Subject>) => request<Subject>('/subjects', { method: 'POST', body: JSON.stringify(body) }),
    term: (body: Partial<Term>) => request<Term>('/academic-terms', { method: 'POST', body: JSON.stringify(body) }),
    schoolEvent: (body: Partial<SchoolEvent>) => request<SchoolEvent>('/school-events', { method: 'POST', body: JSON.stringify(body) }),
    timetableEntry: (body: Partial<TimetableEntry>) => request<TimetableEntry>('/class-timetable', { method: 'POST', body: JSON.stringify(body) }),
    exam: (body: Partial<Exam>) => request<Exam>('/exams', { method: 'POST', body: JSON.stringify(body) }),
    feeStructure: (body: Partial<FeeStructure>) =>
      request<FeeStructure>('/fee-structures', { method: 'POST', body: JSON.stringify(body) }),
    invoice: (body: {
      student_id: string;
      term_id: string | null;
      total_amount: number;
      category: string;
      tax_rate_id: string | null;
    }) =>
      request<Invoice>('/invoices', { method: 'POST', body: JSON.stringify(body) }),
    payment: (body: {
      invoice_id: string;
      amount: number;
      transaction_currency: string;
      exchange_rate: number;
      method: string;
      reference: string | null;
    }) =>
      request<Payment>('/payments', { method: 'POST', body: JSON.stringify(body) }),
    taxRate: (body: { name: string; rate: number; is_inclusive: boolean }) =>
      request<TaxRate>('/tax-rates', { method: 'POST', body: JSON.stringify(body) }),
    announcement: (body: { title: string; body: string; pinned: boolean; class_id: string | null }) =>
      request<Announcement>('/announcements', { method: 'POST', body: JSON.stringify(body) }),
  },
  update: {
    student: (id: string, body: Partial<Student>) =>
      request<Student>(`/students/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    staff: (id: string, body: Partial<Staff>) =>
      request<Staff>(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    term: (id: string, body: Partial<Term>) =>
      request<Term>(`/academic-terms/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    schoolEvent: (id: string, body: Partial<SchoolEvent>) =>
      request<SchoolEvent>(`/school-events/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    timetableEntry: (id: string, body: Partial<TimetableEntry>) =>
      request<TimetableEntry>(`/class-timetable/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    announcement: (id: string, body: Partial<Announcement>) =>
      request<Announcement>(`/announcements/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    school: (body: Partial<School>) => request<School>('/schools/me', { method: 'PATCH', body: JSON.stringify(body) }),
    taxRate: (id: string, body: Partial<TaxRate>) =>
      request<TaxRate>(`/tax-rates/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  },
  schoolData: {
    audit: (page = 1) => request<ResourcePage<{
      id: string; action: string; entity: string; entity_id: string | null;
      created_at: string; actor_name: string | null; actor_email: string | null;
    }>>(`/schools/audit${queryString({ page, limit: 50 })}`),
    clearAudit: () => request<{ deleted: number }>('/schools/audit', { method: 'DELETE' }),
    exportData: async (format: 'json' | 'zip' = 'json') => {
      let response: Response;
      try {
        const path = format === 'zip' ? '/api/schools/export.zip' : '/api/schools/export';
        response = await fetch(`${import.meta.env.VITE_API_URL ?? ''}${path}`, { credentials: 'include' });
      } catch {
        throw new ApiError('Connection problem. Check your internet connection and try again.', 0);
      }
      if (!response.ok) {
        let payload: unknown;
        try {
          payload = await response.json();
        } catch {
          payload = undefined;
        }
        throw new ApiError(responseErrorMessage(response.status, payload), response.status);
      }
      return response.blob();
    },
  },
  remove: (resource: string, id: string) =>
    request<void>(`/${resource}/${id}`, { method: 'DELETE' }),
  files: {
    upload: (file: File) => {
      const body = new FormData();
      body.append('file', file);
      return request<{ id: string; url: string; original_name: string; mime_type: string; size_bytes: number }>('/files', {
        method: 'POST',
        body,
      });
    },
  },
  provisionStaffAccess: (staffId: string, input: StaffAccessRequest) =>
    request<{ method: StaffAccessRequest['method']; role: StaffAccessRequest['role'] }>(
      `/staff-access/${staffId}`,
      { method: 'POST', body: JSON.stringify(input) }
    ),
  inviteStudentPortalAccess: (input: { student_id: string; email: string; full_name: string; role: 'parent' | 'student'; relationship: string | null; guardian_authorized: boolean }) =>
    request<{ linked_existing: boolean; invitation_sent: boolean; student_name: string }>('/portal/access', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  studentPortal: () => request<StudentPortalSummary>('/portal/me'),
  supportRequests: {
    list: () => request<SupportRequest[]>('/support/requests'),
    create: (input: { subject: string; category: SupportRequest['category']; message: string }) => request<SupportRequest>('/support/requests', { method: 'POST', body: JSON.stringify(input) }),
    reply: (id: string, message: string) => request<SupportRequest>(`/support/requests/${id}/replies`, { method: 'POST', body: JSON.stringify({ message }) }),
  },
  library: {
    books: (filters: Record<string, string | undefined> = {}) => request<LibraryBook[]>(`/library/books${queryString(filters)}`),
    loans: (filters: Record<string, string | undefined> = {}) => request<LibraryLoan[]>(`/library/loans${queryString(filters)}`),
    createBook: (input: Partial<LibraryBook>) => request<LibraryBook>('/library/books', { method: 'POST', body: JSON.stringify(input) }),
    updateBook: (id: string, input: Partial<LibraryBook>) => request<LibraryBook>(`/library/books/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
    checkout: (input: { book_id: string; student_id: string; due_date: string; notes?: string }) => request<{ id: string }>('/library/loans', { method: 'POST', body: JSON.stringify(input) }),
    returnBook: (id: string) => request<{ id: string }>(`/library/loans/${id}/return`, { method: 'PATCH', body: JSON.stringify({}) }),
    settings: () => request<{ loan_period_days: number; max_renewals: number; daily_fine: number | string; max_books_per_student: number }>('/library/settings'),
    updateSettings: (input: { loan_period_days: number; max_renewals: number; daily_fine: number; max_books_per_student: number }) => request<{ loan_period_days: number; max_renewals: number; daily_fine: number | string; max_books_per_student: number }>('/library/settings', { method: 'PATCH', body: JSON.stringify(input) }),
    renew: (id: string) => request<{ id: string; due_date: string; renewal_count: number }>(`/library/loans/${id}/renew`, { method: 'PATCH', body: JSON.stringify({}) }),
    reservations: () => request<Array<{ id: string; book_id: string; student_id: string; status: string; book_title: string; student_name: string; created_at: string }>>('/library/reservations'),
    reserve: (input: { book_id: string; student_id: string }) => request('/library/reservations', { method: 'POST', body: JSON.stringify(input) }),
    cancelReservation: (id: string) => request(`/library/reservations/${id}/cancel`, { method: 'PATCH', body: JSON.stringify({}) }),
    payFine: (id: string, amount: number) => request(`/library/loans/${id}/fine-payment`, { method: 'PATCH', body: JSON.stringify({ amount }) }),
  },
  admissions: {
    list: (filters: Record<string, string | undefined> = {}) => request<AdmissionApplication[]>(`/admissions/applications${queryString(filters)}`),
    create: (input: {
      first_name: string;
      last_name: string;
      date_of_birth?: string | null;
      gender?: Student['gender'] | null;
      guardian_name?: string | null;
      guardian_phone?: string | null;
      guardian_email?: string | null;
      desired_class_id?: string | null;
    }) => request<AdmissionApplication>('/admissions/applications', { method: 'POST', body: JSON.stringify(input) }),
    review: (id: string, input: { status: AdmissionApplication['status']; review_notes: string | null }) => request<AdmissionApplication>(`/admissions/applications/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
    enroll: (id: string) => request<Student>(`/admissions/applications/${id}/enroll`, { method: 'POST', body: JSON.stringify({}) }),
    attachDocument: (id: string, input: { file_id: string; document_type: string }) => request(`/admissions/applications/${id}/documents`, { method: 'POST', body: JSON.stringify(input) }),
    promote: (input: { student_ids: string[]; target_class_id: string | null; graduate: boolean }) => request<{ updated: number; graduated: boolean }>('/admissions/promote', { method: 'POST', body: JSON.stringify(input) }),
  },
  messages: {
    students: () => request<MessageStudent[]>('/messages/students'),
    recipients: (studentId: string) => request<MessageRecipient[]>(`/messages/students/${studentId}/recipients`),
    thread: (studentId: string) => request<StudentMessage[]>(`/messages/students/${studentId}`),
    send: (input: { student_id: string; recipient_id: string; body: string }) => request<StudentMessage>('/messages', { method: 'POST', body: JSON.stringify(input) }),
  },
  notifications: {
    inbox: () => request<UserNotification[]>('/notifications/inbox'),
    markRead: (id: string) => request<{ id: string; read_at: string }>('/notifications/inbox/' + encodeURIComponent(id) + '/read', { method: 'PATCH' }),
    markAllRead: () => request<{ updated: number }>('/notifications/inbox/read-all', { method: 'PATCH' }),
    pushKey: () => request<{ configured: boolean; public_key: string | null }>('/notifications/push/key'),
    subscribe: (input: PushSubscriptionInput) => request<void>('/notifications/push/subscription', { method: 'POST', body: JSON.stringify(input) }),
    unsubscribe: (endpoint: string) => request<void>('/notifications/push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
    subscribeVisitor: (input: PushSubscriptionInput) => request<{ welcomed: boolean }>('/notifications/visitor-push/subscription', { method: 'POST', body: JSON.stringify(input) }),
    unsubscribeVisitor: (endpoint: string) => request<void>('/notifications/visitor-push/subscription', { method: 'DELETE', body: JSON.stringify({ endpoint }) }),
  },
  newsletter: {
    subscribe: (email: string) => request<{ message: string }>('/newsletter/subscribe', { method: 'POST', body: JSON.stringify({ email, consent: true }) }),
    confirm: (token: string) => request<void>('/newsletter/confirm', { method: 'POST', body: JSON.stringify({ token }) }),
    unsubscribe: (token: string) => request<void>('/newsletter/unsubscribe', { method: 'POST', body: JSON.stringify({ token }) }),
  },
  saveAttendance: (class_id: string, date: string, rows: { student_id: string; status: Attendance['status'] }[]) =>
    request<void>('/attendance/batch', { method: 'POST', body: JSON.stringify({ class_id, date, rows }) }),
  saveMarks: (exam_id: string, rows: { student_id: string; score: number }[]) =>
    request<void>('/marks/batch', { method: 'POST', body: JSON.stringify({ exam_id, rows }) }),
  dashboard: (date: string) => request<DashboardSummary>(`/dashboard${queryString({ date })}`),
};
