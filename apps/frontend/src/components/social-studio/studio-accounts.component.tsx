'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { useToaster } from '@gitroom/react/toaster/toaster';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { useIntegrationList } from '@gitroom/frontend/components/launches/helpers/use.integration.list';
import { useAddProvider } from '@gitroom/frontend/components/launches/add.provider.component';
import {
  createStudioCustomer,
  deleteStudioCustomer,
  updateIntegration,
  updateStudioCustomer,
  useStudioCapabilities,
  useStudioCustomers,
} from '@gitroom/frontend/components/social-studio/studio-api';
import {
  CustomerIdentity,
  useStudioProject,
} from '@gitroom/frontend/components/social-studio/studio.project.context';
import {
  networkDisplayName,
  StudioCustomer,
  StudioIntegration,
} from '@gitroom/frontend/components/social-studio/studio.types';
import {
  NetworkBadge,
  StudioAccountAvatar,
  StudioButton,
  StudioCard,
  StudioEmptyState,
  StudioErrorState,
  StudioHeader,
  StudioPage,
  StudioPageSkeleton,
} from '@gitroom/frontend/components/social-studio/studio.ui';

const inputClass =
  'h-[40px] rounded-[9px] border border-newTableBorder bg-newBgColor px-[11px] text-[13px] font-[700] text-newTextColor outline-none focus:border-[#00a884]';

interface CustomerFormState {
  id?: string;
  name: string;
  logoUrl: string;
  color: string;
}

const emptyForm: CustomerFormState = { name: '', logoUrl: '', color: '#00a884' };

export const StudioAccountsComponent = () => {
  const fetch = useFetch();
  const toaster = useToaster();
  const customersQuery = useStudioCustomers();
  const integrationsQuery = useIntegrationList();
  const capabilities = useStudioCapabilities();
  const { customerId, setCustomerId } = useStudioProject();
  const [form, setForm] = useState<CustomerFormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState('');
  const addProvider = useAddProvider(() => integrationsQuery.mutate());

  const customers = useMemo(() => customersQuery.data || [], [customersQuery.data]);
  const integrations = useMemo(() => (integrationsQuery.data || []) as StudioIntegration[], [integrationsQuery.data]);
  const capabilityById = useMemo(
    () => new Map((capabilities.data?.integrations || []).map((capability) => [capability.id, capability])),
    [capabilities.data]
  );
  const accountsByCustomer = useMemo(() => {
    const map = new Map<string, StudioIntegration[]>();
    for (const integration of integrations) {
      const key = integration.customer?.id || 'unassigned';
      map.set(key, [...(map.get(key) || []), integration]);
    }
    return map;
  }, [integrations]);
  const visibleCustomers = useMemo(
    () => customers.filter((customer) => customerId === 'all' || customer.id === customerId),
    [customers, customerId]
  );
  const unassigned = accountsByCustomer.get('unassigned') || [];

  const saveCustomer = async (event: FormEvent) => {
    event.preventDefault();
    if (!form || !form.name.trim()) return;
    setSaving(true);
    try {
      const body = {
        name: form.name.trim(),
        logoUrl: form.logoUrl.trim() || undefined,
        color: form.color || undefined,
      };
      if (form.id) {
        await updateStudioCustomer(fetch, form.id, body);
        toaster.show('Projet mis à jour', 'success');
      } else {
        await createStudioCustomer(fetch, body);
        toaster.show('Projet créé', 'success');
      }
      setForm(null);
      await customersQuery.mutate();
    } catch (err: any) {
      toaster.show(err?.message || 'Impossible d’enregistrer le projet', 'warning');
    } finally {
      setSaving(false);
    }
  };

  const assignAccount = async (integration: StudioIntegration, group: string) => {
    setAssigning(integration.id);
    try {
      await updateIntegration(fetch, integration.id, { group });
      await integrationsQuery.mutate();
      toaster.show('Association du compte mise à jour', 'success');
    } catch (err: any) {
      toaster.show(err?.message || 'Impossible d’associer ce compte', 'warning');
    } finally {
      setAssigning('');
    }
  };

  const archiveCustomer = async (customer: StudioCustomer) => {
    const count = accountsByCustomer.get(customer.id)?.length || customer._count?.integrations || 0;
    if (count) {
      toaster.show('Réassociez les comptes de ce projet avant de l’archiver', 'warning');
      return;
    }
    if (!window.confirm(`Archiver le projet « ${customer.name} » ?`)) return;
    try {
      await deleteStudioCustomer(fetch, customer.id);
      if (customerId === customer.id) setCustomerId('all');
      await customersQuery.mutate();
      toaster.show('Projet archivé', 'success');
    } catch (err: any) {
      toaster.show(err?.message || 'Impossible d’archiver ce projet', 'warning');
    }
  };

  if ((customersQuery.isLoading && !customersQuery.data) || integrationsQuery.isLoading) {
    return <StudioPageSkeleton />;
  }

  if (customersQuery.error) {
    return (
      <StudioPage>
        <StudioErrorState error={customersQuery.error} onRetry={() => customersQuery.mutate()} />
      </StudioPage>
    );
  }

  const renderAccount = (integration: StudioIntegration) => {
    const capability = capabilityById.get(integration.id);
    const analytics = !!(capability?.supportsBulkPostAnalytics || capability?.supportsPostAnalytics);
    return (
      <div key={integration.id} className="rounded-[13px] border border-newTableBorder bg-newBgColorInner/60 p-[12px] flex flex-col gap-[10px]">
        <div className="flex items-center gap-[10px] min-w-0">
          <StudioAccountAvatar src={integration.picture} name={integration.name} size={42} />
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-[800] text-newTextColor truncate">{integration.name}</div>
            <div className="flex items-center gap-[6px] text-[12px] text-textItemBlur">
              <NetworkBadge network={capability?.network || integration.identifier} />
              <span className="truncate">{networkDisplayName(capability?.network || integration.identifier)}</span>
            </div>
          </div>
          <span
            className={clsx(
              'rounded-full px-[8px] py-[4px] text-[10px] font-[900] whitespace-nowrap',
              integration.refreshNeeded || integration.disabled
                ? 'bg-[#f2a600]/10 text-[#f2c14e]'
                : analytics
                  ? 'bg-[#00a884]/10 text-[#00c896]'
                  : 'bg-btnSimple text-textItemBlur'
            )}
          >
            {integration.refreshNeeded ? 'Reconnexion requise' : integration.disabled ? 'Désactivé' : analytics ? 'Analytics prêts' : 'Analytics limités'}
          </span>
        </div>
        <div className="grid grid-cols-[1fr_auto] mobile:grid-cols-1 gap-[8px] items-center">
          <select
            value={integration.customer?.id || ''}
            disabled={assigning === integration.id}
            onChange={(event) => assignAccount(integration, event.target.value)}
            className={clsx(inputClass, 'w-full')}
            aria-label={`Associer ${integration.name} à un projet`}
          >
            <option value="">Non associé</option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>{customer.name}</option>
            ))}
          </select>
          {integration.refreshNeeded ? (
            <Link href="/launches" className="h-[40px] px-[11px] rounded-[9px] bg-[#f2a600]/10 text-[#f2c14e] text-[12px] font-[800] flex items-center justify-center">
              Reconnecter
            </Link>
          ) : (
            <span className="text-[11px] text-textItemBlur text-end mobile:text-start">
              {capability?.refreshNeeded ? 'Session à vérifier' : 'Connexion active'}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <StudioPage>
      <StudioHeader
        eyebrow="Studio Publication"
        title="Comptes et connexions"
        description="Gérez les projets réels, associez chaque compte social et vérifiez ses capacités analytics. La connexion OAuth existante est réutilisée."
        actions={<StudioButton variant="primary" onClick={addProvider}>Ajouter un compte</StudioButton>}
      />

      <div className="grid grid-cols-[0.85fr_1.35fr] tablet:grid-cols-1 gap-[16px] items-start">
        <div className="flex flex-col gap-[14px]">
          <StudioCard
            title="Projets"
            description="Groupes clients utilisés par le sélecteur global."
            actions={
              <button type="button" onClick={() => setForm(emptyForm)} className="text-[12px] font-[800] text-[#00c896] hover:underline">
                Nouveau projet
              </button>
            }
          >
            {!customers.length ? (
              <StudioEmptyState compact title="Aucun projet" description="Créez un premier projet pour regrouper les comptes sociaux." />
            ) : (
              <div className="flex flex-col gap-[9px]">
                {customers.map((customer) => (
                  <div key={customer.id} className={clsx('rounded-[12px] border p-[10px] flex items-center gap-[10px]', customerId === customer.id ? 'border-[#00a884]/60 bg-[#00a884]/10' : 'border-newTableBorder bg-newBgColorInner/50')}>
                    <CustomerIdentity customer={customer} />
                    <div className="flex-1 min-w-0">
                      <div className="text-[14px] font-[800] text-newTextColor truncate">{customer.name}</div>
                      <div className="text-[11px] text-textItemBlur truncate">
                        {customer._count?.integrations || 0} compte(s) associé(s)
                      </div>
                    </div>
                    <div className="flex items-center gap-[5px] shrink-0">
                      <button
                        type="button"
                        onClick={() => setCustomerId(customerId === customer.id ? 'all' : customer.id)}
                        className="h-[30px] px-[8px] rounded-[7px] bg-btnSimple text-[11px] font-[800] text-textItemBlur hover:text-newTextColor"
                      >
                        {customerId === customer.id ? 'Tout afficher' : 'Filtrer'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ id: customer.id, name: customer.name, logoUrl: customer.logoUrl || '', color: customer.color || '#00a884' })}
                        className="h-[30px] px-[8px] rounded-[7px] bg-btnSimple text-[11px] font-[800] text-textItemBlur hover:text-newTextColor"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveCustomer(customer)}
                        className="h-[30px] px-[8px] rounded-[7px] bg-red-500/10 text-[11px] font-[800] text-red-200 hover:bg-red-500/20"
                      >
                        Archiver
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </StudioCard>

          {form && (
            <StudioCard title={form.id ? 'Modifier le projet' : 'Nouveau projet'} description="Le nom est obligatoire ; logo et couleur servent uniquement à l’identification visuelle.">
              <form onSubmit={saveCustomer} className="flex flex-col gap-[11px]">
                <label className="flex flex-col gap-[6px] text-[12px] font-[800] text-textItemBlur">
                  Nom du projet
                  <input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputClass} placeholder="Ex. Client A" required />
                </label>
                <label className="flex flex-col gap-[6px] text-[12px] font-[800] text-textItemBlur">
                  URL du logo (optionnel)
                  <input value={form.logoUrl} onChange={(event) => setForm({ ...form, logoUrl: event.target.value })} className={inputClass} placeholder="https://…" />
                </label>
                <label className="flex flex-col gap-[6px] text-[12px] font-[800] text-textItemBlur">
                  Couleur
                  <input type="color" value={form.color} onChange={(event) => setForm({ ...form, color: event.target.value })} className="h-[40px] w-full rounded-[9px] border border-newTableBorder bg-newBgColor p-[4px]" />
                </label>
                <div className="flex gap-[8px] justify-end">
                  <StudioButton type="button" onClick={() => setForm(null)}>Annuler</StudioButton>
                  <StudioButton type="submit" variant="primary" loading={saving}>Enregistrer</StudioButton>
                </div>
              </form>
            </StudioCard>
          )}
        </div>

        <div className="flex flex-col gap-[14px]">
          {!integrations.length && (
            <StudioEmptyState
              title="Aucun compte connecté"
              description="Connectez un compte social avec le flux Postiz existant. Aucune identifiant ni secret n’est affiché ici."
              action={<StudioButton variant="primary" onClick={addProvider}>Ajouter un compte</StudioButton>}
            />
          )}

          {visibleCustomers.map((customer) => {
            const accounts = accountsByCustomer.get(customer.id) || [];
            return (
              <StudioCard
                key={customer.id}
                title={customer.name}
                description={`${accounts.length} compte(s) associé(s)`}
                actions={<CustomerIdentity customer={customer} size={24} />}
              >
                {!accounts.length ? (
                  <StudioEmptyState compact title="Aucun compte associé" description="Sélectionnez ce projet dans la liste déroulante d’un compte ci-dessous ou d’un compte non associé." />
                ) : (
                  <div className="grid grid-cols-2 maxMedia:grid-cols-1 gap-[10px]">{accounts.map(renderAccount)}</div>
                )}
              </StudioCard>
            );
          })}

          {(customerId === 'all' || !!unassigned.length) && (
            <StudioCard title="Comptes non associés" description="Ces comptes restent visibles dans « Tous les projets » mais ne rejoignent aucun filtre projet tant qu’ils ne sont pas associés.">
              {!unassigned.length ? (
                <div className="rounded-[12px] border border-[#00a884]/25 bg-[#00a884]/10 p-[12px] text-[13px] font-[700] text-[#00c896]">
                  Tous les comptes visibles sont associés à un projet.
                </div>
              ) : (
                <div className="grid grid-cols-2 maxMedia:grid-cols-1 gap-[10px]">{unassigned.map(renderAccount)}</div>
              )}
            </StudioCard>
          )}
        </div>
      </div>
    </StudioPage>
  );
};
