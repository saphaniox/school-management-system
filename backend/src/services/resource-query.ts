import { HttpError } from '../utils/http-error.js';
import type { ResourceDefinition } from './resource-definitions.js';

export interface ParsedResourceQuery {
  filters: Record<string, string>;
  orderBy: string;
  limit: number;
  page: number | undefined;
  search: string | undefined;
}

export function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function parseResourceQuery(
  definition: ResourceDefinition,
  query: Record<string, unknown>
): ParsedResourceQuery {
  const filters: Record<string, string> = {};
  for (const [field, rawValue] of Object.entries(query)) {
    if (field === 'limit' || field === 'page' || field === 'sort' || field === 'direction' || field === 'search') continue;
    if (!definition.filters.includes(field) || typeof rawValue !== 'string') {
      throw new HttpError(400, `Unsupported filter: ${field}.`);
    }
    if (field.endsWith('_id') || field === 'id') {
      if (!isUuid(rawValue)) throw new HttpError(400, `Invalid ${field}.`);
    } else if (field === 'date') {
      const date = new Date(`${rawValue}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawValue) || Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== rawValue) {
        throw new HttpError(400, 'Invalid date filter.');
      }
    } else if (field === 'status' && rawValue.length > 30) {
      throw new HttpError(400, 'Invalid status filter.');
    } else if (rawValue.length > 120) {
      throw new HttpError(400, `Invalid ${field}.`);
    }
    filters[field] = rawValue;
  }

  const searchInput = query.search;
  let search: string | undefined;
  if (searchInput !== undefined) {
    if (!definition.searchFields?.length || typeof searchInput !== 'string' || searchInput.trim().length > 120) {
      throw new HttpError(400, 'Unsupported or invalid search query.');
    }
    search = searchInput.trim();
  }

  const pageInput = query.page;
  const page = pageInput === undefined
    ? undefined
    : typeof pageInput === 'string' && /^\d+$/.test(pageInput)
      ? Number(pageInput)
      : Number.NaN;
  if (page !== undefined && (!Number.isInteger(page) || page < 1 || page > 1_000_000)) {
    throw new HttpError(400, 'Page must be a positive whole number.');
  }
  const limitInput = query.limit;
  const limit = limitInput === undefined
    ? (page === undefined ? 500 : 50)
    : typeof limitInput === 'string' && /^\d+$/.test(limitInput)
      ? Number(limitInput)
      : Number.NaN;
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
    throw new HttpError(400, 'Limit must be between 1 and 1000.');
  }
  const sort = query.sort;
  if (query.direction !== undefined && query.direction !== 'asc' && query.direction !== 'desc') {
    throw new HttpError(400, 'Sort direction must be asc or desc.');
  }
  const direction = query.direction === 'desc' ? 'DESC' : 'ASC';
  const orderBy =
    typeof sort === 'string' && definition.fields.includes(sort)
      ? `${sort} ${direction}`
      : definition.orderBy;
  return { filters, orderBy, limit, page, search };
}
