import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import type { DataTableProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from './app-empty-state';

/**
 * Mobile data table with search, column sorting, pagination, and empty state.
 */
export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  keyField,
  searchPlaceholder = 'Search...',
  pageSize = 10,
  totalCount,
  page = 1,
  onPageChange,
  isLoading = false,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(true);

  const filteredData = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    const base = trimmed
      ? data.filter((row) =>
          columns.some((col) => {
            const val = row[col.key as keyof T];
            return val !== null && val !== undefined && String(val).toLowerCase().includes(trimmed);
          }),
        )
      : data;

    if (!sortKey) return base;
    return [...base].sort((a, b) => {
      const aVal = String(a[sortKey as keyof T] ?? '');
      const bVal = String(b[sortKey as keyof T] ?? '');
      return sortAsc ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  }, [columns, data, query, sortAsc, sortKey]);

  const total = totalCount ?? filteredData.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  return (
    <View className="gap-3">
      {searchPlaceholder ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          className="border-divider rounded-xl border bg-surface px-3 py-2 text-sm text-foreground"
        />
      ) : null}

      {isLoading ? (
        <View className="items-center justify-center py-8">
          <ActivityIndicator />
        </View>
      ) : filteredData.length === 0 ? (
        <AppEmptyState
          title="No records found"
          description={
            query ? 'Try adjusting your search query.' : 'There are no items to display.'
          }
        />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="border-divider min-w-full overflow-hidden rounded-xl border bg-surface">
            <View className="border-divider flex-row border-b bg-surface/80 px-3 py-2.5">
              {columns.map((col) => {
                const colKey = String(col.key);
                const isSorted = sortKey === colKey;
                return (
                  <Pressable
                    key={colKey}
                    disabled={!col.sortable}
                    onPress={() => col.sortable && handleSort(colKey)}
                    className="min-w-28 flex-1 pr-3"
                  >
                    <Text className="text-xs font-semibold tracking-wide text-muted uppercase">
                      {col.header}
                      {isSorted ? (sortAsc ? ' ↑' : ' ↓') : ''}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredData.map((row) => (
              <View
                key={String(row[keyField])}
                className="border-divider/60 flex-row border-b px-3 py-2.5 last:border-b-0"
              >
                {columns.map((col) => (
                  <View key={String(col.key)} className="min-w-28 flex-1 pr-3">
                    <Text className="text-sm text-foreground" numberOfLines={2}>
                      {String(row[col.key as keyof T] ?? '—')}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      )}

      {onPageChange && totalPages > 1 ? (
        <View className="flex-row items-center justify-between pt-1">
          <Button
            size="sm"
            variant="tertiary"
            isDisabled={page <= 1}
            onPress={() => onPageChange(Math.max(1, page - 1))}
          >
            Previous
          </Button>
          <Text className="text-xs text-muted">
            Page {page} of {totalPages}
          </Text>
          <Button
            size="sm"
            variant="tertiary"
            isDisabled={page >= totalPages}
            onPress={() => onPageChange(Math.min(totalPages, page + 1))}
          >
            Next
          </Button>
        </View>
      ) : null}
    </View>
  );
}
