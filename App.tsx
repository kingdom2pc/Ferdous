

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Tickets from './components/Tickets';
import Settings from './components/Settings';
import Reports from './components/Reports';
import Customers from './components/Customers';
import Login from './components/Login';
import { Ticket, StoreSettings, Customer, User } from './types';
import { DEFAULT_STORE_SETTINGS, COLOR_PALETTES, cleanStatusText, APP_LOGO_URL } from './constants';
import { Menu, Loader2, CheckCircle2, XCircle, X, RotateCw, RefreshCw, LayoutDashboard, Wrench, Users, BarChart3, Maximize2, Minimize2, Settings as SettingsIcon, Keyboard, Palette, Lock } from 'lucide-react';
import {
  useFirestore,
  useFirestoreDoc,
  isQuotaExceededActive,
  resetFirestoreQuotaFlag,
  safeCollection,
  safeDoc,
  isFirestoreReady,
  setActiveAccountUid,
  getScopedCacheKey,
  migrateLegacyLocalDataIfNeeded,
} from './lib/useFirestore';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ThemeModal } from './components/ThemeModal';
import { applyThemeToDOM } from './themeConstants';
import {
  getDirectoryHandle,
  verifyFolderPermission,
  writeBackupToFolder
} from './lib/localFolderBackup';
import {
  getCachedToken,
  setCachedToken,
  uploadBackupToDrive,
  findOrCreateFolder
} from './lib/googleDriveBackup';
import { saveSnapshot } from './lib/localSnapshots';
import { getDocs, getDoc, query, where, limit } from 'firebase/firestore';
import { db, auth, syncAccountProfile } from './lib/firebase';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import { useDeviceProfile } from './utils/deviceProfile';

const VALID_VIEWS = [
  'dashboard', 
  'tickets', 
  'delivered', 
  'delivered_unpaid', 
  'cancelled', 
  'customers', 
  'reports', 
  'settings',
  'backup',
  'track'
];

export const isPublicCustomerRoute = (hash: string): boolean => {
  return (
    hash.startsWith('#/track') ||
    hash.startsWith('#/inquiry') ||
    hash.startsWith('#/status') ||
    hash.startsWith('#/ap/') ||
    hash.startsWith('#/approve/')
  );
};

const getViewFromHash = () => {
  let hash = window.location.hash;
  if (!hash) return null;
  if (isPublicCustomerRoute(hash)) {
    return 'public-portal';
  }
  if (hash.startsWith('#/')) {
    hash = hash.slice(2);
  } else if (hash.startsWith('#')) {
    hash = hash.slice(1);
  }
  // Strip trailing slashes and query strings
  hash = hash.split('?')[0].replace(/\/+$/, '');
  if (VALID_VIEWS.includes(hash)) {
    return hash;
  }
  return null;
};

const mapFirebaseUser = (fbUser: FirebaseUser): User => ({
  id: fbUser.uid,
  name: fbUser.displayName || fbUser.email?.split('@')[0] || 'مستخدم Google',
  username: fbUser.email || fbUser.uid,
  email: fbUser.email || '',
  photoURL: fbUser.photoURL || undefined,
  role: 'ADMIN',
  isActive: true,
});

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const activeUid = currentUser?.id ?? null;
  const [currentView, setCurrentView] = useState(() => {
    if (isPublicCustomerRoute(window.location.hash)) return 'public-portal';
    const hashView = getViewFromHash();
    if (hashView) return hashView;
    return localStorage.getItem('repair_shop_view') || 'dashboard';
  });
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(() => {
    return isQuotaExceededActive();
  });
  const [dismissQuotaWarning, setDismissQuotaWarning] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  // إلغاء الوضع المريح للقراءة وتنظيف أي إعدادات مخزنة له
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.removeAttribute('data-reading-mode');
    try {
      localStorage.removeItem('repair_reading_comfort_mode');
    } catch {}
  }, []);

  const [autoOpenNewTicket, setAutoOpenNewTicket] = useState(false);
  const [focusSearchTrigger, setFocusSearchTrigger] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncToastMessage, setSyncToastMessage] = useState<string | null>(null);

  const deviceProfile = useDeviceProfile();

  // Responsive Display & Screen Adaptability States (auto-fit iPad / tablet screens)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('repair_shop_sidebar_collapsed');
      if (saved !== null) return saved === 'true';
      if (typeof window !== 'undefined') {
        const w = window.innerWidth;
        if (w >= 768 && w <= 1180) return true;
        if (document.documentElement.dataset.device === 'ipad') return true;
      }
      return false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      if (localStorage.getItem('repair_shop_sidebar_collapsed') !== null) return;
    } catch {}
    if (deviceProfile.isIpad || (deviceProfile.width >= 768 && deviceProfile.width <= 1180)) {
      setIsSidebarCollapsed(true);
    } else if (deviceProfile.isDesktop && deviceProfile.width > 1180) {
      setIsSidebarCollapsed(false);
    }
  }, [deviceProfile.isIpad, deviceProfile.isDesktop, deviceProfile.width]);

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('repair_shop_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullScreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
        setIsFullscreen(true);
      } else {
        if (document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
          setIsFullscreen(false);
        }
      }
    } catch {}
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  useEffect(() => {
    if (isPublicCustomerRoute(window.location.hash) || currentView === 'public-portal') return;

    localStorage.setItem('repair_shop_view', currentView);
    const currentHash = window.location.hash;
    if (currentHash !== `#/${currentView}`) {
      window.location.hash = `#/${currentView}`;
    }
  }, [currentView]);

  useEffect(() => {
    const handleHashChange = () => {
      if (isPublicCustomerRoute(window.location.hash)) {
        setCurrentView('public-portal');
        return;
      }
      const hashView = getViewFromHash();
      if (hashView && hashView !== currentView) {
        setCurrentView(hashView);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [currentView]);

  useEffect(() => {
    const handleFirestoreError = (e: Event) => {
      const customEvent = e as CustomEvent;
      if (customEvent.detail?.isQuota) {
        setFirestoreQuotaExceeded(true);
      }
    };
    window.addEventListener('firestore-error', handleFirestoreError);
    return () => window.removeEventListener('firestore-error', handleFirestoreError);
  }, []);

  const [tickets, setTickets, loadingTickets] = useFirestore<Ticket>(activeUid, 'tickets', []);
  const [customers, setCustomers, loadingCustomers] = useFirestore<Customer>(activeUid, 'customers', []);
  const users = useMemo<User[]>(() => (currentUser ? [currentUser] : []), [currentUser]);
  const loadingUsers = false;
  const [storeSettings, setStoreSettings, loadingSettings] = useFirestoreDoc<StoreSettings>(activeUid, 'settings', 'global', DEFAULT_STORE_SETTINGS);

  const ticketsRef = useRef(tickets);
  const customersRef = useRef(customers);
  const usersRef = useRef(users);
  const storeSettingsRef = useRef(storeSettings);

  useEffect(() => {
    ticketsRef.current = tickets;
  }, [tickets]);

  useEffect(() => {
    customersRef.current = customers;
  }, [customers]);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    storeSettingsRef.current = storeSettings;
  }, [storeSettings]);

  // Strictly bind app authentication to Firebase Google Auth
  useEffect(() => {
    try {
      localStorage.removeItem('repair_shop_user');
    } catch {}

    if (!auth) {
      setAuthReady(true);
      return;
    }

    const authTimeout = setTimeout(() => {
      setAuthReady(true);
    }, 3000);

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        clearTimeout(authTimeout);
        if (firebaseUser) {
          setActiveAccountUid(firebaseUser.uid);
          if (firebaseUser.email) {
            try {
              localStorage.setItem('google_user_email', firebaseUser.email);
            } catch {}
          }
          // Validate cached Drive token matches this primary account UID
          getCachedToken();
          setCurrentUser(mapFirebaseUser(firebaseUser));
          setAuthReady(true);

          // Sync Google profile and perform one-time safe migration if local pre-auth data exists
          syncAccountProfile(firebaseUser).catch((err) => {
            console.warn('Account profile sync notice:', err);
          });
          migrateLegacyLocalDataIfNeeded(firebaseUser.uid).catch((err) => {
            console.warn('Legacy migration notice:', err);
          });
        } else {
          setCachedToken(null);
          setActiveAccountUid(null);
          setCurrentUser(null);
          setAuthReady(true);
        }
      },
      (err) => {
        clearTimeout(authTimeout);
        console.warn('Auth state observer error:', err);
        setActiveAccountUid(null);
        setCurrentUser(null);
        setAuthReady(true);
      }
    );

    return () => {
      clearTimeout(authTimeout);
      unsubscribe();
    };
  }, []);

  const [notifications, setNotifications] = useState<{
    id: string;
    ticketId: string;
    customerName: string;
    status: 'APPROVED' | 'REJECTED';
    timestamp: number;
  }[]>([]);
  const prevTicketsRef = useRef<Ticket[]>([]);

  useEffect(() => {
    if (loadingTickets) return;
    
    const currentList = Array.isArray(tickets) ? tickets : [];
    if (prevTicketsRef.current.length > 0) {
      currentList.forEach(ticket => {
        const prevTicket = prevTicketsRef.current.find(t => t.id === ticket.id);
        if (prevTicket) {
          const wasDecided = prevTicket.customerApprovalStatus === 'APPROVED' || prevTicket.customerApprovalStatus === 'REJECTED';
          const isDecided = ticket.customerApprovalStatus === 'APPROVED' || ticket.customerApprovalStatus === 'REJECTED';
          
          if (!wasDecided && isDecided) {
            const newNotification = {
              id: Math.random().toString(36).substr(2, 9),
              ticketId: ticket.id,
              customerName: ticket.customerName,
              status: ticket.customerApprovalStatus as 'APPROVED' | 'REJECTED',
              timestamp: Date.now()
            };
            
            setNotifications(prev => [newNotification, ...prev]);
            
            // Auto hide after 30 seconds for visibility
            setTimeout(() => {
              setNotifications(prev => prev.filter(n => n.id !== newNotification.id));
            }, 30000);
          }
        }
      });
    }
    prevTicketsRef.current = [...currentList];
  }, [tickets, loadingTickets]);

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleUpdateTicket = (updatedTicket: Ticket) => {
    return setTickets(prev => {
      const list = Array.isArray(prev) ? prev : [];
      const index = list.findIndex(t => t.id === updatedTicket.id);
      if (index !== -1) {
        return list.map((t, i) => i === index ? updatedTicket : t);
      } else {
        return [updatedTicket, ...list];
      }
    });
  };

  const updateTickets = (action: React.SetStateAction<Ticket[]>) => {
    if (typeof action === 'function') {
      return setTickets(action);
    } else if (Array.isArray(action)) {
      return setTickets(action);
    } else if (action && typeof action === 'object' && ('id' in (action as any) || 'key' in (action as any))) {
      return handleUpdateTicket(action as any);
    } else {
      return setTickets(action);
    }
  };

  const updateCustomers = (action: React.SetStateAction<Customer[]>) => {
      return setCustomers(action);
  };

  const updateUsers = (_action: React.SetStateAction<User[]>) => {
      // Users are managed strictly via authenticated Google Account
  };

  const updateStoreSettings = (action: React.SetStateAction<StoreSettings>) => {
      return setStoreSettings((prev) => {
          const resolved = typeof action === 'function' ? (action as any)(prev) : action;
          return {
              ...resolved,
              updatedAt: new Date().toISOString()
          };
      });
  };

  // Apply Theme (Dark Mode, Colors, Ambiance, Density & Responsive Font Scale)
  useEffect(() => {
    if (loadingSettings) return;
    const mode = storeSettings?.themeMode || 'light';
    const color = storeSettings?.primaryColor || 'blue';
    const ambiance = storeSettings?.themeAmbiance || 'clean';
    const density = storeSettings?.uiDensity || 'standard';
    const fontScale = storeSettings?.fontScale || 'normal';
    const preset = storeSettings?.themePreset;

    applyThemeToDOM(mode, color, COLOR_PALETTES, ambiance, density, preset, fontScale);

    // If mode is 'system', listen for system color scheme changes
    if (mode === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => {
        applyThemeToDOM('system', color, COLOR_PALETTES, ambiance, density, preset, fontScale);
      };
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
  }, [
    storeSettings?.themeMode,
    storeSettings?.primaryColor,
    storeSettings?.themeAmbiance,
    storeSettings?.uiDensity,
    storeSettings?.themePreset,
    storeSettings?.fontScale,
    loadingSettings
  ]);

  // Full Page Reload & Cache Flush (Emergency / Hard Refresh to get the latest web version)
  const handleFullPageReload = useCallback(async () => {
    setIsSyncing(true);
    setSyncToastMessage('جاري تنظيف الذاكرة المؤقتة وإعادة تحميل وتحديث الصفحة بالكامل...');
    try {
      if ('__forceAppReload' in window && typeof (window as any).__forceAppReload === 'function') {
        await (window as any).__forceAppReload();
        return;
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          await reg.unregister().catch(() => {});
        }
      }
    } catch (err) {
      console.warn('Full page reload cache flush note:', err);
    }
    setTimeout(() => {
      window.location.reload();
    }, 150);
  }, []);

  // Instant High-Speed Data Sync & In-App Refresh (Refreshes data from signed-in Google Account)
  const handleInstantSyncAndRefresh = useCallback(async () => {
    if (isSyncing || !activeUid) return;
    setIsSyncing(true);

    const startTime = performance.now();
    const ticketsCacheKey = getScopedCacheKey(activeUid, 'tickets');
    const customersCacheKey = getScopedCacheKey(activeUid, 'customers');
    const settingsCacheKey = getScopedCacheKey(activeUid, 'settings', 'global');

    try {
      // 1. Reset Firestore quota flag if it was set, allowing re-connection to cloud DB
      resetFirestoreQuotaFlag();
      setFirestoreQuotaExceeded(false);

      // 2. Query authenticated Google account's Firestore subcollections directly
      if (isFirestoreReady(db)) {
        try {
          const ticketsCol = safeCollection(db, 'accounts', activeUid, 'tickets');
          if (ticketsCol) {
            const snap = await getDocs(query(ticketsCol, where('ownerId', '==', activeUid), limit(500)));
            const remoteTickets: Ticket[] = [];
            snap.forEach(d => {
              const item = { ...(d.data() as Ticket), id: (d.data() as any)?.id || d.id };
              if (item && item.id) remoteTickets.push(item);
            });
            setTickets(remoteTickets);
            localStorage.setItem(ticketsCacheKey, JSON.stringify(remoteTickets));
          }
        } catch (err) {
          console.warn('Sync tickets from Google account skipped:', err);
        }

        try {
          const customersCol = safeCollection(db, 'accounts', activeUid, 'customers');
          if (customersCol) {
            const snap = await getDocs(query(customersCol, where('ownerId', '==', activeUid), limit(500)));
            const remoteCustomers: Customer[] = [];
            snap.forEach(d => {
              const item = { ...(d.data() as Customer), id: (d.data() as any)?.id || d.id };
              if (item && item.id) remoteCustomers.push(item);
            });
            setCustomers(remoteCustomers);
            localStorage.setItem(customersCacheKey, JSON.stringify(remoteCustomers));
          }
        } catch (err) {
          console.warn('Sync customers from Google account skipped:', err);
        }

        try {
          const settingsRef = safeDoc(db, 'accounts', activeUid, 'settings', 'global');
          if (settingsRef) {
            const snap = await getDoc(settingsRef);
            if (snap.exists()) {
              const remoteSettings = { ...DEFAULT_STORE_SETTINGS, ...(snap.data() as StoreSettings) };
              setStoreSettings(remoteSettings);
              localStorage.setItem(settingsCacheKey, JSON.stringify(remoteSettings));
            }
          }
        } catch (err) {
          console.warn('Sync settings from Google account skipped:', err);
        }
      }

      // 3. Broadcast fast refresh event so active views update synchronously
      window.dispatchEvent(new CustomEvent('app-fast-refresh', {
        detail: { timestamp: Date.now() }
      }));

      // 4. Trigger Service Worker background cache check if available
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        try {
          const regs = await navigator.serviceWorker.getRegistrations();
          for (const reg of regs) {
            reg.update().catch(() => {});
          }
        } catch {}
      }

      const elapsed = performance.now() - startTime;
      const waitTime = Math.max(300 - elapsed, 80);
      await new Promise(r => setTimeout(r, waitTime));

      setSyncToastMessage('⚡ تم تحديث ومزامنة بيانات حسابك بنجاح');
      setTimeout(() => setSyncToastMessage(null), 4500);
    } catch (err) {
      console.error('Instant sync failed:', err);
    } finally {
      setIsSyncing(false);
    }
  }, [isSyncing, activeUid, setTickets, setCustomers, setStoreSettings]);

  // --- UNIVERSAL BILINGUAL KEYBOARD SHORTCUTS ---
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.tagName === 'SELECT');

      // 1. Escape: Close shortcuts modal or blur input
      if (e.key === 'Escape' || e.code === 'Escape') {
        if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
          return;
        }
        if (isInput) {
          target.blur();
          return;
        }
      }

      // 2. Help Shortcuts: F1 or Shift + ? or Alt + / (works globally)
      if (
        e.key === 'F1' ||
        e.code === 'F1' ||
        (e.shiftKey && (e.key === '?' || e.key === '؟')) ||
        (e.altKey && (e.code === 'Slash' || e.key === '/'))
      ) {
        e.preventDefault();
        setIsShortcutsModalOpen((prev) => !prev);
        return;
      }

      // 3. F2 or Alt + N: Quick New Ticket from anywhere in the app!
      const isAltN = e.altKey && (e.code === 'KeyN' || e.key.toLowerCase() === 'n' || e.key === 'ى' || e.key === 'ن');
      const isF2 = e.key === 'F2' || e.code === 'F2';
      if (isF2 || isAltN) {
        e.preventDefault();
        if (currentView !== 'tickets') {
          setCurrentView('tickets');
        }
        setAutoOpenNewTicket(true);
        return;
      }

      // 4. F3 or Ctrl + K / Cmd + K or Alt + S: Quick Search Focus
      const isF3 = e.key === 'F3' || e.code === 'F3';
      const isCtrlK = (e.ctrlKey || e.metaKey) && (e.code === 'KeyK' || e.key.toLowerCase() === 'k' || e.key === 'ن');
      const isAltS = e.altKey && (e.code === 'KeyS' || e.key.toLowerCase() === 's' || e.key === 'س');
      if (isF3 || isCtrlK || isAltS) {
        e.preventDefault();
        if (currentView !== 'tickets') {
          setCurrentView('tickets');
        }
        setFocusSearchTrigger((prev) => prev + 1);
        return;
      }

      // 5. F4: Jump directly to Delivered Unpaid (الأجهزة المسلمة غير المحصلة)
      const isF4 = e.key === 'F4' || e.code === 'F4';
      if (isF4) {
        e.preventDefault();
        setCurrentView('delivered_unpaid');
        return;
      }

      // 6. F5: Allow native browser reload! Do NOT call e.preventDefault()
      if (e.key === 'F5' || e.code === 'F5') {
        // If Shift or Ctrl is held with F5, trigger hard reload with cache purge
        if (e.ctrlKey || e.shiftKey) {
          e.preventDefault();
          handleFullPageReload();
          return;
        }
        // Let standard F5 reload happen natively without blocking
        return;
      }

      // 6b. Alt + R: Instant High-Speed Data Sync & In-App Refresh (avoids full reload)
      const isAltR = e.altKey && (e.code === 'KeyR' || e.key.toLowerCase() === 'r' || e.key === 'ق');
      if (isAltR) {
        e.preventDefault();
        handleInstantSyncAndRefresh();
        return;
      }

      // 7. Toggle Sidebar: Ctrl + B or Alt + B or Alt + M
      const isToggleSidebar =
        ((e.ctrlKey || e.metaKey) && (e.code === 'KeyB' || e.key.toLowerCase() === 'b' || e.key === 'لا')) ||
        (e.altKey && (e.code === 'KeyB' || e.key.toLowerCase() === 'b' || e.key === 'لا')) ||
        (e.altKey && (e.code === 'KeyM' || e.key.toLowerCase() === 'm' || e.key === 'ة'));
      if (isToggleSidebar) {
        e.preventDefault();
        toggleSidebarCollapse();
        return;
      }

      // 8. Open Theme & Appearance Switcher: Alt + T
      const isToggleTheme = e.altKey && (e.code === 'KeyT' || e.key.toLowerCase() === 't' || e.key === 'ف');
      if (isToggleTheme) {
        e.preventDefault();
        setIsThemeModalOpen((prev) => !prev);
        return;
      }


      // 9. Toggle Fullscreen: Alt + F or F11
      const isToggleFullscreen = e.altKey && (e.code === 'KeyF' || e.key.toLowerCase() === 'f' || e.key === 'ب');
      if (isToggleFullscreen) {
        e.preventDefault();
        toggleFullScreen();
        return;
      }

      // 9.5 Lock Dashboard / Settings / Reports: Alt + L
      const isToggleLock = e.altKey && (e.code === 'KeyL' || e.key.toLowerCase() === 'l' || e.key === 'م');
      if (isToggleLock) {
        e.preventDefault();
        try {
          sessionStorage.removeItem('dashboard_session_unlocked');
          sessionStorage.removeItem('dashboard_unlocked_pin');
          sessionStorage.removeItem('settings_session_unlocked');
          sessionStorage.removeItem('settings_unlocked_pin');
          sessionStorage.removeItem('reports_session_unlocked');
          sessionStorage.removeItem('reports_unlocked_pin');
          window.dispatchEvent(new Event('app-fast-refresh'));
        } catch {}
        if (currentView !== 'dashboard' && currentView !== 'settings' && currentView !== 'backup' && currentView !== 'reports') {
          setCurrentView('dashboard');
        }
        return;
      }

      // If user is actively typing in an input/textarea, do NOT intercept regular typing/single keys
      if (isInput) return;

      // 10. Slash '/' to focus search when not typing
      if (e.key === '/' || e.code === 'Slash') {
        e.preventDefault();
        if (currentView !== 'tickets') {
          setCurrentView('tickets');
        }
        setFocusSearchTrigger((prev) => prev + 1);
        return;
      }

      // 11. New Ticket direct 'N' key when not typing
      const isKeyN = e.code === 'KeyN' || e.key.toLowerCase() === 'n' || e.key === 'ى' || e.key === 'ن';
      if (isKeyN && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (currentView !== 'tickets') {
          setCurrentView('tickets');
        }
        setAutoOpenNewTicket(true);
        return;
      }

      // 12. Quick Navigation: 1 - 7 (direct or with Alt)
      const isDigit = (num: number, arabicChar: string) => {
        const digitStr = String(num);
        return (
          e.key === digitStr ||
          e.key === arabicChar ||
          e.code === `Digit${digitStr}` ||
          e.code === `Numpad${digitStr}`
        );
      };

      if (!e.ctrlKey && !e.metaKey) {
        if (isDigit(1, '١')) {
          e.preventDefault();
          setCurrentView('dashboard');
        } else if (isDigit(2, '٢')) {
          e.preventDefault();
          setCurrentView('tickets');
        } else if (isDigit(3, '٣')) {
          e.preventDefault();
          setCurrentView('delivered_unpaid');
        } else if (isDigit(4, '٤')) {
          e.preventDefault();
          setCurrentView('customers');
        } else if (isDigit(5, '٥')) {
          e.preventDefault();
          setCurrentView('reports');
        } else if (isDigit(6, '٦')) {
          e.preventDefault();
          setCurrentView('settings');
        } else if (isDigit(7, '٧')) {
          e.preventDefault();
          setCurrentView('backup');
        }
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    currentView,
    storeSettings?.themeMode,
    isShortcutsModalOpen,
    toggleSidebarCollapse,
    toggleFullScreen,
    updateStoreSettings,
    handleInstantSyncAndRefresh,
    handleFullPageReload,
  ]);

  // Local Scheduled Backup Dialog state
  const [showLocalBackupPrompt, setShowLocalBackupPrompt] = useState(false);
  const [autoBackupToast, setAutoBackupToast] = useState<{
    message: string;
    type: "success" | "error";
    filename?: string;
    folderName?: string;
  } | null>(null);

  // Scheduled Local Backup Checker
  useEffect(() => {
    if (loadingSettings || loadingTickets || loadingCustomers || loadingUsers) return;

    let isSaving = false;

    const checkLocalBackup = async () => {
      const currentSettings = storeSettingsRef.current;
      if (!currentSettings?.backupSettings?.localBackupEnabled) return;
      if (isSaving) return;

      const backupSettings = currentSettings.backupSettings;
      const targetTime = backupSettings.localBackupTime || '17:00';
      const now = new Date();
      
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const currentTimeStr = `${hours}:${minutes}`;

      if (currentTimeStr === targetTime) {
        const lastLocalBackupDateStr = backupSettings.lastLocalBackupDate;
        let alreadySavedToday = false;
        
        if (lastLocalBackupDateStr) {
          const lastDate = new Date(lastLocalBackupDateStr);
          alreadySavedToday = 
            lastDate.getDate() === now.getDate() &&
            lastDate.getMonth() === now.getMonth() &&
            lastDate.getFullYear() === now.getFullYear();
        }

        if (!alreadySavedToday && !showLocalBackupPrompt) {
          isSaving = true;
          // Try silent auto-save into folder first!
          try {
            const handle = await getDirectoryHandle();
            if (handle) {
              const hasPermission = await verifyFolderPermission(handle, true);
              if (hasPermission) {
                const backup = {
                  timestamp: new Date().toISOString(),
                  settings: currentSettings,
                  tickets: ticketsRef.current,
                  customers: customersRef.current,
                  users: usersRef.current,
                };
                const filename = await writeBackupToFolder(handle, backup);
                
                // Also save to IndexedDB local snapshots
                try {
                  await saveSnapshot(backup, "SCHEDULED", `حفظ تلقائي إلى المجلد (${handle.name})`);
                } catch (e) {
                  console.error("Failed saving snapshot:", e);
                }
                
                // Mark as done
                const nowISO = new Date().toISOString();
                updateStoreSettings((prev) => {
                  const updated = {
                    ...prev,
                    backupSettings: {
                      ...prev.backupSettings,
                      lastLocalBackupDate: nowISO,
                    }
                  };
                  return updated;
                });

                // Show elegant success toast
                setAutoBackupToast({
                  message: `تم حفظ نسخة احتياطية جديدة تلقائياً بنجاح في مجلد الكمبيوتر المختار!`,
                  type: "success",
                  filename,
                  folderName: handle.name
                });
                
                // Auto dismiss toast after 8 seconds
                setTimeout(() => {
                  setAutoBackupToast(null);
                }, 8000);

                isSaving = false;
                return;
              }
            }
          } catch (folderErr) {
            console.error("Silent directory auto backup failed, falling back to manual prompt:", folderErr);
          }

          // Fallback to manual prompt
          setShowLocalBackupPrompt(true);
          isSaving = false;
        }
      }
    };

    const intervalId = setInterval(checkLocalBackup, 60 * 1000); // Check every 60 seconds
    checkLocalBackup();

    return () => clearInterval(intervalId);
  }, [loadingSettings, loadingTickets, loadingCustomers, loadingUsers, showLocalBackupPrompt]);

  const triggerLocalBackupDownload = () => {
    const backup = {
      timestamp: new Date().toISOString(),
      settings: storeSettings,
      tickets: tickets,
      customers: customers,
      users: users,
    };
    
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
      const downloadAnchorNode = document.createElement("a");
      downloadAnchorNode.setAttribute("href", dataStr);
      downloadAnchorNode.setAttribute(
        "download",
        `repair_pro_backup_scheduled_${new Date().toISOString().split("T")[0]}.json`,
      );
      document.body.appendChild(downloadAnchorNode);
      downloadAnchorNode.click();
      downloadAnchorNode.remove();

      // Save to IndexedDB snapshots
      try {
        saveSnapshot(backup, "SCHEDULED", "حفظ محلي مجدول");
      } catch (e) {
        console.error("Failed saving snapshot:", e);
      }

      // Mark as done
      const nowISO = new Date().toISOString();
      updateStoreSettings((prev) => {
        const updated = {
          ...prev,
          backupSettings: {
            ...prev.backupSettings,
            lastLocalBackupDate: nowISO,
          }
        };
        return updated;
      });
    } catch (e) {
      console.error("Failed to generate and download scheduled local backup:", e);
    }
    
    setShowLocalBackupPrompt(false);
  };

  // Auto Backup Logic
  useEffect(() => {
    if (loadingTickets || loadingCustomers || loadingUsers || loadingSettings) return;

    const performAutoBackup = async () => {
      try {
        const currentSettings = storeSettingsRef.current;
        if (!currentSettings?.backupSettings?.enabled) return;

        const backupSettings = currentSettings.backupSettings;
        const gdriveToken = getCachedToken();
        if (!backupSettings.googleDriveBackupEnabled || !gdriveToken) return;

        const lastBackupDate = backupSettings.lastBackupDate 
          ? new Date(backupSettings.lastBackupDate) 
          : new Date(0);
        const now = new Date();
        const diffMs = now.getTime() - lastBackupDate.getTime();
        
        let shouldBackup = false;
        switch (backupSettings.autoBackupInterval) {
          case 'HOURLY':
            shouldBackup = diffMs >= 60 * 60 * 1000;
            break;
          case 'DAILY':
            shouldBackup = diffMs >= 24 * 60 * 60 * 1000;
            break;
          case 'WEEKLY':
            shouldBackup = diffMs >= 7 * 24 * 60 * 60 * 1000;
            break;
          case 'MONTHLY':
            shouldBackup = diffMs >= 30 * 24 * 60 * 60 * 1000;
            break;
        }

        if (shouldBackup) {
          const exportData = {
            timestamp: now.toISOString(),
            settings: currentSettings,
            tickets: ticketsRef.current,
            customers: customersRef.current,
            users: usersRef.current,
          };

          let driveBackupSuccess = false;
          try {
            const folderId = await findOrCreateFolder(gdriveToken);
            await uploadBackupToDrive(gdriveToken, exportData, folderId);
            driveBackupSuccess = true;
            console.log("Automatic Google Drive backup successfully completed");
          } catch (driveErr) {
            console.error("Google Drive auto backup failed:", driveErr);
          }

          if (driveBackupSuccess) {
            updateStoreSettings((prev) => ({
              ...prev,
              backupSettings: { 
                ...prev.backupSettings, 
                lastBackupDate: now.toISOString(),
                lastDriveBackupDate: now.toISOString()
              }
            }));
          }
          
          console.log(`Auto backup routine finished at ${now.toLocaleString()}. GDrive:${driveBackupSuccess}`);
        }
      } catch (err: any) {
        console.error("Auto Backup Failed: ", err);
      }
    };

    const intervalId = setInterval(performAutoBackup, 5 * 60 * 1000); // Check every 5 minutes
    performAutoBackup();

    return () => clearInterval(intervalId);
  }, [
    loadingSettings, 
    loadingTickets, 
    loadingCustomers, 
    loadingUsers
  ]);

  // Patch store settings status type dynamically so it reflects on Tickets filters
  const patchedStoreSettings = useMemo(() => {
    if (!storeSettings) return DEFAULT_STORE_SETTINGS;
    
    const normalizedLogo =
      !storeSettings.logo ||
      storeSettings.logo === '/assets/aistudio/Gemini_Generated_Image_f3f4858e3ad0205a_973c523f.png'
        ? APP_LOGO_URL
        : storeSettings.logo;
    const settings = { ...storeSettings, logo: normalizedLogo };
    
    // Ensure WA templates exist
    if (!settings.whatsappTemplates) {
      settings.whatsappTemplates = { ...DEFAULT_STORE_SETTINGS.whatsappTemplates };
    } else {
      const defaultTemplates = DEFAULT_STORE_SETTINGS.whatsappTemplates;
      (Object.keys(defaultTemplates) as Array<keyof typeof defaultTemplates>).forEach(key => {
        if (!settings.whatsappTemplates[key]) {
          settings.whatsappTemplates[key] = defaultTemplates[key];
        }
      });
    }

    // Ensure system statuses exist
    if (!settings.ticketStatuses) {
      settings.ticketStatuses = [...DEFAULT_STORE_SETTINGS.ticketStatuses];
    } else {
      DEFAULT_STORE_SETTINGS.ticketStatuses.forEach(sysStatus => {
        if (sysStatus.isSystem && !settings.ticketStatuses.find(s => s.key === sysStatus.key)) {
          settings.ticketStatuses.push(sysStatus);
        }
      });
    }

    // Status type patches
    settings.ticketStatuses = settings.ticketStatuses.map(s => {
      let updated = { ...s };
      if (updated.key === 'COMPLETED') {
        updated.type = 'ACTIVE';
      }
      if (updated.key === 'PENDING' && updated.label === 'قيد الانتظار') {
        updated.label = 'تم استلام الجهاز';
      }
      if (
        updated.key === 'COMPANY_CANCELLED_RECEIVING' ||
        cleanStatusText(updated.label) === 'تم الغاء الاصلاح من الشركة وجاري الاستلام' ||
        cleanStatusText(updated.label) === 'تم إلغاء الإصلاح من الشركة وجاري الاستلام'
      ) {
        updated.type = 'ACTIVE';
        updated.color = 'red';
        updated.label = 'تم الغاء الاصلاح من الشركة وجاري الاستلام';
      }
      return updated;
    });

    if (!Array.isArray(settings.cancellationReasons)) {
      settings.cancellationReasons = [...(DEFAULT_STORE_SETTINGS.cancellationReasons || [])];
    }

    return settings;
  }, [storeSettings]);

  const handleLogin = (user: User) => {
    setActiveAccountUid(user.id);
    setCurrentUser(user);
  };

  const handleLogout = async () => {
    try {
      if (auth) {
        await signOut(auth);
      }
    } catch (err) {
      console.warn('Google sign-out error:', err);
    }
    setCachedToken(null);
    setActiveAccountUid(null);
    try {
      localStorage.removeItem('repair_shop_user');
      localStorage.removeItem('google_user_email');
      localStorage.removeItem('gdrive_connected');
      sessionStorage.removeItem('dashboard_session_unlocked');
      sessionStorage.removeItem('dashboard_unlocked_pin');
      sessionStorage.removeItem('settings_session_unlocked');
      sessionStorage.removeItem('settings_unlocked_pin');
      sessionStorage.removeItem('reports_session_unlocked');
      sessionStorage.removeItem('reports_unlocked_pin');
    } catch {}
    setCurrentUser(null);
    setCurrentView('dashboard');
  };

  const getTicketType = useCallback((status: string) => {
      if (status === 'COMPLETED') return 'ACTIVE';
      if (status === 'DELIVERED_UNPAID') return 'DELIVERED_UNPAID';
      if (
        status === 'COMPANY_CANCELLED_RECEIVING' ||
        cleanStatusText(status) === 'تم الغاء الاصلاح من الشركة وجاري الاستلام' ||
        cleanStatusText(status) === 'تم إلغاء الإصلاح من الشركة وجاري الاستلام'
      ) return 'ACTIVE';
      const statusDef = patchedStoreSettings.ticketStatuses?.find((s: any) => s.key === status || cleanStatusText(s.label) === cleanStatusText(status));
      if (statusDef) return statusDef.type;
      return status === 'DELIVERED' ? 'COMPLETED' : 'ACTIVE';
  }, [patchedStoreSettings]);

  const safeTickets = useMemo(() => {
    return Array.isArray(tickets) ? tickets : [];
  }, [tickets]);

  const activeTickets = useMemo(() => {
    return safeTickets.filter(t => t.status !== 'DELIVERED_UNPAID' && getTicketType(t.status) === 'ACTIVE');
  }, [safeTickets, getTicketType]);

  const deliveredTickets = useMemo(() => {
    return safeTickets.filter(t => t.status === 'DELIVERED' || (getTicketType(t.status) === 'COMPLETED' && t.status !== 'DELIVERED_UNPAID'));
  }, [safeTickets, getTicketType]);

  const deliveredUnpaidTickets = useMemo(() => {
    return safeTickets.filter(t => t.status === 'DELIVERED_UNPAID' || getTicketType(t.status) === 'DELIVERED_UNPAID');
  }, [safeTickets, getTicketType]);

  const cancelledTickets = useMemo(() => {
    return safeTickets.filter(
      (t) =>
        getTicketType(t.status) === 'CANCELLED' ||
        t.status === 'COMPANY_CANCELLED_RECEIVING' ||
        cleanStatusText(t.status) === 'تم الغاء الاصلاح من الشركة وجاري الاستلام' ||
        cleanStatusText(t.status) === 'تم إلغاء الإصلاح من الشركة وجاري الاستلام',
    );
  }, [safeTickets, getTicketType]);

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard':
        return (
          <Dashboard 
            tickets={safeTickets} 
            storeSettings={patchedStoreSettings} 
            deliveredUnpaidCount={deliveredUnpaidTickets.length} 
            onUpdateSettings={updateStoreSettings}
            onNavigateToSettings={() => setCurrentView('settings')}
          />
        );
      case 'tickets':
        // Show ACTIVE tickets
        return (
          <Tickets 
            tickets={activeTickets} 
            allTickets={safeTickets}
            setTickets={updateTickets} 
            storeSettings={patchedStoreSettings} 
            setStoreSettings={updateStoreSettings}
            customers={customers} 
            setCustomers={updateCustomers}
            viewType="active"
            autoOpenNewTicket={autoOpenNewTicket}
            onNewTicketOpened={() => setAutoOpenNewTicket(false)}
            onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
            focusSearchTrigger={focusSearchTrigger}
          />
        );
      case 'delivered':
        // Show COMPLETED tickets
        return (
          <Tickets 
            tickets={deliveredTickets} 
            allTickets={safeTickets}
            setTickets={updateTickets} 
            storeSettings={patchedStoreSettings} 
            setStoreSettings={updateStoreSettings}
            customers={customers} 
            setCustomers={updateCustomers}
            viewType="delivered"
            onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
            focusSearchTrigger={focusSearchTrigger}
          />
        );
      case 'delivered_unpaid':
        // Show DELIVERED_UNPAID tickets
        return (
          <Tickets 
            tickets={deliveredUnpaidTickets} 
            allTickets={safeTickets}
            setTickets={updateTickets} 
            storeSettings={patchedStoreSettings} 
            setStoreSettings={updateStoreSettings}
            customers={customers} 
            setCustomers={updateCustomers}
            viewType="delivered_unpaid"
            onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
            focusSearchTrigger={focusSearchTrigger}
          />
        );
      case 'cancelled':
        // Show CANCELLED tickets
        return (
          <Tickets 
            tickets={cancelledTickets} 
            allTickets={safeTickets}
            setTickets={updateTickets} 
            storeSettings={patchedStoreSettings} 
            setStoreSettings={updateStoreSettings}
            customers={customers} 
            setCustomers={updateCustomers}
            viewType="cancelled"
            onOpenShortcutsModal={() => setIsShortcutsModalOpen(true)}
            focusSearchTrigger={focusSearchTrigger}
          />
        );
      case 'customers':
        return <Customers customers={customers} setCustomers={updateCustomers} tickets={safeTickets} storeSettings={patchedStoreSettings} />;
      case 'reports':
        return <Reports tickets={safeTickets} storeSettings={patchedStoreSettings} />;
      case 'backup':
        return (
          <Settings 
            key="app-backup-view"
            settings={patchedStoreSettings} 
            setSettings={updateStoreSettings} 
            users={users} 
            setUsers={updateUsers} 
            currentUser={currentUser!}
            tickets={safeTickets}
            setTickets={updateTickets}
            customers={customers}
            setCustomers={updateCustomers}
            initialTab="BACKUP"
            hideOtherTabs={true}
          />
        );
      case 'settings':
        return (
          <Settings 
            key="app-settings-view"
            settings={patchedStoreSettings} 
            setSettings={updateStoreSettings} 
            users={users} 
            setUsers={updateUsers} 
            currentUser={currentUser!}
            tickets={safeTickets}
            setTickets={updateTickets}
            customers={customers}
            setCustomers={updateCustomers}
            initialTab="GENERAL"
            hideOtherTabs={false}
          />
        );
      default:
        return (
          <Dashboard 
            tickets={safeTickets} 
            storeSettings={patchedStoreSettings} 
            deliveredUnpaidCount={deliveredUnpaidTickets.length} 
            onUpdateSettings={updateStoreSettings}
            onNavigateToSettings={() => setCurrentView('settings')}
          />
        );
    }
  };

  // 0. Standalone Public Customer Tracking Route Redirect (CustomerPortal removed)
  if (currentView === 'public-portal' || isPublicCustomerRoute(window.location.hash)) {
    window.location.hash = '#/dashboard';
  }

  // 0.5 Auth Readiness Gate
  if (!authReady) {
    return (
      <div className="app-min-h-screen bg-[#f3f4f6] dark:bg-slate-950 flex flex-col items-center justify-center gap-4 font-sans" dir="rtl">
        <div className="relative">
          <Loader2 className="w-12 h-12 text-primary-500 animate-spin" />
          <div className="absolute inset-0 blur-xl bg-primary-500/20 animate-pulse"></div>
        </div>
        <p className="text-slate-600 dark:text-slate-300 font-bold text-sm">جاري التحقق من حساب Google...</p>
      </div>
    );
  }

  // 1. Login View (Google Sign-In Only)
  if (!currentUser) {
    return (
      <Login
        onLogin={handleLogin}
        storeSettings={patchedStoreSettings}
      />
    );
  }

  // Allowed Bottom Navigation Items based on active user roles
  const bottomNavItems = [
    { id: 'dashboard', label: 'الرئيسية', icon: LayoutDashboard },
    { id: 'tickets', label: 'التذاكر', icon: Wrench },
    { id: 'customers', label: 'العملاء', icon: Users },
    { id: 'reports', label: 'التقارير', icon: BarChart3 },
    { id: 'settings', label: 'الإعدادات', icon: SettingsIcon },
  ];

  const allowedBottomNavItems = bottomNavItems.filter(item => {
    if (!currentUser) return false;
    if (currentUser.role === 'ADMIN') return true;
    if (currentUser.role === 'TECHNICIAN') {
        return ['dashboard', 'tickets'].includes(item.id);
    }
    if (currentUser.role === 'RECEPTION') {
        return ['dashboard', 'tickets', 'customers'].includes(item.id);
    }
    return false;
  });

  // 3. Main App View (Protected)
  return (
    <div className="flex app-min-h-screen w-full max-w-full overflow-x-clip bg-[#f3f4f6] dark:bg-slate-900 transition-colors duration-300">
      <Sidebar 
        currentView={currentView} 
        setCurrentView={setCurrentView}
        isOpen={isSidebarOpen}
        toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
        storeSettings={patchedStoreSettings}
        currentUser={currentUser}
        onLogout={handleLogout}
        deliveredUnpaidCount={deliveredUnpaidTickets.length}
        isCollapsed={isSidebarCollapsed}
        toggleCollapse={toggleSidebarCollapse}
        onOpenShortcuts={() => setIsShortcutsModalOpen(true)}
        onOpenThemeModal={() => setIsThemeModalOpen(true)}
        onSync={handleInstantSyncAndRefresh}
        onFullReload={handleFullPageReload}
        isSyncing={isSyncing}
      />

      <main className="flex-1 flex flex-col min-w-0 app-h-screen overflow-hidden">
        {/* Mobile Header (clean, uncluttered, touch-sized 40px targets) */}
        <div className="md:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-gray-200 dark:border-slate-800 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-2 transition-colors duration-300 shrink-0 z-20">
           <div className="flex items-center gap-2.5 min-w-0">
             <div className="w-8 h-8 bg-white rounded-xl p-0.5 border border-gray-200 dark:border-slate-700 shadow-2xs shrink-0 flex items-center justify-center overflow-hidden">
               <img
                 src={patchedStoreSettings.logo || APP_LOGO_URL}
                 alt={patchedStoreSettings.name}
                 className="w-full h-full object-contain"
               />
             </div>
             <div className="min-w-0">
               <h1 className="font-black text-gray-900 dark:text-white truncate text-sm leading-tight">
                 {currentView === 'dashboard' ? patchedStoreSettings.name :
                  currentView === 'tickets' ? 'إدارة التذاكر' :
                  currentView === 'delivered' ? 'الأرشيف (تم التسليم)' :
                  currentView === 'delivered_unpaid' ? 'غير المحصلة' :
                  currentView === 'cancelled' ? 'الأرشيف (الملغية)' :
                  currentView === 'customers' ? 'العملاء' :
                  currentView === 'reports' ? 'التقارير' :
                  currentView === 'settings' ? 'الإعدادات' :
                  currentView === 'backup' ? 'النسخ الاحتياطي' : patchedStoreSettings.name}
               </h1>
               {currentView !== 'dashboard' && (
                 <p className="text-[11px] font-medium text-gray-500 dark:text-slate-400 truncate leading-tight">
                   {patchedStoreSettings.name}
                 </p>
               )}
             </div>
           </div>

           <div className="flex items-center gap-1 shrink-0">
             {/* Theme Switcher Toggle */}
             <button
               onClick={() => setIsThemeModalOpen(true)}
               className="w-10 h-10 flex items-center justify-center text-gray-600 dark:text-gray-300 hover:text-purple-600 dark:hover:text-purple-400 active:bg-gray-100 dark:active:bg-slate-800 rounded-xl transition-all shrink-0 cursor-pointer"
               title="مظهر وسمات التطبيق"
               aria-label="مظهر وسمات التطبيق"
             >
               <Palette size={19} />
             </button>

             {/* Fast Cloud Sync */}
             <button 
               onClick={handleInstantSyncAndRefresh} 
               disabled={isSyncing}
               className="w-10 h-10 flex items-center justify-center text-emerald-600 active:bg-emerald-50 dark:active:bg-emerald-950/30 rounded-xl transition-all shrink-0 cursor-pointer disabled:opacity-70"
               title="تحديث ومزامنة البيانات فورياً"
               aria-label="تحديث ومزامنة البيانات"
             >
               <RotateCw size={19} className={isSyncing ? "animate-spin text-emerald-500" : ""} />
             </button>

             {/* Full Page Reload */}
             <button 
               onClick={handleFullPageReload} 
               disabled={isSyncing}
               className="w-10 h-10 flex items-center justify-center text-slate-600 dark:text-slate-300 active:bg-gray-100 dark:active:bg-slate-800 rounded-xl transition-all shrink-0 cursor-pointer"
               title="إعادة تحميل الصفحة"
               aria-label="إعادة تحميل الصفحة"
             >
               <RefreshCw size={18} />
             </button>

             {/* Sidebar Menu Toggle */}
             <button 
               onClick={() => setIsSidebarOpen(true)} 
               className="w-10 h-10 flex items-center justify-center text-gray-700 dark:text-gray-200 bg-gray-100/80 dark:bg-slate-800 active:scale-95 rounded-xl shrink-0 cursor-pointer"
               title="فتح القائمة الرئيسية"
               aria-label="فتح القائمة الرئيسية"
             >
               <Menu size={22} />
             </button>
           </div>
        </div>

        {/* Adaptive Desktop & iPad Header */}
        <header className="hidden md:flex bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-gray-200/80 dark:border-slate-800 px-3 md:px-4 lg:px-5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 items-center justify-between z-20 shrink-0 transition-colors gap-2 min-w-0">
           <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={toggleSidebarCollapse}
                className="w-10 h-10 lg:w-9 lg:h-9 flex items-center justify-center text-gray-500 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl transition-all shrink-0 cursor-pointer"
                title={isSidebarCollapsed ? "توسيع القائمة الجانبية (شاشة قياسية)" : "طي القائمة الجانبية (تكبير مساحة العمل لملاءمة الشاشة)"}
              >
                <Menu size={20} />
              </button>
              <div className="flex items-center gap-2 truncate">
                <h1 className="font-black text-gray-800 dark:text-white text-base tracking-tight leading-tight truncate">
                  {currentView === 'dashboard' ? 'لوحة التحكم' :
                   currentView === 'tickets' ? 'إدارة التذاكر' :
                   currentView === 'delivered' ? 'الأرشيف (تم التسليم)' :
                   currentView === 'delivered_unpaid' ? 'الأجهزة المسلمة غير المحصلة' :
                   currentView === 'cancelled' ? 'الأرشيف (الملغية)' :
                   currentView === 'customers' ? 'سجل العملاء' :
                   currentView === 'reports' ? 'التقارير والمحاسبة' :
                   currentView === 'settings' ? 'إعدادات النظام' :
                   currentView === 'backup' ? 'النسخ الاحتياطي والأمان' : patchedStoreSettings.name}
                </h1>
                <span className="text-[11px] font-bold text-gray-500 dark:text-slate-400 bg-gray-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-gray-200/60 dark:border-slate-700/60 hidden 2xl:inline-block truncate">
                  {patchedStoreSettings.name}
                </span>
              </div>
           </div>

            <div className="flex items-center gap-2 justify-end shrink-0">
              {/* Theme & Appearance Switcher */}
              <button
                onClick={() => setIsThemeModalOpen(true)}
                className="h-10 lg:h-9 px-3 flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-800/90 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50/70 dark:hover:bg-purple-950/40 hover:border-purple-300 dark:hover:border-purple-700/60 rounded-xl border border-gray-200/90 dark:border-slate-700/90 transition-all shadow-2xs shrink-0 cursor-pointer group active:scale-[0.98]"
                title="تخصيص مظهر وسمات التطبيق (Alt + T)"
              >
                <Palette size={16} className="text-purple-500 group-hover:rotate-45 transition-transform shrink-0" />
                <span className="hidden lg:inline font-semibold">المظهر والسمات</span>
                <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-slate-900 px-1.5 py-0.5 rounded-md border border-gray-200/80 dark:border-slate-700/80 shadow-2xs">Alt+T</kbd>
              </button>

              {/* Keyboard Shortcuts Button (desktop only, hidden on touch iPad) */}
              {!(deviceProfile.isIpad && deviceProfile.isTouch) && (
                <button
                  onClick={() => setIsShortcutsModalOpen(true)}
                  className="hidden lg:flex h-9 px-3 items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-800/90 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50/70 dark:hover:bg-amber-950/40 hover:border-amber-300 dark:hover:border-amber-700/60 rounded-xl border border-gray-200/90 dark:border-slate-700/90 transition-all shadow-2xs shrink-0 cursor-pointer group active:scale-[0.98]"
                  title="دليل اختصارات لوحة المفاتيح (Shift + ? أو F1)"
                >
                  <Keyboard size={15} className="text-amber-500 group-hover:scale-110 transition-transform shrink-0" />
                  <span className="hidden lg:inline font-semibold">الاختصارات</span>
                  <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-slate-900 px-1.5 py-0.5 rounded-md border border-gray-200/80 dark:border-slate-700/80 shadow-2xs">F1</kbd>
                </button>
              )}

              {/* Fullscreen Display Mode Toggle (desktop only; hidden on iPad) */}
              {!deviceProfile.isIpad && (
                <button
                  onClick={toggleFullScreen}
                  className="hidden lg:flex h-9 px-3 items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-800/90 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50/70 dark:hover:bg-primary-950/40 hover:border-primary-300 dark:hover:border-primary-700/60 rounded-xl border border-gray-200/90 dark:border-slate-700/90 transition-all shadow-2xs shrink-0 cursor-pointer group active:scale-[0.98]"
                  title={isFullscreen ? "الخروج من ملء الشاشة (Alt + F)" : "تكبير الشاشة بالكامل (Alt + F)"}
                >
                  {isFullscreen ? (
                    <Minimize2 size={15} className="text-primary-500 shrink-0" />
                  ) : (
                    <Maximize2 size={15} className="text-primary-500 shrink-0 group-hover:scale-110 transition-transform" />
                  )}
                  <span className="hidden lg:inline font-semibold">{isFullscreen ? "تصغير" : "ملء الشاشة"}</span>
                  <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold text-gray-400 dark:text-gray-500 bg-gray-50 dark:bg-slate-900 px-1.5 py-0.5 rounded-md border border-gray-200/80 dark:border-slate-700/80 shadow-2xs">Alt+F</kbd>
                </button>
              )}

              {/* Quick Lock Button in Top Header (Dashboard & Settings & Backup & Reports) */}
              {(currentView === 'dashboard' || currentView === 'settings' || currentView === 'backup' || currentView === 'reports') && patchedStoreSettings.dashboardLockEnabled && (
                <button
                  onClick={() => {
                    try {
                      sessionStorage.removeItem('dashboard_session_unlocked');
                      sessionStorage.removeItem('dashboard_unlocked_pin');
                      sessionStorage.removeItem('settings_session_unlocked');
                      sessionStorage.removeItem('settings_unlocked_pin');
                      sessionStorage.removeItem('reports_session_unlocked');
                      sessionStorage.removeItem('reports_unlocked_pin');
                      window.dispatchEvent(new Event('app-fast-refresh'));
                    } catch {}
                  }}
                  className="h-9 px-3 flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300 bg-amber-500/10 hover:bg-rose-500 hover:text-white border border-amber-500/30 hover:border-rose-500 rounded-xl transition-all shadow-2xs shrink-0 cursor-pointer group active:scale-[0.98]"
                  title={
                    currentView === 'dashboard' ? "قفل لوحة التحكم الإحصائية فورياً وحجب الأرقام (Alt + L)" :
                    currentView === 'reports' ? "قفل صفحة التقارير فورياً وحجب البيانات (Alt + L)" :
                    "قفل صفحة الإعدادات فورياً وحمايتها (Alt + L)"
                  }
                >
                  <Lock size={14} className="text-amber-500 group-hover:text-white shrink-0 group-hover:scale-110 transition-transform" />
                  <span className="hidden xl:inline font-semibold">
                    {currentView === 'dashboard' ? 'قفل اللوحة' : currentView === 'reports' ? 'قفل التقارير' : 'قفل الإعدادات'}
                  </span>
                  <kbd className="hidden 2xl:inline-block text-[9px] font-mono font-bold bg-white/60 dark:bg-slate-900/60 px-1 py-0.5 rounded border border-amber-300/40">Alt+L</kbd>
                </button>
              )}

              {/* Dual Sync & Page Refresh Controls */}
              <div className="h-10 lg:h-9 flex items-center gap-1 bg-gray-50/90 dark:bg-slate-800/90 p-0.5 rounded-xl border border-gray-200/90 dark:border-slate-700/90 shadow-2xs shrink-0">
                {/* Fast Cloud Sync Button */}
                <button
                  onClick={handleInstantSyncAndRefresh}
                  disabled={isSyncing}
                  className="h-full flex items-center gap-1.5 px-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/20 dark:border-emerald-500/30 rounded-lg transition-all cursor-pointer group disabled:opacity-75 active:scale-[0.98]"
                  title="تحديث ومزامنة البيانات فورياً في أجزاء من الثانية (Alt + R)"
                >
                  <RotateCw size={14} className={`shrink-0 ${isSyncing ? 'animate-spin text-emerald-600' : 'group-hover:rotate-180 transition-transform duration-500'}`} />
                  <span className="hidden lg:inline font-semibold">{isSyncing ? 'جاري التحديث...' : 'تحديث البيانات'}</span>
                  <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold text-emerald-700/90 dark:text-emerald-300/90 bg-white/90 dark:bg-slate-900/90 px-1.5 py-0.5 rounded-md border border-emerald-300/60 dark:border-emerald-700/60 shadow-2xs">Alt+R</kbd>
                </button>

                {/* Hard Reload Page Button */}
                <button
                  onClick={handleFullPageReload}
                  disabled={isSyncing}
                  className="h-full flex items-center gap-1.5 px-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-white dark:hover:bg-slate-700/80 rounded-lg transition-all cursor-pointer active:scale-[0.98]"
                  title="إعادة تحميل وتحديث الصفحة بالكامل وتنظيف الذاكرة المؤقتة (F5)"
                >
                  <RefreshCw size={13} className="shrink-0 text-sky-500 dark:text-sky-400" />
                  <span className="hidden lg:inline font-semibold">تحديث الصفحة</span>
                  <kbd className="hidden xl:inline-block text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 bg-white/90 dark:bg-slate-900/90 px-1.5 py-0.5 rounded-md border border-gray-200/80 dark:border-slate-700/80 shadow-2xs">F5</kbd>
                </button>
              </div>
           </div>
        </header>

        {/* Firestore Quota Exceeded Notification Banner */}
        {firestoreQuotaExceeded && !dismissQuotaWarning && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 text-amber-800 dark:text-amber-300 px-6 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 font-bold transition-all animate-fade-in backdrop-blur-md">
            <div className="flex items-start gap-3">
              <span className="text-2xl mt-0.5">⚠️</span>
              <div className="text-right">
                <p className="font-extrabold text-amber-900 dark:text-amber-200 text-sm md:text-base">تم تنشيط وضع الحفظ المحلي الفائق (Offline Fallback)</p>
                <p className="text-xs text-amber-700 dark:text-amber-400 mt-1 font-medium leading-relaxed">
                  لقد نفدت الحصة اليومية المجانية لمعالجة البيانات السحابية لقاعدة البيانات. تم تحويل جلسة العمل لتعمل بنظام الذاكرة المحلية فائق السرعة والموثوقية بنسبة 100%. تعديلاتك وبياناتك وتذاكرك محفوظة بأمان تام على هذا المتصفح وسيتم مزامنتها تلقائياً لاحقاً عند إعادة تعيين القيد السحابي. يمكنك الاستمرار في العمل بشكل طبيعي وتام دون أي قلق!
                </p>
              </div>
            </div>
            <button 
              onClick={() => setDismissQuotaWarning(true)} 
              className="p-2 px-4 bg-amber-500/25 hover:bg-amber-500/35 text-amber-950 dark:text-amber-100 rounded-xl text-xs transition-colors hover:scale-[1.02] active:scale-[0.98] flex items-center gap-1 font-black shrink-0 self-end md:self-center"
            >
              فهمت، استمرار العمل
            </button>
          </div>
        )}

        {/* Content Area - Automatically fluid and adapted to any display screen (iPad, Mobile, Desktop) */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-4 md:p-4 lg:p-6 pb-24 md:pb-[max(1.5rem,env(safe-area-inset-bottom))] w-full min-w-0">
           <div className="w-full max-w-full mx-auto min-h-full">
             {renderContent()}
           </div>
        </div>

        {/* Docked Mobile Bottom Navigation (touch-ergonomic 48px targets & safe-area aware) */}
        <nav
          aria-label="التنقل السريع"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-t border-gray-200/80 dark:border-slate-800 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-6px_24px_rgba(0,0,0,0.08)] flex items-center justify-around transition-colors duration-300"
          dir="rtl"
        >
          {allowedBottomNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setCurrentView(item.id)}
                className={`
                  flex-1 min-h-[48px] flex flex-col items-center justify-center gap-0.5 py-1 px-1 rounded-xl transition-all duration-200 cursor-pointer text-center relative active:scale-95
                  ${isActive 
                    ? 'text-primary-600 dark:text-primary-400 bg-primary-50/70 dark:bg-primary-950/30 font-black' 
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 font-semibold'
                  }
                `}
              >
                <Icon size={20} className={isActive ? 'stroke-[2.5]' : 'stroke-2'} />
                <span className="text-[11px] leading-tight tracking-tight truncate max-w-full">{item.label}</span>
                {isActive && (
                  <span className="absolute top-0.5 w-6 h-0.5 bg-primary-600 dark:bg-primary-400 rounded-full"></span>
                )}
              </button>
            );
          })}
        </nav>

        {/* NOTIFICATIONS SYSTEM */}
        <div className="fixed bottom-20 md:bottom-6 left-3 sm:left-6 z-[9999] flex flex-col gap-3 max-w-md w-[calc(100vw-1.5rem)] sm:w-full pointer-events-none">
          {autoBackupToast && (
            <div className="pointer-events-auto relative overflow-hidden flex items-center gap-4 p-5 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.2)] border-2 border-emerald-500/20 bg-white/90 dark:bg-slate-800/90 shadow-emerald-500/10 animate-scale-up backdrop-blur-xl">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-400 to-teal-600 text-white rounded-2xl flex items-center justify-center shrink-0">
                <CheckCircle2 size={24} />
              </div>
              <div className="flex-1 min-w-0 pr-1 text-right">
                <div className="flex justify-between items-start mb-0.5">
                  <h4 className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                    نسخ احتياطي صامت ناجح
                  </h4>
                  <button 
                    onClick={() => setAutoBackupToast(null)}
                    className="p-1 -mt-1 -mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors bg-slate-100 dark:bg-slate-700 rounded-full"
                  >
                    <X size={12} />
                  </button>
                </div>
                <p className="text-slate-700 dark:text-gray-200 text-xs font-bold leading-relaxed">
                  {autoBackupToast.message}
                </p>
                {autoBackupToast.filename && (
                  <p className="text-[10px] text-slate-500 font-mono mt-1 shrink-0 truncate text-left" dir="ltr">
                    {autoBackupToast.filename}
                  </p>
                )}
                {autoBackupToast.folderName && (
                  <p className="text-[10px] text-sky-600 dark:text-sky-400 font-bold mt-0.5">
                    المجلد المختار: {autoBackupToast.folderName}
                  </p>
                )}
              </div>
            </div>
          )}

          {notifications.map((notification) => (
            <div 
              key={notification.id}
              className={`pointer-events-auto relative overflow-hidden flex items-center gap-4 p-5 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.2)] border-2 animate-scale-up backdrop-blur-xl ${
                notification.status === 'APPROVED' 
                  ? 'bg-white/90 dark:bg-slate-800/90 border-emerald-500/20 shadow-emerald-500/10' 
                  : 'bg-white/90 dark:bg-slate-800/90 border-rose-500/20 shadow-rose-500/10'
              }`}
            >
              {/* Progress Bar Background */}
              <div className="absolute bottom-0 left-0 h-1 bg-gray-100 dark:bg-slate-700 w-full" />
              {/* Progress Bar Fill */}
              <div 
                className={`absolute bottom-0 left-0 h-1 transition-all duration-[30000ms] ease-linear w-full origin-left scale-x-0 ${
                  notification.status === 'APPROVED' ? 'bg-emerald-500' : 'bg-rose-500'
                }`}
                style={{ animation: 'progress-shrink 30s linear forwards' }}
              />

              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 rotate-3 group-hover:rotate-0 transition-transform ${
                notification.status === 'APPROVED' 
                  ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-lg shadow-emerald-500/30' 
                  : 'bg-gradient-to-br from-rose-400 to-rose-600 text-white shadow-lg shadow-rose-500/30'
              }`}>
                {notification.status === 'APPROVED' ? <CheckCircle2 size={32} /> : <XCircle size={32} />}
              </div>
              
              <div className="flex-1 min-w-0 pr-2">
                <div className="flex justify-between items-start mb-1">
                  <h4 className={`font-black text-base tracking-tight ${
                    notification.status === 'APPROVED' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}>
                    {notification.status === 'APPROVED' ? 'تمت الموافقة على الاصلاح' : 'تم رفض الإصلاح'}
                  </h4>
                  <button 
                    onClick={() => setNotifications(prev => prev.filter(n => n.id !== notification.id))}
                    className="p-1 -mt-1 -mr-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors bg-slate-100 dark:bg-slate-700 rounded-full"
                  >
                    <X size={14} />
                  </button>
                </div>
                <p className="text-slate-900 dark:text-white text-sm font-black mb-0.5 truncate">
                  {notification.customerName}
                </p>
                <div className="flex items-center gap-2">
                   <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 text-[10px] font-bold rounded-md">
                     تذكرة #{notification.ticketId}
                   </span>
                   <span className="text-slate-400 dark:text-slate-500 text-[10px] font-medium">
                     الآن
                   </span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Scheduled Local Backup Notification Dialog */}
        {showLocalBackupPrompt && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in text-slate-900 dark:text-white">
            <div className="relative w-full max-w-lg bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 shadow-[0_30px_70px_rgba(0,0,0,0.3)] border border-sky-100 dark:border-slate-700/80 text-right overflow-hidden transition-all duration-300">
              
              {/* Outer light glow decoration */}
              <div className="absolute -top-10 -left-10 w-40 h-40 bg-sky-500/10 rounded-full blur-2xl pointer-events-none" />
              <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />

              <div className="flex flex-col items-center text-center">
                {/* Visual Icon Header with Pulsing Halo */}
                <div className="relative mb-6">
                  <div className="absolute inset-0 rounded-full bg-sky-500/25 animate-ping opacity-75" />
                  <div className="relative w-20 h-20 rounded-full bg-gradient-to-tr from-sky-400 to-indigo-600 dark:from-sky-500 dark:to-indigo-500 flex items-center justify-center text-white shadow-xl shadow-sky-500/30">
                    <svg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="lucide lucide-shield-check">
                      <path d="M20 13c0 5-3.5 7.5-7.66 9.7a1 1 0 0 1-.68 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 .76-.97l8-2a1 1 0 0 1 .48 0l8 2A1 1 0 0 1 20 6v7z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </div>
                </div>

                <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">
                  وقت النسخ الاحتياطي المحلي المجدول
                </h3>
                
                <p className="text-sm font-bold text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40 px-3 py-1.5 rounded-full mb-4 inline-flex items-center gap-1.5">
                  <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
                  </svg>
                  التنبيه اليومي المخصص: {storeSettings?.backupSettings?.localBackupTime || '17:00'}
                </p>

                <p className="text-sm text-slate-600 dark:text-gray-300 leading-relaxed max-w-md mb-6 font-medium">
                  المحافظة على نسخة احتياطية إضافية خارج النظام تحمي أعمالك بنسبة 100%. عند تأكيد الحفظ، سيقوم المتصفح بتحميل ملف نسخة احتياطية مشفر بصيغة <span className="font-bold font-mono text-sky-600 dark:text-sky-400">JSON</span>، حيث يتيح لك النظام اختيار مجلد الحفظ المفضل على جهازك أو إلغاء العملية بأمان.
                </p>

                {/* Info Note box */}
                <div className="w-full text-right p-4 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-100 dark:border-slate-700/50 mb-6 flex gap-3">
                  <div className="text-xl text-sky-500 shrink-0">ℹ️</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                    ملف النسخة الاحتياطية يحتوي على كامل بياناتك المشفرة (التذاكر، العملاء، المستخدمين، والإعدادات). يمكنك استعادتها بأي وقت من قسم النسخ الاحتياطي لاحقاً.
                  </div>
                </div>

                {/* Actions Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  <button
                    onClick={triggerLocalBackupDownload}
                    className="w-full py-3.5 px-6 rounded-2xl text-white font-black text-sm bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 transition-all duration-300 shadow-lg shadow-sky-500/25 active:scale-[0.98] focus:outline-none"
                  >
                    تنزيل وحفظ كملف الآن
                  </button>
                  <button
                    onClick={() => setShowLocalBackupPrompt(false)}
                    className="w-full py-3.5 px-6 rounded-2xl text-slate-600 dark:text-slate-300 font-black text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/50 dark:hover:bg-slate-700/80 transition-all duration-300 active:scale-[0.98] focus:outline-none"
                  >
                    إلغاء وتخطي التنبيه اليوم
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}

        {/* Instant Fast Sync Toast */}
        {syncToastMessage && (
          <div className="fixed bottom-6 left-6 z-50 flex items-center gap-3 px-4 py-3 bg-slate-900/95 dark:bg-slate-850/95 text-white rounded-2xl shadow-2xl border border-emerald-500/40 text-xs sm:text-sm font-bold animate-fade-in backdrop-blur-md pointer-events-auto select-none">
            <CheckCircle2 size={18} className="shrink-0 text-emerald-400" />
            <span className="text-emerald-100">{syncToastMessage}</span>
            <button
              onClick={handleFullPageReload}
              className="mr-2 px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-xs font-extrabold transition-all cursor-pointer shadow-sm hover:scale-105 active:scale-95 shrink-0"
              title="إعادة تحميل وتحديث الصفحة بالكامل من الخادم"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        )}

        {/* Keyboard Shortcuts Guide Modal */}
        <KeyboardShortcutsModal
          isOpen={isShortcutsModalOpen}
          onClose={() => setIsShortcutsModalOpen(false)}
          onNavigate={(view) => setCurrentView(view)}
          onOpenNewTicket={() => {
            if (currentView !== 'tickets') setCurrentView('tickets');
            setAutoOpenNewTicket(true);
          }}
        />

        {/* Theme & Appearance Customizer Modal */}
        <ThemeModal
          isOpen={isThemeModalOpen}
          onClose={() => setIsThemeModalOpen(false)}
          storeSettings={patchedStoreSettings}
          onUpdateSettings={updateStoreSettings}
        />
      </main>
    </div>
  );
};

export default App;