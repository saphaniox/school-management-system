import type { LanguageCode } from './regional-data';

export type Role =
  | 'school_owner'
  | 'school_admin'
  | 'headteacher'
  | 'bursar'
  | 'teacher'
  | 'parent'
  | 'student';

export interface Profile {
  id: string;
  school_id: string;
  email: string;
  full_name: string;
  phone: string | null;
  role: Role;
  must_change_password: boolean;
  preferred_language: LanguageCode;
  created_at: string;
}

export type StaffAccountRole = Extract<Role, 'school_admin' | 'headteacher' | 'bursar' | 'teacher'>;

export interface StaffAccessStatus {
  staff_id: string;
  role: StaffAccountRole | null;
  must_change_password: boolean | null;
  invitation_pending: boolean;
  invitation_expires_at: string | null;
}

export type StaffAccessRequest =
  | { method: 'temporary_password'; role: StaffAccountRole; password: string }
  | { method: 'email_invitation'; role: StaffAccountRole };

export interface School {
  id: string;
  school_code: string;
  name: string;
  short_name: string | null;
  country: string;
  currency: string;
  grading_scale: string;
  grading_bands: GradeBand[];
  timezone: string;
  locale: string;
  week_start_day: number;
  motto: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  logo_url: string | null;
  plan: string;
  status: string;
  created_at: string;
}

export interface DashboardSummary {
  date: string;
  students: { active: number; enrolled_30_days: number; without_class: number };
  classes: { total: number; without_teacher: number };
  staff: { total: number; teachers: number } | null;
  current_term: { name: string; start_date: string | null; end_date: string | null } | null;
  attendance: { date: string; total: number; present: number; rate: number | null; classes_unmarked: number }[];
  academics: {
    marked: number;
    average_percent: number | null;
    top_classes: { name: string; average_percent: number; marks_count: number }[];
  } | null;
  finance: {
    billed: number;
    collected: number;
    outstanding: number;
    open_invoices: number;
    billed_30_days: number;
    collected_30_days: number;
  } | null;
  activity: { entity: string; action: string; actor: string | null; created_at: string }[] | null;
}

export type PlatformAdminRole = 'super_admin' | 'support_admin';

export interface PlatformAdmin {
  id: string;
  email: string;
  full_name: string;
  role: PlatformAdminRole;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export type EmailProvider = 'disabled' | 'smtp' | 'resend' | 'brevo';
export interface PlatformEmailSettings {
  primary_provider: EmailProvider;
  fallback_provider: Exclude<EmailProvider, 'disabled'> | null;
  sender_configured: boolean;
  providers: { id: Exclude<EmailProvider, 'disabled'>; configured: boolean }[];
}

export interface StudentPortalSummary {
  students: {
    id: string;
    first_name: string;
    last_name: string;
    admission_no: string | null;
    photo_url: string | null;
    class_name: string | null;
    relationship: string | null;
  }[];
  attendance: { student_id: string; date: string; status: 'present' | 'absent' | 'late' | 'excused' }[];
  marks: { student_id: string; exam_name: string; subject_name: string | null; score: number | string | null; max_marks: number | string; exam_date: string | null }[];
  invoices: { id: string; student_id: string; total_amount: number | string; paid_amount: number | string; status: 'unpaid' | 'partial' | 'paid'; category: string; created_at: string; term_name: string | null }[];
  announcements: Announcement[];
}

export interface PlatformSchool {
  id: string;
  school_code: string;
  school_name: string | null;
  country: string | null;
  contact_email: string | null;
  owner_email: string | null;
  plan: string | null;
  status: 'provisioning' | 'active' | 'suspended';
  created_at: string;
  database: {
    available: boolean | null;
    size_bytes: number | null;
  };
}

export interface PlatformOverview {
  total: number;
  active: number;
  suspended: number;
  provisioning: number;
  created_last_30_days: number;
  trial: number;
  basic: number;
  pro: number;
  total_storage_bytes: number;
  missing_databases: number;
}

export interface PlatformAdminAccount extends Omit<PlatformAdmin, 'must_change_password'> {
  active: boolean;
}

export interface PlatformAuditEvent {
  id: string;
  admin_id: string | null;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface GradeBand {
  label: string;
  min_percent: number;
}

export interface Staff {
  id: string;
  school_id: string;
  user_id: string | null;
  full_name: string;
  staff_no: string | null;
  department: string | null;
  role_title: string | null;
  phone: string | null;
  email: string | null;
  photo_url: string | null;
  is_teaching: boolean;
  created_at: string;
}

export interface SchoolClass {
  id: string;
  school_id: string;
  name: string;
  level: string | null;
  stream: string | null;
  capacity: number;
  class_teacher_id: string | null;
  created_at: string;
}

export interface Student {
  id: string;
  school_id: string;
  admission_no: string | null;
  first_name: string;
  last_name: string;
  gender: 'male' | 'female' | 'other' | null;
  date_of_birth: string | null;
  class_id: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_email: string | null;
  address: string | null;
  photo_url: string | null;
  status: 'active' | 'transferred' | 'withdrawn';
  created_at: string;
}

export interface Term {
  id: string;
  school_id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  is_current: boolean;
  created_at: string;
}

export interface Subject {
  id: string;
  school_id: string;
  name: string;
  code: string | null;
  created_at: string;
}

export interface Attendance {
  id: string;
  school_id: string;
  student_id: string;
  class_id: string | null;
  date: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  recorded_by: string | null;
  created_at: string;
}

export interface Exam {
  id: string;
  school_id: string;
  name: string;
  term_id: string | null;
  class_id: string | null;
  subject_id: string | null;
  max_marks: number;
  exam_date: string | null;
  created_at: string;
}

export interface Mark {
  id: string;
  school_id: string;
  exam_id: string;
  student_id: string;
  score: number | null;
  created_at: string;
}

export interface FeeStructure {
  id: string;
  school_id: string;
  class_id: string | null;
  term_id: string | null;
  title: string;
  amount: number;
  tax_rate_id: string | null;
  category: string;
  created_at: string;
}

export interface Invoice {
  id: string;
  school_id: string;
  student_id: string;
  term_id: string | null;
  total_amount: number;
  paid_amount: number;
  subtotal_amount: number;
  tax_amount: number;
  tax_rate_id: string | null;
  tax_name: string | null;
  tax_rate: number;
  status: 'unpaid' | 'partial' | 'paid';
  category: string;
  created_at: string;
}

export interface Payment {
  id: string;
  school_id: string;
  invoice_id: string | null;
  student_id: string;
  amount: number;
  transaction_amount: number;
  transaction_currency: string;
  exchange_rate: number;
  method: 'cash' | 'bank' | 'mobile_money' | 'card';
  reference: string | null;
  recorded_by: string | null;
  paid_at: string;
  created_at: string;
}

export interface TaxRate {
  id: string;
  school_id: string;
  name: string;
  rate: number | string;
  is_inclusive: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Announcement {
  id: string;
  school_id: string;
  title: string;
  body: string;
  pinned: boolean;
  created_by: string | null;
  created_at: string;
}

export function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(document.documentElement.lang || navigator.language, {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export function formatDate(value: string | Date, timezone?: string): string {
  const raw = typeof value === 'string' ? value : value.toISOString();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw);
  const date = new Date(dateOnly ? `${raw}T00:00:00.000Z` : raw);
  return new Intl.DateTimeFormat(document.documentElement.lang || navigator.language, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: dateOnly ? 'UTC' : timezone ?? document.documentElement.dataset.timezone,
  }).format(date);
}
