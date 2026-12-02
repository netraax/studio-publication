'use client';

import useSWR from 'swr';
import Link from 'next/link';
import { useCallback, useMemo } from 'react';
import clsx from 'clsx';
import { useFetch } from '@gitroom/helpers/utils/custom.fetch';
import { AddProviderComponent } from '@gitroom/frontend/components/launches/add.provider.component';
import { PlatformIcon } from '@gitroom/frontend/components/ui/platform.icon.component';
import { LoadingComponent } from '@gitroom/frontend/components/layout/loading';

const targetNetworks = [
  {
    key: 'tiktok',
    label: 'TikTok',
    providers: ['buffer-tiktok', 'zernio-tiktok', 'tiktok', 'tiktok-business'],
    recommendation: 'Buffer est le connecteur recommandé pour démarrer sans application développeur TikTok.',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    providers: ['buffer-instagram', 'instagram', 'instagram-standalone'],
    recommendation: 'Buffer est recommandé pour un compte Instagram professionnel sans Page Facebook.',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    providers: ['buffer-youtube', 'youtube'],
    recommendation: 'Buffer est recommandé : aucune application Google Cloud à créer et aucune restriction de vidéo privée.',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    providers: ['facebook'],
    recommendation: 'Connexion OAuth Postiz avec une Page Facebook et une application Meta.',
  },
];

const connectorLabels: Record<string, string> = {
  'buffer-tiktok': 'Buffer recommandé',
  'zernio-tiktok': 'Zernio alternatif',
  tiktok: 'TikTok natif',
  'tiktok-business': 'TikTok Business',
  'buffer-instagram': 'Buffer recommandé',
  instagram: 'Instagram',
  'instagram-standalone': 'Instagram direct',
  'buffer-youtube': 'Buffer recommandé',
  youtube: 'YouTube OAuth Google',
  facebook: 'Facebook',
};

const useProviderCatalog = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return await (await fetch('/integrations')).json();
  }, [fetch]);
  return useSWR('social-studio-provider-catalog', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    revalidateIfStale: false,
  });
};

const useConnectedChannels = () => {
  const fetch = useFetch();
  const load = useCallback(async () => {
    return await (await fetch('/integrations/list')).json();
  }, [fetch]);
  return useSWR('social-studio-connected-channels', load, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
  });
};

const StatusPill = ({ connected, warning }: { connected: boolean; warning?: boolean }) => (
  <span
    className={clsx(
      'rounded-full px-[10px] py-[4px] text-[12px] font-[600]',
      connected
        ? 'bg-[rgba(0,200,150,0.14)] text-[#00c896]'
        : warning
          ? 'bg-[rgba(242,166,0,0.14)] text-[#f2a600]'
          : 'bg-newBtnSimple text-textItemBlur'
    )}
  >
    {warning ? 'À reconnecter' : connected ? 'Connecté' : 'Non connecté'}
  </span>
);

export const SocialStudioComponent = () => {
  const catalog = useProviderCatalog();
  const channels = useConnectedChannels();

  const integrations = useMemo(
    () => channels.data?.integrations || [],
    [channels.data]
  );

  const networkStatus = useMemo(
    () =>
      targetNetworks.map((network) => {
        const connected = integrations.filter((integration: any) =>
          network.providers.includes(integration.identifier)
        );
        const active = connected.filter(
          (integration: any) => !integration.refreshNeeded && !integration.disabled
        );
        return {
          ...network,
          connected,
          active,
          warning: connected.some((integration: any) => integration.refreshNeeded || integration.disabled),
          preferred: active.find((integration: any) => integration.identifier === 'buffer-tiktok') || active[0],
        };
      }),
    [integrations]
  );

  const filteredCatalog = useMemo(() => {
    const wanted = new Set(targetNetworks.flatMap((network) => network.providers));
    return {
      ...catalog.data,
      social: (catalog.data?.social || []).filter((provider: any) => wanted.has(provider.identifier)),
    };
  }, [catalog.data]);

  if (catalog.isLoading || channels.isLoading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-newBgColorInner rounded-[12px]">
        <LoadingComponent />
      </div>
    );
  }

  return (
    <div className="flex-1 min-w-0 bg-newBgColorInner rounded-[12px] p-[24px] mobile:p-[14px] overflow-y-auto">
      <div className="max-w-[1440px] mx-auto flex flex-col gap-[24px]">
        <div className="flex flex-wrap gap-[16px] items-start justify-between">
          <div>
            <div className="text-[13px] font-[700] tracking-[0.18em] text-[#00c896] uppercase">
              Vintalyze Marketing Studio
            </div>
            <h1 className="text-[32px] mobile:text-[24px] font-[800] text-textColor mt-[4px]">
              Social Media Studio
            </h1>
            <p className="text-textItemBlur max-w-[760px] mt-[8px]">
              Configurez vos comptes, préparez vos campagnes multiréseau et laissez Devin analyser les performances avant validation.
            </p>
          </div>
          <div className="flex gap-[8px] flex-wrap">
            <Link href="/media" className="h-[40px] px-[16px] rounded-[8px] bg-newBtnSimple text-textColor flex items-center font-[600]">
              Importer des vidéos
            </Link>
            <Link href="/launches" className="h-[40px] px-[16px] rounded-[8px] bg-[#00a884] text-white flex items-center font-[700]">
              Ouvrir le calendrier
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-4 tablet:grid-cols-2 mobile:grid-cols-1 gap-[12px]">
          {networkStatus.map((network) => (
            <div key={network.key} className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[16px] flex flex-col gap-[12px]">
              <div className="flex items-center justify-between gap-[8px]">
                <div className="flex items-center gap-[10px]">
                  <PlatformIcon identifier={network.key === 'tiktok' ? 'tiktok' : network.providers[0]} size={28} iconClassName="rounded-[7px]" />
                  <div>
                    <div className="font-[700] text-textColor">{network.label}</div>
                    <div className="text-[12px] text-textItemBlur">
                      {network.connected.length ? `${network.connected.length} canal(x)` : 'Aucun canal'}
                    </div>
                  </div>
                </div>
                <StatusPill connected={!!network.active.length} warning={network.warning || (!!network.connected.length && !network.active.length)} />
              </div>
              <div className="text-[13px] text-textItemBlur leading-[1.45]">
                {network.preferred
                  ? `Canal actif : ${network.preferred.name || network.preferred.display || network.preferred.identifier}`
                  : network.connected.length
                    ? 'Canal présent mais à reconnecter ou désactivé.'
                    : network.recommendation}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-[1.25fr_0.75fr] tablet:grid-cols-1 gap-[16px]">
          <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[18px]">
            <div className="flex items-start justify-between gap-[12px] mb-[12px]">
              <div>
                <h2 className="text-[20px] font-[800] text-textColor">Configuration des réseaux</h2>
                <p className="text-[13px] text-textItemBlur mt-[4px]">
                  Choisissez un connecteur. Pour TikTok, commencez par Buffer ; Zernio reste disponible en alternative.
                </p>
              </div>
            </div>
            <div className="mb-[14px] flex flex-wrap gap-[8px]">
              {filteredCatalog.social.map((provider: any) => (
                <span key={provider.identifier} className="rounded-full border border-newTableBorder px-[10px] py-[5px] text-[12px] text-textItemBlur">
                  {connectorLabels[provider.identifier] || provider.name}
                </span>
              ))}
            </div>
            <AddProviderComponent
              social={filteredCatalog.social}
              article={filteredCatalog.article || []}
              invite={false}
              update={() => channels.mutate()}
            />
          </section>

          <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[18px] flex flex-col gap-[14px]">
            <div>
              <h2 className="text-[20px] font-[800] text-textColor">Statut des connexions</h2>
              <p className="text-[13px] text-textItemBlur mt-[4px]">
                État réel lu depuis la base Postiz de cette installation.
              </p>
            </div>
            {!integrations.length && (
              <div className="rounded-[10px] border border-dashed border-newTableBorder p-[14px] text-textItemBlur text-[14px]">
                Aucun compte connecté pour le moment. Les comptes que vous ajouterez apparaîtront ici avec leur état réel.
              </div>
            )}
            <div className="flex flex-col gap-[8px]">
              {integrations.map((integration: any) => (
                <div key={integration.id} className="flex items-center gap-[10px] rounded-[10px] bg-newBgColorInner border border-newTableBorder p-[10px]">
                  <img src={integration.picture || '/no-picture.jpg'} alt="" className="w-[36px] h-[36px] rounded-full object-cover" />
                  <div className="flex-1 min-w-0">
                    <div className="font-[700] text-textColor truncate">{integration.name}</div>
                    <div className="text-[12px] text-textItemBlur truncate">
                      {connectorLabels[integration.identifier] || integration.identifier} · {integration.display || integration.internalId}
                    </div>
                  </div>
                  <StatusPill connected={!integration.disabled && !integration.refreshNeeded} warning={integration.refreshNeeded || integration.disabled} />
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid grid-cols-3 tablet:grid-cols-1 gap-[16px]">
          <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[18px]">
            <h2 className="text-[20px] font-[800] text-textColor">Campagne multiréseau</h2>
            <div className="flex flex-col gap-[10px] mt-[14px] text-[14px] text-textItemBlur">
              <div>1. Importez les vidéos dans la médiathèque Postiz.</div>
              <div>2. Créez un brouillon dans le calendrier et adaptez le texte à chaque canal.</div>
              <div>3. Relisez la prévisualisation native avant toute programmation.</div>
            </div>
            <div className="flex gap-[8px] mt-[16px] flex-wrap">
              <Link href="/media" className="px-[14px] h-[36px] rounded-[8px] bg-newBtnSimple text-textColor flex items-center font-[600]">Médiathèque</Link>
              <Link href="/launches" className="px-[14px] h-[36px] rounded-[8px] bg-newBtnSimple text-textColor flex items-center font-[600]">Calendrier</Link>
            </div>
          </section>

          <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[18px]">
            <h2 className="text-[20px] font-[800] text-textColor">Pilotage par Devin</h2>
            <p className="text-[14px] text-textItemBlur mt-[10px] leading-[1.55]">
              Devin peut préparer des brouillons, consulter les analytics disponibles et proposer un calendrier éditorial. Une validation utilisateur reste nécessaire avant toute publication réelle.
            </p>
            <Link href="/agents" className="inline-flex px-[14px] h-[36px] rounded-[8px] bg-[#6d4aff] text-white items-center font-[700] mt-[14px]">
              Ouvrir l’agent
            </Link>
          </section>

          <section className="rounded-[14px] border border-newTableBorder bg-newBgColor p-[18px]">
            <h2 className="text-[20px] font-[800] text-textColor">Recommandations marketing</h2>
            <div className="rounded-[10px] border border-dashed border-newTableBorder p-[14px] mt-[12px] text-[14px] text-textItemBlur leading-[1.55]">
              Aucune recommandation réelle n’est affichée tant que des statistiques n’ont pas été récupérées. Après connexion et publication, Devin pourra analyser vues, likes, commentaires et engagement sans inventer de données.
            </div>
            <Link href="/analytics" className="inline-flex px-[14px] h-[36px] rounded-[8px] bg-newBtnSimple text-textColor items-center font-[600] mt-[14px]">
              Voir les analytics
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
};
