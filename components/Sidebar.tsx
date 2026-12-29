

import React from 'react';
import { 
  LayoutDashboard, 
  Wrench, 
  Settings, 
  Menu,
  BarChart3,
  Users,
  LogOut,
  User as UserIcon,
  Archive,
  Wallet,
  Download,
  Database,
  Cloud,
  ChevronRight,
  ChevronLeft,
  Search,
  Lock,
} from 'lucide-react';
import { StoreSettings, User } from '../types';
import { APP_LOGO_URL } from '../constants';

interface SidebarProps {
  currentView: string;
  setCurrentView: (view: string) => void;
  isOpen: boolean;
  toggleSidebar: () => void;
  storeSettings: StoreSettings;
  currentUser: User;
  onLogout: () => void;
  deliveredUnpaidCount?: number;
  isCollapsed?: boolean;
  toggleCollapse?: () => void;
  onOpenShortcuts?: () => void;
  onOpenThemeModal?: () => void;
  onSync?: () => void;
  onFullReload?: () => void;
  isSyncing?: boolean;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  currentView, 
  setCurrentView, 
  isOpen, 
  toggleSidebar, 
  storeSettings, 
  currentUser, 
  onLogout,
  deliveredUnpaidCount = 0,
  isCollapsed = false,
  toggleCollapse,
  onOpenShortcuts,
  onOpenThemeModal,
  onSync,
  onFullReload,
  isSyncing = false,
}) => {
  const [deferredPrompt, setDeferredPrompt] = React.useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = React.useState(false);
  const [isStandalone, setIsStandalone] = React.useState(false);

  React.useEffect(() => {
    // Check if running in standalone PWA mode
    const checkStandalone = () => {
      const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches || 
                               (navigator as any).standalone || 
                               document.referrer.includes('android-app://');
      setIsStandalone(!!isStandaloneMode);
    };

    checkStandalone();

    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstallBtn(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    const handleAppInstalled = () => {
      setShowInstallBtn(false);
      setDeferredPrompt(null);
      setIsStandalone(true);
    };

    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setShowInstallBtn(false);
      setDeferredPrompt(null);
    }
  };

  const menuItems: Array<{ id: string; label: string; icon: any; shortcut?: string }> = [
    { id: 'dashboard', label: 'لوحة التحكم', icon: LayoutDashboard, shortcut: '1' },
    { id: 'tickets', label: 'إدارة التذاكر', icon: Wrench, shortcut: '2' },
    { id: 'delivered', label: 'الأرشيف (تم التسليم)', icon: Archive },
    { id: 'delivered_unpaid', label: 'تم التسليم غير مدفوع', icon: Wallet, shortcut: '3' },
    { id: 'cancelled', label: 'الأرشيف (الملغية)', icon: Archive },
    { id: 'customers', label: 'العملاء', icon: Users, shortcut: '4' },
    { id: 'reports', label: 'التقارير', icon: BarChart3, shortcut: '5' },
    { id: 'settings', label: 'الإعدادات', icon: Settings, shortcut: '6' },
    { id: 'backup', label: 'النسخ الاحتياطي', icon: Database, shortcut: '7' },
  ];

  // Filter items based on role
  const filteredItems = menuItems.filter(item => {
    if (currentUser.role === 'ADMIN') return true;
    if (currentUser.role === 'TECHNICIAN') {
        return ['dashboard', 'tickets', 'delivered', 'delivered_unpaid', 'cancelled'].includes(item.id);
    }
    if (currentUser.role === 'RECEPTION') {
        return ['dashboard', 'tickets', 'delivered', 'delivered_unpaid', 'cancelled', 'customers'].includes(item.id);
    }
    return false;
  });

  return (
    <>
      {/* Mobile Overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-[45] md:hidden"
          onClick={toggleSidebar}
        />
      )}

      {/* Sidebar Container */}
      <aside className={`
        fixed md:sticky md:top-0 inset-y-0 right-0 z-50 md:z-30 app-h-screen
        ${isCollapsed ? 'md:w-20 w-72 max-w-[82vw]' : 'w-72 max-w-[82vw] md:w-64'} 
        bg-slate-900 dark:bg-slate-950 text-white transition-all duration-300 ease-in-out
        ${isOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}
        flex flex-col shadow-xl shrink-0 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]
      `}>
        {/* Header */}
        <div className={`p-4 ${isCollapsed ? 'md:p-3' : 'p-6'} border-b border-slate-700 dark:border-slate-800 flex items-center ${isCollapsed ? 'md:justify-center' : 'justify-between'} transition-all`}>
          <div className="flex items-center gap-3 overflow-hidden">
             <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-0.5 shrink-0 shadow-sm overflow-hidden" title={storeSettings.name}>
                <img
                  src={storeSettings.logo || APP_LOGO_URL}
                  alt={storeSettings.name || 'مدير الصيانة الذكي'}
                  className="w-full h-full object-contain"
                />
             </div>
             <div className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
                <h1 className="text-sm font-bold tracking-tight truncate" title={storeSettings.name}>{storeSettings.name}</h1>
                <span className="text-xs text-slate-400">نظام الإدارة</span>
             </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Desktop & iPad Collapse Toggle */}
            {toggleCollapse && (
              <button 
                onClick={toggleCollapse} 
                className="hidden md:flex p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
                title={isCollapsed ? "توسيع القائمة الجانبية" : "طي القائمة لملاءمة الشاشة"}
              >
                {isCollapsed ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
              </button>
            )}
            
            {/* Mobile Close */}
            <button onClick={toggleSidebar} className="md:hidden text-slate-400 hover:text-white shrink-0 p-1">
              <Menu size={24} />
            </button>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className={`flex-1 ${isCollapsed ? 'md:p-2' : 'p-4'} p-4 space-y-2 overflow-y-auto custom-scrollbar`}>
          {filteredItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            const isDeliveredUnpaidWithTickets = item.id === 'delivered_unpaid' && deliveredUnpaidCount > 0;

            return (
              <button
                key={item.id}
                onClick={() => {
                  setCurrentView(item.id);
                  if (window.innerWidth < 768) toggleSidebar();
                }}
                title={isCollapsed ? `${item.label} ${item.shortcut ? `(Alt + ${item.shortcut})` : ''}` : undefined}
                className={`
                  w-full flex items-center ${isCollapsed ? 'md:justify-center md:px-2 md:py-3 gap-3 px-4 py-3' : 'gap-3 px-4 py-3'} rounded-xl transition-all duration-200 relative group
                  ${isActive 
                    ? isDeliveredUnpaidWithTickets
                      ? 'bg-amber-600 text-white shadow-lg shadow-amber-900/50 font-bold ring-2 ring-amber-400/50'
                      : 'bg-primary-600 text-white shadow-lg shadow-primary-900/50 font-medium' 
                    : isDeliveredUnpaidWithTickets
                      ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold hover:bg-amber-500/25'
                      : 'text-slate-400 hover:bg-slate-800 dark:hover:bg-slate-900 hover:text-white'
                  }
                `}
              >
                <Icon size={20} strokeWidth={isActive || isDeliveredUnpaidWithTickets ? 2.5 : 2} className={isDeliveredUnpaidWithTickets ? 'text-amber-400 animate-pulse shrink-0' : 'shrink-0'} />
                
                <span className={`truncate flex items-center gap-1.5 ${isCollapsed ? 'md:hidden' : ''} ${isDeliveredUnpaidWithTickets ? 'animate-pulse font-extrabold text-amber-300' : ''}`}>
                  {item.label}
                  {storeSettings.dashboardLockEnabled && (item.id === 'dashboard' || item.id === 'settings' || item.id === 'backup' || item.id === 'reports') && (
                    <span title="صفحة مشفرة برمز أمان" className="inline-flex items-center">
                      <Lock size={12} className="text-amber-400/80 shrink-0" />
                    </span>
                  )}
                </span>

                {item.shortcut && !isDeliveredUnpaidWithTickets && (
                  <kbd className={`hidden lg:inline-block mr-auto opacity-70 group-hover:opacity-100 transition-opacity text-[10px] font-mono font-bold text-slate-300 bg-slate-800/90 px-1.5 py-0.5 rounded border border-slate-700/80 shadow-2xs ${isCollapsed ? 'md:hidden' : ''}`} title={`اضغط ${item.shortcut} أو Alt + ${item.shortcut}`}>
                    {item.shortcut}
                  </kbd>
                )}

                {isDeliveredUnpaidWithTickets && (
                  <>
                    {isCollapsed && (
                      <span className="hidden md:block absolute top-1 right-1 w-2.5 h-2.5 bg-amber-400 rounded-full animate-ping"></span>
                    )}
                    <span className={`mr-auto px-2 py-0.5 text-xs font-black bg-amber-500 text-slate-950 rounded-full animate-bounce shadow-md ${isCollapsed ? 'md:hidden' : ''}`}>
                      {deliveredUnpaidCount}
                    </span>
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        <div className={`${isCollapsed ? 'md:p-2' : 'p-4'} p-4 border-t border-slate-700 dark:border-slate-800 transition-all`}>
           <div className={`flex items-center ${isCollapsed ? 'md:justify-center gap-3 md:gap-0' : 'gap-3'} mb-4 px-1`}>
                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt={currentUser.name}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-600 shadow-sm"
                    title={`${currentUser.name}${currentUser.email ? ` (${currentUser.email})` : ''}`}
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-full bg-slate-800 flex items-center justify-center text-primary-400 font-bold text-lg shrink-0 border border-slate-700"
                    title={`${currentUser.name}${currentUser.email ? ` (${currentUser.email})` : ''}`}
                  >
                    {currentUser.name.charAt(0)}
                  </div>
                )}
                <div className={`truncate ${isCollapsed ? 'md:hidden' : ''}`}>
                    <div className="font-bold text-sm text-white truncate">{currentUser.name}</div>
                    <div className="text-xs text-slate-400 truncate" dir="ltr">
                        {currentUser.email || 'حساب Google'}
                    </div>
                </div>
           </div>

          {/* Logout Button */}
          <button 
            onClick={onLogout}
            title="تسجيل الخروج"
            className={`w-full flex items-center justify-center ${isCollapsed ? 'md:px-2 md:py-2 gap-2 md:gap-0 py-2' : 'gap-2 py-2'} bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-sm transition-colors`}
          >
            <LogOut size={16} />
            <span className={isCollapsed ? 'md:hidden' : ''}>تسجيل الخروج</span>
          </button>
          
          {showInstallBtn && (
            <button
              onClick={handleInstallClick}
              type="button"
              className={`mt-3 w-full flex items-center justify-center gap-2 bg-gradient-to-r from-sky-600 to-primary-600 hover:from-sky-500 hover:to-primary-500 text-white font-bold py-2.5 px-3 rounded-lg text-xs transition-all duration-300 shadow-md shadow-primary-900/30 animate-pulse border border-sky-400/20 ${isCollapsed ? 'md:hidden' : ''}`}
            >
              <Download size={14} />
              تثبيت التطبيق
            </button>
          )}

          {isStandalone && (
            <div className={`mt-3 w-full flex items-center justify-center gap-1.5 py-1.5 px-3 bg-emerald-950/40 border border-emerald-900/30 text-emerald-400 font-bold text-[10px] rounded-lg ${isCollapsed ? 'md:hidden' : ''}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              نسخة سطح المكتب
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;