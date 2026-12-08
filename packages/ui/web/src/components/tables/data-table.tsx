'use client';

import type { DataTableProps } from '@org/app-core';
import { AdminDataTable, type AdminDataTableColumn } from './admin-data-table';

export type { DataTableColumn, DataTableProps } from '@org/app-core';

export function DataTable<T>({
  data,
  columns,
  keyField,
  searchPlaceholder = 'Search...',
  pageSize = 10,
  isLoading = false,
}: DataTableProps<T>) {
  const mappedColumns: AdminDataTableColumn<T>[] = columns.map((col) => ({
    id: String(col.key),
    header: col.header,
    allowsSorting: col.sortable,
    sortValue: col.sortable
      ? (item) => {
          const val = (item as Record<string, unknown>)[String(col.key)];
          return typeof val === 'number' || typeof val === 'string' ? val : String(val ?? '');
        }
      : undefined,
    cell: (item) => {
      const val = (item as Record<string, unknown>)[String(col.key)];
      return val == null ? '—' : String(val);
    },
  }));

  return (
    <AdminDataTable
      title=""
      items={isLoading ? null : data}
      getRowKey={(item) => String(item[keyField])}
      columns={mappedColumns}
      searchPlaceholder={searchPlaceholder}
      pageSize={pageSize}
    />
  );
}
