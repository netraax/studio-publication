'use client';

import {
  createContext,
  FC,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import useCookie from 'react-use-cookie';
import clsx from 'clsx';
import { useClickOutside } from '@mantine/hooks';
import { useStudioCustomers } from '@gitroom/frontend/components/social-studio/studio-api';
import { StudioCustomer } from '@gitroom/frontend/components/social-studio/studio.types';
import { ChevronDownIcon } from '@gitroom/frontend/components/ui/icons';

interface StudioProjectContextValue {
  customerId: string;
  selectedCustomer?: StudioCustomer | null;
  customers: StudioCustomer[];
  customersLoading: boolean;
  customersError?: any;
  setCustomerId: (id?: string | null) => void;
  mutateCustomers: () => Promise<any>;
}

const StudioProjectContext = createContext<StudioProjectContextValue>({
  customerId: 'all',
  selectedCustomer: null,
  customers: [],
  customersLoading: false,
  setCustomerId: () => {},
  mutateCustomers: async () => undefined,
});

export const StudioProjectProvider: FC<{ children: ReactNode }> = ({
  children,
}) => {
  const customersQuery = useStudioCustomers();
  const [savedCustomer, setSavedCustomer] = useCookie('studio-project', 'all');
  const customerId = savedCustomer || 'all';
  const customers = useMemo(
    () => (Array.isArray(customersQuery.data) ? customersQuery.data : []),
    [customersQuery.data]
  );

  useEffect(() => {
    if (
      customerId !== 'all' &&
      customersQuery.data &&
      !customers.some((customer) => customer.id === customerId)
    ) {
      setSavedCustomer('all');
    }
  }, [customerId, customers, customersQuery.data, setSavedCustomer]);

  const setCustomerId = useCallback(
    (id?: string | null) => {
      setSavedCustomer(id || 'all');
    },
    [setSavedCustomer]
  );

  const selectedCustomer = useMemo(
    () => customers.find((customer) => customer.id === customerId) || null,
    [customers, customerId]
  );

  const value = useMemo(
    () => ({
      customerId: selectedCustomer ? customerId : 'all',
      selectedCustomer,
      customers,
      customersLoading: customersQuery.isLoading,
      customersError: customersQuery.error,
      setCustomerId,
      mutateCustomers: customersQuery.mutate,
    }),
    [
      customerId,
      selectedCustomer,
      customers,
      customersQuery.isLoading,
      customersQuery.error,
      customersQuery.mutate,
      setCustomerId,
    ]
  );

  return (
    <StudioProjectContext.Provider value={value}>
      {children}
    </StudioProjectContext.Provider>
  );
};

export const useStudioProject = () => useContext(StudioProjectContext);

const safeColor = (color?: string | null) =>
  color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#00a884';

export const CustomerIdentity: FC<{
  customer?: StudioCustomer | null;
  size?: number;
  all?: boolean;
}> = ({ customer, size = 28, all }) => {
  const [imageError, setImageError] = useState(false);
  useEffect(() => {
    setImageError(false);
  }, [customer?.logoUrl]);

  if (all) {
    return (
      <div
        className="rounded-[9px] border border-[#00a884]/30 bg-[#00a884]/10 text-[#00c896] flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
        aria-hidden="true"
      >
        <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none">
          <path
            d="M4 10.5 12 4l8 6.5M6.5 9.8V20h11V9.8M9.5 20v-5h5v5"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  const color = safeColor(customer?.color);
  const canShowImage = !!customer?.logoUrl && !imageError;
  return (
    <div
      className="relative rounded-[9px] overflow-hidden flex items-center justify-center shrink-0 font-[800] text-white"
      style={{
        width: size,
        height: size,
        backgroundColor: color,
        fontSize: Math.max(11, size * 0.42),
      }}
      aria-hidden="true"
    >
      {canShowImage ? (
        <img
          src={customer?.logoUrl || ''}
          alt=""
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <span>{(customer?.name || 'P').trim().charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
};

export const StudioProjectSelector: FC = () => {
  const {
    customerId,
    selectedCustomer,
    customers,
    customersLoading,
    setCustomerId,
  } = useStudioProject();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));

  const choose = useCallback(
    (id?: string) => () => {
      setCustomerId(id || 'all');
      setOpen(false);
    },
    [setCustomerId]
  );

  return (
    <div className="relative z-[120] shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={clsx(
          'h-[42px] mobile:h-[38px] rounded-[10px] border flex items-center gap-[9px] px-[10px] mobile:px-[8px] transition-colors max-w-[240px] mobile:max-w-[44px]',
          open
            ? 'border-[#00a884] bg-[#00a884]/10 text-newTextColor'
            : 'border-newTableBorder bg-newBgColor text-textItemBlur hover:text-newTextColor hover:bg-boxHover'
        )}
        title={
          selectedCustomer
            ? `Projet : ${selectedCustomer.name}`
            : 'Projet : Tous les projets'
        }
        aria-label="Sélecteur de projet"
      >
        {selectedCustomer ? (
          <CustomerIdentity customer={selectedCustomer} size={26} />
        ) : (
          <CustomerIdentity all size={26} />
        )}
        <span className="mobile:hidden text-[13px] font-[700] truncate max-w-[142px]">
          {customersLoading
            ? 'Chargement…'
            : selectedCustomer?.name || 'Tous les projets'}
        </span>
        <ChevronDownIcon
          size={15}
          rotated={open}
          className="mobile:hidden shrink-0"
        />
      </button>

      {open && (
        <div className="absolute end-0 top-[48px] w-[286px] mobile:w-[252px] rounded-[14px] border border-newTableBorder bg-newBgColorInner shadow-menu overflow-hidden">
          <div className="px-[14px] py-[12px] border-b border-newTableBorder">
            <div className="text-[13px] font-[800] text-newTextColor">Projet actif</div>
            <div className="text-[12px] text-textItemBlur mt-[2px]">
              Les analytics et publications sont filtrés par ce choix.
            </div>
          </div>
          <div className="max-h-[360px] overflow-y-auto py-[6px]">
            <button
              type="button"
              onClick={choose()}
              className={clsx(
                'w-full flex items-center gap-[10px] px-[12px] py-[10px] text-start hover:bg-boxHover',
                customerId === 'all' && 'bg-[#00a884]/10'
              )}
            >
              <CustomerIdentity all size={30} />
              <span className="flex-1 min-w-0">
                <span className="block text-[14px] font-[700] text-newTextColor truncate">
                  Tous les projets
                </span>
                <span className="block text-[12px] text-textItemBlur">
                  Vue globale de tous les comptes
                </span>
              </span>
              {customerId === 'all' && (
                <span className="w-[8px] h-[8px] rounded-full bg-[#00c896]" />
              )}
            </button>
            {customers.map((customer) => {
              const selected = customerId === customer.id;
              return (
                <button
                  type="button"
                  key={customer.id}
                  onClick={choose(customer.id)}
                  className={clsx(
                    'w-full flex items-center gap-[10px] px-[12px] py-[10px] text-start hover:bg-boxHover',
                    selected && 'bg-[#00a884]/10'
                  )}
                >
                  <CustomerIdentity customer={customer} size={30} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-[700] text-newTextColor truncate">
                      {customer.name}
                    </span>
                    <span className="block text-[12px] text-textItemBlur">
                      {customer._count?.integrations || 0} compte(s) associé(s)
                    </span>
                  </span>
                  {selected && <span className="w-[8px] h-[8px] rounded-full bg-[#00c896]" />}
                </button>
              );
            })}
            {!customersLoading && !customers.length && (
              <div className="px-[14px] py-[12px] text-[13px] text-textItemBlur">
                Aucun projet n’est encore créé. La vue globale reste disponible.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
