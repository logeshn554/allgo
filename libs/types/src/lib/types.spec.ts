import { describe, expectTypeOf, it } from 'vitest';
import type {
  ApiErrorResponse,
  AuthUser,
  OrderSummary,
  PaginatedResponse,
  ProductSummary,
} from '../index';

describe('@org/types', () => {
  it('defines coherent commerce and API response contracts', () => {
    expectTypeOf<AuthUser['role']>().toEqualTypeOf<'CUSTOMER' | 'MERCHANT' | 'DRIVER' | 'ADMIN'>();
    expectTypeOf<PaginatedResponse<ProductSummary>['items']>().toEqualTypeOf<ProductSummary[]>();
    expectTypeOf<OrderSummary['totalCents']>().toEqualTypeOf<number>();
    expectTypeOf<ApiErrorResponse['statusCode']>().toEqualTypeOf<number>();
  });
});
