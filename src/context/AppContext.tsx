import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  upsertStoreSettingsToSupabase,
  upsertCategoryToSupabase,
  deleteCategoryFromSupabase,
  upsertProductToSupabase,
  deleteProductFromSupabase,
  upsertCustomerToSupabase,
  deleteCustomerFromSupabase,
  upsertOrderToSupabase,
  deleteOrderFromSupabase,
  upsertTableToSupabase,
  deleteTableFromSupabase,
  upsertComandaToSupabase,
  deleteComandaFromSupabase,
  upsertWaiterToSupabase,
  deleteWaiterFromSupabase,
  upsertDriverToSupabase,
  deleteDriverFromSupabase,
  upsertUserToSupabase,
  deleteUserFromSupabase,
  syncUsersFromSupabase,
  syncCategoriesFromSupabase,
  syncProductsLiteFromSupabase,
  syncProductImagesByIdsFromSupabase,
  syncOrdersFromSupabase,
  syncTablesFromSupabase,
  syncComandasFromSupabase,
  syncCustomersFromSupabase,
  syncWaitersFromSupabase,
  syncDriversFromSupabase,
  syncStoreSettingsLiteFromSupabase,
  syncStoreLogoFromSupabase,
  purgeLegacyDemoRecordsFromSupabase,
  exportAllDataToSupabase,
  subscribeToSupabaseChanges,
  CloudSyncTable,
} from '../services/supabaseService';
import {
  getCachedImagesMap,
  saveCachedImagesBatch,
  deleteCachedImage,
  STORE_LOGO_CACHE_KEY,
} from '../utils/imageCache';
import {
  filterNonDemoCategories,
  filterNonDemoComandas,
  filterNonDemoCustomers,
  filterNonDemoDrivers,
  filterNonDemoOrders,
  filterNonDemoProducts,
  filterNonDemoTables,
  filterNonDemoUsers,
  filterNonDemoWaiters,
  purgeDemoDataFromLocalStorage,
  sanitizeDemoSettings,
} from '../utils/demoGuard';
import {
  handleDigitalMenuOrderAlerts,
  getAlertedOrderIds,
  markOrderAsAlerted,
  markOrdersAsAlerted,
  markOrderObjectAlerted,
  isOrderAlerted,
  isOrderObjectAlerted,
} from '../utils/orderAlerts';
import { cleanPhoneNumber, buildWhatsAppLink } from '../utils/whatsappHelper';
import { getSWRCache, setSWRCache, isRecentLocalMutation } from '../utils/swrCache';
import {
  Product,
  Category,
  ProductExtraGroup,
  Customer,
  Order,
  Table,
  Comanda,
  Waiter,
  DeliveryDriver,
  StoreSettings,
  CartItem,
  OrderStatus,
  OrderType,
  PaymentMethod,
  BasePaymentMethod,
  PartialPaymentEntry,
  ToastNotification,
} from '../types';

export const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    
    // Tone 1
    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(659.25, now); // E5
    gain1.gain.setValueAtTime(0.15, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.25);

    // Tone 2
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(880, now + 0.12); // A5
    gain2.gain.setValueAtTime(0.2, now + 0.12);
    gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    osc2.connect(gain2);
    gain2.connect(ctx.destination);
    osc2.start(now + 0.12);
    osc2.stop(now + 0.4);
  } catch {
    // Autoplay restrictions or audio context error
  }
};

import {
  INITIAL_CATEGORIES,
  INITIAL_EXTRA_GROUPS,
  INITIAL_PRODUCTS,
  INITIAL_CUSTOMERS,
  INITIAL_TABLES,
  INITIAL_COMANDAS,
  INITIAL_ORDERS,
  INITIAL_WAITERS,
  INITIAL_DRIVERS,
  INITIAL_STORE_SETTINGS,
  INITIAL_USERS,
} from '../data/mockData';
import { AppUser } from '../types';

export type NavigationTab =
  | 'resumo'
  | 'faturamento'
  | 'pedidos'
  | 'pdv'
  | 'mesas'
  | 'comandas'
  | 'clientes'
  | 'produtos'
  | 'categorias'
  | 'cardapio_publico'
  | 'whatsapp'
  | 'garcons'
  | 'entregadores'
  | 'usuarios'
  | 'config';

interface AppContextType {
  // Navigation & View Mode
  activeTab: NavigationTab;
  setActiveTab: (tab: NavigationTab) => void;
  viewMode: 'admin' | 'public';
  setViewMode: (mode: 'admin' | 'public') => void;

  // Users & Auth
  users: AppUser[];
  currentUser: AppUser | null;
  isSyncingInitialData: boolean;
  loginUser: (identifier: string, pinInput?: string) => { success: boolean; message?: string };
  logoutUser: () => void;
  addUser: (user: Omit<AppUser, 'id'>) => void;
  updateUser: (id: string, user: Partial<AppUser>) => void;
  deleteUser: (id: string) => void;

  // Store Settings
  settings: StoreSettings;
  updateSettings: (newSettings: Partial<StoreSettings>) => void;

  // Categories & Products & Extras
  categories: Category[];
  products: Product[];
  extraGroups: ProductExtraGroup[];
  addProduct: (product: Omit<Product, 'id'>) => void;
  updateProduct: (id: string, product: Partial<Product>) => void;
  deleteProduct: (id: string) => void;
  toggleProductAvailable: (id: string) => void;
  addCategory: (category: Omit<Category, 'id'>) => void;
  updateCategory: (id: string, category: Partial<Category>) => void;
  deleteCategory: (id: string) => void;

  // Orders
  orders: Order[];
  createOrder: (orderData: Omit<Order, 'id' | 'code' | 'createdAt'>) => Order;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  updateOrderPaymentMethod: (orderId: string, paymentMethod: PaymentMethod) => void;
  registerOrderPartialPayment: (orderId: string, amount: number, method: BasePaymentMethod, note?: string) => void;
  deleteOrder: (orderId: string) => void;

  // Tables
  tables: Table[];
  addTable: (data: { name?: string; capacity?: number; waiterName?: string; customerName?: string; status?: Table['status'] }) => Table;
  deleteTable: (id: number) => void;
  updateTableStatus: (tableId: number, status: Table['status'], customerName?: string) => void;
  updateTable: (id: number, data: Partial<Pick<Table, 'name' | 'capacity' | 'waiterName' | 'customerName' | 'status'>>) => void;
  addItemToTable: (tableId: number, item: CartItem) => void;
  closeTableBill: (tableId: number) => void;

  // Comandas
  comandas: Comanda[];
  createComanda: (customerName: string, customerPhone?: string, tableNumber?: number) => Comanda;
  addItemToComanda: (comandaId: string, item: CartItem) => void;
  addComandaPartialPayment: (comandaId: string, amount: number, method: BasePaymentMethod, note?: string) => void;
  closeComanda: (
    comandaId: string,
    paymentMethod: PaymentMethod,
    serviceFee?: number,
    partialInfo?: { amountPaidNow: number; method: BasePaymentMethod; note?: string }
  ) => void;

  // Customers
  customers: Customer[];
  addCustomer: (customer: Omit<Customer, 'id' | 'totalSpent' | 'totalOrders' | 'createdAt'>) => Customer;
  updateCustomer: (id: string, data: Partial<Customer>) => void;
  deleteCustomer: (id: string) => void;

  // Waiters & Drivers
  waiters: Waiter[];
  addWaiter: (data: { name: string; phone: string }) => void;
  deleteWaiter: (id: string) => void;
  drivers: DeliveryDriver[];
  addDriver: (data: { name: string; phone: string }) => void;
  deleteDriver: (id: string) => void;

  // Cart for PDV / Public Menu
  pdvCart: CartItem[];
  addToPdvCart: (item: CartItem) => void;
  removeFromPdvCart: (index: number) => void;
  updatePdvCartQty: (index: number, quantity: number) => void;
  clearPdvCart: () => void;

  // Receipt Modal trigger
  selectedReceiptOrder: Order | null;
  setSelectedReceiptOrder: (order: Order | null) => void;

  // Helper for WhatsApp messaging & Checkout Link Generation
  buildOrderWhatsAppText: (order: Order) => string;
  sendOrderToWhatsApp: (order: Order, phoneOverride?: string) => void;
  generateWhatsAppCheckoutLink: (order: Order, phoneOverride?: string) => string;
  generateCartWhatsAppCheckoutLink: (
    items: CartItem[],
    customerInfo: { name: string; phone?: string; address?: string },
    orderType: OrderType,
    paymentMethod: PaymentMethod,
    deliveryFee?: number,
    subtotal?: number,
    total?: number
  ) => string;

  // Toast Notifications & Sound
  toasts: ToastNotification[];
  addToast: (toast: Omit<ToastNotification, 'id' | 'createdAt'>) => void;
  removeToast: (id: string) => void;
  clearToasts: () => void;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;

  // Backup & Storage Management
  lastAutoBackup: string | null;
  exportDatabaseJSON: () => void;
  importDatabaseJSON: (jsonString: string) => boolean;
  performManualBackup: () => void;
  syncNowFromSupabase: (options?: { force?: boolean; tables?: CloudSyncTable[]; refreshMedia?: boolean }) => Promise<boolean>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

// Helper to safely load state from localStorage with fallback and object merging
const loadFromStorage = <T,>(key: string, fallback: T): T => {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    const parsed = JSON.parse(saved);
    if (parsed === null || parsed === undefined) return fallback;
    if (typeof fallback === 'object' && !Array.isArray(fallback) && fallback !== null) {
      return { ...fallback, ...parsed };
    }
    return parsed as T;
  } catch (err) {
    console.warn(`[Storage] Erro ao carregar '${key}' do localStorage:`, err);
    return fallback;
  }
};

// Strip large base64 Data URLs before persisting to localStorage (IndexedDB handles heavy media)
const stripLargeDataImage = (img?: string): string => {
  if (!img) return '';
  if (img.startsWith('data:') && img.length > 4096) return '';
  return img;
};

const serializeProductsForStorage = (list: Product[]): string =>
  JSON.stringify(list.map((p) => (p.image && p.image.startsWith('data:') && p.image.length > 4096 ? { ...p, image: '' } : p)));

const serializeSettingsForStorage = (st: StoreSettings): string => {
  const full = JSON.stringify(st);
  if (full.length <= 250000) return full;
  return JSON.stringify({ ...st, logoUrl: stripLargeDataImage(st.logoUrl) });
};

// Helper to broadcast state sync across open tabs, windows and local components
const broadcastSyncKey = (key: string, value?: string) => {
  if (typeof window === 'undefined') return;
  try {
    // Record SWR mutation timestamp
    localStorage.setItem(`fzp_swr_meta_${key}`, JSON.stringify({ key, timestamp: Date.now(), updatedBy: 'admin' }));

    // Dispatch DOM Custom Event for instant same-window reactivity
    window.dispatchEvent(
      new CustomEvent('fzp_cache_update', {
        detail: { key, value },
      })
    );

    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('fzp_app_sync');
      channel.postMessage({ key, timestamp: Date.now() });
      channel.close();
    }
  } catch {}
};

// Helper to write to localStorage silently without triggering same-window custom events
const writeStorageSilent = (key: string, value: string): boolean => {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[Storage Warning] Impossível salvar ${key} no localStorage:`, err);
    try {
      localStorage.removeItem('fzp_auto_backup');
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
};

// Helper to safely write to localStorage without throwing QuotaExceededError
const safeSetItem = (key: string, value: string): boolean => {
  try {
    localStorage.setItem(key, value);
    broadcastSyncKey(key, value);
    return true;
  } catch (err) {
    console.warn(`[Storage Warning] Impossível salvar ${key} no localStorage:`, err);
    if (key === 'fzp_auto_backup') {
      try {
        localStorage.removeItem('fzp_auto_backup');
      } catch {}
      return false;
    }
    try {
      localStorage.removeItem('fzp_auto_backup');
      localStorage.setItem(key, value);
      broadcastSyncKey(key, value);
      return true;
    } catch {
      if (key === 'fzp_orders') {
        try {
          const parsed = JSON.parse(value);
          if (Array.isArray(parsed) && parsed.length > 25) {
            const pruned = parsed.slice(0, 25);
            localStorage.setItem(key, JSON.stringify(pruned));
            broadcastSyncKey(key, JSON.stringify(pruned));
            return true;
          }
        } catch {}
      }
      return false;
    }
  }
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Run one-time scrub of legacy system demo records before reading initial storage
  purgeDemoDataFromLocalStorage();
  const [isSyncingInitialData, setIsSyncingInitialData] = useState<boolean>(true);
  const [activeTab, setActiveTabState] = useState<NavigationTab>(() => {
    if (typeof window !== 'undefined' && window.location) {
      const search = window.location.search.toLowerCase();
      const match = search.match(/tab=([a-z_]+)/);
      if (match && match[1]) {
        return match[1] as NavigationTab;
      }
    }
    return loadFromStorage<NavigationTab>('fzp_active_tab', 'resumo');
  });

  const setActiveTab = useCallback((tab: NavigationTab) => {
    setActiveTabState(tab);
    safeSetItem('fzp_active_tab', tab);
    if (typeof window !== 'undefined' && window.history) {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', tab);
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const [viewMode, setViewModeState] = useState<'admin' | 'public'>(() => {
    if (typeof window !== 'undefined' && window.location) {
      const search = window.location.search.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (
        search.includes('view=admin') ||
        search.includes('mode=admin') ||
        search.includes('panel=admin') ||
        hash === '#admin'
      ) {
        return 'admin';
      }
      if (
        search.includes('view=public') ||
        search.includes('mode=cardapio') ||
        search.includes('mode=public') ||
        search.includes('cardapio') ||
        search.includes('menu=') ||
        hash === '#cardapio'
      ) {
        return 'public';
      }
    }
    const saved = localStorage.getItem('fzp_view_mode');
    return saved === 'public' ? 'public' : 'admin';
  });

  const setViewMode = useCallback((mode: 'admin' | 'public') => {
    setViewModeState(mode);
    safeSetItem('fzp_view_mode', mode);
    if (typeof window !== 'undefined' && window.history) {
      const url = new URL(window.location.href);
      if (mode === 'public') {
        url.searchParams.set('view', 'public');
      } else {
        url.searchParams.set('view', 'admin');
        url.searchParams.delete('cardapio');
        url.searchParams.delete('mode');
      }
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  // Sync activeTab and viewMode to URL and localStorage on change/mount
  useEffect(() => {
    if (activeTab) {
      safeSetItem('fzp_active_tab', activeTab);
      if (typeof window !== 'undefined' && window.history) {
        const url = new URL(window.location.href);
        if (url.searchParams.get('tab') !== activeTab) {
          url.searchParams.set('tab', activeTab);
          window.history.replaceState({}, '', url.toString());
        }
      }
    }
  }, [activeTab]);

  useEffect(() => {
    if (viewMode) {
      safeSetItem('fzp_view_mode', viewMode);
    }
  }, [viewMode]);

  // Persistent States
  const [users, setUsers] = useState<AppUser[]>(() => loadFromStorage('fzp_users', INITIAL_USERS));
  const usersRef = React.useRef<AppUser[]>(users);
  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => {
    try {
      // Clean legacy localStorage credentials so they cannot leak across windows/browsers
      localStorage.removeItem('fzp_current_user');

      // Only allow session if explicitly authenticated in current browser session
      const sessionRaw = sessionStorage.getItem('fzp_admin_session');
      if (sessionRaw) {
        const parsed = JSON.parse(sessionRaw);
        if (parsed && parsed.id) return parsed;
      }
    } catch {}
    // If not authenticated in this session, ALWAYS require login & password/PIN
    return null;
  });

  const [settings, setSettings] = useState<StoreSettings>(() => loadFromStorage('fzp_settings', INITIAL_STORE_SETTINGS));
  const [categories, setCategories] = useState<Category[]>(() => loadFromStorage('fzp_categories', INITIAL_CATEGORIES));
  const [products, setProducts] = useState<Product[]>(() => loadFromStorage('fzp_products', INITIAL_PRODUCTS));
  const [extraGroups] = useState<ProductExtraGroup[]>(INITIAL_EXTRA_GROUPS);
  const [customers, setCustomers] = useState<Customer[]>(() => loadFromStorage('fzp_customers', INITIAL_CUSTOMERS));
  const [orders, setOrders] = useState<Order[]>(() => loadFromStorage('fzp_orders', INITIAL_ORDERS));
  const [tables, setTables] = useState<Table[]>(() => loadFromStorage('fzp_tables', INITIAL_TABLES));
  const [comandas, setComandas] = useState<Comanda[]>(() => loadFromStorage('fzp_comandas', INITIAL_COMANDAS));
  const [waiters, setWaiters] = useState<Waiter[]>(() => loadFromStorage('fzp_waiters', INITIAL_WAITERS));
  const [drivers, setDrivers] = useState<DeliveryDriver[]>(() => loadFromStorage('fzp_drivers', INITIAL_DRIVERS));

  // Auto-Save Effects (Run whenever state updates; keep localStorage small & fast)
  useEffect(() => { writeStorageSilent('fzp_users', JSON.stringify(users)); }, [users]);
  useEffect(() => { writeStorageSilent('fzp_settings', serializeSettingsForStorage(settings)); }, [settings]);
  useEffect(() => { writeStorageSilent('fzp_categories', JSON.stringify(categories)); }, [categories]);
  useEffect(() => { writeStorageSilent('fzp_products', serializeProductsForStorage(products)); }, [products]);
  useEffect(() => { writeStorageSilent('fzp_customers', JSON.stringify(customers)); }, [customers]);
  useEffect(() => { writeStorageSilent('fzp_orders', JSON.stringify(orders)); }, [orders]);
  useEffect(() => { writeStorageSilent('fzp_tables', JSON.stringify(tables)); }, [tables]);
  useEffect(() => { writeStorageSilent('fzp_comandas', JSON.stringify(comandas)); }, [comandas]);
  useEffect(() => { writeStorageSilent('fzp_waiters', JSON.stringify(waiters)); }, [waiters]);
  useEffect(() => { writeStorageSilent('fzp_drivers', JSON.stringify(drivers)); }, [drivers]);

  // Processed order alert IDs to avoid duplicate alerts across refreshes
  const processedOrderAlertsRef = React.useRef<Set<string>>(new Set());
  const appInitTimestampRef = React.useRef<number>(Date.now());
  const isBootstrapReadyRef = React.useRef<boolean>(false);

  // Initialize immediately from persistent storage, current orders state, and INITIAL_ORDERS
  if (processedOrderAlertsRef.current.size === 0) {
    const existingAlerted = getAlertedOrderIds();
    existingAlerted.forEach((id) => processedOrderAlertsRef.current.add(id));
    orders.forEach((ord) => {
      if (ord?.id) processedOrderAlertsRef.current.add(String(ord.id).trim());
      if (ord?.code) processedOrderAlertsRef.current.add(String(ord.code).trim());
    });
    INITIAL_ORDERS.forEach((ord) => {
      if (ord?.id) processedOrderAlertsRef.current.add(String(ord.id).trim());
      if (ord?.code) processedOrderAlertsRef.current.add(String(ord.code).trim());
    });
  }

  // Helper to trigger audio siren & kitchen thermal print for new online orders
  const triggerNewOnlineOrderAlert = (ord: Order) => {
    if (!ord || !ord.id) return;
    const ordIdStr = String(ord.id).trim();
    const ordCodeStr = ord.code ? String(ord.code).trim() : '';

    // If order was already alerted or is known in persistent storage, ignore
    if (
      processedOrderAlertsRef.current.has(ordIdStr) ||
      (ordCodeStr && processedOrderAlertsRef.current.has(ordCodeStr)) ||
      isOrderAlerted(ordIdStr) ||
      (ordCodeStr && isOrderAlerted(ordCodeStr)) ||
      isOrderObjectAlerted(ord)
    ) {
      return;
    }

    // Immediately mark as processed in memory and persistent storage
    processedOrderAlertsRef.current.add(ordIdStr);
    if (ordCodeStr) processedOrderAlertsRef.current.add(ordCodeStr);
    markOrderObjectAlerted(ord);

    // If app is still bootstrapping or order is from before app initialization, ignore
    if (!isBootstrapReadyRef.current) {
      return;
    }

    // Historical order safeguard: If order timestamp is earlier than or equal to current page boot, do not alert
    if (ord.createdAt) {
      const orderTimestamp = new Date(ord.createdAt).getTime();
      if (!isNaN(orderTimestamp) && orderTimestamp <= appInitTimestampRef.current) {
        return;
      }
    }

    const isPdv = ord.type === 'pdv';
    const isFinalized = ord.status === 'entregue' || ord.status === 'cancelado';

    if (!isPdv && !isFinalized) {
      // 1. Audio siren & auto print ticket for kitchen
      handleDigitalMenuOrderAlerts(ord, setSelectedReceiptOrder, settings);

      // 2. Notification toast in store
      const itemsCount = ord.items ? ord.items.reduce((sum, item) => sum + item.quantity, 0) : 0;
      addToast({
        title: `🔔 Novo Pedido Cardápio Digital ${ord.code || '#' + String(ord.id).slice(-4)}`,
        message: `${ord.customer?.name || 'Cliente'} — ${itemsCount} itens — R$ ${(ord.total || 0).toFixed(2).replace('.', ',')}`,
        type: 'order_cardapio',
        order: ord,
        skipSound: true,
      });
    }
  };

  // Enable live alerts after initial mount bootstrap window (3.5s)
  useEffect(() => {
    const timer = setTimeout(() => {
      isBootstrapReadyRef.current = true;
    }, 3500);
    return () => clearTimeout(timer);
  }, []);

  // Real-Time Cross-Tab & Cross-Window Instant Sync (storage events & BroadcastChannel)
  useEffect(() => {
    const applySyncedData = <T,>(
      setter: React.Dispatch<React.SetStateAction<T>>,
      rawJson: string,
      transform?: (val: any) => T
    ) => {
      try {
        const parsed = JSON.parse(rawJson);
        const transformed = transform ? transform(parsed) : (parsed as T);
        setter((prev) => {
          if (JSON.stringify(prev) === JSON.stringify(transformed)) {
            return prev;
          }
          return transformed;
        });
      } catch {}
    };

    const syncKeyToState = (key: string, raw: string) => {
      if (key === 'fzp_products') {
        applySyncedData(setProducts, raw, (list: Product[]) =>
          list.map((p) => ({
            ...p,
            image: p.image || imageCacheRef.current[p.id] || '',
            extraGroupIds: p.extraGroupIds || [],
            customExtras: p.customExtras || [],
          }))
        );
      } else if (key === 'fzp_categories') {
        applySyncedData(setCategories, raw);
      } else if (key === 'fzp_settings') {
        applySyncedData(setSettings, raw);
      } else if (key === 'fzp_orders') {
        applySyncedData(setOrders, raw);
        if (viewMode !== 'public') {
          try {
            const parsed: Order[] = JSON.parse(raw);
            parsed.forEach((ord) => {
              const ordIdStr = String(ord.id || '').trim();
              const ordCodeStr = ord.code ? String(ord.code).trim() : '';
              if (!isBootstrapReadyRef.current) {
                // Register silently during boot
                if (ordIdStr) processedOrderAlertsRef.current.add(ordIdStr);
                if (ordCodeStr) processedOrderAlertsRef.current.add(ordCodeStr);
                markOrderObjectAlerted(ord);
              } else if (ordIdStr && !processedOrderAlertsRef.current.has(ordIdStr) && !isOrderObjectAlerted(ord)) {
                triggerNewOnlineOrderAlert(ord);
              }
            });
          } catch {}
        }
      } else if (key === 'fzp_tables') {
        applySyncedData(setTables, raw);
      } else if (key === 'fzp_comandas') {
        applySyncedData(setComandas, raw);
      }
    };

    const handleStorageSync = (e: StorageEvent) => {
      if (!e.key || !e.newValue) return;
      syncKeyToState(e.key, e.newValue);
    };

    const handleCustomCacheSync = (e: Event) => {
      const customEvt = e as CustomEvent<{ key: string; value?: string }>;
      if (!customEvt.detail || !customEvt.detail.key) return;
      const key = customEvt.detail.key;
      const raw = customEvt.detail.value || localStorage.getItem(key);
      if (!raw) return;
      syncKeyToState(key, raw);
    };

    let channel: BroadcastChannel | null = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      channel = new BroadcastChannel('fzp_app_sync');
      channel.onmessage = (e) => {
        if (!e.data || !e.data.key) return;
        const key = e.data.key;
        const raw = localStorage.getItem(key);
        if (!raw) return;
        syncKeyToState(key, raw);
      };
    }

    window.addEventListener('storage', handleStorageSync);
    window.addEventListener('fzp_cache_update', handleCustomCacheSync);
    return () => {
      window.removeEventListener('storage', handleStorageSync);
      window.removeEventListener('fzp_cache_update', handleCustomCacheSync);
      if (channel) channel.close();
    };
  }, [viewMode]);

  // Seed initial order IDs into processed set on mount to prevent false alerts on historical orders
  useEffect(() => {
    if (orders && orders.length > 0) {
      orders.forEach((ord) => {
        if (ord?.id) processedOrderAlertsRef.current.add(String(ord.id).trim());
        if (ord?.code) processedOrderAlertsRef.current.add(String(ord.code).trim());
        markOrderObjectAlerted(ord);
      });
    }
  }, []);

  // Mutation lock & timestamps per cloud table so background pulls never clobber in-flight local edits
  const pendingWritesRef = React.useRef<Record<string, number>>({});
  const lastLocalMutationAtRef = React.useRef<Record<string, number>>({});
  const currentUserRef = React.useRef<AppUser | null>(currentUser);
  currentUserRef.current = currentUser;
  const viewModeRef = React.useRef<'admin' | 'public'>(viewMode);
  viewModeRef.current = viewMode;
  const settingsRef = React.useRef<StoreSettings>(settings);
  settingsRef.current = settings;
  const productsRef = React.useRef<Product[]>(products);
  productsRef.current = products;

  // In-memory + IndexedDB media cache for instant startup & non-blocking background hydration
  const imageCacheRef = React.useRef<Record<string, string>>({});
  const hydratedMediaIdsRef = React.useRef<Set<string>>(new Set());
  const isHydratingMediaRef = React.useRef<boolean>(false);

  // Hydrate cached product images & store logo from IndexedDB immediately on mount (~10ms)
  useEffect(() => {
    let active = true;
    getCachedImagesMap().then((cachedMap) => {
      if (!active || !cachedMap) return;
      const keys = Object.keys(cachedMap);
      if (keys.length === 0) return;

      imageCacheRef.current = { ...imageCacheRef.current, ...cachedMap };
      keys.forEach((k) => hydratedMediaIdsRef.current.add(k));

      const cachedLogo = cachedMap[STORE_LOGO_CACHE_KEY];
      if (cachedLogo) {
        setSettings((prev) => (prev.logoUrl ? prev : { ...prev, logoUrl: cachedLogo }));
      }

      setProducts((prev) => {
        let changed = false;
        const next = prev.map((p) => {
          if (!p.image && cachedMap[p.id]) {
            changed = true;
            return { ...p, image: cachedMap[p.id] };
          }
          return p;
        });
        return changed ? next : prev;
      });
    });
    return () => {
      active = false;
    };
  }, []);

  const hydrateMissingMediaFromCloud = useCallback(
    async (options?: { forceProductIds?: string[]; forceLogo?: boolean }) => {
      // Skip heavy image downloads while sitting unauthenticated on the Login Screen
      if (!currentUserRef.current && viewModeRef.current !== 'public' && !options?.forceProductIds?.length) {
        return;
      }
      if (isHydratingMediaRef.current) return;

      const currentProducts = productsRef.current || [];
      const targetProductIds =
        options?.forceProductIds && options.forceProductIds.length > 0
          ? options.forceProductIds
          : currentProducts
              .filter((p) => !p.image && !imageCacheRef.current[p.id] && !hydratedMediaIdsRef.current.has(p.id))
              .map((p) => p.id);

      const needLogo =
        Boolean(options?.forceLogo) ||
        (!settingsRef.current.logoUrl &&
          !imageCacheRef.current[STORE_LOGO_CACHE_KEY] &&
          !hydratedMediaIdsRef.current.has(STORE_LOGO_CACHE_KEY));

      if (targetProductIds.length === 0 && !needLogo) return;

      isHydratingMediaRef.current = true;
      try {
        if (needLogo) {
          const remoteLogo = await syncStoreLogoFromSupabase();
          if (remoteLogo !== null) {
            hydratedMediaIdsRef.current.add(STORE_LOGO_CACHE_KEY);
            imageCacheRef.current[STORE_LOGO_CACHE_KEY] = remoteLogo;
            saveCachedImagesBatch({ [STORE_LOGO_CACHE_KEY]: remoteLogo }).catch(() => {});
            setSettings((prev) => (prev.logoUrl === remoteLogo ? prev : { ...prev, logoUrl: remoteLogo }));
          }
        }

        const CHUNK_SIZE = 6;
        const chunks: string[][] = [];
        for (let i = 0; i < targetProductIds.length; i += CHUNK_SIZE) {
          chunks.push(targetProductIds.slice(i, i + CHUNK_SIZE));
        }

        for (let i = 0; i < chunks.length; i += 2) {
          const pair = chunks.slice(i, i + 2);
          const results = await Promise.all(pair.map((ids) => syncProductImagesByIdsFromSupabase(ids)));
          const mergedBatch: Record<string, string> = {};

          results.forEach((batchMap, idx) => {
            if (batchMap) {
              pair[idx].forEach((id) => hydratedMediaIdsRef.current.add(id));
              Object.entries(batchMap).forEach(([id, img]) => {
                imageCacheRef.current[id] = img;
                mergedBatch[id] = img;
              });
            }
          });

          if (Object.keys(mergedBatch).length > 0) {
            saveCachedImagesBatch(mergedBatch).catch(() => {});
            setProducts((prev) => {
              let changed = false;
              const next = prev.map((p) => {
                if (mergedBatch[p.id] !== undefined && p.image !== mergedBatch[p.id]) {
                  changed = true;
                  return { ...p, image: mergedBatch[p.id] };
                }
                return p;
              });
              return changed ? next : prev;
            });
          }
        }
      } finally {
        isHydratingMediaRef.current = false;
      }
    },
    []
  );

  const isEntityMutationProtected = useCallback((table: CloudSyncTable): boolean => {
    const pending = pendingWritesRef.current[table] || 0;
    const lastAt = lastLocalMutationAtRef.current[table] || 0;
    return pending > 0 || Date.now() - lastAt < 3500;
  }, []);

  const persistEntityMutation = useCallback(async (table: CloudSyncTable, task: () => Promise<boolean>) => {
    pendingWritesRef.current[table] = (pendingWritesRef.current[table] || 0) + 1;
    lastLocalMutationAtRef.current[table] = Date.now();
    try {
      let ok = await task();
      if (!ok) {
        await new Promise((r) => setTimeout(r, 1200));
        ok = await task();
      }
      if (ok) {
        try {
          localStorage.setItem('fzp_cloud_synced_once', 'true');
        } catch {}
      }
      return ok;
    } catch {
      return false;
    } finally {
      pendingWritesRef.current[table] = Math.max(0, (pendingWritesRef.current[table] || 1) - 1);
      lastLocalMutationAtRef.current[table] = Date.now();
    }
  }, []);

  // Unified Cloud Pull Engine (Synchronizes any or all Supabase tables across browsers & devices)
  const syncInProgressRef = React.useRef<boolean>(false);
  const syncTablesFromCloud = useCallback(
    async (
      targetTables?: CloudSyncTable[],
      options?: { isInitial?: boolean; force?: boolean; refreshMedia?: boolean }
    ): Promise<boolean> => {
      const allTables: CloudSyncTable[] = [
        'store_settings',
        'categories',
        'products',
        'tables',
        'comandas',
        'customers',
        'orders',
        'app_users',
        'waiters',
        'drivers',
      ];
      const tablesToFetch = targetTables && targetTables.length > 0 ? Array.from(new Set(targetTables)) : allTables;
      const shouldSync = (t: CloudSyncTable) => tablesToFetch.includes(t);

      // Avoid piling up concurrent background syncs
      if (syncInProgressRef.current && !options?.force) {
        return false;
      }

      syncInProgressRef.current = true;
      try {
        const [
          supSettings,
          supCategories,
          supProducts,
          supTables,
          supComandas,
          supCustomers,
          supOrders,
          supUsers,
          supWaiters,
          supDrivers,
        ] = await Promise.all([
          shouldSync('store_settings') ? syncStoreSettingsLiteFromSupabase() : Promise.resolve(null),
          shouldSync('categories') ? syncCategoriesFromSupabase() : Promise.resolve(null),
          shouldSync('products') ? syncProductsLiteFromSupabase() : Promise.resolve(null),
          shouldSync('tables') ? syncTablesFromSupabase() : Promise.resolve(null),
          shouldSync('comandas') ? syncComandasFromSupabase() : Promise.resolve(null),
          shouldSync('customers') ? syncCustomersFromSupabase() : Promise.resolve(null),
          shouldSync('orders') ? syncOrdersFromSupabase() : Promise.resolve(null),
          shouldSync('app_users') ? syncUsersFromSupabase() : Promise.resolve(null),
          shouldSync('waiters') ? syncWaitersFromSupabase() : Promise.resolve(null),
          shouldSync('drivers') ? syncDriversFromSupabase() : Promise.resolve(null),
        ]);

        // Filter out any legacy system demo rows that might still exist in Supabase
        const cleanCategories = supCategories ? filterNonDemoCategories(supCategories) : null;
        const cleanProducts = supProducts ? filterNonDemoProducts(supProducts) : null;
        const cleanTables = supTables ? filterNonDemoTables(supTables) : null;
        const cleanComandas = supComandas ? filterNonDemoComandas(supComandas) : null;
        const cleanCustomers = supCustomers ? filterNonDemoCustomers(supCustomers) : null;
        const cleanOrders = supOrders ? filterNonDemoOrders(supOrders) : null;
        const cleanUsers = supUsers ? filterNonDemoUsers(supUsers) : null;
        const cleanWaiters = supWaiters ? filterNonDemoWaiters(supWaiters) : null;
        const cleanDrivers = supDrivers ? filterNonDemoDrivers(supDrivers) : null;

        // If any legacy demo records were detected in Supabase, clean them automatically
        const hadLegacyDemoInSupabase =
          (supCategories && cleanCategories && supCategories.length !== cleanCategories.length) ||
          (supProducts && cleanProducts && supProducts.length !== cleanProducts.length) ||
          (supTables && cleanTables && supTables.length !== cleanTables.length) ||
          (supComandas && cleanComandas && supComandas.length !== cleanComandas.length) ||
          (supCustomers && cleanCustomers && supCustomers.length !== cleanCustomers.length) ||
          (supOrders && cleanOrders && supOrders.length !== cleanOrders.length) ||
          (supUsers && cleanUsers && supUsers.length !== cleanUsers.length) ||
          (supWaiters && cleanWaiters && supWaiters.length !== cleanWaiters.length) ||
          (supDrivers && cleanDrivers && supDrivers.length !== cleanDrivers.length);

        if (hadLegacyDemoInSupabase) {
          purgeLegacyDemoRecordsFromSupabase().catch(() => {});
        }

        // Determine if Supabase already holds cloud data (prevents wiping local unsynced admin data on a brand-new empty DB)
        const previouslySyncedCloud = (() => {
          try {
            return localStorage.getItem('fzp_cloud_synced_once') === 'true';
          } catch {
            return false;
          }
        })();

        const remoteHasAnyData =
          supSettings !== null ||
          Boolean(cleanCategories && cleanCategories.length > 0) ||
          Boolean(cleanProducts && cleanProducts.length > 0) ||
          Boolean(cleanTables && cleanTables.length > 0) ||
          Boolean(cleanComandas && cleanComandas.length > 0) ||
          Boolean(cleanCustomers && cleanCustomers.length > 0) ||
          Boolean(cleanOrders && cleanOrders.length > 0) ||
          Boolean(cleanUsers && cleanUsers.length > 0) ||
          Boolean(cleanWaiters && cleanWaiters.length > 0) ||
          Boolean(cleanDrivers && cleanDrivers.length > 0);

        if (remoteHasAnyData) {
          try {
            localStorage.setItem('fzp_cloud_synced_once', 'true');
          } catch {}
        }

        const allowEmptyOverwrite = Boolean(options?.force || previouslySyncedCloud || remoteHasAnyData);
        const canApply = (tbl: CloudSyncTable) => Boolean(options?.force || !isEntityMutationProtected(tbl));

        const applyListIfChanged = <T,>(
          setter: React.Dispatch<React.SetStateAction<T[]>>,
          storageKey: string,
          incoming: T[] | null,
          tbl: CloudSyncTable
        ) => {
          if (incoming === null || !canApply(tbl)) return;
          if (incoming.length === 0 && !allowEmptyOverwrite) return;
          setter((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(incoming)) {
              return prev;
            }
            writeStorageSilent(storageKey, JSON.stringify(incoming));
            return incoming;
          });
        };

        if (supSettings && canApply('store_settings')) {
          const sanitized = sanitizeDemoSettings(supSettings);
          setSettings((prev) => {
            const merged: StoreSettings = {
              ...sanitized,
              logoUrl: sanitized.logoUrl || imageCacheRef.current[STORE_LOGO_CACHE_KEY] || prev.logoUrl || '',
            };
            const comparablePrev = { ...prev, logoUrl: '' };
            const comparableNext = { ...merged, logoUrl: '' };
            if (JSON.stringify(comparablePrev) === JSON.stringify(comparableNext) && prev.logoUrl === merged.logoUrl) {
              return prev;
            }
            writeStorageSilent('fzp_settings', serializeSettingsForStorage(merged));
            return merged;
          });
        }

        applyListIfChanged(setCategories, 'fzp_categories', cleanCategories, 'categories');

        if (cleanProducts !== null && canApply('products') && (cleanProducts.length > 0 || allowEmptyOverwrite)) {
          const missingIds: string[] = [];
          setProducts((prev) => {
            const prevMap = new Map<string, Product>(prev.map((p) => [p.id, p]));
            const hydrated = cleanProducts.map((p) => {
              const cachedImg = p.image || imageCacheRef.current[p.id] || prevMap.get(p.id)?.image || '';
              if (!cachedImg && !hydratedMediaIdsRef.current.has(p.id)) {
                missingIds.push(p.id);
              }
              return cachedImg ? { ...p, image: cachedImg } : p;
            });

            // Fast equality check on lite metadata + whether any image changed
            const prevLite = serializeProductsForStorage(prev);
            const nextLite = serializeProductsForStorage(hydrated);
            const sameImages =
              prev.length === hydrated.length &&
              hydrated.every((p, idx) => prev[idx]?.id === p.id && prev[idx]?.image === p.image);

            if (prevLite === nextLite && sameImages) {
              return prev;
            }
            writeStorageSilent('fzp_products', nextLite);
            return hydrated;
          });

          if (options?.refreshMedia) {
            hydrateMissingMediaFromCloud({
              forceProductIds: cleanProducts.map((p) => p.id),
              forceLogo: shouldSync('store_settings'),
            }).catch(() => {});
          } else if (missingIds.length > 0 || (!settingsRef.current.logoUrl && shouldSync('store_settings'))) {
            hydrateMissingMediaFromCloud().catch(() => {});
          }
        } else if (options?.refreshMedia && shouldSync('store_settings')) {
          hydrateMissingMediaFromCloud({ forceLogo: true }).catch(() => {});
        }

        applyListIfChanged(setTables, 'fzp_tables', cleanTables, 'tables');
        applyListIfChanged(setComandas, 'fzp_comandas', cleanComandas, 'comandas');
        applyListIfChanged(setCustomers, 'fzp_customers', cleanCustomers, 'customers');
        applyListIfChanged(setWaiters, 'fzp_waiters', cleanWaiters, 'waiters');
        applyListIfChanged(setDrivers, 'fzp_drivers', cleanDrivers, 'drivers');

        if (cleanUsers !== null && canApply('app_users') && (cleanUsers.length > 0 || allowEmptyOverwrite)) {
          usersRef.current = cleanUsers;
          writeStorageSilent('fzp_users', JSON.stringify(cleanUsers));
          setUsers((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(cleanUsers)) return prev;
            return cleanUsers;
          });

          const activeSessionUser = currentUserRef.current;
          if (activeSessionUser && cleanUsers.length > 0) {
            const matchedRemoteUser = cleanUsers.find((u) => u.id === activeSessionUser.id);
            if (matchedRemoteUser) {
              if (matchedRemoteUser.status === 'inativo') {
                setCurrentUser(null);
              } else if (JSON.stringify(matchedRemoteUser) !== JSON.stringify(activeSessionUser)) {
                setCurrentUser(matchedRemoteUser);
              }
            }
          }
        }

        if (cleanOrders !== null && canApply('orders') && (cleanOrders.length > 0 || allowEmptyOverwrite)) {
          let deletedIds = new Set<string>();
          try {
            const raw = localStorage.getItem('fzp_deleted_orders');
            if (raw) deletedIds = new Set(JSON.parse(raw));
          } catch {}

          const validOrders = cleanOrders.filter((o) => o?.id && !deletedIds.has(String(o.id).trim()));

          if (options?.isInitial) {
            // Pre-seed all existing remote orders so they NEVER trigger false alerts on page load/refresh
            validOrders.forEach((o) => {
              if (o?.id) processedOrderAlertsRef.current.add(String(o.id).trim());
              if (o?.code) processedOrderAlertsRef.current.add(String(o.code).trim());
              markOrderObjectAlerted(o);
            });
          } else if (viewModeRef.current !== 'public' && isBootstrapReadyRef.current) {
            validOrders.forEach((ord) => {
              const ordIdStr = String(ord.id || '').trim();
              const ordCodeStr = ord.code ? String(ord.code).trim() : '';
              const alreadyKnown =
                (ordIdStr && processedOrderAlertsRef.current.has(ordIdStr)) ||
                (ordCodeStr && processedOrderAlertsRef.current.has(ordCodeStr)) ||
                isOrderObjectAlerted(ord);

              if (!alreadyKnown) {
                triggerNewOnlineOrderAlert(ord);
              }
            });
          }

          setOrders((prev) => {
            if (JSON.stringify(prev) === JSON.stringify(validOrders)) return prev;
            writeStorageSilent('fzp_orders', JSON.stringify(validOrders));
            return validOrders;
          });
        }

        return true;
      } catch {
        return false;
      } finally {
        syncInProgressRef.current = false;
      }
    },
    [isEntityMutationProtected, hydrateMissingMediaFromCloud]
  );

  const syncNowFromSupabase = useCallback(
    async (options?: { force?: boolean; tables?: CloudSyncTable[]; refreshMedia?: boolean }): Promise<boolean> => {
      return syncTablesFromCloud(options?.tables, {
        isInitial: false,
        force: options?.force ?? true,
        refreshMedia: options?.refreshMedia ?? (options?.force ?? true),
      });
    },
    [syncTablesFromCloud]
  );

  // Supabase Initial Sync (loads lightweight tables first in ~0.7s, then streams missing images)
  useEffect(() => {
    let isMounted = true;
    async function loadFromSupabase() {
      try {
        const initialTables: CloudSyncTable[] | undefined =
          viewModeRef.current === 'public'
            ? ['store_settings', 'categories', 'products', 'tables']
            : undefined;
        await syncTablesFromCloud(initialTables, { isInitial: true });
        if (isMounted) {
          isBootstrapReadyRef.current = true;
        }
      } catch {
        if (isMounted) {
          isBootstrapReadyRef.current = true;
        }
      } finally {
        if (isMounted) {
          setIsSyncingInitialData(false);
        }
      }
    }
    loadFromSupabase();
    return () => {
      isMounted = false;
    };
  }, [syncTablesFromCloud]);

  // Whenever user logs in or opens public menu, hydrate media; when switching from public to admin, sync admin tables
  useEffect(() => {
    if (viewMode === 'admin' && isBootstrapReadyRef.current) {
      syncTablesFromCloud(undefined, { isInitial: false }).catch(() => {});
    }
    if (currentUser || viewMode === 'public') {
      hydrateMissingMediaFromCloud().catch(() => {});
    }
  }, [currentUser, viewMode, hydrateMissingMediaFromCloud, syncTablesFromCloud]);

  // Supabase Realtime + Focus/Visibility + Resilient Background Multi-Device Sync
  useEffect(() => {
    const publicTables: CloudSyncTable[] = ['store_settings', 'categories', 'products', 'tables'];
    const operationalTables: CloudSyncTable[] = currentUser
      ? ['orders', 'tables', 'comandas', 'store_settings']
      : ['orders', 'tables', 'comandas', 'store_settings', 'app_users'];
    const allTables: CloudSyncTable[] = [
      'store_settings',
      'categories',
      'products',
      'tables',
      'comandas',
      'customers',
      'orders',
      'app_users',
      'waiters',
      'drivers',
    ];

    const watchedTables = viewMode === 'public' ? publicTables : allTables;
    const pendingRealtimeTables = new Set<CloudSyncTable>();
    let realtimeDebounceTimer: ReturnType<typeof setTimeout> | null = null;
    let lastResumeSyncAt = 0;

    const flushRealtimeTables = () => {
      if (pendingRealtimeTables.size === 0) return;
      const batch = Array.from(pendingRealtimeTables);
      pendingRealtimeTables.clear();
      const mediaChanged = batch.includes('products') || batch.includes('store_settings');
      syncTablesFromCloud(batch, { isInitial: false, refreshMedia: mediaChanged }).catch(() => {});
    };

    const unsubscribeRealtime = subscribeToSupabaseChanges(watchedTables, (changedTable) => {
      if (!isBootstrapReadyRef.current) return;
      pendingRealtimeTables.add(changedTable);
      if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
      realtimeDebounceTimer = setTimeout(flushRealtimeTables, 300);
    });

    const handleResumeSync = () => {
      if (!isBootstrapReadyRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const now = Date.now();
      if (now - lastResumeSyncAt < 4000) return;
      lastResumeSyncAt = now;
      syncTablesFromCloud(viewMode === 'public' ? publicTables : operationalTables, { isInitial: false }).catch(() => {});
    };

    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('online', handleResumeSync);
    document.addEventListener('visibilitychange', handleResumeSync);

    let pollCount = 0;
    const intervalMs = viewMode === 'public' ? 8000 : 5000;
    const interval = setInterval(() => {
      if (!isBootstrapReadyRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      pollCount += 1;

      if (viewMode === 'public') {
        syncTablesFromCloud(publicTables, { isInitial: false }).catch(() => {});
      } else if (pollCount % 3 === 0) {
        // Every 15s sync all 10 tables lite (products, categories, customers, users, waiters, drivers, orders, tables, comandas, settings)
        syncTablesFromCloud(allTables, { isInitial: false }).catch(() => {});
      } else {
        // Every 5s sync fast-changing operational tables
        syncTablesFromCloud(operationalTables, { isInitial: false }).catch(() => {});
      }
    }, intervalMs);

    return () => {
      unsubscribeRealtime();
      if (realtimeDebounceTimer) clearTimeout(realtimeDebounceTimer);
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('online', handleResumeSync);
      document.removeEventListener('visibilitychange', handleResumeSync);
      clearInterval(interval);
    };
  }, [viewMode, Boolean(currentUser), syncTablesFromCloud]);

  useEffect(() => {
    if (currentUser) {
      try {
        sessionStorage.setItem('fzp_admin_session', JSON.stringify(currentUser));
        localStorage.removeItem('fzp_current_user');
        localStorage.removeItem('fzp_user_logged_out');
      } catch {}
    } else {
      try {
        sessionStorage.removeItem('fzp_admin_session');
        localStorage.removeItem('fzp_current_user');
        localStorage.setItem('fzp_user_logged_out', 'true');
      } catch {}
    }
  }, [currentUser]);

  const loginUser = (identifier: string, pinInput?: string): { success: boolean; message?: string } => {
    const cleanId = (identifier || '').trim().toLowerCase();
    const cleanPin = (pinInput || '').trim();

    if (!cleanId) {
      return { success: false, message: 'Por favor, informe seu e-mail ou nome de usuário.' };
    }

    if (!cleanPin) {
      return { success: false, message: 'Por favor, digite a senha ou PIN de acesso.' };
    }

    const storedUsers = filterNonDemoUsers(loadFromStorage<AppUser[]>('fzp_users', []));
    const availableUsers = usersRef.current.length > 0 ? usersRef.current : storedUsers;

    const found = availableUsers.find(
      (u) =>
        u.email.toLowerCase() === cleanId ||
        u.id.toLowerCase() === cleanId ||
        u.name.toLowerCase() === cleanId
    );

    if (!found) {
      return { success: false, message: 'Usuário não encontrado. Verifique seu login.' };
    }

    if (found.status === 'inativo') {
      return { success: false, message: 'Usuário está inativo. Fale com o gerente ou administrador.' };
    }

    const requiredPin = (found.pin || '').trim();

    if (!requiredPin || requiredPin !== cleanPin) {
      return { success: false, message: 'Senha ou PIN de acesso incorreto. Tente novamente.' };
    }

    try {
      sessionStorage.setItem('fzp_admin_session', JSON.stringify(found));
      localStorage.removeItem('fzp_current_user');
      localStorage.removeItem('fzp_user_logged_out');
    } catch {}

    setCurrentUser(found);
    setViewMode('admin');

    if (found.role === 'garcom') {
      setActiveTab('mesas');
    }

    addToast({
      title: `Bem-vindo(a), ${found.name}!`,
      message: `Acesso realizado como ${found.role === 'admin' ? 'Administrador' : 'Garçom'}.`,
      type: 'success',
    });

    return { success: true };
  };

  const logoutUser = () => {
    try {
      sessionStorage.removeItem('fzp_admin_session');
      localStorage.removeItem('fzp_current_user');
      localStorage.setItem('fzp_user_logged_out', 'true');
    } catch {}
    setCurrentUser(null);
    setViewMode('admin');
    addToast({
      title: 'Sessão encerrada',
      message: 'Sua sessão foi encerrada. Para acessar a área do administrador, informe login e senha.',
      type: 'info',
    });
  };

  const addUser = (userData: Omit<AppUser, 'id'>) => {
    const newUser: AppUser = {
      ...userData,
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    usersRef.current = [newUser, ...usersRef.current];
    setUsers((prev) => [newUser, ...prev]);
    persistEntityMutation('app_users', () => upsertUserToSupabase(newUser));

    addToast({
      title: 'Usuário criado com sucesso',
      message: `Novo ${userData.role === 'admin' ? 'Administrador' : 'Garçom'} adicionado: ${userData.name}`,
      type: 'success',
    });
  };

  const updateUser = (id: string, userData: Partial<AppUser>) => {
    const existing = users.find((u) => u.id === id);
    if (!existing) return;
    const updatedUser: AppUser = { ...existing, ...userData };

    setUsers((prev) => prev.map((u) => (u.id === id ? updatedUser : u)));
    if (currentUser?.id === id) {
      setCurrentUser(updatedUser);
    }
    persistEntityMutation('app_users', () => upsertUserToSupabase(updatedUser));
  };

  const deleteUser = (id: string) => {
    const targetUser = users.find((u) => u.id === id);
    if (!targetUser) return;

    // Prevent deleting the last admin
    const remainingAdmins = users.filter((u) => u.role === 'admin' && u.id !== id);
    if (targetUser.role === 'admin' && remainingAdmins.length === 0) {
      addToast({
        title: 'Ação não permitida',
        message: 'O sistema deve ter pelo menos um usuário Administrador.',
        type: 'warning',
      });
      return;
    }

    setUsers((prev) => prev.filter((u) => u.id !== id));
    persistEntityMutation('app_users', () => deleteUserFromSupabase(id));

    if (currentUser?.id === id) {
      setCurrentUser(null);
    }
  };

  // PDV / Store Cart
  const [pdvCart, setPdvCart] = useState<CartItem[]>(() => loadFromStorage<CartItem[]>('fzp_pdv_cart', []));

  useEffect(() => {
    safeSetItem('fzp_pdv_cart', JSON.stringify(pdvCart));
  }, [pdvCart]);

  // Receipt modal
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<Order | null>(null);

  // Toast Notifications & Sound State
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Periodic Backup & Storage Management State
  const [lastAutoBackup, setLastAutoBackup] = useState<string | null>(() => {
    return localStorage.getItem('fzp_last_backup_time');
  });

  const performAutoBackup = useCallback(() => {
    try {
      const nowIso = new Date().toISOString();
      safeSetItem('fzp_last_backup_time', nowIso);
      setLastAutoBackup(nowIso);

      // Save key entities cleanly without blocking main thread on 20MB base64 media
      const liteSettings = JSON.parse(serializeSettingsForStorage(settings));
      const liteProducts = JSON.parse(serializeProductsForStorage(products));
      safeSetItem('fzp_settings', JSON.stringify(liteSettings));
      safeSetItem('fzp_products', JSON.stringify(liteProducts));
      safeSetItem('fzp_categories', JSON.stringify(categories));
      safeSetItem('fzp_customers', JSON.stringify(customers));
      safeSetItem('fzp_orders', JSON.stringify(orders));
      safeSetItem('fzp_tables', JSON.stringify(tables));
      safeSetItem('fzp_comandas', JSON.stringify(comandas));

      const backupPayload = {
        version: '1.0.0',
        backupTimestamp: nowIso,
        settings: liteSettings,
        products: liteProducts,
        categories,
        customers,
        orders,
        tables,
        comandas,
        users,
        waiters,
        drivers,
      };
      // Try writing compact backup snapshot
      safeSetItem('fzp_auto_backup', JSON.stringify(backupPayload));
      return true;
    } catch (err) {
      console.warn('Erro ao realizar backup automático:', err);
      return false;
    }
  }, [settings, products, categories, customers, orders, tables, comandas, users, waiters, drivers]);

  // Automatic periodic backup every 3 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      performAutoBackup();
    }, 3 * 60 * 1000);
    return () => clearInterval(interval);
  }, [performAutoBackup]);

  const performManualBackup = () => {
    const ok = performAutoBackup();
    if (ok) {
      addToast({
        title: 'Backup Salvo com Sucesso!',
        message: 'Cópia de segurança completa gravada no navegador.',
        type: 'success',
      });
    }
  };

  const exportDatabaseJSON = () => {
    try {
      const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const backupPayload = {
        system: 'Faz o Pedido OS',
        version: '1.0.0',
        backupTimestamp: new Date().toISOString(),
        settings,
        products,
        categories,
        customers,
        orders,
        tables,
        comandas,
        users,
        waiters,
        drivers,
      };

      const jsonStr = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `backup_sistema_faz_o_pedido_${nowStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      performAutoBackup();

      addToast({
        title: 'Backup JSON Exportado!',
        message: 'Arquivo do banco de dados (pedidos, clientes e produtos) foi baixado.',
        type: 'success',
      });
    } catch (err) {
      console.error('Erro ao exportar JSON:', err);
      addToast({
         title: 'Erro na Exportação',
         message: 'Não foi possível gerar o arquivo JSON de backup.',
         type: 'warning',
      });
    }
  };

  const importDatabaseJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Formato JSON inválido');
      }

      if (parsed.settings) setSettings(sanitizeDemoSettings(parsed.settings));
      if (Array.isArray(parsed.products)) setProducts(filterNonDemoProducts(parsed.products));
      if (Array.isArray(parsed.categories)) setCategories(filterNonDemoCategories(parsed.categories));
      if (Array.isArray(parsed.customers)) setCustomers(filterNonDemoCustomers(parsed.customers));
      if (Array.isArray(parsed.orders)) setOrders(filterNonDemoOrders(parsed.orders));
      if (Array.isArray(parsed.tables)) setTables(filterNonDemoTables(parsed.tables));
      if (Array.isArray(parsed.comandas)) setComandas(filterNonDemoComandas(parsed.comandas));
      if (Array.isArray(parsed.users)) setUsers(filterNonDemoUsers(parsed.users));
      if (Array.isArray(parsed.waiters)) setWaiters(filterNonDemoWaiters(parsed.waiters));
      if (Array.isArray(parsed.drivers)) setDrivers(filterNonDemoDrivers(parsed.drivers));

      // Async sync to Supabase only for admin-registered records
      if (currentUser?.role === 'admin') {
        exportAllDataToSupabase(parsed).catch(() => {});
      }

      const nowIso = new Date().toISOString();
      localStorage.setItem('fzp_last_backup_time', nowIso);
      setLastAutoBackup(nowIso);

      addToast({
        title: 'Banco de Dados Restaurado!',
        message: 'Todos os pedidos, clientes, produtos e configurações foram importados com sucesso.',
        type: 'success',
      });

      return true;
    } catch (err) {
      console.error('Erro ao importar JSON:', err);
      addToast({
        title: 'Falha na Importação',
        message: 'O arquivo JSON selecionado é inválido ou incompatível.',
        type: 'warning',
      });
      return false;
    }
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearToasts = () => {
    setToasts([]);
  };

  const addToast = (toastData: Omit<ToastNotification, 'id' | 'createdAt'>) => {
    const newToast: ToastNotification = {
      ...toastData,
      id: `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    };
    setToasts((prev) => [newToast, ...prev].slice(0, 6));
    if (soundEnabled && !toastData.skipSound) {
      playNotificationSound();
    }
  };




  // Actions
  // Actions
  const updateSettings = (newSettings: Partial<StoreSettings>) => {
    let updated: StoreSettings | null = null;
    setSettings((prev) => {
      const next = { ...prev, ...newSettings };
      if (newSettings.name !== undefined) {
        if (!prev.pixName || prev.pixName === prev.name || prev.pixName === "BAR DO ACANTO" || prev.pixName === "ACANTO'S BAR") {
          next.pixName = newSettings.name;
        }
        document.title = `${newSettings.name} - PDV & Cardápio Digital`;
      }
      updated = next;
      if (newSettings.logoUrl !== undefined) {
        imageCacheRef.current[STORE_LOGO_CACHE_KEY] = newSettings.logoUrl;
        hydratedMediaIdsRef.current.add(STORE_LOGO_CACHE_KEY);
        saveCachedImagesBatch({ [STORE_LOGO_CACHE_KEY]: newSettings.logoUrl }).catch(() => {});
      }
      safeSetItem('fzp_settings', serializeSettingsForStorage(next));
      return next;
    });

    if (updated) {
      const toSave = updated;
      persistEntityMutation('store_settings', () => upsertStoreSettingsToSupabase(toSave));
    }
  };

  const addProduct = (productData: Omit<Product, 'id'>) => {
    const newProduct: Product = {
      ...productData,
      id: `prod-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    if (newProduct.image) {
      imageCacheRef.current[newProduct.id] = newProduct.image;
      hydratedMediaIdsRef.current.add(newProduct.id);
      saveCachedImagesBatch({ [newProduct.id]: newProduct.image }).catch(() => {});
    }
    setProducts((prev) => {
      const next = [newProduct, ...prev];
      safeSetItem('fzp_products', serializeProductsForStorage(next));
      return next;
    });
    persistEntityMutation('products', () => upsertProductToSupabase(newProduct));
  };

  const updateProduct = (id: string, productData: Partial<Product>) => {
    let updatedProduct: Product | null = null;
    setProducts((prev) => {
      const next = prev.map((p) => {
        if (p.id === id) {
          updatedProduct = { ...p, ...productData };
          return updatedProduct;
        }
        return p;
      });
      safeSetItem('fzp_products', serializeProductsForStorage(next));
      return next;
    });

    if (updatedProduct) {
      const toSave: Product = updatedProduct;
      if (productData.image !== undefined) {
        imageCacheRef.current[toSave.id] = toSave.image || '';
        hydratedMediaIdsRef.current.add(toSave.id);
        saveCachedImagesBatch({ [toSave.id]: toSave.image || '' }).catch(() => {});
      }
      persistEntityMutation('products', () => upsertProductToSupabase(toSave));
    }
  };

  const deleteProduct = (id: string) => {
    let deletedName = '';
    delete imageCacheRef.current[id];
    deleteCachedImage(id).catch(() => {});
    setProducts((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) deletedName = target.name;
      const next = prev.filter((p) => p.id !== id);
      safeSetItem('fzp_products', serializeProductsForStorage(next));
      return next;
    });
    persistEntityMutation('products', () => deleteProductFromSupabase(id));
    if (deletedName) {
      addToast({
        title: 'Produto Excluído',
        message: `O produto "${deletedName}" foi removido do cardápio.`,
        type: 'info',
      });
    }
  };

  const toggleProductAvailable = (id: string) => {
    let updatedProduct: Product | null = null;
    setProducts((prev) => {
      const next = prev.map((p) => {
        if (p.id === id) {
          updatedProduct = { ...p, available: !p.available };
          return updatedProduct;
        }
        return p;
      });
      safeSetItem('fzp_products', serializeProductsForStorage(next));
      return next;
    });

    if (updatedProduct) {
      const toSave = updatedProduct as Product;
      const isAvailable = toSave.available;
      const prodName = toSave.name;
      persistEntityMutation('products', () => upsertProductToSupabase(toSave));
      addToast({
        title: isAvailable ? 'Produto Disponível' : 'Produto Pausado',
        message: `O produto "${prodName}" agora está ${isAvailable ? 'disponível' : 'pausado'} no cardápio.`,
        type: isAvailable ? 'success' : 'info',
      });
    }
  };

  const addCategory = (categoryData: Omit<Category, 'id'>) => {
    const newCat: Category = {
      ...categoryData,
      id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setCategories((prev) => {
      const next = [...prev, newCat];
      safeSetItem('fzp_categories', JSON.stringify(next));
      return next;
    });
    persistEntityMutation('categories', () => upsertCategoryToSupabase(newCat));
    addToast({
      title: 'Categoria Criada',
      message: `A categoria "${newCat.name}" foi adicionada com sucesso.`,
      type: 'success',
    });
  };

  const updateCategory = (id: string, data: Partial<Category>) => {
    let updatedCat: Category | null = null;
    setCategories((prev) => {
      const next = prev.map((c) => {
        if (c.id === id) {
          updatedCat = { ...c, ...data };
          return updatedCat;
        }
        return c;
      });
      safeSetItem('fzp_categories', JSON.stringify(next));
      return next;
    });

    if (updatedCat) {
      const toSave = updatedCat;
      persistEntityMutation('categories', () => upsertCategoryToSupabase(toSave));
    }
    addToast({
      title: 'Categoria Atualizada',
      message: 'As alterações na categoria foram salvas com sucesso.',
      type: 'success',
    });
  };

  const deleteCategory = (id: string) => {
    let catName = '';
    setCategories((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) catName = target.name;
      const next = prev.filter((c) => c.id !== id);
      safeSetItem('fzp_categories', JSON.stringify(next));
      return next;
    });
    persistEntityMutation('categories', () => deleteCategoryFromSupabase(id));
    if (catName) {
      addToast({
        title: 'Categoria Excluída',
        message: `A categoria "${catName}" foi removida.`,
        type: 'info',
      });
    }
  };

  // Customers
  const addCustomer = (data: Omit<Customer, 'id' | 'totalSpent' | 'totalOrders' | 'createdAt'>): Customer => {
    const existing = customers.find((c) => c.phone.replace(/\D/g, '') === data.phone.replace(/\D/g, ''));
    if (existing) {
      return existing;
    }
    const newCustomer: Customer = {
      ...data,
      id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      totalSpent: 0,
      totalOrders: 0,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setCustomers((prev) => [newCustomer, ...prev]);
    persistEntityMutation('customers', () => upsertCustomerToSupabase(newCustomer));
    return newCustomer;
  };

  const updateCustomer = (id: string, data: Partial<Customer>) => {
    let updatedCustomer: Customer | null = null;
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          updatedCustomer = { ...c, ...data };
          return updatedCustomer;
        }
        return c;
      })
    );
    if (updatedCustomer) {
      const toSave = updatedCustomer;
      persistEntityMutation('customers', () => upsertCustomerToSupabase(toSave));
    }
  };

  const deleteCustomer = (id: string) => {
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    persistEntityMutation('customers', () => deleteCustomerFromSupabase(id));
  };

  // Cart
  const addToPdvCart = (item: CartItem) => {
    setPdvCart((prev) => [...prev, item]);
  };

  const removeFromPdvCart = (index: number) => {
    setPdvCart((prev) => prev.filter((_, i) => i !== index));
  };

  const updatePdvCartQty = (index: number, quantity: number) => {
    if (quantity <= 0) {
      removeFromPdvCart(index);
      return;
    }
    setPdvCart((prev) =>
      prev.map((item, i) => (i === index ? { ...item, quantity } : item))
    );
  };

  const clearPdvCart = () => {
    setPdvCart([]);
  };

  // Create Order
  const createOrder = (orderData: Omit<Order, 'id' | 'code' | 'createdAt'>): Order => {
    const maxCodeNum = orders.reduce((max, o) => {
      const num = parseInt(String(o.code || '').replace(/\D/g, ''), 10);
      return Number.isFinite(num) && num > max ? num : max;
    }, 1045);
    const nextCodeNumber = maxCodeNum + 1;
    const newOrder: Order = {
      ...orderData,
      id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: `#${nextCodeNumber}`,
      createdAt: new Date().toISOString(),
    };

    // Trava de segurança contra disparo duplicado de alerta
    processedOrderAlertsRef.current.add(newOrder.id);
    if (newOrder.code) processedOrderAlertsRef.current.add(newOrder.code);
    markOrderObjectAlerted(newOrder);

    setOrders((prev) => [newOrder, ...prev]);
    persistEntityMutation('orders', () => upsertOrderToSupabase(newOrder));

    // Trigger visual Toast notification & audio alert ONLY for new pending orders when in admin mode
    const isPdv = newOrder.type === 'pdv';
    const isFinalizedSale = newOrder.status === 'entregue' || newOrder.status === 'cancelado' || isPdv;

    if (!isFinalizedSale && viewMode !== 'public') {
      const sourceTitle = 'Cardápio Digital';
      const sourceType: ToastNotification['type'] = 'order_cardapio';
      const itemsCount = newOrder.items.reduce((sum, item) => sum + item.quantity, 0);
      const formattedTotal = `R$ ${newOrder.total.toFixed(2).replace('.', ',')}`;
      const customerNameStr = newOrder.customer?.name ? ` • ${newOrder.customer.name}` : '';

      addToast({
        title: `${sourceTitle} ${newOrder.code}`,
        message: `${itemsCount} ${itemsCount === 1 ? 'item' : 'itens'} (${formattedTotal})${customerNameStr}`,
        type: sourceType,
        order: newOrder,
        autoClose: true,
      });

      handleDigitalMenuOrderAlerts(newOrder, setSelectedReceiptOrder, settings);
    }

    // Update or create customer stats if phone is provided
    if (orderData.customer?.phone) {
      const cleanPhone = orderData.customer.phone.replace(/\D/g, '');
      if (cleanPhone.length >= 8) {
        const existingCustomer = customers.find((c) => c.phone.replace(/\D/g, '') === cleanPhone);
        if (existingCustomer) {
          const updatedCustomer: Customer = {
            ...existingCustomer,
            totalOrders: existingCustomer.totalOrders + 1,
            totalSpent: existingCustomer.totalSpent + newOrder.total,
            ...(orderData.customer.address && !existingCustomer.address
              ? {
                  address: {
                    street: orderData.customer.address,
                    number: '',
                    neighborhood: '',
                    city: '',
                  },
                }
              : {}),
          };
          setCustomers((prev) => prev.map((c) => (c.id === existingCustomer.id ? updatedCustomer : c)));
          persistEntityMutation('customers', () => upsertCustomerToSupabase(updatedCustomer));
        } else {
          const createdCustomer: Customer = {
            id: `cli-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            name: orderData.customer.name || 'Cliente',
            phone: cleanPhone,
            totalOrders: 1,
            totalSpent: newOrder.total,
            createdAt: new Date().toISOString().split('T')[0],
            ...(orderData.customer.address
              ? {
                  address: {
                    street: orderData.customer.address,
                    number: '',
                    neighborhood: '',
                    city: '',
                  },
                }
              : {}),
          };
          setCustomers((prev) => [createdCustomer, ...prev]);
          persistEntityMutation('customers', () => upsertCustomerToSupabase(createdCustomer));
        }
      }
    }

    return newOrder;
  };

  const updateOrderStatus = (orderId: string, status: OrderStatus) => {
    let updatedOrder: Order | null = null;
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          updatedOrder = { ...ord, status };
          return updatedOrder;
        }
        return ord;
      })
    );
    if (updatedOrder) {
      const toSave = updatedOrder;
      persistEntityMutation('orders', () => upsertOrderToSupabase(toSave));
    }
  };

  const updateOrderPaymentMethod = (orderId: string, paymentMethod: PaymentMethod) => {
    let orderCode = '';
    let orderTotal = 0;
    let isPgSettled = false;
    let updatedOrder: Order | null = null;
    const isPendingMethod = paymentMethod === 'pg' || paymentMethod === 'parcial';
    const newPaymentStatus: 'pendente' | 'pago' = isPendingMethod ? 'pendente' : 'pago';

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id === orderId) {
          orderCode = ord.code;
          orderTotal = ord.total;
          if ((ord.paymentMethod === 'pg' || ord.paymentMethod === 'parcial') && !isPendingMethod) {
            isPgSettled = true;
          }

          let nextPartials = ord.partialPayments ? [...ord.partialPayments] : undefined;
          const prevPaid = ord.paidAmount || 0;
          const remainingBefore = Math.max(0, +(ord.total - prevPaid).toFixed(2));
          if (!isPendingMethod && nextPartials && remainingBefore > 0.009) {
            nextPartials.push({
              id: `pp-${Date.now()}`,
              amount: remainingBefore,
              method: paymentMethod as BasePaymentMethod,
              paidAt: new Date().toISOString(),
              note: 'Quitação do saldo restante',
            });
          }

          const updated: Order = {
            ...ord,
            paymentMethod: !isPendingMethod && nextPartials && nextPartials.length > 0 ? 'parcial' : paymentMethod,
            paymentStatus: newPaymentStatus,
            paidAmount: isPendingMethod ? prevPaid : ord.total,
            remainingAmount: isPendingMethod ? remainingBefore : 0,
            partialPayments: nextPartials,
          };
          updatedOrder = updated;
          return updated;
        }
        return ord;
      })
    );

    if (updatedOrder) {
      const toSave = updatedOrder;
      persistEntityMutation('orders', () => upsertOrderToSupabase(toSave));
    }

    if (isPgSettled) {
      addToast({
        title: `Conta Quitada! (${orderCode})`,
        message: `O pagamento de R$ ${orderTotal.toFixed(2).replace('.', ',')} foi efetuado via ${paymentMethod.replace('_', ' ').toUpperCase()} e somado ao faturamento real.`,
        type: 'success',
      });
    } else {
      addToast({
        title: `Pagamento Confirmado! (${orderCode})`,
        message: `Pedido atualizado via ${paymentMethod.replace('_', ' ').toUpperCase()}.`,
        type: 'success',
      });
    }
  };

  const registerOrderPartialPayment = (
    orderId: string,
    amount: number,
    method: BasePaymentMethod,
    note?: string
  ) => {
    const cleanAmount = Math.max(0, +Number(amount || 0).toFixed(2));
    if (cleanAmount <= 0) return;

    let orderCode = '';
    let settledCompletely = false;
    let remainingAfter = 0;
    let updatedOrder: Order | null = null;

    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        orderCode = ord.code;
        const currentPaid = Math.max(0, Number(ord.paidAmount) || 0);
        const currentRemaining = Math.max(0, +(ord.total - currentPaid).toFixed(2));
        const appliedAmount = Math.min(cleanAmount, currentRemaining > 0 ? currentRemaining : ord.total);

        const newEntry: PartialPaymentEntry = {
          id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount: appliedAmount,
          method,
          paidAt: new Date().toISOString(),
          note: note?.trim() || undefined,
        };

        const nextPartials = [...(ord.partialPayments || []), newEntry];
        const nextPaid = Math.min(ord.total, +(currentPaid + appliedAmount).toFixed(2));
        const nextRemaining = Math.max(0, +(ord.total - nextPaid).toFixed(2));
        settledCompletely = nextRemaining <= 0.009;
        remainingAfter = settledCompletely ? 0 : nextRemaining;

        const updated: Order = {
          ...ord,
          paymentMethod: 'parcial',
          paymentStatus: settledCompletely ? 'pago' : 'pendente',
          paidAmount: settledCompletely ? ord.total : nextPaid,
          remainingAmount: remainingAfter,
          partialPayments: nextPartials,
        };
        updatedOrder = updated;
        return updated;
      })
    );

    if (updatedOrder) {
      const toSave = updatedOrder;
      persistEntityMutation('orders', () => upsertOrderToSupabase(toSave));
    }

    addToast({
      title: settledCompletely ? `Conta Totalmente Quitada! (${orderCode})` : `Pagamento Parcial Registrado (${orderCode})`,
      message: settledCompletely
        ? `Recebido R$ ${cleanAmount.toFixed(2).replace('.', ',')} via ${method.replace('_', ' ').toUpperCase()}. Conta 100% quitada!`
        : `Recebido R$ ${cleanAmount.toFixed(2).replace('.', ',')} via ${method.replace('_', ' ').toUpperCase()}. Restam R$ ${remainingAfter.toFixed(2).replace('.', ',')} em aberto.`,
      type: 'success',
    });
  };

  const deleteOrder = (orderId: string) => {
    setOrders((prev) => {
      const updated = prev.filter((ord) => ord.id !== orderId);
      writeStorageSilent('fzp_orders', JSON.stringify(updated));
      return updated;
    });
    try {
      const raw = localStorage.getItem('fzp_deleted_orders');
      const set = new Set(raw ? JSON.parse(raw) : []);
      set.add(String(orderId).trim());
      localStorage.setItem('fzp_deleted_orders', JSON.stringify(Array.from(set).slice(-500)));
    } catch {}
    persistEntityMutation('orders', () => deleteOrderFromSupabase(orderId));
  };

  // Tables
  const addTable = (data: { name?: string; capacity?: number; waiterName?: string; customerName?: string; status?: Table['status'] }) => {
    const nextId = tables.length > 0 ? Math.max(...tables.map((t) => t.id)) + 1 : 1;
    const customer = data.customerName?.trim();
    const initialStatus = customer ? 'ocupada' : (data.status || 'livre');

    const newTable: Table = {
      id: nextId,
      name: data.name?.trim() || `Mesa ${nextId.toString().padStart(2, '0')}`,
      capacity: data.capacity || 4,
      status: initialStatus,
      currentOrderIds: [],
      waiterName: data.waiterName?.trim() || undefined,
      customerName: customer || undefined,
      openedAt: initialStatus === 'ocupada' ? new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : undefined,
    };
    setTables((prev) => [...prev, newTable]);
    persistEntityMutation('tables', () => upsertTableToSupabase(newTable));

    // Auto-create an open comanda if customerName is provided or status is occupied
    if (initialStatus === 'ocupada') {
      const custName = customer || `Cliente ${newTable.name}`;
      createComanda(custName, '', newTable.id);
    }

    addToast({
      title: 'Mesa Criada',
      message: `${newTable.name} adicionada ao mapa do salão!`,
      type: 'success',
      skipSound: true,
    });
    return newTable;
  };

  const deleteTable = (id: number) => {
    const tableIdNum = Number(id);
    const updatedTables = tables.filter((t) => Number(t.id) !== tableIdNum);
    setTables(updatedTables);
    setSWRCache('fzp_tables', updatedTables, 'admin');
    localStorage.setItem('fzp_tables_initialized', 'true');

    // Close/remove any active open comanda for this deleted table
    const openComanda = comandas.find((c) => Number(c.tableNumber) === tableIdNum && c.status === 'aberta');
    if (openComanda) {
      const nextComandas = comandas.filter((c) => c.id !== openComanda.id);
      setComandas(nextComandas);
      setSWRCache('fzp_comandas', nextComandas, 'admin');
      persistEntityMutation('comandas', () => deleteComandaFromSupabase(openComanda.id));
    }

    persistEntityMutation('tables', () => deleteTableFromSupabase(String(tableIdNum)));

    addToast({
      title: 'Mesa Removida',
      message: `A mesa foi excluída permanentemente com sucesso.`,
      type: 'info',
      skipSound: true,
    });
  };

  const updateTableStatus = (tableId: number, status: Table['status'], customerName?: string) => {
    const isLivre = status === 'livre';
    let updatedTable: Table | null = null;
    setTables((prev) =>
      prev.map((t) => {
        if (t.id === Number(tableId)) {
          const updated: Table = {
            ...t,
            status,
            openedAt: status === 'ocupada' && !t.openedAt ? new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : (isLivre ? undefined : t.openedAt),
            customerName: isLivre ? undefined : (customerName !== undefined ? (customerName.trim() || undefined) : t.customerName),
            currentOrderIds: isLivre ? [] : t.currentOrderIds,
          };
          updatedTable = updated;
          return updated;
        }
        return t;
      })
    );
    if (updatedTable) {
      const toSave = updatedTable;
      persistEntityMutation('tables', () => upsertTableToSupabase(toSave));
    }
  };

  const updateTable = (id: number, data: Partial<Pick<Table, 'name' | 'capacity' | 'waiterName' | 'customerName' | 'status'>>) => {
    let updatedTable: Table | null = null;
    setTables((prev) =>
      prev.map((t) => {
        if (t.id === id) {
          const updatedName = data.name !== undefined ? data.name.trim() : t.name;
          const updatedCustomer = data.customerName !== undefined ? data.customerName.trim() : t.customerName;
          const updatedStatus = data.status !== undefined ? data.status : (updatedCustomer ? 'ocupada' : t.status);
          const isLivre = updatedStatus === 'livre';
          const updatedWaiter = data.waiterName !== undefined ? data.waiterName.trim() : t.waiterName;
          const updatedCapacity = data.capacity !== undefined ? data.capacity : t.capacity;

          const updated: Table = {
            ...t,
            name: updatedName || t.name,
            customerName: isLivre ? undefined : (updatedCustomer || undefined),
            waiterName: updatedWaiter || undefined,
            capacity: updatedCapacity,
            status: updatedStatus,
            openedAt: isLivre
              ? undefined
              : (t.openedAt || new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })),
          };
          updatedTable = updated;
          return updated;
        }
        return t;
      })
    );
    if (updatedTable) {
      const toSave = updatedTable;
      persistEntityMutation('tables', () => upsertTableToSupabase(toSave));
    }

    const updatedComandasToSave: Comanda[] = [];
    if (data.status === 'livre') {
      setComandas((prev) =>
        prev.map((c) => {
          if (c.tableNumber === id && c.status === 'aberta') {
            const updated: Comanda = { ...c, status: 'fechada' };
            updatedComandasToSave.push(updated);
            return updated;
          }
          return c;
        })
      );
    } else if (data.customerName !== undefined) {
      const newCustName = data.customerName.trim();
      setComandas((prev) =>
        prev.map((c) => {
          if (c.tableNumber === id && c.status === 'aberta') {
            const updated = { ...c, customerName: newCustName || `Cliente ${data.name || `Mesa ${id}`}` };
            updatedComandasToSave.push(updated);
            return updated;
          }
          return c;
        })
      );
    }
    updatedComandasToSave.forEach((c) => {
      persistEntityMutation('comandas', () => upsertComandaToSupabase(c));
    });

    addToast({
      title: 'Mesa Atualizada',
      message: 'Identificação e informações da mesa atualizadas com sucesso.',
      type: 'success',
      skipSound: true,
    });
  };

  const addItemToTable = (tableId: number, item: CartItem) => {
    const table = tables.find((t) => t.id === tableId);
    if (!table) return;

    // Check if table has an active comanda
    let comanda = comandas.find((c) => c.tableNumber === tableId && c.status === 'aberta');
    if (!comanda) {
      comanda = createComanda(`Cliente Mesa ${tableId}`, '', tableId);
    }
    addItemToComanda(comanda.id, item);

    // Ensure table is marked as occupied
    updateTableStatus(tableId, 'ocupada');
  };

  const closeTableBill = (tableId: number) => {
    updateTableStatus(tableId, 'fechando');
  };

  // Comandas
  const createComanda = (customerName: string, customerPhone?: string, tableNumber?: number): Comanda => {
    const newComanda: Comanda = {
      id: `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      code: `C-${Math.floor(100 + Math.random() * 900)}`,
      customerName: customerName || 'Cliente sem nome',
      customerPhone,
      tableNumber,
      status: 'aberta',
      items: [],
      createdAt: new Date().toISOString(),
      total: 0,
    };
    setComandas((prev) => [newComanda, ...prev]);
    persistEntityMutation('comandas', () => upsertComandaToSupabase(newComanda));
    return newComanda;
  };

  const addItemToComanda = (comandaId: string, item: CartItem) => {
    let updatedComanda: Comanda | null = null;
    setComandas((prev) =>
      prev.map((c) => {
        if (c.id === comandaId) {
          const newItems = [...c.items, item];
          const newTotal = newItems.reduce((acc, it) => acc + it.unitTotal * it.quantity, 0);
          const updated = { ...c, items: newItems, total: newTotal };
          updatedComanda = updated;
          return updated;
        }
        return c;
      })
    );
    if (updatedComanda) {
      const toSave = updatedComanda;
      persistEntityMutation('comandas', () => upsertComandaToSupabase(toSave));
    }
  };

  const addComandaPartialPayment = (
    comandaId: string,
    amount: number,
    method: BasePaymentMethod,
    note?: string
  ) => {
    const cleanAmount = Math.max(0, +Number(amount || 0).toFixed(2));
    if (cleanAmount <= 0) return;

    let remainingOnTable = 0;
    let updatedComanda: Comanda | null = null;
    setComandas((prev) =>
      prev.map((c) => {
        if (c.id !== comandaId) return c;
        const currentPaid = Math.max(0, Number(c.paidAmount) || 0);
        const applied = Math.min(cleanAmount, Math.max(0, +(c.total - currentPaid).toFixed(2)));
        const entry: PartialPaymentEntry = {
          id: `cpp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount: applied,
          method,
          paidAt: new Date().toISOString(),
          note: note?.trim() || 'Abatimento na mesa',
        };
        const nextPaid = Math.min(c.total, +(currentPaid + applied).toFixed(2));
        remainingOnTable = Math.max(0, +(c.total - nextPaid).toFixed(2));
        const updated: Comanda = {
          ...c,
          paidAmount: nextPaid,
          partialPayments: [...(c.partialPayments || []), entry],
        };
        updatedComanda = updated;
        return updated;
      })
    );
    if (updatedComanda) {
      const toSave = updatedComanda;
      persistEntityMutation('comandas', () => upsertComandaToSupabase(toSave));
    }

    addToast({
      title: 'Pagamento Parcial Lançado na Mesa',
      message: `Recebido R$ ${cleanAmount.toFixed(2).replace('.', ',')} via ${method.replace('_', ' ').toUpperCase()}. Saldo em aberto na mesa: R$ ${remainingOnTable.toFixed(2).replace('.', ',')}.`,
      type: 'success',
    });
  };

  const closeComanda = (
    comandaId: string,
    paymentMethod: PaymentMethod,
    serviceFee: number = 0,
    partialInfo?: { amountPaidNow: number; method: BasePaymentMethod; note?: string }
  ) => {
    const comanda = comandas.find((c) => c.id === comandaId);
    if (!comanda) return;

    const grandTotal = +((comanda.total || 0) + serviceFee).toFixed(2);
    const existingPaid = Math.max(0, Number(comanda.paidAmount) || 0);
    const existingPartials = comanda.partialPayments ? [...comanda.partialPayments] : [];

    let finalMethod: PaymentMethod = paymentMethod || 'dinheiro';
    let finalStatus: 'pendente' | 'pago' = 'pago';
    let finalPaid = grandTotal;
    let finalRemaining = 0;
    let finalPartials: PartialPaymentEntry[] | undefined = existingPartials.length > 0 ? existingPartials : undefined;

    if (paymentMethod === 'parcial') {
      const paidNow = Math.max(0, +(partialInfo?.amountPaidNow || 0).toFixed(2));
      const nowMethod: BasePaymentMethod = partialInfo?.method || 'pix';
      if (paidNow > 0) {
        const entry: PartialPaymentEntry = {
          id: `pp-${Date.now()}`,
          amount: Math.min(paidNow, Math.max(0, +(grandTotal - existingPaid).toFixed(2))),
          method: nowMethod,
          paidAt: new Date().toISOString(),
          note: partialInfo?.note?.trim() || 'Pagamento parcial no fechamento',
        };
        finalPartials = [...existingPartials, entry];
        finalPaid = Math.min(grandTotal, +(existingPaid + entry.amount).toFixed(2));
      } else {
        finalPaid = Math.min(grandTotal, existingPaid);
      }
      finalRemaining = Math.max(0, +(grandTotal - finalPaid).toFixed(2));
      finalStatus = finalRemaining <= 0.009 ? 'pago' : 'pendente';
      finalMethod = finalRemaining <= 0.009 && finalPartials?.length === 1 ? finalPartials[0].method : 'parcial';
    } else if (paymentMethod === 'pg') {
      finalPaid = Math.min(grandTotal, existingPaid);
      finalRemaining = Math.max(0, +(grandTotal - finalPaid).toFixed(2));
      finalStatus = finalRemaining <= 0.009 ? 'pago' : 'pendente';
      finalMethod = 'pg';
    } else if (existingPaid > 0) {
      const remPaidNow = Math.max(0, +(grandTotal - existingPaid).toFixed(2));
      if (remPaidNow > 0.009) {
        finalPartials = [
          ...existingPartials,
          {
            id: `pp-${Date.now()}`,
            amount: remPaidNow,
            method: paymentMethod as BasePaymentMethod,
            paidAt: new Date().toISOString(),
            note: 'Quitação no fechamento da mesa',
          },
        ];
      }
      finalPaid = grandTotal;
      finalRemaining = 0;
      finalStatus = 'pago';
      finalMethod = finalPartials && finalPartials.length > 1 ? 'parcial' : paymentMethod;
    }

    // Create a final order for this comanda
    const order = createOrder({
      type: comanda.tableNumber ? 'mesa' : 'pdv',
      status: 'entregue',
      customer: { name: comanda.customerName || 'Cliente Balcão', phone: comanda.customerPhone || '' },
      tableNumber: comanda.tableNumber,
      comandaNumber: comanda.code,
      items: comanda.items || [],
      subtotal: comanda.total || 0,
      discount: 0,
      deliveryFee: 0,
      total: grandTotal,
      paymentMethod: finalMethod,
      paymentStatus: finalStatus,
      paidAmount: finalMethod === 'parcial' || finalMethod === 'pg' || finalPartials ? finalPaid : undefined,
      remainingAmount: finalMethod === 'parcial' || finalMethod === 'pg' || finalPartials ? finalRemaining : undefined,
      partialPayments: finalPartials,
    });

    // Mark comanda as closed and close any other open comandas for this table
    const closedComandas: Comanda[] = [];
    setComandas((prev) =>
      prev.map((c) => {
        if (c.id === comandaId || (comanda.tableNumber && c.tableNumber === comanda.tableNumber && c.status === 'aberta')) {
          const updated: Comanda = { ...c, status: 'fechada' };
          closedComandas.push(updated);
          return updated;
        }
        return c;
      })
    );
    closedComandas.forEach((c) => {
      persistEntityMutation('comandas', () => upsertComandaToSupabase(c));
    });

    // If linked to a table, set table as free
    if (comanda.tableNumber) {
      updateTableStatus(comanda.tableNumber, 'livre');
    }

    setSelectedReceiptOrder(order);
  };

  // WhatsApp text formatting tool
  const buildOrderWhatsAppText = (order: Order): string => {
    const itemsText = order.items
      .map((item) => {
        const extrasStr = item.selectedExtras.length
          ? `\n   └ Extras: ${item.selectedExtras.map((e) => e.optionName).join(', ')}`
          : '';
        const obsStr = item.observations ? `\n   └ Obs: ${item.observations}` : '';
        return `• *${item.quantity}x ${item.name}* - R$ ${(item.unitTotal * item.quantity).toFixed(2).replace('.', ',')}${extrasStr}${obsStr}`;
      })
      .join('\n');

    const typeLabel =
      order.type === 'delivery'
        ? '🛵 *Entrega / Delivery*'
        : order.type === 'retirada'
        ? '🛍️ *Retirada no Balcão*'
        : order.type === 'mesa'
        ? `🍽️ *Mesa ${order.tableNumber || ''}*`
        : '🏪 *Venda no Balcão (PDV)*';

    const addressText = order.customer?.address ? `\n\n📍 *Endereço:* ${order.customer.address}` : '';

    return encodeURIComponent(
      `*${settings.name.toUpperCase()}*\n` +
      `-----------------------------------\n` +
      `🧾 *Pedido ${order.code}*\n` +
      `Tipo: ${typeLabel}\n` +
      `Status: *${order.status.toUpperCase()}*\n` +
      `Cliente: ${order.customer?.name || 'Cliente'}\n` +
      `${addressText}\n\n` +
      `*ITENS DO PEDIDO:*\n${itemsText}\n\n` +
      `-----------------------------------\n` +
      `Subtotal: R$ ${order.subtotal.toFixed(2).replace('.', ',')}\n` +
      (order.discount > 0 ? `Desconto: -R$ ${order.discount.toFixed(2).replace('.', ',')}\n` : '') +
      (order.deliveryFee > 0 ? `Taxa Entrega: R$ ${order.deliveryFee.toFixed(2).replace('.', ',')}\n` : '') +
      `*TOTAL: R$ ${order.total.toFixed(2).replace('.', ',')}*\n` +
      `Forma de Pagamento: *${order.paymentMethod.toUpperCase()}*\n\n` +
      `Agradecemos a sua preferência! Qualquer dúvida fale conosco.`
    );
  };

  const generateWhatsAppCheckoutLink = (order: Order, phoneOverride?: string): string => {
    const rawPhone = phoneOverride || order.customer?.phone || settings.whatsappPhone || settings.phone;
    const cleanPhone = cleanPhoneNumber(rawPhone);
    const text = buildOrderWhatsAppText(order);
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${text}`
      : `https://wa.me/?text=${text}`;
  };

  const generateCartWhatsAppCheckoutLink = (
    items: CartItem[],
    customerInfo: { name: string; phone?: string; address?: string },
    orderType: OrderType,
    paymentMethod: PaymentMethod,
    deliveryFee: number = 0,
    subtotalOverride?: number,
    totalOverride?: number
  ): string => {
    const subtotal = subtotalOverride ?? items.reduce((acc, i) => acc + i.unitTotal * i.quantity, 0);
    const total = totalOverride ?? (subtotal + deliveryFee);

    const itemsText = items
      .map((item) => {
        const extrasStr = item.selectedExtras.length
          ? `\n   └ Extras: ${item.selectedExtras.map((e) => e.optionName).join(', ')}`
          : '';
        const obsStr = item.observations ? `\n   └ Obs: ${item.observations}` : '';
        return `• *${item.quantity}x ${item.name}* - R$ ${(item.unitTotal * item.quantity).toFixed(2).replace('.', ',')}${extrasStr}${obsStr}`;
      })
      .join('\n');

    const typeLabel =
      orderType === 'delivery'
        ? `🛵 *Entrega / Delivery*${customerInfo.address ? `\n📍 *Endereço:* ${customerInfo.address}` : ''}`
        : orderType === 'retirada'
        ? '🛍️ *Retirada no Balcão*'
        : orderType === 'mesa'
        ? '🍽️ *Consumo na Mesa*'
        : '🏪 *Venda no Balcão (PDV)*';

    const rawMessage =
      `*CHECKOUT DE PEDIDO - ${settings.name.toUpperCase()}*\n` +
      `-----------------------------------\n` +
      `Cliente: *${customerInfo.name || 'Cliente'}*\n` +
      (customerInfo.phone ? `WhatsApp: ${customerInfo.phone}\n` : '') +
      `Tipo: ${typeLabel}\n\n` +
      `*ITENS DO PEDIDO:*\n${itemsText}\n\n` +
      `-----------------------------------\n` +
      `Subtotal: R$ ${subtotal.toFixed(2).replace('.', ',')}\n` +
      (deliveryFee > 0 ? `Taxa de Entrega: R$ ${deliveryFee.toFixed(2).replace('.', ',')}\n` : '') +
      `*TOTAL DO PEDIDO: R$ ${total.toFixed(2).replace('.', ',')}*\n` +
      `Forma de Pagamento: *${paymentMethod.toUpperCase()}*\n\n` +
      `Aguardo confirmação do restaurante! Obrigado.`;

    const storePhone = settings.whatsappPhone || settings.phone;
    const cleanStorePhone = cleanPhoneNumber(storePhone);
    const textEncoded = encodeURIComponent(rawMessage);
    return cleanStorePhone
      ? `https://wa.me/${cleanStorePhone}?text=${textEncoded}`
      : `https://wa.me/?text=${textEncoded}`;
  };

  const sendOrderToWhatsApp = (order: Order, phoneOverride?: string) => {
    const link = generateWhatsAppCheckoutLink(order, phoneOverride);
    window.open(link, '_blank');
  };

  const addWaiter = (data: { name: string; phone: string }) => {
    const newW: Waiter = {
      id: `gar-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: data.name,
      phone: data.phone,
      status: 'ativo',
      activeTables: 0,
    };
    setWaiters((prev) => [...prev, newW]);
    persistEntityMutation('waiters', () => upsertWaiterToSupabase(newW));
    addToast({
      title: 'Garçom Cadastrado',
      message: `${newW.name} cadastrado na equipe!`,
      type: 'success',
    });
  };

  const deleteWaiter = (id: string) => {
    setWaiters((prev) => prev.filter((w) => w.id !== id));
    persistEntityMutation('waiters', () => deleteWaiterFromSupabase(id));
  };

  const addDriver = (data: { name: string; phone: string }) => {
    const newD: DeliveryDriver = {
      id: `ent-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: data.name,
      phone: data.phone,
      status: 'disponivel',
      completedToday: 0,
    };
    setDrivers((prev) => [...prev, newD]);
    persistEntityMutation('drivers', () => upsertDriverToSupabase(newD));
    addToast({
      title: 'Entregador Cadastrado',
      message: `${newD.name} cadastrado na equipe!`,
      type: 'success',
    });
  };

  const deleteDriver = (id: string) => {
    setDrivers((prev) => prev.filter((d) => d.id !== id));
    persistEntityMutation('drivers', () => deleteDriverFromSupabase(id));
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        viewMode,
        setViewMode,
        users,
        currentUser,
        isSyncingInitialData,
        loginUser,
        logoutUser,
        addUser,
        updateUser,
        deleteUser,
        settings,
        updateSettings,
        categories,
        products,
        extraGroups,
        addProduct,
        updateProduct,
        deleteProduct,
        toggleProductAvailable,
        addCategory,
        updateCategory,
        deleteCategory,
        orders,
        createOrder,
        updateOrderStatus,
        updateOrderPaymentMethod,
        registerOrderPartialPayment,
        deleteOrder,
        tables,
        addTable,
        deleteTable,
        updateTableStatus,
        updateTable,
        addItemToTable,
        closeTableBill,
        comandas,
        createComanda,
        addItemToComanda,
        addComandaPartialPayment,
        closeComanda,
        customers,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        waiters,
        addWaiter,
        deleteWaiter,
        drivers,
        addDriver,
        deleteDriver,
        pdvCart,
        addToPdvCart,
        removeFromPdvCart,
        updatePdvCartQty,
        clearPdvCart,
        selectedReceiptOrder,
        setSelectedReceiptOrder,
        buildOrderWhatsAppText,
        sendOrderToWhatsApp,
        generateWhatsAppCheckoutLink,
        generateCartWhatsAppCheckoutLink,
        toasts,
        addToast,
        removeToast,
        clearToasts,
        soundEnabled,
        setSoundEnabled,
        lastAutoBackup,
        exportDatabaseJSON,
        importDatabaseJSON,
        performManualBackup,
        syncNowFromSupabase,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
