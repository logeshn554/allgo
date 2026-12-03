'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Selection, SortDescriptor } from '@heroui/react';
import {
  Button,
  Chip,
  EmptyState,
  InputGroup,
  Pagination,
  Skeleton,
  Surface,
  Table,
} from '@heroui/react';
import { cn } from '../../utils';
import { AdminIcon, type AdminNavIconName } from '../admin-sidebar-shell';

export interface AdminDataTableColumn<T> {
  id: string;
  header: ReactNode;
  align?: 'start' | 'center' | 'end';
  className?: string;
  allowsSorting?: boolean;
  sortValue?: (item: T) => string | number;
  cell: (item: T) => ReactNode;
}

export interface AdminDataTableProps<T> {
  title: string;
  description?: string;
  items: T[] | null;
  getRowKey: (item: T) => string;
  columns: AdminDataTableColumn<T>[];
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  filterBar?: ReactNode;
  toolbarActions?: ReactNode;
  selectionMode?: 'none' | 'single' | 'multiple';
  selectedKeys?: Selection;
  onSelectionChange?: (keys: Selection) => void;
  renderBulkActions?: (selectedKeys: Selection, clearSelection: () => void) => ReactNode;
  initialSortDescriptor?: SortDescriptor;
  pageSize?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: AdminNavIconName;
  skeletonRows?: number;
  className?: string;
}

function SelectionCheckbox({
  ariaLabel,
  isSelected,
  isIndeterminate = false,
  onToggle,
}: {
  ariaLabel: string;
  isSelected: boolean;
  isIndeterminate?: boolean;
  onToggle: (next: boolean) => void;
}) {
  const active = isSelected || isIndeterminate;
  return (
    <Button
      isIconOnly
      size="sm"
      variant="ghost"
      aria-label={ariaLabel}
      aria-pressed={isIndeterminate ? 'mixed' : isSelected}
      onPress={() => onToggle(!isSelected)}
      className="h-6 w-6 min-w-6 rounded-md p-0"
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-4 w-4 items-center justify-center rounded-[5px] border transition-colors',
          active
            ? 'border-accent bg-accent text-accent-foreground'
            : 'border-border bg-surface text-transparent hover:border-foreground/40',
        )}
      >
        {isIndeterminate && !isSelected ? (
          <span className="h-0.5 w-2 rounded-full bg-current" />
        ) : isSelected ? (
          <svg viewBox="0 0 12 10" className="h-2.5 w-2.5 fill-none stroke-current" strokeWidth={2}>
            <path d="M1 5.2L4.2 8.4L11 1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : null}
      </span>
    </Button>
  );
}

export function AdminDataTable<T>({
  title,
  description,
  items,
  getRowKey,
  columns,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search records...',
  filterBar,
  toolbarActions,
  selectionMode = 'none',
  selectedKeys: controlledSelectedKeys,
  onSelectionChange,
  renderBulkActions,
  initialSortDescriptor,
  pageSize = 10,
  emptyTitle = 'No records found',
  emptyDescription = 'Matching records will appear here when available.',
  emptyIcon = 'orders',
  skeletonRows = 5,
  className,
}: AdminDataTableProps<T>) {
  const [page, setPage] = useState(1);
  const [internalSelectedKeys, setInternalSelectedKeys] = useState<Selection>(new Set());
  const [sortDescriptor, setSortDescriptor] = useState<SortDescriptor | undefined>(
    initialSortDescriptor,
  );

  const selectedKeys = controlledSelectedKeys ?? internalSelectedKeys;
  const handleSelectionChange = onSelectionChange ?? setInternalSelectedKeys;

  const sortedItems = useMemo(() => {
    if (!items) return null;
    if (!sortDescriptor?.column) return items;

    const targetCol = columns.find((c) => c.id === String(sortDescriptor.column));
    if (!targetCol?.sortValue) return items;

    const getVal = targetCol.sortValue;
    const copy = items.slice();
    // oxlint-disable-next-line unicorn/no-array-sort
    copy.sort((a, b) => {
      const first = getVal(a);
      const second = getVal(b);
      let cmp =
        typeof first === 'number' && typeof second === 'number'
          ? first - second
          : String(first).localeCompare(String(second));
      if (sortDescriptor.direction === 'descending') {
        cmp *= -1;
      }
      return cmp;
    });
    return copy;
  }, [items, columns, sortDescriptor]);

  const totalCount = sortedItems?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(1);
    }
  }, [page, totalPages]);

  const pagedItems = useMemo(() => {
    if (!sortedItems) return [];
    const start = (page - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, page, pageSize]);

  const pagedKeys = useMemo(
    () => pagedItems.map((item) => getRowKey(item)),
    [pagedItems, getRowKey],
  );

  const isRowSelected = (rowId: string) =>
    selectedKeys === 'all' || (selectedKeys instanceof Set && selectedKeys.has(rowId));

  const selectedOnPageCount = pagedKeys.filter((k) => isRowSelected(k)).length;
  const allPageSelected = pagedKeys.length > 0 && selectedOnPageCount === pagedKeys.length;
  const somePageSelected = selectedOnPageCount > 0 && !allPageSelected;

  const toggleAllOnPage = (checked: boolean) => {
    const next =
      selectedKeys === 'all'
        ? new Set((sortedItems ?? []).map((item) => getRowKey(item)))
        : new Set(selectedKeys);
    for (const key of pagedKeys) {
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
    }
    handleSelectionChange(next);
  };

  const toggleSingleRow = (rowId: string, checked: boolean) => {
    const next =
      selectedKeys === 'all'
        ? new Set((sortedItems ?? []).map((item) => getRowKey(item)))
        : new Set(selectedKeys);
    if (checked) {
      next.add(rowId);
    } else {
      next.delete(rowId);
    }
    handleSelectionChange(next);
  };

  const selectedCount =
    selectedKeys === 'all' ? totalCount : selectedKeys instanceof Set ? selectedKeys.size : 0;

  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, idx) => idx + 1),
    [totalPages],
  );

  const rangeStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, totalCount);

  return (
    <section className={cn('flex flex-col gap-4', className)}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
              {items !== null ? (
                <Chip size="sm" variant="soft" color="default">
                  <Chip.Label className="tabular-nums">{totalCount}</Chip.Label>
                </Chip>
              ) : null}
            </div>
            {description ? <p className="text-xs text-muted">{description}</p> : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onSearchChange ? (
              <InputGroup variant="secondary" className="w-full sm:w-64">
                <InputGroup.Prefix>
                  <AdminIcon name="search" className="text-muted" />
                </InputGroup.Prefix>
                <InputGroup.Input
                  aria-label={searchPlaceholder}
                  placeholder={searchPlaceholder}
                  value={searchValue ?? ''}
                  onChange={(e) => {
                    setPage(1);
                    onSearchChange(e.target.value);
                  }}
                />
              </InputGroup>
            ) : null}
            {toolbarActions}
          </div>
        </div>

        {filterBar ? <div className="flex flex-wrap items-center gap-2">{filterBar}</div> : null}

        {selectionMode !== 'none' && selectedCount > 0 ? (
          <Surface
            variant="secondary"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2"
          >
            <div className="flex items-center gap-2">
              <Chip size="sm" variant="soft" color="accent">
                <Chip.Label className="tabular-nums">{selectedCount} selected</Chip.Label>
              </Chip>
              <Button size="sm" variant="ghost" onPress={() => handleSelectionChange(new Set())}>
                Clear
              </Button>
            </div>
            {renderBulkActions ? (
              <div className="flex flex-wrap items-center gap-2">
                {renderBulkActions(selectedKeys, () => handleSelectionChange(new Set()))}
              </div>
            ) : null}
          </Surface>
        ) : null}
      </div>

      {items === null ? (
        <div
          className="flex flex-col gap-2.5 rounded-2xl bg-surface-secondary/50 p-4"
          aria-busy="true"
        >
          {Array.from({ length: skeletonRows }, (_, idx) => (
            <Skeleton key={idx} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <Table variant="primary" className={totalCount === 0 ? 'min-h-55' : undefined}>
          <Table.ScrollContainer>
            <Table.Content
              aria-label={title}
              className="h-full min-w-full"
              sortDescriptor={sortDescriptor}
              onSortChange={setSortDescriptor}
            >
              <Table.Header>
                {selectionMode === 'multiple' ? (
                  <Table.Column className="w-10 pe-0">
                    <SelectionCheckbox
                      ariaLabel="Select all"
                      isSelected={allPageSelected}
                      isIndeterminate={somePageSelected}
                      onToggle={toggleAllOnPage}
                    />
                  </Table.Column>
                ) : null}

                {columns.map((col, idx) => (
                  <Table.Column
                    key={col.id}
                    id={col.id}
                    allowsSorting={col.allowsSorting}
                    isRowHeader={idx === 0}
                    className={cn(
                      idx === 0 && col.allowsSorting && 'after:hidden',
                      col.align === 'end' && 'text-right',
                      col.align === 'center' && 'text-center',
                      col.className,
                    )}
                  >
                    {col.allowsSorting
                      ? ({ sortDirection }) => (
                          <Table.SortableColumnHeader sortDirection={sortDirection}>
                            {col.header}
                          </Table.SortableColumnHeader>
                        )
                      : col.header}
                  </Table.Column>
                ))}
              </Table.Header>
              <Table.Body
                renderEmptyState={() => (
                  <EmptyState className="flex h-full w-full flex-col items-center justify-center gap-3 py-8 text-center">
                    <AdminIcon name={emptyIcon} className="size-6 text-muted" />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-foreground">{emptyTitle}</span>
                      {emptyDescription ? (
                        <span className="text-xs text-muted">{emptyDescription}</span>
                      ) : null}
                    </div>
                  </EmptyState>
                )}
              >
                {pagedItems.map((item) => {
                  const rowId = getRowKey(item);
                  return (
                    <Table.Row key={rowId} id={rowId}>
                      {selectionMode === 'multiple' ? (
                        <Table.Cell className="w-10 pe-0">
                          <SelectionCheckbox
                            ariaLabel={`Select row ${rowId}`}
                            isSelected={isRowSelected(rowId)}
                            onToggle={(checked) => toggleSingleRow(rowId, checked)}
                          />
                        </Table.Cell>
                      ) : null}

                      {columns.map((col) => (
                        <Table.Cell
                          key={col.id}
                          className={cn(
                            col.align === 'end' && 'text-right',
                            col.align === 'center' && 'text-center',
                            col.className,
                          )}
                        >
                          {col.cell(item)}
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  );
                })}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>

          {totalCount > 0 ? (
            <Table.Footer>
              <Pagination
                size="sm"
                className="flex w-full flex-wrap items-center justify-between gap-3"
              >
                <Pagination.Summary className="tabular-nums">
                  {rangeStart} to {rangeEnd} of {totalCount} results
                </Pagination.Summary>
                <Pagination.Content>
                  <Pagination.Item>
                    <Pagination.Previous
                      isDisabled={page <= 1}
                      onPress={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <Pagination.PreviousIcon />
                      Prev
                    </Pagination.Previous>
                  </Pagination.Item>
                  {pageNumbers.map((p) => (
                    <Pagination.Item key={p}>
                      <Pagination.Link isActive={p === page} onPress={() => setPage(p)}>
                        {p}
                      </Pagination.Link>
                    </Pagination.Item>
                  ))}
                  <Pagination.Item>
                    <Pagination.Next
                      isDisabled={page >= totalPages}
                      onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      Next
                      <Pagination.NextIcon />
                    </Pagination.Next>
                  </Pagination.Item>
                </Pagination.Content>
              </Pagination>
            </Table.Footer>
          ) : null}
        </Table>
      )}
    </section>
  );
}
