import { z } from 'zod';

/** ?page=&pageSize= on a list endpoint: 1-based, at most 100 a page, 20 by default. */
export const pagingQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type PagingQuery = z.infer<typeof pagingQuery>;

/** Rows to skip and take, as repositories accept them. */
export interface Window {
  skip: number;
  take: number;
}

export interface Page<T> {
  data: T[];
  meta: { page: number; pageSize: number; total: number; totalPages: number };
}

export const windowOf = ({ page, pageSize }: PagingQuery): Window => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

export function pageOf<T>(data: T[], total: number, { page, pageSize }: PagingQuery): Page<T> {
  return { data, meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
}
