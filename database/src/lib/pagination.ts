import type { PaginatedResponse, PaginationQuery } from '@org/types';
import { buildPaginationMeta, normalizePagination } from '@org/utils';

export function buildPaginationArgs(query?: Partial<PaginationQuery>): {
  skip: number;
  take: number;
  page: number;
  limit: number;
} {
  const { page, limit, skip } = normalizePagination(query);
  return { skip, take: limit, page, limit };
}

export function toPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResponse<T> {
  return {
    items,
    meta: buildPaginationMeta(total, page, limit),
  };
}
