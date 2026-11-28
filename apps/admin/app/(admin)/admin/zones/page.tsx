'use client';

import { AdminDataView } from '@/components/common/AdminDataView';
import { CreateZoneModal } from '@/components/zones/CreateZoneModal';
import { ServiceabilitySimulator } from '@/components/zones/ServiceabilitySimulator';
import { ZoneSurgeModal } from '@/components/zones/ZoneSurgeModal';
import { ZonesMetrics } from '@/components/zones/ZonesMetrics';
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
} from '@allgo/ui';
import { Add01Icon, FlashIcon, MoreVerticalIcon, ViewIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { ColumnDef } from '@tanstack/react-table';
import type React from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';

const ZONE_STATUS_ITEMS = {
  ALL: 'All Zones',
  ACTIVE: 'Active Only',
  INACTIVE: 'Inactive Only',
};

const SURGE_FILTER_ITEMS = {
  ALL: 'All Surge States',
  SURGE_ACTIVE: 'Surge Active',
  STANDARD: 'Standard (1.0x)',
};

export default function ServiceZonesPage() {
  const [zones, setZones] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [surgeFilter, setSurgeFilter] = useState('ALL');
  const [inspectZone, setInspectZone] = useState<any | null>(null);

  const [selectedZoneForSurge, setSelectedZoneForSurge] = useState<any | null>(null);
  const [surgeMultiplier, setSurgeMultiplier] = useState(1.5);
  const [surgeReason, setSurgeReason] = useState('');
  const [isSurgeActive, setIsSurgeActive] = useState(true);
  const [isSavingSurge, setIsSavingSurge] = useState(false);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newZoneName, setNewZoneName] = useState('');
  const [newZoneCode, setNewZoneCode] = useState('');
  const [newZonePolygon, setNewZonePolygon] = useState(
    JSON.stringify(
      {
        type: 'Polygon',
        coordinates: [
          [
            [80.2, 13.07],
            [80.25, 13.07],
            [80.25, 13.12],
            [80.2, 13.12],
            [80.2, 13.07],
          ],
        ],
      },
      null,
      2,
    ),
  );
  const [isCreatingZone, setIsCreatingZone] = useState(false);

  const [showSimulator, setShowSimulator] = useState(false);
  const [simLat, setSimLat] = useState('13.0850');
  const [simLng, setSimLng] = useState('80.2150');
  const [simVertical, setSimVertical] = useState('FOOD');
  const [simResult, setSimResult] = useState<any | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);

  const fetchZones = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const data = await adminApi.listZones();
      setZones(data);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Failed to load service zones');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchZones();
  }, [fetchZones]);

  const handleOpenSurgeModal = useCallback((zone: any) => {
    setSelectedZoneForSurge(zone);
    const foodSetting = zone.service_settings?.find((s: any) => s.verticalType === 'FOOD');
    setSurgeMultiplier(foodSetting?.surgeMultiplier ? Number(foodSetting.surgeMultiplier) : 1.5);
    setIsSurgeActive(foodSetting?.isSurgeActive ?? true);
    setSurgeReason(foodSetting?.surgeReason || '');
  }, []);

  const handleSaveSurge = async () => {
    if (!selectedZoneForSurge) return;
    if (!surgeReason.trim()) {
      alert('A valid operational reason is required for surge pricing changes');
      return;
    }
    setIsSavingSurge(true);
    try {
      await adminApi.updateZoneSurge(selectedZoneForSurge.id, {
        surgeMultiplier: Number(surgeMultiplier),
        isSurgeActive,
        reason: surgeReason.trim(),
        verticalType: 'FOOD',
      });
      setSuccessMessage(`Surge pricing successfully updated for ${selectedZoneForSurge.name}`);
      setSelectedZoneForSurge(null);
      await fetchZones();
    } catch (err: any) {
      alert(`Error updating surge: ${err.message}`);
    } finally {
      setIsSavingSurge(false);
    }
  };

  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingZone(true);
    try {
      let parsedPolygon: unknown;
      try {
        parsedPolygon = JSON.parse(newZonePolygon);
      } catch {
        alert('Invalid GeoJSON syntax for polygon boundary');
        setIsCreatingZone(false);
        return;
      }
      await adminApi.createZone({
        name: newZoneName.trim(),
        code: newZoneCode.trim().toUpperCase(),
        cityId: '20000000-0000-0000-0000-000000000001',
        polygonGeoJson: parsedPolygon,
        serviceSettings: [
          {
            verticalType: 'FOOD',
            isServiceEnabled: true,
            minOrderValueInr: 99.0,
            baseDeliveryFeeInr: 35.0,
            perKmFeeInr: 12.0,
            freeDeliveryDistanceKm: 3.0,
            maxServiceRadiusKm: 15.0,
            priority: 5,
          },
          {
            verticalType: 'GROCERY',
            isServiceEnabled: true,
            minOrderValueInr: 149.0,
            baseDeliveryFeeInr: 30.0,
            perKmFeeInr: 10.0,
            freeDeliveryDistanceKm: 2.5,
            maxServiceRadiusKm: 10.0,
            priority: 5,
          },
        ],
      });
      setShowCreateModal(false);
      setNewZoneName('');
      setNewZoneCode('');
      setSuccessMessage('New service zone successfully created');
      await fetchZones();
    } catch (err: any) {
      alert(`Failed to create zone: ${err.message}`);
    } finally {
      setIsCreatingZone(false);
    }
  };

  const handleRunSimulator = async () => {
    setIsSimulating(true);
    setSimResult(null);
    try {
      const lat = Number.parseFloat(simLat);
      const lng = Number.parseFloat(simLng);
      const res = await adminApi.testServiceability(lat, lng, simVertical);
      setSimResult(res);
    } catch (err: any) {
      alert(`Simulator error: ${err.message}`);
    } finally {
      setIsSimulating(false);
    }
  };

  const totalZones = zones.length;
  const activeZones = zones.filter((z) => z.is_active).length;
  const surgeActiveCount = zones.filter((z) =>
    z.service_settings?.some((s: any) => s.isSurgeActive && s.surgeMultiplier > 1.0),
  ).length;

  const filteredZones = useMemo(
    () =>
      zones.filter((z) => {
        if (statusFilter === 'ACTIVE' && !z.is_active) return false;
        if (statusFilter === 'INACTIVE' && z.is_active) return false;
        const food = z.service_settings?.find((s: any) => s.verticalType === 'FOOD');
        const isSurge = Boolean(food?.isSurgeActive && food?.surgeMultiplier > 1.0);
        if (surgeFilter === 'SURGE_ACTIVE' && !isSurge) return false;
        if (surgeFilter === 'STANDARD' && isSurge) return false;
        return true;
      }),
    [zones, statusFilter, surgeFilter],
  );

  const columns = useMemo<ColumnDef<any>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Zone Name & Code',
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">{row.original.name}</div>
            <div className="text-xs text-muted-foreground font-mono">{row.original.code}</div>
          </div>
        ),
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ row }) => (
          <Badge variant={row.original.is_active ? 'default' : 'secondary'}>
            {row.original.is_active ? 'ACTIVE' : 'INACTIVE'}
          </Badge>
        ),
      },
      {
        accessorKey: 'area_sq_km',
        header: 'Area',
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.area_sq_km
              ? `${Number.parseFloat(row.original.area_sq_km).toFixed(1)} km²`
              : 'Polygon'}
          </span>
        ),
      },
      {
        id: 'food_settings',
        header: 'Food Settings',
        cell: ({ row }) => {
          const food = row.original.service_settings?.find((s: any) => s.verticalType === 'FOOD');
          return food ? (
            <div className="text-sm">
              <div>
                Min ₹{food.minOrderValueInr} • Base ₹{food.baseDeliveryFeeInr}
              </div>
              <div className="text-xs text-muted-foreground">
                Free up to {food.freeDeliveryDistanceKm} km
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground text-sm">Disabled</span>
          );
        },
      },
      {
        id: 'grocery_settings',
        header: 'Grocery Settings',
        cell: ({ row }) => {
          const grocery = row.original.service_settings?.find(
            (s: any) => s.verticalType === 'GROCERY',
          );
          return grocery ? (
            <div className="text-sm">
              <div>
                Min ₹{grocery.minOrderValueInr} • Base ₹{grocery.baseDeliveryFeeInr}
              </div>
              <div className="text-xs text-muted-foreground">
                Free up to {grocery.freeDeliveryDistanceKm} km
              </div>
            </div>
          ) : (
            <span className="text-muted-foreground text-sm">Disabled</span>
          );
        },
      },
      {
        id: 'surge',
        header: 'Surge Multiplier',
        cell: ({ row }) => {
          const food = row.original.service_settings?.find((s: any) => s.verticalType === 'FOOD');
          const isSurge = food?.isSurgeActive && food?.surgeMultiplier > 1.0;
          return isSurge ? (
            <Badge
              variant="destructive"
              className="bg-destructive/15 text-destructive border-destructive/20"
            >
              {food.surgeMultiplier}x Active
            </Badge>
          ) : (
            <span className="text-muted-foreground text-sm">1.0x (Standard)</span>
          );
        },
      },
      {
        id: 'actions',
        header: () => <div className="text-end">Actions</div>,
        cell: ({ row }) => {
          const zone = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setInspectZone(zone)}
              >
                <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-3.5" />
                <span>View</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" />}>
                  <HugeiconsIcon icon={MoreVerticalIcon} strokeWidth={2} className="size-4" />
                  <span className="sr-only">Zone actions</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setInspectZone(zone)}>
                    <HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="size-4" />
                    Inspect Zone Config
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => handleOpenSurgeModal(zone)}>
                    <HugeiconsIcon icon={FlashIcon} strokeWidth={2} className="size-4" />
                    Surge Control
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [handleOpenSurgeModal],
  );

  return (
    <AdminDataView
      title="Service Zones & Geofencing Control"
      subtitle="PostGIS spatial boundaries, vertical serviceability toggles, dynamic pricing and surge controls."
      onRefresh={() => void fetchZones()}
      refreshLabel="Refresh Zones"
      headerActions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowSimulator(!showSimulator)}>
            {showSimulator ? 'Hide Simulator' : 'Test Serviceability'}
          </Button>
          <Button size="sm" onClick={() => setShowCreateModal(true)} className="gap-1.5">
            <HugeiconsIcon icon={Add01Icon} strokeWidth={2} className="size-4" />
            <span>New Service Zone</span>
          </Button>
        </div>
      }
      summary={
        <div className="space-y-4">
          {successMessage && (
            <div className="p-4 rounded-lg bg-primary/10 text-primary border border-primary/20 flex justify-between items-center text-sm">
              <span>Success: {successMessage}</span>
              <Button variant="ghost" size="sm" onClick={() => setSuccessMessage(null)}>
                Dismiss
              </Button>
            </div>
          )}
          <ZonesMetrics
            totalZones={totalZones}
            activeZones={activeZones}
            surgeActiveCount={surgeActiveCount}
          />
          <ServiceabilitySimulator
            showSimulator={showSimulator}
            simLat={simLat}
            setSimLat={setSimLat}
            simLng={simLng}
            setSimLng={setSimLng}
            simVertical={simVertical}
            setSimVertical={setSimVertical}
            simResult={simResult}
            isSimulating={isSimulating}
            handleRunSimulator={handleRunSimulator}
          />
        </div>
      }
      data={filteredZones}
      columns={columns}
      loading={isLoading}
      error={errorMessage}
      emptyMessage="No service zones found matching criteria."
      itemLabel="zones"
      searchPlaceholder="Search zone name or code..."
      searchPredicate={(z, q) =>
        (z.name || '').toLowerCase().includes(q) || (z.code || '').toLowerCase().includes(q)
      }
      filters={[
        {
          key: 'status',
          value: statusFilter,
          items: ZONE_STATUS_ITEMS,
          onChange: (val) => setStatusFilter(val || 'ALL'),
          placeholder: 'All Zones',
          widthClassName: 'w-full sm:w-[160px]',
        },
        {
          key: 'surge',
          value: surgeFilter,
          items: SURGE_FILTER_ITEMS,
          onChange: (val) => setSurgeFilter(val || 'ALL'),
          placeholder: 'All Surge States',
          widthClassName: 'w-full sm:w-[175px]',
        },
      ]}
    >
      {/* Zone Detail Sheet */}
      <Sheet open={Boolean(inspectZone)} onOpenChange={(open) => !open && setInspectZone(null)}>
        <SheetContent side="right" className="sm:max-w-lg overflow-y-auto">
          {inspectZone && (
            <>
              <SheetHeader>
                <SheetTitle>{inspectZone.name}</SheetTitle>
                <SheetDescription>
                  Zone Code: <span className="font-mono">{inspectZone.code}</span>
                </SheetDescription>
              </SheetHeader>
              <div className="px-6 space-y-5 text-sm">
                <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50 border border-border">
                  <span className="text-muted-foreground">Zone Status</span>
                  <Badge variant={inspectZone.is_active ? 'default' : 'secondary'}>
                    {inspectZone.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Area</div>
                    <div className="font-medium mt-0.5">
                      {inspectZone.area_sq_km
                        ? `${Number.parseFloat(inspectZone.area_sq_km).toFixed(1)} km²`
                        : 'Polygon'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Zone ID</div>
                    <div className="font-mono text-xs mt-1 truncate">{inspectZone.id}</div>
                  </div>
                </div>
                <Separator />
                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase text-muted-foreground">
                    Vertical Service Settings
                  </div>
                  {(inspectZone.service_settings || []).length === 0 ? (
                    <div className="text-xs text-muted-foreground">No vertical settings found.</div>
                  ) : (
                    inspectZone.service_settings.map((s: any) => (
                      <div
                        key={s.verticalType}
                        className="p-3 rounded-lg border border-border bg-card space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{s.verticalType}</span>
                          <Badge variant={s.isServiceEnabled ? 'default' : 'secondary'}>
                            {s.isServiceEnabled ? 'ENABLED' : 'DISABLED'}
                          </Badge>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Min Order: ₹{s.minOrderValueInr} • Base Fee: ₹{s.baseDeliveryFeeInr} • Per
                          KM: ₹{s.perKmFeeInr}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Free Delivery: {s.freeDeliveryDistanceKm} km • Max Radius:{' '}
                          {s.maxServiceRadiusKm} km
                        </div>
                        {s.isSurgeActive && s.surgeMultiplier > 1.0 && (
                          <div className="text-xs text-destructive font-medium">
                            Surge: {s.surgeMultiplier}x ({s.surgeReason || 'Active'})
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
              <SheetFooter className="border-t border-border mt-6 pt-4">
                <Button onClick={() => handleOpenSurgeModal(inspectZone)}>Manage Surge</Button>
              </SheetFooter>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ZoneSurgeModal
        selectedZoneForSurge={selectedZoneForSurge}
        isSurgeActive={isSurgeActive}
        setIsSurgeActive={setIsSurgeActive}
        surgeMultiplier={surgeMultiplier}
        setSurgeMultiplier={setSurgeMultiplier}
        surgeReason={surgeReason}
        setSurgeReason={setSurgeReason}
        onClose={() => setSelectedZoneForSurge(null)}
        onSaveSurge={handleSaveSurge}
        isSavingSurge={isSavingSurge}
      />

      <CreateZoneModal
        showCreateModal={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        newZoneName={newZoneName}
        setNewZoneName={setNewZoneName}
        newZoneCode={newZoneCode}
        setNewZoneCode={setNewZoneCode}
        newZonePolygon={newZonePolygon}
        setNewZonePolygon={setNewZonePolygon}
        isCreatingZone={isCreatingZone}
        handleCreateZone={handleCreateZone}
      />
    </AdminDataView>
  );
}
