import type { OrderFilterInput, ProductFilterInput } from '@org/validation';

export const queryKeys = {
  auth: {
    all: ['auth'] as const,
    me: () => ['auth', 'me'] as const,
  },
  users: {
    all: ['users'] as const,
    detail: (id: string) => ['users', 'detail', id] as const,
  },
  merchants: {
    all: ['merchants'] as const,
    list: () => ['merchants', 'list'] as const,
    detail: (id: string) => ['merchants', 'detail', id] as const,
  },
  products: {
    all: ['products'] as const,
    list: (filters?: Partial<ProductFilterInput>) => ['products', 'list', filters ?? {}] as const,
    detail: (id: string) => ['products', 'detail', id] as const,
  },
  orders: {
    all: ['orders'] as const,
    list: (filters?: Partial<OrderFilterInput>) => ['orders', 'list', filters ?? {}] as const,
    detail: (id: string) => ['orders', 'detail', id] as const,
  },
} as const;
