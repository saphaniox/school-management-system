import { z } from 'zod';
import {
  academicAdminRoles,
  adminRoles,
  financeWriterRoles,
  studentWriterRoles,
  teacherWriterRoles,
  type Role,
} from '../utils/roles.js';
import { HttpError } from '../utils/http-error.js';
import { hasMaximumCurrencyPrecision, isValidPhoneNumber } from '../utils/regional-data.js';

const nullableText = z.string().trim().max(2000).nullable().optional();
const uuid = z.string().uuid().nullable().optional();
const date = z.string().date().nullable().optional();
const amount = z.number().finite().min(0)
  .refine(hasMaximumCurrencyPrecision, 'Amounts may have up to four decimal places.')
  .optional();

export interface ResourceDefinition {
  table: string;
  select: string;
  writable: boolean;
  fields: string[];
  filters: string[];
  searchFields?: string[];
  orderBy: string;
  readRoles: Role[];
  writeRoles: Role[];
  deleteRoles: Role[];
  schema: z.ZodObject<z.ZodRawShape>;
  requiredForCreate: string[];
}

const allRoles: Role[] = ['school_owner', 'school_admin', 'headteacher', 'bursar', 'teacher', 'parent', 'student'];
const schoolMemberFields = {
  id: z.never().optional(),
  school_id: z.never().optional(),
};

export const resourceDefinitions: Record<string, ResourceDefinition> = {
  students: {
    table: 'students',
    select: '*',
    writable: true,
    fields: ['first_name', 'last_name', 'gender', 'date_of_birth', 'class_id', 'guardian_name', 'guardian_phone', 'guardian_email', 'address', 'photo_url', 'status'],
    filters: ['id', 'status', 'class_id'],
    searchFields: ['first_name', 'last_name', 'admission_no', 'guardian_name'],
    orderBy: 'created_at DESC',
    readRoles: [...studentWriterRoles, 'teacher'],
    writeRoles: academicAdminRoles,
    deleteRoles: adminRoles,
    schema: z.object({
      ...schoolMemberFields,
      first_name: z.string().trim().min(1).max(100).optional(),
      last_name: z.string().trim().min(1).max(100).optional(),
      gender: z.enum(['male', 'female', 'other']).nullable().optional(),
      date_of_birth: date,
      class_id: uuid,
      guardian_name: nullableText,
      guardian_phone: z.string().trim().max(40)
        .refine(isValidPhoneNumber, 'Enter a valid phone number with country code when applicable.')
        .nullable().optional(),
      guardian_email: z.string().email().max(254).nullable().optional(),
      address: nullableText,
      photo_url: z.string().regex(/^\/api\/files\/[0-9a-fA-F-]{36}$/).nullable().optional(),
      status: z.enum(['active', 'transferred', 'withdrawn', 'graduated']).optional(),
    }).strict(),
    requiredForCreate: ['first_name', 'last_name'],
  },
  staff: {
    table: 'staff',
    select: '*',
    writable: true,
    fields: ['full_name', 'staff_no', 'department', 'role_title', 'phone', 'email', 'is_teaching', 'photo_url'],
    filters: ['id'],
    orderBy: 'full_name ASC',
    readRoles: academicAdminRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: academicAdminRoles,
    schema: z.object({
      ...schoolMemberFields,
      full_name: z.string().trim().min(1).max(120).optional(),
      staff_no: nullableText,
      department: nullableText,
      role_title: nullableText,
      phone: z.string().trim().max(40)
        .refine(isValidPhoneNumber, 'Enter a valid phone number with country code when applicable.')
        .nullable().optional(),
      email: z.string().email().max(254).nullable().optional(),
      photo_url: z.string().regex(/^\/api\/files\/[0-9a-fA-F-]{36}$/).nullable().optional(),
      is_teaching: z.boolean().optional(),
    }).strict(),
    requiredForCreate: ['full_name'],
  },
  classes: {
    table: 'classes',
    select: '*',
    writable: true,
    fields: ['name', 'level', 'stream', 'capacity', 'class_teacher_id'],
    filters: ['id'],
    orderBy: 'name ASC',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: academicAdminRoles,
    schema: z.object({
      ...schoolMemberFields,
      name: z.string().trim().min(1).max(120).optional(),
      level: nullableText,
      stream: nullableText,
      capacity: z.number().int().positive().max(10000).optional(),
      class_teacher_id: uuid,
    }).strict(),
    requiredForCreate: ['name'],
  },
  subjects: {
    table: 'subjects',
    select: '*',
    writable: true,
    fields: ['name', 'code'],
    filters: ['id'],
    orderBy: 'name ASC',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: academicAdminRoles,
    schema: z.object({
      ...schoolMemberFields,
      name: z.string().trim().min(1).max(120).optional(),
      code: nullableText,
    }).strict(),
    requiredForCreate: ['name'],
  },
  'academic-terms': {
    table: 'academic_terms',
    select: '*',
    writable: true,
    fields: ['name', 'start_date', 'end_date', 'is_current'],
    filters: ['id'],
    orderBy: 'start_date ASC NULLS LAST',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: academicAdminRoles,
    schema: z.object({
      ...schoolMemberFields,
      name: z.string().trim().min(1).max(120).optional(),
      start_date: date,
      end_date: date,
      is_current: z.boolean().optional(),
    }).strict(),
    requiredForCreate: ['name'],
  },
  'school-events': {
    table: 'school_events',
    select: '*',
    writable: true,
    fields: ['title', 'description', 'event_type', 'start_date', 'end_date', 'start_time', 'end_time', 'class_id'],
    filters: ['id', 'class_id'],
    orderBy: 'start_date ASC, start_time ASC NULLS LAST',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: adminRoles,
    schema: z.object({
      ...schoolMemberFields,
      title: z.string().trim().min(1).max(160).optional(),
      description: nullableText,
      event_type: z.enum(['event', 'holiday', 'meeting', 'closure']).optional(),
      start_date: z.string().date().optional(),
      end_date: z.string().date().optional(),
      start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      end_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      class_id: uuid,
    }).strict(),
    requiredForCreate: ['title', 'event_type', 'start_date', 'end_date'],
  },
  'class-timetable': {
    table: 'class_timetable_entries',
    select: '*',
    writable: true,
    fields: ['class_id', 'subject_id', 'staff_id', 'day_of_week', 'starts_at', 'ends_at', 'room', 'effective_from', 'effective_until'],
    filters: ['id', 'class_id'],
    orderBy: 'day_of_week ASC, starts_at ASC',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: adminRoles,
    schema: z.object({
      ...schoolMemberFields,
      class_id: z.string().uuid().optional(),
      subject_id: uuid,
      staff_id: uuid,
      day_of_week: z.number().int().min(1).max(7).optional(),
      starts_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).optional(),
      ends_at: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/).optional(),
      room: z.string().trim().max(100).nullable().optional(),
      effective_from: date,
      effective_until: date,
    }).strict(),
    requiredForCreate: ['class_id', 'day_of_week', 'starts_at', 'ends_at'],
  },
  attendance: {
    table: 'attendance',
    select: '*',
    writable: false,
    fields: [],
    filters: ['id', 'student_id', 'class_id', 'date'],
    orderBy: 'date DESC',
    readRoles: teacherWriterRoles,
    writeRoles: teacherWriterRoles,
    deleteRoles: adminRoles,
    schema: z.object({}).strict(),
    requiredForCreate: [],
  },
  exams: {
    table: 'exams',
    select: '*',
    writable: true,
    fields: ['name', 'term_id', 'class_id', 'subject_id', 'max_marks', 'exam_date'],
    filters: ['id', 'class_id', 'term_id'],
    orderBy: 'created_at DESC',
    readRoles: teacherWriterRoles,
    writeRoles: teacherWriterRoles,
    deleteRoles: adminRoles,
    schema: z.object({
      ...schoolMemberFields,
      name: z.string().trim().min(1).max(120).optional(),
      term_id: uuid,
      class_id: uuid,
      subject_id: uuid,
      max_marks: z.number().positive().max(100000).optional(),
      exam_date: date,
    }).strict(),
    requiredForCreate: ['name'],
  },
  marks: {
    table: 'marks',
    select: '*',
    writable: false,
    fields: [],
    filters: ['id', 'exam_id', 'student_id'],
    orderBy: 'created_at DESC',
    readRoles: teacherWriterRoles,
    writeRoles: teacherWriterRoles,
    deleteRoles: adminRoles,
    schema: z.object({}).strict(),
    requiredForCreate: [],
  },
  'fee-structures': {
    table: 'fee_structures',
    select: '*',
    writable: true,
    fields: ['class_id', 'term_id', 'title', 'amount', 'category', 'tax_rate_id'],
    filters: ['id', 'class_id', 'term_id', 'category'],
    orderBy: 'title ASC',
    readRoles: financeWriterRoles,
    writeRoles: financeWriterRoles,
    deleteRoles: financeWriterRoles,
    schema: z.object({
      ...schoolMemberFields,
      class_id: uuid,
      term_id: uuid,
      title: z.string().trim().min(1).max(120).optional(),
      amount,
      category: z.string().trim().min(1).max(60).optional(),
      tax_rate_id: uuid,
    }).strict(),
    requiredForCreate: ['title', 'amount'],
  },
  invoices: {
    table: 'invoices',
    select: '*',
    writable: true,
    fields: ['student_id', 'term_id', 'total_amount', 'category', 'tax_rate_id'],
    filters: ['id', 'student_id', 'term_id', 'status', 'category'],
    orderBy: 'created_at DESC',
    readRoles: financeWriterRoles,
    writeRoles: financeWriterRoles,
    deleteRoles: adminRoles,
    schema: z.object({
      ...schoolMemberFields,
      student_id: z.string().uuid().optional(),
      term_id: uuid,
      total_amount: amount,
      category: z.string().trim().min(1).max(60).optional(),
      tax_rate_id: uuid,
    }).strict(),
    requiredForCreate: ['student_id', 'total_amount'],
  },
  'tax-rates': {
    table: 'tax_rates',
    select: '*',
    writable: true,
    fields: ['name', 'rate', 'is_inclusive', 'is_active'],
    filters: ['id', 'is_active'],
    orderBy: 'name ASC',
    readRoles: financeWriterRoles,
    writeRoles: ['school_owner', 'school_admin', 'bursar'],
    deleteRoles: ['school_owner', 'school_admin', 'bursar'],
    schema: z.object({
      ...schoolMemberFields,
      name: z.string().trim().min(1).max(100).optional(),
      rate: z.number().finite().min(0).max(100)
        .refine(hasMaximumCurrencyPrecision, 'Tax rates may have up to four decimal places.')
        .optional(),
      is_inclusive: z.boolean().optional(),
      is_active: z.boolean().optional(),
    }).strict(),
    requiredForCreate: ['name', 'rate'],
  },
  payments: {
    table: 'payments',
    select: '*',
    writable: false,
    fields: [],
    filters: ['id', 'student_id', 'invoice_id'],
    orderBy: 'paid_at DESC',
    readRoles: financeWriterRoles,
    writeRoles: financeWriterRoles,
    deleteRoles: adminRoles,
    schema: z.object({}).strict(),
    requiredForCreate: [],
  },
  announcements: {
    table: 'announcements',
    select: '*',
    writable: true,
    fields: ['title', 'body', 'pinned', 'class_id'],
    filters: ['id'],
    orderBy: 'pinned DESC, created_at DESC',
    readRoles: allRoles,
    writeRoles: academicAdminRoles,
    deleteRoles: academicAdminRoles,
    schema: z.object({
      ...schoolMemberFields,
      title: z.string().trim().min(1).max(180).optional(),
      body: z.string().trim().min(1).max(10000).optional(),
      pinned: z.boolean().optional(),
      class_id: uuid,
    }).strict(),
    requiredForCreate: ['title', 'body'],
  },
  users: {
    table: 'users',
    select: 'id, school_id, full_name, role, created_at',
    writable: false,
    fields: [],
    filters: ['id'],
    orderBy: 'full_name ASC',
    readRoles: academicAdminRoles,
    writeRoles: [],
    deleteRoles: [],
    schema: z.object({}).strict(),
    requiredForCreate: [],
  },
};

export function getDefinition(resource: string): ResourceDefinition | undefined {
  return Object.hasOwn(resourceDefinitions, resource) ? resourceDefinitions[resource] : undefined;
}

export function parseResourceBody(resource: string, value: unknown, create: boolean) {
  const definition = resourceDefinitions[resource];
  if (!definition || !definition.writable) return null;
  const parsed = definition.schema.parse(value) as Record<string, unknown>;
  if (resource === 'staff' && create && Object.prototype.hasOwnProperty.call(parsed, 'staff_no')) {
    throw new HttpError(400, 'Staff numbers are assigned automatically.');
  }
  for (const required of create ? definition.requiredForCreate : []) {
    if (parsed[required] === undefined || parsed[required] === null || parsed[required] === '') {
      throw new HttpError(400, `Missing required field: ${required}.`);
    }
  }
  const result: Record<string, unknown> = {};
  for (const field of definition.fields) {
    if (Object.prototype.hasOwnProperty.call(parsed, field)) result[field] = parsed[field];
  }
  return result;
}

export function isResourceField(resource: string, field: string) {
  const definition = resourceDefinitions[resource];
  return Boolean(definition && definition.filters.includes(field));
}
