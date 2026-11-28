'use client';

import type { CatalogProduct } from '@/components/catalog/CatalogProductsTable';
import { CatalogRejectModal } from '@/components/catalog/CatalogRejectModal';
import { AdminDataView } from '@/components/common/AdminDataView';
import { adminApi } from '@/lib/api-client';
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Separator,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  StatusBadge,
} from '@allgo/ui';
import {
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  MoreVerticalIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useState } from 'react';

const DIETARY_FILTER_ITEMS = {
  ALL: 'All Dietary Types',
  VEG: 'Vegetarian Only',
  NON_VEG: 'Non-Vegetarian Only',
};

export default function CatalogModerationPage() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dietaryFilter, setDietaryFilter] = useState('ALL');
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [inspectProduct, setInspectProduct] = useState<CatalogProduct | null>(null);
  const [rejectModalProduct, setRejectModalProduct] = useState<CatalogProduct | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listCatalogProducts(statusFilter);
      setProducts(data.items || []);
      setTotal(data.total || 0);
    } catch (err: any) {
      setError(err.message || 'Failed to load catalog products');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleApprove = useCallback(
    async (product: CatalogProduct) => {
      setError(null);
      setSuccessMsg(null);
      try {
        await adminApi.moderateProduct(product.id, 'APPROVED');
        setSuccessMsg(`Product "${product.name}" approved successfully!`);
        setInspectProduct(null);
        await loadProducts();
      } catch (err: any) {
        setError(err.message || 'Failed to approve product');
      }
    },
    [loadProducts],
  );

  async function handleConfirmReject() {
    if (!rejectModalProduct) return;
    if (!rejectionReason.trim()) {
      setError('A mandatory rejection reason is required for audit compliance.');
      return;
    }

    setIsSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await adminApi.moderateProduct(rejectModalProduct.id, 'REJECTED', rejectionReason.trim());
      setSuccessMsg(`Product "${rejectModalProduct.name}" rejected.`);
      setRejectModalProduct(null);
      setInspectProduct(null);
      setRejectionReason('');
      await loadProducts();
    } catch (err: any) {
      setError(err.message || 'Failed to reject product');
    } finally {
      setIsSubmitting(false);
    }
  }

  const filteredProducts = useMemo(() => {
    if (dietaryFilter === 'ALL') return products;
    return products.filter((p) => {
      const isVeg = Boolean(p.isVeg ?? p.is_veg ?? false);
      return dietaryFilter === 'VEG' ? isVeg : !isVeg;
    });
  }, [products, dietaryFilter]);

  const statusFilterItems = useMemo(
    () => ({
      ALL: `All Items (${total})`,
      PENDING_REVIEW: 'Pending Review',
      APPROVED: 'Approved & Live',
      REJECTED: 'Rejected',
    }),
    [total],
  );

  const columns = useMemo<ColumnDef<CatalogProduct>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Item Details',
        cell: ({ row }) => {
          const p = row.original;
          const isVeg = Boolean(p.isVeg ?? p.is_veg ?? false);
          return (
            <div>
              <div className="flex items-center gap-2">
                <span
                  className={`size-2.5 rounded-full shrink-0 ${isVeg ? 'bg-primary' : 'bg-amber-800'}`}
                />
                <span className="font-semibold text-foreground">{p.name}</span>
              </div>
              {p.description && (
                <div className="text-xs text-muted-foreground mt-0.5 max-w-[240px] truncate">
                  {p.description}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'category_merchant',
        header: 'Category & Merchant',
        cell: ({ row }) => {
          const p = row.original;
          const category = p.categoryName || p.category_name || 'General';
          const merchant =
            p.businessName || p.business_name || p.outletName || p.outlet_name || 'Outlet';
          return (
            <div>
              <div className="font-medium text-foreground">{category}</div>
              <div className="text-xs text-muted-foreground">{merchant}</div>
            </div>
          );
        },
      },
      {
        id: 'pricing',
        header: 'Pricing',
        cell: ({ row }) => {
          const p = row.original;
          const basePrice = Number(p.basePriceInr ?? p.base_price_inr ?? 0);
          const salePrice =
            p.salePriceInr != null
              ? Number(p.salePriceInr)
              : p.sale_price_inr != null
                ? Number(p.sale_price_inr)
                : null;
          return (
            <div>
              <div className="font-semibold text-foreground">
                ₹{salePrice != null ? salePrice.toFixed(2) : basePrice.toFixed(2)}
              </div>
              {salePrice != null && salePrice < basePrice && (
                <div className="text-xs text-muted-foreground line-through">
                  ₹{basePrice.toFixed(2)}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'dietary_stock',
        header: 'Dietary & Stock',
        cell: ({ row }) => {
          const p = row.original;
          const stock = p.stockQuantity ?? p.stock_quantity ?? 0;
          const flags = Array.isArray(p.dietaryFlags)
            ? p.dietaryFlags
            : Array.isArray(p.dietary_flags)
              ? p.dietary_flags
              : [];
          return (
            <div>
              <div className="text-xs text-foreground font-medium">Stock: {stock}</div>
              {flags.length > 0 && (
                <div className="flex gap-1 mt-1 flex-wrap">
                  {flags.map((flag: string) => (
                    <Badge key={flag} variant="secondary" className="text-[10px] px-1.5 py-0">
                      {flag}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const p = row.original;
          const adminStatus = p.adminStatus || p.admin_status || 'PENDING_REVIEW';
          const rejection = p.rejectionReason || p.rejection_reason;
          return (
            <div>
              <StatusBadge status={adminStatus} />
              {adminStatus === 'REJECTED' && rejection && (
                <div className="text-[11px] text-destructive mt-1 max-w-[160px] truncate">
                  {rejection}
                </div>
              )}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const p = row.original;
          const adminStatus = p.adminStatus || p.admin_status || 'PENDING_REVIEW';
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setInspectProduct(p)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">Product actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setInspectProduct(p)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Inspect Product
                  </DropdownMenuItem>
                  {adminStatus !== 'APPROVED' && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => void handleApprove(p)}>
                        <HugeiconsIcon
                          icon={CheckmarkCircle02Icon}
                          strokeWidth={2}
                          className="size-4 text-primary"
                        />
                        Approve Product
                      </DropdownMenuItem>
                    </>
                  )}
                  {adminStatus !== 'REJECTED' && (
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        setRejectModalProduct(p);
                        setRejectionReason('');
                      }}
                    >
                      <HugeiconsIcon icon={CancelCircleIcon} strokeWidth={2} className="size-4" />
                      Reject Product
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [handleApprove],
  );

  const inspectBasePrice = inspectProduct
    ? Number(inspectProduct.basePriceInr ?? inspectProduct.base_price_inr ?? 0)
    : 0;
  const inspectSalePrice =
    inspectProduct?.salePriceInr != null
      ? Number(inspectProduct.salePriceInr)
      : inspectProduct?.sale_price_inr != null
        ? Number(inspectProduct.sale_price_inr)
        : null;
  const inspectStatus =
    inspectProduct?.adminStatus || inspectProduct?.admin_status || 'PENDING_REVIEW';
  const inspectIsVeg = Boolean(inspectProduct?.isVeg ?? inspectProduct?.is_veg ?? false);
  const inspectFlags = Array.isArray(inspectProduct?.dietaryFlags)
    ? inspectProduct.dietaryFlags
    : Array.isArray(inspectProduct?.dietary_flags)
      ? inspectProduct.dietary_flags
      : [];

  return (
    <AdminDataView
      title="Catalog & Food Menu Moderation"
      subtitle="Inspect restaurant dishes and grocery products submitted by merchants, verify pricing, dietary tags, and enforce safety standards."
      onRefresh={() => void loadProducts()}
      refreshLabel="Refresh Catalog"
      summary={
        successMsg ? (
          <div className="p-4 rounded-lg bg-primary/10 text-primary border border-primary/20 text-sm flex items-center justify-between">
            <span>{successMsg}</span>
            <Button variant="ghost" size="sm" onClick={() => setSuccessMsg(null)}>
              Dismiss
            </Button>
          </div>
        ) : null
      }
      data={filteredProducts}
      columns={columns}
      loading={loading}
      error={error}
      emptyMessage="No catalog products found matching filter criteria."
      itemLabel="products"
      searchPlaceholder="Search by dish name, category, or merchant..."
      searchPredicate={(p, q) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.categoryName || p.category_name || '').toLowerCase().includes(q) ||
        (p.businessName || p.business_name || p.outletName || p.outlet_name || '')
          .toLowerCase()
          .includes(q)
      }
      filters={[
        {
          key: 'status',
          value: statusFilter,
          items: statusFilterItems,
          onChange: (val) => setStatusFilter(val || 'ALL'),
          placeholder: 'All Items',
          widthClassName: 'w-full sm:w-[190px]',
        },
        {
          key: 'dietary',
          value: dietaryFilter,
          items: DIETARY_FILTER_ITEMS,
          onChange: (val) => setDietaryFilter(val || 'ALL'),
          placeholder: 'All Dietary Types',
          widthClassName: 'w-full sm:w-[180px]',
        },
      ]}
    >
      {/* Product Detail Sheet */}
      <Sheet
        open={Boolean(inspectProduct)}
        onOpenChange={(open) => !open && setInspectProduct(null)}
      >
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {inspectProduct && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <span
                    className={`size-3 rounded-full shrink-0 ${inspectIsVeg ? 'bg-primary' : 'bg-amber-800'}`}
                  />
                  <SheetTitle>{inspectProduct.name}</SheetTitle>
                </div>
                <SheetDescription>
                  Product ID: <span className="font-mono">{inspectProduct.id}</span>
                </SheetDescription>
              </SheetHeader>

              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Moderation Status</span>
                  <StatusBadge status={inspectStatus} />
                </div>

                {inspectProduct.description && (
                  <div className="space-y-1">
                    <div className="text-xs font-medium text-muted-foreground uppercase">
                      Description
                    </div>
                    <p className="text-foreground leading-relaxed">{inspectProduct.description}</p>
                  </div>
                )}

                <Separator />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Merchant / Outlet</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {inspectProduct.businessName ||
                        inspectProduct.business_name ||
                        inspectProduct.outletName ||
                        inspectProduct.outlet_name ||
                        'Outlet'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Category</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {inspectProduct.categoryName || inspectProduct.category_name || 'General'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Base Price</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      ₹{inspectBasePrice.toFixed(2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Sale Price</div>
                    <div className="font-semibold text-foreground mt-0.5">
                      {inspectSalePrice != null ? `₹${inspectSalePrice.toFixed(2)}` : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Stock Quantity</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {inspectProduct.stockQuantity ?? inspectProduct.stock_quantity ?? 0} units
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Prep Time</div>
                    <div className="font-medium text-foreground mt-0.5">
                      {inspectProduct.preparationTimeMinutes ??
                        inspectProduct.preparation_time_minutes ??
                        '—'}{' '}
                      mins
                    </div>
                  </div>
                </div>

                {inspectFlags.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs text-muted-foreground">Dietary Flags</div>
                    <div className="flex flex-wrap gap-1.5">
                      {inspectFlags.map((flag: string) => (
                        <Badge key={flag} variant="secondary">
                          {flag}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {(inspectProduct.rejectionReason || inspectProduct.rejection_reason) && (
                  <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs">
                    <div className="font-semibold mb-1">Rejection Reason</div>
                    <div>{inspectProduct.rejectionReason || inspectProduct.rejection_reason}</div>
                  </div>
                )}
              </div>

              <SheetFooter className="flex-row gap-2 sm:justify-end border-t border-border mt-6 pt-4">
                {inspectStatus !== 'REJECTED' && (
                  <Button
                    variant="destructive"
                    onClick={() => {
                      setRejectModalProduct(inspectProduct);
                      setRejectionReason('');
                    }}
                  >
                    Reject Product
                  </Button>
                )}
                {inspectStatus !== 'APPROVED' && (
                  <Button onClick={() => void handleApprove(inspectProduct)}>
                    Approve Product
                  </Button>
                )}
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <CatalogRejectModal
        product={rejectModalProduct}
        rejectionReason={rejectionReason}
        setRejectionReason={setRejectionReason}
        isSubmitting={isSubmitting}
        onClose={() => setRejectModalProduct(null)}
        onConfirm={handleConfirmReject}
      />
    </AdminDataView>
  );
}
