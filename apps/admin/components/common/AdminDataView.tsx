'use client';

import {
  Button,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@allgo/ui';
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  FilterIcon,
  RefreshIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type React from 'react';
import { useEffect, useMemo, useState } from 'react';

export interface AdminViewFilter {
  key: string;
  value: string;
  items: Record<string, string>;
  onChange: (value: string) => void;
  placeholder?: string;
  widthClassName?: string;
}

export interface AdminTableConfig<TData = any> {
  data: TData[];
  columns: ColumnDef<TData, any>[];
  loading?: boolean;
  error?: string | null;
  emptyMessage?: string;
  itemLabel?: string;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (query: string) => void;
  searchPredicate?: (item: TData, query: string) => boolean;
  filters?: AdminViewFilter[];
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  manualPagination?: boolean;
  totalCount?: number;
  pageIndex?: number;
  pageSize?: number;
  onPaginationChange?: (pageIndex: number, pageSize: number) => void;
  toolbarExtra?: React.ReactNode;
}

export interface AdminViewTab<TData = any> extends Partial<AdminTableConfig<TData>> {
  value: string;
  label: string;
  count?: number;
  render?: () => React.ReactNode;
}

export interface AdminDataViewProps<TData = any> extends Partial<AdminTableConfig<TData>> {
  title: string;
  subtitle?: string;
  onRefresh?: () => void;
  refreshLabel?: string;
  headerActions?: React.ReactNode;
  summary?: React.ReactNode;
  tabs?: AdminViewTab<TData>[];
  activeTab?: string;
  onTabChange?: (value: string) => void;
  children?: React.ReactNode;
}

export function AdminDataTable<TData>({
  data,
  columns,
  loading = false,
  error = null,
  emptyMessage = 'No matching records found.',
  itemLabel = 'items',
  searchPlaceholder,
  searchValue,
  onSearchChange,
  searchPredicate,
  filters,
  defaultPageSize = 10,
  pageSizeOptions = [10, 20, 50],
  manualPagination = false,
  totalCount,
  pageIndex: controlledPageIndex,
  pageSize: controlledPageSize,
  onPaginationChange,
  toolbarExtra,
}: AdminTableConfig<TData>) {
  const [internalSearch, setInternalSearch] = useState('');
  const [internalPageIndex, setInternalPageIndex] = useState(0);
  const [internalPageSize, setInternalPageSize] = useState(defaultPageSize);

  const activeSearch = searchValue !== undefined ? searchValue : internalSearch;
  const setActiveSearch = onSearchChange || setInternalSearch;

  const activePageIndex =
    controlledPageIndex !== undefined ? controlledPageIndex : internalPageIndex;
  const activePageSize = controlledPageSize !== undefined ? controlledPageSize : internalPageSize;

  const filteredData = useMemo(() => {
    const rows = data || [];
    if (!searchPredicate || !activeSearch.trim()) return rows;
    const q = activeSearch.trim().toLowerCase();
    return rows.filter((row) => searchPredicate(row, q));
  }, [data, searchPredicate, activeSearch]);

  useEffect(() => {
    if (!manualPagination && filteredData) {
      setInternalPageIndex(0);
    }
  }, [filteredData, manualPagination]);

  const effectiveTotal = manualPagination
    ? (totalCount ?? filteredData.length)
    : filteredData.length;
  const pageCount = Math.max(1, Math.ceil(effectiveTotal / activePageSize));
  const safePageIndex = Math.min(activePageIndex, pageCount - 1);

  const table = useReactTable({
    data: filteredData,
    columns,
    pageCount: manualPagination ? pageCount : undefined,
    manualPagination,
    state: {
      pagination: {
        pageIndex: safePageIndex,
        pageSize: activePageSize,
      },
    },
    onPaginationChange: (updater) => {
      const next =
        typeof updater === 'function'
          ? updater({ pageIndex: safePageIndex, pageSize: activePageSize })
          : updater;
      if (onPaginationChange) {
        onPaginationChange(next.pageIndex, next.pageSize);
      } else {
        setInternalPageIndex(next.pageIndex);
        setInternalPageSize(next.pageSize);
      }
    },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: manualPagination ? undefined : getPaginationRowModel(),
  });

  const pageSizeItems = useMemo(() => {
    const map: Record<string, string> = {};
    for (const size of pageSizeOptions) {
      map[String(size)] = String(size);
    }
    return map;
  }, [pageSizeOptions]);

  const showToolbar = Boolean(searchPlaceholder || (filters && filters.length > 0) || toolbarExtra);
  const startRow = effectiveTotal === 0 ? 0 : safePageIndex * activePageSize + 1;
  const endRow = Math.min((safePageIndex + 1) * activePageSize, effectiveTotal);

  return (
    <div className="space-y-4">
      {showToolbar && (
        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          {searchPlaceholder ? (
            <div className="relative flex-1 w-full sm:w-auto">
              <HugeiconsIcon
                icon={Search01Icon}
                strokeWidth={2}
                className="absolute start-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground pointer-events-none"
              />
              <Input
                type="text"
                placeholder={searchPlaceholder}
                value={activeSearch}
                onChange={(e) => setActiveSearch(e.target.value)}
                className="ps-9 w-full"
              />
            </div>
          ) : (
            <div className="flex-1" />
          )}

          {(filters?.length || toolbarExtra) && (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              {filters && filters.length > 0 && (
                <>
                  <HugeiconsIcon
                    icon={FilterIcon}
                    strokeWidth={2}
                    className="size-4 text-muted-foreground hidden sm:inline-block"
                  />
                  {filters.map((f) => (
                    <Select
                      key={f.key}
                      value={f.value}
                      items={f.items}
                      onValueChange={(val) => f.onChange(val ?? '')}
                    >
                      <SelectTrigger className={f.widthClassName || 'w-full sm:w-[190px]'}>
                        <SelectValue placeholder={f.placeholder || 'Filter'} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {Object.entries(f.items).map(([val, label]) => (
                            <SelectItem key={val} value={val}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  ))}
                </>
              )}
              {toolbarExtra}
            </div>
          )}
        </div>
      )}

      {error ? (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm">
          {error}
        </div>
      ) : loading ? (
        <div className="overflow-hidden rounded-md border border-border bg-card">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {Array.from({ length: Math.min(5, activePageSize) }).map((_, rowIdx) => (
                <TableRow key={`skeleton-row-${rowIdx}`}>
                  {columns.map((_, colIdx) => (
                    <TableCell key={`skeleton-cell-${rowIdx}-${colIdx}`}>
                      <div className="h-4 w-full max-w-[160px] animate-pulse rounded bg-muted" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : filteredData.length === 0 ? (
        <div className="rounded-md border border-border bg-card p-12 text-center text-muted-foreground text-sm">
          {emptyMessage}
        </div>
      ) : (
        <div className="overflow-hidden rounded-md border border-border">
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => (
                    <TableHead key={header.id}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(header.column.columnDef.header, header.getContext())}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 border-t border-border bg-muted/20 text-xs text-muted-foreground">
            <div>
              Showing <span className="font-medium text-foreground">{startRow}</span> to{' '}
              <span className="font-medium text-foreground">{endRow}</span> of{' '}
              <span className="font-medium text-foreground">{effectiveTotal}</span> {itemLabel}
            </div>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-1.5">
                <span>Rows per page:</span>
                <Select
                  value={String(activePageSize)}
                  items={pageSizeItems}
                  onValueChange={(val) => {
                    const nextSize = Number(val ?? String(defaultPageSize));
                    if (onPaginationChange) {
                      onPaginationChange(0, nextSize);
                    } else {
                      setInternalPageSize(nextSize);
                      setInternalPageIndex(0);
                    }
                  }}
                >
                  <SelectTrigger size="sm" className="w-[70px] text-xs">
                    <SelectValue placeholder={String(activePageSize)} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {pageSizeOptions.map((size) => (
                        <SelectItem key={size} value={String(size)}>
                          {size}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1">
                <span>
                  Page {safePageIndex + 1} of {pageCount}
                </span>
                <div className="flex items-center gap-1 ms-2">
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => table.previousPage()}
                    disabled={!table.getCanPreviousPage()}
                  >
                    <HugeiconsIcon
                      icon={ArrowLeft01Icon}
                      strokeWidth={2}
                      className="size-3.5 rtl:rotate-180"
                    />
                    <span className="sr-only">Previous Page</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => table.nextPage()}
                    disabled={!table.getCanNextPage()}
                  >
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
                      strokeWidth={2}
                      className="size-3.5 rtl:rotate-180"
                    />
                    <span className="sr-only">Next Page</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminDataView<TData = any>({
  title,
  subtitle,
  onRefresh,
  refreshLabel = 'Refresh',
  headerActions,
  summary,
  tabs,
  activeTab,
  onTabChange,
  children,
  ...tableConfig
}: AdminDataViewProps<TData>) {
  const initialTab = activeTab || tabs?.[0]?.value || '';
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() =>
    initialTab ? new Set([initialTab]) : new Set(),
  );

  useEffect(() => {
    if (!activeTab) return;
    setVisitedTabs((prev) => {
      if (prev.has(activeTab)) return prev;
      const next = new Set(prev);
      next.add(activeTab);
      return next;
    });
  }, [activeTab]);

  const handleTabChange = (nextTab: string) => {
    setVisitedTabs((prev) => {
      if (prev.has(nextTab)) return prev;
      const next = new Set(prev);
      next.add(nextTab);
      return next;
    });
    onTabChange?.(nextTab);
  };

  return (
    <div className="space-y-6">
      {/* Unified Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>}
        </div>

        {(onRefresh || headerActions) && (
          <div className="flex items-center gap-3">
            {onRefresh && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRefresh}
                className="gap-2 cursor-pointer"
              >
                <HugeiconsIcon icon={RefreshIcon} strokeWidth={2} className="size-4" />
                <span>{refreshLabel}</span>
              </Button>
            )}
            {headerActions}
          </div>
        )}
      </div>

      {/* Optional KPI / Summary Cards */}
      {summary}

      {/* Either Lazy Tabs or Direct Table */}
      {tabs && tabs.length > 0 ? (
        <Tabs value={activeTab || initialTab} onValueChange={handleTabChange} className="space-y-4">
          <TabsList variant="line">
            {tabs.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value}>
                {tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {tabs.map((tab) => (
            <TabsContent key={tab.value} value={tab.value}>
              {!visitedTabs.has(tab.value) ? null : tab.render ? (
                tab.render()
              ) : (
                <AdminDataTable
                  data={tab.data ?? []}
                  columns={tab.columns ?? []}
                  loading={tab.loading}
                  error={tab.error}
                  emptyMessage={tab.emptyMessage}
                  itemLabel={tab.itemLabel}
                  searchPlaceholder={tab.searchPlaceholder}
                  searchValue={tab.searchValue}
                  onSearchChange={tab.onSearchChange}
                  searchPredicate={tab.searchPredicate}
                  filters={tab.filters}
                  defaultPageSize={tab.defaultPageSize}
                  pageSizeOptions={tab.pageSizeOptions}
                  manualPagination={tab.manualPagination}
                  totalCount={tab.totalCount}
                  pageIndex={tab.pageIndex}
                  pageSize={tab.pageSize}
                  onPaginationChange={tab.onPaginationChange}
                  toolbarExtra={tab.toolbarExtra}
                />
              )}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        tableConfig.columns && (
          <AdminDataTable
            data={tableConfig.data ?? []}
            columns={tableConfig.columns}
            loading={tableConfig.loading}
            error={tableConfig.error}
            emptyMessage={tableConfig.emptyMessage}
            itemLabel={tableConfig.itemLabel}
            searchPlaceholder={tableConfig.searchPlaceholder}
            searchValue={tableConfig.searchValue}
            onSearchChange={tableConfig.onSearchChange}
            searchPredicate={tableConfig.searchPredicate}
            filters={tableConfig.filters}
            defaultPageSize={tableConfig.defaultPageSize}
            pageSizeOptions={tableConfig.pageSizeOptions}
            manualPagination={tableConfig.manualPagination}
            totalCount={tableConfig.totalCount}
            pageIndex={tableConfig.pageIndex}
            pageSize={tableConfig.pageSize}
            onPaginationChange={tableConfig.onPaginationChange}
            toolbarExtra={tableConfig.toolbarExtra}
          />
        )
      )}

      {children}
    </div>
  );
}
