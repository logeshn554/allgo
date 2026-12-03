'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Chip, Form, Label, Modal, TextArea, TextField, Tooltip } from '@heroui/react';
import {
  AdminDataTable,
  AdminIcon,
  AppButton,
  AppInput,
  AppSelect,
  appToast,
  type AdminDataTableColumn,
} from '@org/ui-web';
import type {
  AdminSettingsPayload,
  MerchantPlanRow,
  PlatformSettingRow,
  RideCategoryRow,
} from '../../../lib/admin-types';
import { adminApi } from '../../../lib/auth';

const CATEGORY_OPTIONS = [
  { value: 'pricing', label: 'Pricing' },
  { value: 'commission', label: 'Commission' },
  { value: 'tax', label: 'Tax' },
  { value: 'payments', label: 'Payments' },
  { value: 'sms', label: 'SMS' },
  { value: 'compliance', label: 'Compliance' },
];

export function AdminSettingsClient({
  initialSettings,
  initialPlans,
}: {
  initialSettings: AdminSettingsPayload | null;
  initialPlans: MerchantPlanRow[] | null;
}) {
  const [settingsData, setSettingsData] = useState<AdminSettingsPayload | null>(initialSettings);
  const [plans, setPlans] = useState<MerchantPlanRow[] | null>(initialPlans);
  const [searchKeys, setSearchKeys] = useState('');

  const [settingModalOpen, setSettingModalOpen] = useState(false);
  const [settingKey, setSettingKey] = useState('default_commission');
  const [settingCategory, setSettingCategory] = useState('commission');
  const [settingValueJson, setSettingValueJson] = useState('{"percent": 15}');
  const [savingSetting, setSavingSetting] = useState(false);

  const reloadAll = useCallback(async () => {
    const [s, p] = await Promise.all([
      adminApi.get<AdminSettingsPayload>('/admin/settings'),
      adminApi.get<MerchantPlanRow[]>('/admin/subscriptions/plans'),
    ]);
    setSettingsData(s);
    setPlans(p);
  }, []);

  useEffect(() => {
    if (initialSettings !== null && initialPlans !== null) {
      setSettingsData(initialSettings);
      setPlans(initialPlans);
      return;
    }
    void reloadAll().catch(() => {
      setSettingsData({ settings: [], rideCategories: [] });
      setPlans([]);
    });
  }, [initialSettings, initialPlans, reloadAll]);

  async function handleSaveSetting(e: FormEvent) {
    e.preventDefault();
    setSavingSetting(true);
    try {
      const parsedValue = JSON.parse(settingValueJson) as Record<string, unknown>;
      await adminApi.request(`/admin/settings/${encodeURIComponent(settingKey.trim())}`, {
        method: 'PUT',
        body: JSON.stringify({
          category: settingCategory,
          value: parsedValue,
        }),
      });
      setSettingModalOpen(false);
      appToast.success('Setting saved', `Updated ${settingKey.trim()}.`);
      await reloadAll();
    } catch (err) {
      appToast.danger(
        'Save failed',
        err instanceof Error ? err.message : 'Provide valid JSON for the setting value.',
      );
    } finally {
      setSavingSetting(false);
    }
  }

  const filteredSettings = useMemo(() => {
    if (!settingsData) return null;
    const term = searchKeys.trim().toLowerCase();
    if (!term) return settingsData.settings;
    return settingsData.settings.filter((s) =>
      [s.key, s.category, JSON.stringify(s.value)].join(' ').toLowerCase().includes(term),
    );
  }, [settingsData, searchKeys]);

  const planColumns: AdminDataTableColumn<MerchantPlanRow>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Plan',
        allowsSorting: true,
        sortValue: (plan) => plan.name.toLowerCase(),
        cell: (plan) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{plan.name}</span>
            <span className="text-xs text-muted">
              {plan.maxStores} stores · {plan.maxProducts} products · {plan.maxMonthlyOrders}{' '}
              orders/mo
            </span>
          </div>
        ),
      },
      {
        id: 'tier',
        header: 'Tier',
        allowsSorting: true,
        sortValue: (plan) => plan.tier,
        cell: (plan) => (
          <Chip size="sm" variant="soft" color={plan.isActive ? 'success' : 'default'}>
            <Chip.Label className="capitalize">{plan.tier}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'monthlyPrice',
        header: 'Monthly',
        align: 'end',
        allowsSorting: true,
        sortValue: (plan) => Number(plan.monthlyPrice) || 0,
        cell: (plan) => (
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {plan.currency} {plan.monthlyPrice}
          </span>
        ),
      },
    ],
    [],
  );

  const categoryColumns: AdminDataTableColumn<RideCategoryRow>[] = useMemo(
    () => [
      {
        id: 'name',
        header: 'Category',
        allowsSorting: true,
        sortValue: (cat) => cat.name.toLowerCase(),
        cell: (cat) => (
          <div className="flex flex-col">
            <span className="text-sm font-medium text-foreground">{cat.name}</span>
            <span className="text-xs text-muted">
              Base {cat.currency} {cat.baseFare} · {cat.perKmRate}/km · Commission{' '}
              {cat.platformCommissionPercent}%
            </span>
          </div>
        ),
      },
      {
        id: 'code',
        header: 'Code',
        allowsSorting: true,
        sortValue: (cat) => cat.code,
        cell: (cat) => (
          <Chip size="sm" variant="soft" color={cat.isActive ? 'success' : 'default'}>
            <Chip.Label>{cat.code}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'minimumFare',
        header: 'Min Fare',
        align: 'end',
        allowsSorting: true,
        sortValue: (cat) => Number(cat.minimumFare) || 0,
        cell: (cat) => (
          <span className="text-sm font-semibold text-foreground tabular-nums">
            {cat.currency} {cat.minimumFare}
          </span>
        ),
      },
    ],
    [],
  );

  const configColumns: AdminDataTableColumn<PlatformSettingRow>[] = useMemo(
    () => [
      {
        id: 'key',
        header: 'Key',
        allowsSorting: true,
        sortValue: (entry) => entry.key,
        cell: (entry) => (
          <span className="font-mono text-xs font-semibold text-foreground">{entry.key}</span>
        ),
      },
      {
        id: 'category',
        header: 'Category',
        allowsSorting: true,
        sortValue: (entry) => entry.category,
        cell: (entry) => (
          <Chip size="sm" variant="soft">
            <Chip.Label className="capitalize">{entry.category}</Chip.Label>
          </Chip>
        ),
      },
      {
        id: 'value',
        header: 'JSON Value',
        cell: (entry) => (
          <code className="rounded-lg bg-surface-secondary px-2.5 py-1 text-xs text-muted">
            {JSON.stringify(entry.value)}
          </code>
        ),
      },
      {
        id: 'actions',
        header: 'Actions',
        align: 'end',
        cell: (entry) => (
          <Tooltip delay={250}>
            <Button
              isIconOnly
              size="sm"
              variant="outline"
              aria-label={`Edit ${entry.key}`}
              onPress={() => {
                setSettingKey(entry.key);
                setSettingCategory(entry.category);
                setSettingValueJson(JSON.stringify(entry.value, null, 2));
                setSettingModalOpen(true);
              }}
            >
              <AdminIcon name="edit" />
            </Button>
            <Tooltip.Content>Edit Setting</Tooltip.Content>
          </Tooltip>
        ),
      },
    ],
    [],
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <AdminDataTable
          title="Merchant Subscription Plans"
          description="Active tiers available to merchants and home kitchens."
          items={plans}
          getRowKey={(plan) => plan.id}
          columns={planColumns}
          pageSize={6}
          emptyIcon="settings"
          emptyTitle="No merchant plans configured"
          emptyDescription="Subscription tiers will appear once seeded."
        />

        <AdminDataTable
          title="Ride Categories"
          description="Fare rules and commission percentages per vehicle category."
          items={settingsData?.rideCategories ?? null}
          getRowKey={(cat) => cat.id}
          columns={categoryColumns}
          pageSize={6}
          emptyIcon="partners"
          emptyTitle="No ride categories configured"
          emptyDescription="Vehicle tariff categories will appear once configured."
        />
      </div>

      <AdminDataTable
        title="Platform Configuration Keys"
        description="Runtime key/value settings stored in the database."
        items={filteredSettings}
        getRowKey={(entry) => entry.id}
        columns={configColumns}
        searchValue={searchKeys}
        onSearchChange={setSearchKeys}
        searchPlaceholder="Search key or category..."
        pageSize={8}
        emptyIcon="settings"
        emptyTitle="No custom platform keys saved"
        emptyDescription="Click Upsert Setting to store a runtime configuration key."
        toolbarActions={
          <Modal isOpen={settingModalOpen} onOpenChange={setSettingModalOpen}>
            <Button
              size="sm"
              variant="primary"
              onPress={() => {
                setSettingKey('default_commission');
                setSettingCategory('commission');
                setSettingValueJson('{"percent": 15}');
                setSettingModalOpen(true);
              }}
            >
              <AdminIcon name="plus" />
              Upsert Setting
            </Button>
            <Modal.Backdrop>
              <Modal.Container>
                <Modal.Dialog className="sm:max-w-md">
                  <Modal.CloseTrigger />
                  <Modal.Header>
                    <Modal.Heading>Upsert Platform Setting</Modal.Heading>
                  </Modal.Header>
                  <Modal.Body>
                    <Form onSubmit={handleSaveSetting} className="flex flex-col gap-3">
                      <AppInput
                        name="settingKey"
                        label="Setting Key"
                        placeholder="default_commission"
                        isRequired
                        value={settingKey}
                        onChange={setSettingKey}
                      />
                      <AppSelect
                        label="Category"
                        value={settingCategory}
                        onChange={setSettingCategory}
                        options={CATEGORY_OPTIONS}
                      />
                      <TextField
                        name="settingValue"
                        isRequired
                        value={settingValueJson}
                        onChange={setSettingValueJson}
                        className="flex flex-col gap-1.5"
                      >
                        <Label className="text-sm font-medium text-foreground">JSON Value</Label>
                        <TextArea
                          variant="secondary"
                          rows={4}
                          placeholder='{"percent": 15}'
                          className="font-mono text-xs"
                        />
                      </TextField>
                      <div className="mt-2 flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onPress={() => setSettingModalOpen(false)}
                        >
                          Cancel
                        </Button>
                        <AppButton type="submit" variant="primary" isPending={savingSetting}>
                          Save Setting
                        </AppButton>
                      </div>
                    </Form>
                  </Modal.Body>
                </Modal.Dialog>
              </Modal.Container>
            </Modal.Backdrop>
          </Modal>
        }
      />
    </div>
  );
}
