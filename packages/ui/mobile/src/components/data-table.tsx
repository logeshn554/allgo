import { useMemo, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import type { DataTableProps } from '@org/app-core';
import { Button } from 'heroui-native/button';
import { AppEmptyState } from './app-empty-state';

/**
 * Mobile card-list data table with search, pagination, and empty state.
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

  const filteredData = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return data;
    return data.filter((row) =>
      columns.some((col) => {
        const val = row[col.key as keyof T];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(trimmed);
      }),
    );
  }, [columns, data, query]);

  const total = totalCount ?? filteredData.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <View className="gap-3">
      {searchPlaceholder ? (
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={searchPlaceholder}
          accessibilityLabel={searchPlaceholder}
          className="border-divider min-h-11 rounded-xl border bg-surface px-3 py-2 text-sm text-foreground"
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
        <View className="gap-2">
          {filteredData.map((row) => (
            <View
              key={String(row[keyField])}
              className="border-divider gap-1.5 rounded-xl border bg-surface p-3.5"
            >
              {columns.map((col) => (
                <View key={String(col.key)} className="flex-row items-center justify-between gap-3">
                  <Text className="text-xs font-medium text-muted">{col.header}</Text>
                  <Text className="flex-1 text-right text-sm text-foreground" numberOfLines={2}>
                    {String(row[col.key as keyof T] ?? '—')}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </View>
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
