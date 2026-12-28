
import React, { useState, useEffect, useMemo } from 'react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area
} from 'recharts';
import { Ticket } from '../types';
import { getActiveSettingsCacheKey } from '../lib/useFirestore';
import { 
  Clock as ClockIcon, 
  CheckCircle2, 
  Wallet, 
  Activity, 
  AlertCircle, 
  Calendar, 
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Plus,
  Trash2,
  Check,
  ListTodo,
  CalendarDays,
  FileText,
  ShieldCheck,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Shield,
  ShieldAlert,
  Key,
  X,
  Save,
  Sparkles
} from 'lucide-react';
import { DEFAULT_STORE_SETTINGS, STATUS_COLOR_CLASSES, cleanStatusText, getStatusColorClassesByColor } from '../constants';
import { StoreSettings } from '../types';

interface DashboardProps {
  tickets: Ticket[];
  storeSettings?: StoreSettings;
  deliveredUnpaidCount?: number;
  onUpdateSettings?: (settings: StoreSettings | ((prev: StoreSettings) => StoreSettings)) => void;
  onNavigateToSettings?: () => void;
}


const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

const LiveClock: React.FC = () => {
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-col gap-2 bg-gray-50 dark:bg-slate-700/50 px-5 py-3 rounded-2xl border border-gray-100 dark:border-slate-600 min-w-[200px]">
        <div className="flex items-center justify-between border-b border-gray-200 dark:border-slate-600 pb-2">
            <div className="flex items-center gap-2">
                <ClockIcon className="text-primary-500" size={18} />
                <span className="text-lg font-black text-gray-800 dark:text-white tracking-widest" dir="ltr">
                    {currentTime.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
            </div>
        </div>
        <div className="flex items-center gap-2">
            <Calendar className="text-gray-400" size={14} />
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400" dir="ltr">
                {currentTime.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </span>
        </div>
    </div>
  );
};

const normalizeDigits = (val: any): string => {
  if (val === undefined || val === null) return '';
  return String(val)
    .trim()
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
};

const Dashboard: React.FC<DashboardProps> = ({ 
  tickets, 
  storeSettings = DEFAULT_STORE_SETTINGS, 
  deliveredUnpaidCount = 0,
  onUpdateSettings,
  onNavigateToSettings
}) => {
  // Security Modal state for quick lock/unlock and encryption setup
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [modalLockEnabled, setModalLockEnabled] = useState(false);
  const [modalPin, setModalPin] = useState('');
  const [showModalPin, setShowModalPin] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalSuccessMsg, setModalSuccessMsg] = useState<string | null>(null);

  // Listen for realtime settings sync updates
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const handleSync = () => setSyncTick(t => t + 1);
    window.addEventListener('app-fast-refresh', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('app-fast-refresh', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Check settings & lock configuration
  const effectiveSettings = useMemo(() => {
    let fallback: any = {};
    try {
      const rawFb = localStorage.getItem(getActiveSettingsCacheKey());
      if (rawFb) fallback = { ...fallback, ...JSON.parse(rawFb) };
    } catch {}

    return {
      ...DEFAULT_STORE_SETTINGS,
      ...fallback,
      ...(storeSettings || {}),
    };
  }, [storeSettings, syncTick]);

  const isLockConfigured = Boolean(
    effectiveSettings?.dashboardLockEnabled === true || 
    effectiveSettings?.dashboardLockEnabled === 'true'
  );
  const correctPin = normalizeDigits(effectiveSettings?.dashboardPin || '1234') || '1234';

  const checkIsSessionUnlocked = (pin: string) => {
    try {
      const isDashboardUnlocked = sessionStorage.getItem('dashboard_session_unlocked') === 'true';
      const isSettingsUnlocked = sessionStorage.getItem('settings_session_unlocked') === 'true';
      const isReportsUnlocked = sessionStorage.getItem('reports_session_unlocked') === 'true';
      const storedDashboardPin = sessionStorage.getItem('dashboard_unlocked_pin');
      const storedSettingsPin = sessionStorage.getItem('settings_unlocked_pin');
      const storedReportsPin = sessionStorage.getItem('reports_unlocked_pin');

      if (isDashboardUnlocked && (!storedDashboardPin || storedDashboardPin === pin)) {
        return true;
      }
      if (isSettingsUnlocked && (!storedSettingsPin || storedSettingsPin === pin)) {
        return true;
      }
      if (isReportsUnlocked && (!storedReportsPin || storedReportsPin === pin)) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    if (!isLockConfigured) return true;
    return checkIsSessionUnlocked(correctPin);
  });

  const [enteredPin, setEnteredPin] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [showPin, setShowPin] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (!isLockConfigured) {
      setIsUnlocked(true);
    } else {
      setIsUnlocked(checkIsSessionUnlocked(correctPin));
    }
  }, [isLockConfigured, correctPin, syncTick]);

  const handleUnlock = (customPin?: string) => {
    const pin = normalizeDigits(customPin !== undefined ? customPin : enteredPin);
    if (!pin) {
      setPinError('يرجى إدخال رمز الأمان السري');
      return;
    }

    if (pin === correctPin) {
      try {
        sessionStorage.setItem('dashboard_session_unlocked', 'true');
        sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
        sessionStorage.setItem('settings_session_unlocked', 'true');
        sessionStorage.setItem('settings_unlocked_pin', correctPin);
        sessionStorage.setItem('reports_session_unlocked', 'true');
        sessionStorage.setItem('reports_unlocked_pin', correctPin);
      } catch {}
      setIsUnlocked(true);
      setPinError(null);
      setEnteredPin('');
    } else {
      setPinError('الرمز السري غير صحيح، يرجى المحاولة مرة أخرى');
      setIsShaking(true);
      setTimeout(() => setIsShaking(false), 500);
    }
  };

  const handleKeypadPress = (val: string) => {
    setPinError(null);
    if (val === 'CLEAR') {
      setEnteredPin('');
    } else if (val === 'BACKSPACE') {
      setEnteredPin(prev => prev.slice(0, -1));
    } else {
      if (enteredPin.length < 16) {
        const next = enteredPin + val;
        setEnteredPin(next);
        const normalized = normalizeDigits(next);
        if (normalized === correctPin) {
          try {
            sessionStorage.setItem('dashboard_session_unlocked', 'true');
            sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
            sessionStorage.setItem('settings_session_unlocked', 'true');
            sessionStorage.setItem('settings_unlocked_pin', correctPin);
            sessionStorage.setItem('reports_session_unlocked', 'true');
            sessionStorage.setItem('reports_unlocked_pin', correctPin);
          } catch {}
          setIsUnlocked(true);
          setPinError(null);
          setEnteredPin('');
        }
      }
    }
  };

  const handleLockDashboard = () => {
    try {
      sessionStorage.removeItem('dashboard_session_unlocked');
      sessionStorage.removeItem('dashboard_unlocked_pin');
      sessionStorage.removeItem('settings_session_unlocked');
      sessionStorage.removeItem('settings_unlocked_pin');
      sessionStorage.removeItem('reports_session_unlocked');
      sessionStorage.removeItem('reports_unlocked_pin');
    } catch {}
    setIsUnlocked(false);
    setEnteredPin('');
    setPinError(null);
  };

  const handleOpenSecurityModal = () => {
    setModalLockEnabled(!!effectiveSettings?.dashboardLockEnabled);
    setModalPin(effectiveSettings?.dashboardPin || '1234');
    setModalError(null);
    setModalSuccessMsg(null);
    setIsSecurityModalOpen(true);
  };

  const handleSaveSecurityModal = (lockImmediately: boolean = true) => {
    const rawPin = modalPin.trim();
    if (modalLockEnabled && rawPin.length < 4) {
      setModalError('يرجى إدخال رمز أمان لا يقل عن 4 أرقام');
      return;
    }

    const cleanPin = normalizeDigits(rawPin || '1234') || '1234';
    const updatedSettings: StoreSettings = {
      ...effectiveSettings,
      dashboardLockEnabled: modalLockEnabled,
      dashboardPin: cleanPin,
    };

    if (onUpdateSettings) {
      onUpdateSettings(updatedSettings);
    }

    try {
      localStorage.setItem(getActiveSettingsCacheKey(), JSON.stringify(updatedSettings));
      if (modalLockEnabled && lockImmediately) {
        sessionStorage.removeItem('dashboard_session_unlocked');
        sessionStorage.removeItem('dashboard_unlocked_pin');
        sessionStorage.removeItem('settings_session_unlocked');
        sessionStorage.removeItem('settings_unlocked_pin');
        sessionStorage.removeItem('reports_session_unlocked');
        sessionStorage.removeItem('reports_unlocked_pin');
        setIsUnlocked(false);
      } else if (!modalLockEnabled) {
        sessionStorage.removeItem('dashboard_session_unlocked');
        sessionStorage.removeItem('dashboard_unlocked_pin');
        sessionStorage.removeItem('settings_session_unlocked');
        sessionStorage.removeItem('settings_unlocked_pin');
        sessionStorage.removeItem('reports_session_unlocked');
        sessionStorage.removeItem('reports_unlocked_pin');
        setIsUnlocked(true);
      }
      window.dispatchEvent(new Event('app-fast-refresh'));
    } catch (e) {
      console.error("Failed saving security settings", e);
    }

    setModalSuccessMsg(
      modalLockEnabled 
        ? (lockImmediately ? 'تم تفعيل التشفير وقفل اللوحة فورياً!' : 'تم حفظ الرمز وتفعيل التشفير بنجاح!') 
        : 'تم إيقاف تشفير لوحة التحكم، اللوحة مفتوحة للجميع الآن.'
    );

    setTimeout(() => {
      setIsSecurityModalOpen(false);
      setModalSuccessMsg(null);
    }, 900);
  };

  // Retrieve ticket statuses from effective settings
  const ticketStatuses = useMemo(() => {
    return effectiveSettings.ticketStatuses || DEFAULT_STORE_SETTINGS.ticketStatuses;
  }, [effectiveSettings.ticketStatuses]);

  // --- Calculations --- (Optimally memoized)
  const safeTickets = useMemo(() => Array.isArray(tickets) ? tickets : [], [tickets]);
  const totalTickets = useMemo(() => safeTickets.length, [safeTickets]);
  
  const pendingTickets = useMemo(() => {
    return safeTickets.filter(t => {
      const statusDef = ticketStatuses.find((s: any) => s.key === t.status);
      return statusDef ? statusDef.type === 'ACTIVE' : true; 
    }).length;
  }, [safeTickets, ticketStatuses]);

  const completedTickets = useMemo(() => {
    return safeTickets.filter(t => {
       const statusDef = ticketStatuses.find((s: any) => s.key === t.status);
       return statusDef ? statusDef.type === 'COMPLETED' : false;
    }).length;
  }, [safeTickets, ticketStatuses]);
  
  // Comprehensive Financial Summary
  const financialData = useMemo(() => {
    let totalRevenue = 0;
    let totalPaid = 0;
    let totalRemaining = 0;

    safeTickets.forEach((t) => {
      const net = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      const paid = Number(t.paidAmount) || 0;
      const rem = Math.max(0, net - paid);

      totalRevenue += net;
      totalPaid += paid;
      totalRemaining += rem;
    });

    const collectionRate = totalRevenue > 0 ? Math.round((totalPaid / totalRevenue) * 100) : 0;

    return {
      totalRevenue,
      totalPaid,
      totalRemaining,
      collectionRate,
    };
  }, [safeTickets]);

  const revenue = financialData.totalRevenue;
  const collected = financialData.totalPaid;
  const remaining = financialData.totalRemaining;

  // Detailed Status Data for all defined statuses (only statuses with count > 0)
  const statusSummary = useMemo(() => {
    return ticketStatuses
      .map((status: any) => {
        const count = safeTickets.filter(t => t.status === status.key).length;
        return {
          ...status,
          count,
          percentage: totalTickets > 0 ? Math.round((count / totalTickets) * 100) : 0
        };
      })
      .filter((status: any) => status.count > 0);
  }, [safeTickets, ticketStatuses, totalTickets]);

  const chartData = useMemo(() => {
    return statusSummary.filter((s: any) => s.count > 0).map((s: any) => ({
      name: cleanStatusText(s.label),
      value: s.count,
      color: s.color
    }));
  }, [statusSummary]);

  // Helper Component for Stat Cards (Screen Responsive)
  const StatCard = ({ title, value, subtext, icon: Icon, gradient, index }: any) => (
    <div 
        className={`relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-5 lg:p-6 shadow-md transition-all hover:-translate-y-1 hover:shadow-lg duration-300 ${gradient} text-white flex flex-col justify-between`}
        style={{ animationDelay: `${index * 100}ms` }}
    >
      <div className="relative z-10 flex flex-col h-full justify-between">
        <div>
           <div className="flex items-center justify-between mb-3 sm:mb-4">
                <div className="p-2 sm:p-2.5 bg-white/20 backdrop-blur-sm rounded-xl">
                    <Icon size={22} className="text-white" />
                </div>
                <span className="text-[11px] sm:text-xs font-bold bg-white/20 px-2 py-0.5 sm:py-1 rounded-lg backdrop-blur-sm">
                    {new Date().getFullYear()}
                </span>
           </div>
           <h3 className="text-2xl sm:text-3xl lg:text-4xl font-black mb-1 tracking-tight truncate" title={String(value)}>{value}</h3>
           <p className="font-semibold text-white/95 text-xs sm:text-sm truncate">{title}</p>
        </div>
        <div className="mt-3 sm:mt-4 pt-3 sm:pt-4 border-t border-white/20">
            <p className="text-[11px] sm:text-xs text-white/85 flex items-center gap-1 font-medium truncate">
                <Activity size={12} className="shrink-0" />
                <span className="truncate">{subtext}</span>
            </p>
        </div>
      </div>
      
      <div className="absolute -right-4 -bottom-4 opacity-10 rotate-12 transform scale-150 pointer-events-none">
          <Icon size={120} />
      </div>
      <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full blur-3xl -mr-16 -mt-16 pointer-events-none"></div>
    </div>
  );

  // If dashboard is encrypted with PIN and not yet unlocked in this session
  if (!isUnlocked && isLockConfigured) {
    return (
      <div className="min-h-[72vh] flex items-center justify-center p-4 animate-fade-in">
        <div className={`w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl border border-gray-150 dark:border-slate-700 text-center relative overflow-hidden transition-all duration-300 ${isShaking ? 'animate-bounce ring-2 ring-rose-500' : ''}`}>
          
          {/* Subtle top ambient glow */}
          <div className="absolute -top-20 left-1/2 -translate-x-1/2 w-44 h-44 bg-amber-500/10 dark:bg-amber-400/10 rounded-full blur-3xl pointer-events-none"></div>

          {/* Animated Lock Shield Icon */}
          <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-xl shadow-amber-500/25 mb-5 relative group">
            <Lock size={36} className="transition-transform group-hover:scale-110" />
            <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center border-2 border-white dark:border-slate-800 shadow-sm">
              <ShieldCheck size={14} />
            </div>
          </div>

          <h2 className="text-2xl font-black text-gray-800 dark:text-white mb-2 tracking-tight">
            لوحة التحكم الإحصائية مشفرة
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed max-w-sm mx-auto">
            تم تشفير وقفل صفحة الإحصائيات لحماية البيانات والتدفقات المالية. يرجى إدخال رمز الأمان السري للمتابعة.
          </p>

          {/* Form */}
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleUnlock();
            }}
            className="space-y-4"
          >
            {/* PIN Display Input */}
            <div className="relative">
              <input
                type={showPin ? "text" : "password"}
                value={enteredPin}
                onChange={(e) => {
                  setEnteredPin(e.target.value);
                  setPinError(null);
                }}
                autoFocus
                placeholder="أدخل الرمز السري..."
                maxLength={16}
                className={`w-full py-3 pr-4 pl-12 text-center text-xl font-mono tracking-widest font-black rounded-2xl border-2 transition-all outline-none bg-gray-50 dark:bg-slate-900/60 ${
                  pinError 
                    ? 'border-rose-500 text-rose-600 dark:text-rose-400 focus:ring-2 focus:ring-rose-500/30' 
                    : 'border-gray-200 dark:border-slate-700 text-gray-800 dark:text-white focus:border-amber-500 focus:ring-4 focus:ring-amber-500/10'
                }`}
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-lg transition-colors cursor-pointer"
                title={showPin ? "إخفاء الرمز" : "إظهار الرمز"}
              >
                {showPin ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>

            {/* Error Message */}
            {pinError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/50 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center justify-center gap-1.5 animate-fade-in">
                <AlertCircle size={15} className="shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            {/* Touch Keypad */}
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handleKeypadPress(String(digit))}
                  className="h-11 rounded-2xl bg-gray-50 hover:bg-gray-100 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-gray-800 dark:text-white font-mono text-lg font-black border border-gray-200/80 dark:border-slate-600/70 transition-all active:scale-95 shadow-2xs cursor-pointer select-none"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleKeypadPress('CLEAR')}
                className="h-11 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-slate-700/40 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300 font-bold text-xs border border-gray-200/60 dark:border-slate-600/50 transition-all active:scale-95 cursor-pointer select-none"
              >
                مسح
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('0')}
                className="h-11 rounded-2xl bg-gray-50 hover:bg-gray-100 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-gray-800 dark:text-white font-mono text-lg font-black border border-gray-200/80 dark:border-slate-600/70 transition-all active:scale-95 shadow-2xs cursor-pointer select-none"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => handleKeypadPress('BACKSPACE')}
                className="h-11 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-slate-700/40 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300 font-bold text-sm border border-gray-200/60 dark:border-slate-600/50 transition-all active:scale-95 flex items-center justify-center cursor-pointer select-none"
                title="حذف رقم"
              >
                ⌫
              </button>
            </div>

            {/* Unlock Button */}
            <button
              type="submit"
              className="w-full mt-2 py-3 px-6 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-black text-sm shadow-lg shadow-amber-500/25 transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98]"
            >
              <Unlock size={18} />
              <span>فتح قفل اللوحة</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-slate-700/80 text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
            <span>هل نسيت الرمز؟ يمكن لمدير النظام تعديل أو إيقاف القفل من </span>
            <strong className="text-gray-600 dark:text-gray-300 font-bold">الإعدادات العامة</strong>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in pb-10">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700">
        <div className="flex-1">
            <div className="flex items-center gap-3 mb-2 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-gray-800 dark:text-white">
                  لوحة التحكم الإحصائية
              </h2>
              {/* Modern Action Controls for Dashboard Security */}
              <div className="flex items-center gap-2 flex-wrap">
                {isLockConfigured ? (
                  <div className="inline-flex items-center p-1 bg-gray-50/90 dark:bg-slate-700/60 rounded-2xl border border-gray-200/90 dark:border-slate-600/70 shadow-2xs gap-1.5 backdrop-blur-sm">
                    {/* Active Protected Status Badge */}
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 text-xs font-bold select-none">
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                      </span>
                      <ShieldCheck size={14} className="text-emerald-500" />
                      <span className="hidden sm:inline">مشفرة ومحمية</span>
                    </div>

                    {/* Modern Lock Button */}
                    <button
                      type="button"
                      onClick={handleLockDashboard}
                      className="group relative flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-rose-500 hover:to-red-600 text-white text-xs font-black shadow-sm hover:shadow-md hover:scale-[1.02] active:scale-95 transition-all duration-300 cursor-pointer"
                      title="قفل لوحة التحكم وحجب الأرقام فورياً (Alt + L)"
                    >
                      <Lock size={13} className="transition-transform group-hover:scale-110 group-hover:rotate-6" />
                      <span>قفل اللوحة الآن</span>
                      <kbd className="hidden md:inline-block text-[9px] font-mono font-bold bg-white/20 px-1.5 py-0.5 rounded backdrop-blur-xs">Alt+L</kbd>
                    </button>

                    {/* Quick Settings / PIN Modal Trigger Button */}
                    <button
                      type="button"
                      onClick={handleOpenSecurityModal}
                      className="p-1.5 text-gray-500 hover:text-amber-600 dark:text-gray-300 dark:hover:text-amber-400 hover:bg-white dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer shadow-2xs"
                      title="إدارة الرمز السري وإلغاء/تفعيل التشفير"
                    >
                      <Key size={14} />
                    </button>
                  </div>
                ) : (
                  /* Modern Button to Enable Encryption */
                  <button
                    type="button"
                    onClick={() => {
                      setModalLockEnabled(true);
                      setModalPin(effectiveSettings?.dashboardPin || '1234');
                      setIsSecurityModalOpen(true);
                    }}
                    className="group inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-gradient-to-r from-amber-500/10 via-orange-500/10 to-amber-500/15 hover:from-amber-500 hover:to-orange-600 text-amber-800 dark:text-amber-200 hover:text-white border border-amber-500/30 hover:border-amber-500 text-xs font-black shadow-2xs hover:shadow-md hover:scale-[1.02] active:scale-95 transition-all duration-300 cursor-pointer"
                    title="تشفير وحجب أرقام لوحة التحكم برمز PIN سري"
                  >
                    <div className="w-5 h-5 rounded-lg bg-amber-500/20 group-hover:bg-white/20 flex items-center justify-center transition-colors">
                      <Shield size={12} className="text-amber-600 dark:text-amber-300 group-hover:text-white" />
                    </div>
                    <span>تشفير وقفل اللوحة برمز PIN</span>
                    <Sparkles size={13} className="text-amber-500 group-hover:text-white animate-pulse" />
                  </button>
                )}
              </div>
            </div>
            <p className="text-gray-500 dark:text-gray-400 font-medium">
                متابعة دقيقة لجميع حالات الصيانة والتدفقات المالية
            </p>
        </div>
        <LiveClock />
      </div>

      {/* Main Operational Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
        <StatCard 
          index={0}
          title="إجمالي التذاكر" 
          value={totalTickets} 
          icon={Layers} 
          gradient="bg-gradient-to-br from-blue-500 via-blue-600 to-blue-700"
          subtext="إجمالي السجلات المسجلة"
        />
        <StatCard 
          index={1}
          title="تحت التنفيذ والصيانة" 
          value={pendingTickets} 
          icon={ClockIcon} 
          gradient="bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600"
          subtext="تذاكر نشطة في الورشة"
        />
        <StatCard 
          index={2}
          title="منجزة ومسلمة" 
          value={completedTickets} 
          icon={CheckCircle2} 
          gradient="bg-gradient-to-br from-teal-500 via-emerald-600 to-teal-700"
          subtext="تم إصلاحها بالكامل"
        />
      </div>

      {/* Financial Overview Grid: Total Amounts, Paid, Remaining */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
        <StatCard 
          index={3}
          title="إجمالي المبالغ المالية" 
          value={`${revenue.toLocaleString()} ر.س`} 
          icon={Wallet} 
          gradient="bg-gradient-to-br from-violet-600 via-indigo-600 to-purple-800"
          subtext={`صافي قيمة فواتير الصيانة (${totalTickets} تذكرة)`}
        />
        <StatCard 
          index={4}
          title="إجمالي المبالغ المدفوعة" 
          value={`${collected.toLocaleString()} ر.س`} 
          icon={CheckCircle2} 
          gradient="bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700"
          subtext={`تم تحصيل ${financialData.collectionRate}% من الإجمالي`}
        />
        <StatCard 
          index={5}
          title="إجمالي المبالغ المتبقية" 
          value={`${remaining.toLocaleString()} ر.س`} 
          icon={AlertCircle} 
          gradient={remaining > 0 ? "bg-gradient-to-br from-rose-500 via-rose-600 to-red-700" : "bg-gradient-to-br from-slate-600 via-slate-700 to-slate-800"}
          subtext={remaining > 0 ? "مستحقات غير محصلة بانتظار السداد" : "تم تحصيل كافة المستحقات بالكامل"}
        />
      </div>

      {/* NEW: Detailed All Statuses Grid */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700">
        <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
                <div className="p-2 bg-primary-50 dark:bg-primary-900/20 text-primary-600 rounded-xl">
                    <Activity size={20} />
                </div>
                <h3 className="text-lg font-bold text-gray-800 dark:text-white">توزيع جميع الحالات</h3>
            </div>
            <span className="text-xs font-bold text-gray-400 bg-gray-50 dark:bg-slate-700 px-3 py-1 rounded-full border border-gray-100 dark:border-slate-600">
                {statusSummary.length} حالة نشطة
            </span>
        </div>
        
        {statusSummary.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4">
              {statusSummary.map((status: any, idx: number) => {
                  const { badgeClass } = getStatusColorClassesByColor(status.color);
                  const colorClass = STATUS_COLOR_CLASSES[status.color] || badgeClass;
                  const cleanedLabel = cleanStatusText(status.label);
                  return (
                      <div key={status.key} className={`p-4 rounded-2xl border border-gray-100 dark:border-slate-700/50 flex flex-col gap-2 hover:shadow-md transition-shadow group`}>
                          <div className="flex items-center justify-between">
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${colorClass}`}>
                                  {cleanedLabel}
                              </span>
                              <span className="text-gray-300 dark:text-slate-600 group-hover:text-primary-400 transition-colors">
                                  <ArrowUpRight size={14} />
                              </span>
                          </div>
                          <div className="flex items-baseline justify-between mt-1">
                              <span className="text-2xl font-black text-gray-800 dark:text-white">{status.count}</span>
                              <span className="text-[10px] font-bold text-gray-400">{status.percentage}%</span>
                          </div>
                          <div className="w-full h-1 bg-gray-50 dark:bg-slate-700 rounded-full mt-1 overflow-hidden">
                              <div 
                                  className="h-full opacity-70"
                                  style={{ 
                                      width: `${status.percentage}%`,
                                      backgroundColor: status.color === 'yellow' ? '#f59e0b' : 
                                                       status.color === 'blue' ? '#3b82f6' : 
                                                       status.color === 'green' ? '#10b981' : 
                                                       status.color === 'red' ? '#ef4444' : 
                                                       status.color === 'purple' ? '#8b5cf6' : 
                                                       status.color === 'orange' ? '#f97316' : 
                                                       status.color === 'pink' ? '#ec4899' : 
                                                       status.color === 'teal' ? '#14b8a6' : '#94a3b8'
                                  }}
                              ></div>
                          </div>
                      </div>
                  );
              })}
          </div>
        ) : (
          <div className="text-center py-6 text-gray-400 dark:text-gray-500 text-sm font-bold">
            لا توجد حالات تحتوي على تذاكر حالياً (تظهر المربعات تلقائياً عند إضافة تذاكر جديدة)
          </div>
        )}
      </div>

      {/* Quick Security & PIN Management Modal */}
      {isSecurityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl p-6 shadow-2xl border border-gray-150 dark:border-slate-700 relative overflow-hidden transition-all">
            <div className="flex items-center justify-between pb-3 border-b border-gray-150 dark:border-slate-700">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-500/30">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h3 className="font-black text-gray-800 dark:text-white text-base">
                    إدارة تشفير وقفل اللوحة الإحصائية
                  </h3>
                  <p className="text-[11px] text-gray-400">
                    التحكم برمز الأمان وتفعيل أو إلغاء القفل
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSecurityModalOpen(false)}
                className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 pt-4">
              {/* Toggle Switch */}
              <div className="flex items-center justify-between p-3 rounded-2xl bg-gray-50 dark:bg-slate-700/50 border border-gray-200/80 dark:border-slate-600/70">
                <div>
                  <span className="block text-xs font-bold text-gray-800 dark:text-white">
                    تفعيل التشفير والقفل بالرمز
                  </span>
                  <span className="text-[10px] text-gray-500 dark:text-gray-400">
                    {modalLockEnabled ? 'لوحة التحكم وصفحة الإعدادات محميتان بالرمز' : 'اللوحة والإعدادات مفتوحة للجميع بدون رمز'}
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={modalLockEnabled}
                    onChange={(e) => setModalLockEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-slate-600 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500 shadow-inner"></div>
                </label>
              </div>

              {/* PIN input if enabled */}
              {modalLockEnabled && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Key size={13} className="text-amber-500" />
                      رمز الأمان السري (PIN)
                    </span>
                    <span className="text-[10px] text-gray-400 font-mono">4 أرقام أو أكثر</span>
                  </label>
                  <div className="relative">
                    <input
                      type={showModalPin ? 'text' : 'password'}
                      value={modalPin}
                      onChange={(e) => {
                        setModalPin(e.target.value);
                        setModalError(null);
                      }}
                      placeholder="أدخل رمز الأمان..."
                      maxLength={16}
                      className="w-full pr-4 pl-20 py-2.5 bg-gray-50 dark:bg-slate-900/60 border border-gray-200 dark:border-slate-600 rounded-xl text-sm font-mono tracking-widest text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 font-bold"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowModalPin(!showModalPin)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 hover:text-gray-800 dark:text-gray-400 px-2 py-1 rounded bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 cursor-pointer"
                    >
                      {showModalPin ? 'إخفاء' : 'إظهار'}
                    </button>
                  </div>
                </div>
              )}

              {/* Error / Success Notifications */}
              {modalError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-bold flex items-center gap-2">
                  <AlertCircle size={15} />
                  <span>{modalError}</span>
                </div>
              )}
              {modalSuccessMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 size={15} />
                  <span>{modalSuccessMsg}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => handleSaveSecurityModal(true)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-bold text-xs shadow-sm hover:shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Lock size={14} />
                  <span>{modalLockEnabled ? 'حفظ وقفل الآن' : 'حفظ التغييرات'}</span>
                </button>
                {modalLockEnabled && (
                  <button
                    type="button"
                    onClick={() => handleSaveSecurityModal(false)}
                    className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 font-bold text-xs transition-colors cursor-pointer"
                    title="حفظ الرمز مع إبقاء اللوحة مفتوحة في هذه الجلسة"
                  >
                    حفظ فقط
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsSecurityModalOpen(false)}
                  className="py-2.5 px-3 rounded-xl bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-600 dark:text-gray-300 font-bold text-xs transition-colors cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default Dashboard;
