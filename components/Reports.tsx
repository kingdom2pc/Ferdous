
import React, { useState, useMemo, useEffect } from 'react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  PieChart, 
  Pie, 
  Cell,
  Legend,
  BarChart, 
  Bar
} from 'recharts';
import { Ticket, StoreSettings } from '../types';
import { getActiveSettingsCacheKey } from '../lib/useFirestore';
import { 
  DollarSign, TrendingUp, CreditCard, Wallet, Download, 
  ListFilter, Calendar, Printer, Filter, Smartphone, 
  FileText, ShoppingCart, ArrowUpRight, ArrowDownRight,
  Activity, PieChart as PieChartIcon, Search, Layout,
  LineChart, History, Lock, Unlock, Eye, EyeOff,
  ShieldCheck, AlertCircle
} from 'lucide-react';
import { COLOR_PALETTES, STATUS_COLOR_CLASSES, cleanStatusText, getStatusColorClassesByColor, DEFAULT_STORE_SETTINGS, resolveLogoUrl } from '../constants';

interface ReportsProps {
  tickets: Ticket[];
  storeSettings: StoreSettings;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#64748b'];

const normalizeDigits = (val: any): string => {
  if (val === undefined || val === null) return '';
  return String(val)
    .trim()
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
};

const Reports: React.FC<ReportsProps> = ({ tickets, storeSettings }) => {
  
  // Realtime settings sync & storage listener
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
      const isReportsUnlocked = sessionStorage.getItem('reports_session_unlocked') === 'true';
      const isSettingsUnlocked = sessionStorage.getItem('settings_session_unlocked') === 'true';
      const isDashboardUnlocked = sessionStorage.getItem('dashboard_session_unlocked') === 'true';
      const storedReportsPin = sessionStorage.getItem('reports_unlocked_pin');
      const storedSettingsPin = sessionStorage.getItem('settings_unlocked_pin');
      const storedDashboardPin = sessionStorage.getItem('dashboard_unlocked_pin');

      if (isReportsUnlocked && (!storedReportsPin || storedReportsPin === pin)) return true;
      if (isSettingsUnlocked && (!storedSettingsPin || storedSettingsPin === pin)) return true;
      if (isDashboardUnlocked && (!storedDashboardPin || storedDashboardPin === pin)) return true;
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
  const [showLockPin, setShowLockPin] = useState(false);
  const [isShaking, setIsShaking] = useState(false);

  useEffect(() => {
    if (!isLockConfigured) {
      setIsUnlocked(true);
    } else {
      setIsUnlocked(checkIsSessionUnlocked(correctPin));
    }
  }, [isLockConfigured, correctPin, syncTick]);

  const handleUnlockReports = (customPin?: string) => {
    const pin = normalizeDigits(customPin !== undefined ? customPin : enteredPin);
    if (!pin) {
      setPinError('يرجى إدخال رمز الأمان السري');
      return;
    }

    if (pin === correctPin) {
      try {
        sessionStorage.setItem('reports_session_unlocked', 'true');
        sessionStorage.setItem('reports_unlocked_pin', correctPin);
        sessionStorage.setItem('settings_session_unlocked', 'true');
        sessionStorage.setItem('settings_unlocked_pin', correctPin);
        sessionStorage.setItem('dashboard_session_unlocked', 'true');
        sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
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
            sessionStorage.setItem('reports_session_unlocked', 'true');
            sessionStorage.setItem('reports_unlocked_pin', correctPin);
            sessionStorage.setItem('settings_session_unlocked', 'true');
            sessionStorage.setItem('settings_unlocked_pin', correctPin);
            sessionStorage.setItem('dashboard_session_unlocked', 'true');
            sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
          } catch {}
          setIsUnlocked(true);
          setPinError(null);
          setEnteredPin('');
        }
      }
    }
  };

  const handleLockReports = () => {
    try {
      sessionStorage.removeItem('reports_session_unlocked');
      sessionStorage.removeItem('reports_unlocked_pin');
      sessionStorage.removeItem('settings_session_unlocked');
      sessionStorage.removeItem('settings_unlocked_pin');
      sessionStorage.removeItem('dashboard_session_unlocked');
      sessionStorage.removeItem('dashboard_unlocked_pin');
    } catch {}
    setIsUnlocked(false);
    setEnteredPin('');
    setPinError(null);
  };

  // Unified Date State (Default: This Month)
  const todayStr = new Date().toISOString().split('T')[0];
  const firstDayStr = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  
  const [fromDate, setFromDate] = useState(firstDayStr);
  const [toDate, setToDate] = useState(todayStr);
  const [activeTab, setActiveTab] = useState<'FINANCIAL' | 'LOGS'>('FINANCIAL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // --- DATA FILTERING ---
  const filteredTickets = useMemo(() => {
    const start = new Date(fromDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(toDate);
    end.setHours(23, 59, 59, 999);

    const seen = new Set();
    return tickets.filter(t => {
        const tDate = new Date(t.createdAt);
        const matchesDate = tDate >= start && tDate <= end;
        const matchesStatus = statusFilter === 'ALL' || t.status === statusFilter;
        const matchesSearch = searchTerm === '' || 
                             t.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                             t.id.includes(searchTerm) ||
                             t.deviceModel.toLowerCase().includes(searchTerm.toLowerCase());
        
        if (matchesDate && matchesStatus && matchesSearch) {
          if (seen.has(t.id)) return false;
          seen.add(t.id);
          return true;
        }
        return false;
    });
  }, [tickets, fromDate, toDate, statusFilter, searchTerm]);

  const setDateRangePreset = (range: 'WEEK' | 'MONTH' | 'YEAR' | 'ALL') => {
      const end = new Date();
      const start = new Date();
      if (range === 'WEEK') start.setDate(end.getDate() - 7);
      if (range === 'MONTH') start.setMonth(end.getMonth() - 1);
      if (range === 'YEAR') start.setFullYear(end.getFullYear() - 1);
      if (range === 'ALL') start.setFullYear(2000);
      setFromDate(start.toISOString().split('T')[0]);
      setToDate(end.toISOString().split('T')[0]);
  };

  const financialStats = useMemo(() => {
    let totalSales = 0;
    let totalPaid = 0;
    let totalDiscount = 0;
    let totalOutstanding = 0;
    let totalPartsCost = 0;
    filteredTickets.forEach(t => {
      const subtotal = t.costEstimate || 0;
      const discount = t.discount || 0;
      const paid = t.paidAmount || 0;
      const netTotal = Math.max(0, subtotal - discount);
      totalSales += netTotal;
      totalDiscount += discount;
      totalPaid += paid;
      totalOutstanding += Math.max(0, netTotal - paid);

      // Aggregate parts cost
      if (Array.isArray(t.partsUsed)) {
        t.partsUsed.forEach(p => {
          const partCost = typeof p?.cost === 'number' ? p.cost : parseFloat(p?.cost) || 0;
          const qty = typeof p?.quantity === 'number' ? p.quantity : parseInt(p?.quantity) || 1;
          totalPartsCost += partCost * qty;
        });
      }
    });
    const netProfit = Math.max(0, totalSales - totalPartsCost);
    return { totalSales, totalPaid, totalDiscount, totalOutstanding, totalPartsCost, netProfit };
  }, [filteredTickets]);

  const timelineData = useMemo(() => {
    const data: Record<string, { date: string; sales: number; collected: number; cost: number; profit: number; rawDate: string }> = {};
    filteredTickets.forEach(t => {
      const dateObj = new Date(t.createdAt);
      const rawDate = dateObj.toISOString().split('T')[0];
      const displayDate = dateObj.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
      if (!data[rawDate]) data[rawDate] = { date: displayDate, sales: 0, collected: 0, cost: 0, profit: 0, rawDate };
      const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      data[rawDate].sales += netTotal;
      data[rawDate].collected += (t.paidAmount || 0);

      // Calculate cost per ticket
      let partsCost = 0;
      if (Array.isArray(t.partsUsed)) {
        t.partsUsed.forEach(p => {
          const partCost = typeof p?.cost === 'number' ? p.cost : parseFloat(p?.cost) || 0;
          const qty = typeof p?.quantity === 'number' ? p.quantity : parseInt(p?.quantity) || 1;
          partsCost += partCost * qty;
        });
      }
      data[rawDate].cost += partsCost;
      data[rawDate].profit += Math.max(0, netTotal - partsCost);
    });
    return Object.values(data).sort((a, b) => a.rawDate.localeCompare(b.rawDate));
  }, [filteredTickets]);

  const revenueByDeviceData = useMemo(() => {
    const data: Record<string, number> = {};
    filteredTickets.forEach(t => {
      const type = t.deviceType || 'أخرى';
      const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      if (!data[type]) data[type] = 0;
      data[type] += netTotal;
    });
    return Object.keys(data).map(name => ({ name, value: data[name] })).sort((a,b) => b.value - a.value);
  }, [filteredTickets]);

  const getStatusLabel = (key: string) => {
      const found = storeSettings.ticketStatuses.find(s => s.key === key);
      return cleanStatusText(found?.label || key);
  };

  const getStatusBadgeClass = (key: string) => {
      const color = storeSettings.ticketStatuses.find(s => s.key === key)?.color || 'gray';
      return STATUS_COLOR_CLASSES[color] || getStatusColorClassesByColor(color).badgeClass;
  };

  // --- PRINTING FUNCTIONS ---

  const handlePrintFinancialSummary = () => {
    const width = 1100;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
    if (!printWindow) return;

    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height:65px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>الملخص والتقرير المالي الشامل - ${storeSettings.name}</title>
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { 
            font-family: 'Tajawal', sans-serif; 
            background: #ffffff; 
            color: #0c111d; 
            line-height: 1.5; 
            padding: 30px;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          
          .container { max-width: 1000px; margin: 0 auto; }
          
          .header-banner {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 3px double #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header-meta { text-align: left; }
          .report-badge {
            display: inline-block;
            background: #f0fdf4;
            color: #16a34a;
            padding: 4px 12px;
            border-radius: 50px;
            font-size: 11px;
            font-weight: 850;
            margin-bottom: 6px;
            border: 1px solid #bbf7d0;
          }
          .title { 
            font-size: 22px; 
            font-weight: 900; 
            color: #0f172a; 
            margin: 0;
            line-height: 1.2;
          }
          .subtitle {
            font-size: 12px;
            color: #475569;
            margin-top: 6px;
            font-weight: 500;
          }
          
          .section-title {
            font-size: 14px;
            font-weight: 800;
            color: #0f172a;
            margin: 25px 0 12px 0;
            padding-bottom: 6px;
            border-bottom: 2px solid #f1f5f9;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          
          .stats-grid { 
            display: grid; 
            grid-template-columns: repeat(3, 1fr); 
            gap: 15px; 
            margin-bottom: 25px; 
          }
          .stat-card { 
            background: #fafafc; 
            border: 1px solid #e4e4e7; 
            padding: 16px; 
            border-radius: 14px; 
          }
          .stat-label { 
            font-size: 11px; 
            color: #64748b; 
            font-weight: bold; 
            margin-bottom: 4px; 
            display: block; 
          }
          .stat-val { 
            font-size: 18px; 
            font-weight: 950; 
            color: #0f172a; 
          }
          .stat-desc {
            font-size: 10px;
            color: #94a3b8;
            margin-top: 4px;
            font-weight: 500;
          }
          
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-bottom: 25px; 
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid #e2e8f0;
          }
          th { 
            background: #f8fafc; 
            padding: 12px 10px; 
            border-bottom: 2px solid #e2e8f0; 
            border-left: 1px solid #e2e8f0;
            text-align: center; 
            font-size: 11px; 
            font-weight: 800;
            color: #334155; 
          }
          th:last-child { border-left: none; }
          td { 
            padding: 11px 10px; 
            border-bottom: 1px solid #e2e8f0; 
            border-left: 1px solid #e2e8f0;
            text-align: center; 
            font-size: 11px; 
            color: #475569;
          }
          td:last-child { border-left: none; }
          tr:nth-child(even) { background: #fafbfc; }
          tr:hover { background-color: #f1f5f9; }
          .text-right { text-align: right; }
          .font-bold { font-weight: 700; }
          .font-black { font-weight: 900; }
          .bg-sum { background: #fafafa; font-weight: 800; }
          
          .price-val { font-weight: 800; color: #4f46e5; }
          .price-paid { font-weight: 800; color: #10b981; }
          .price-due { font-weight: 800; color: #ef4444; }
          
          .print-button-container {
            position: fixed;
            bottom: 24px;
            left: 24px;
            z-index: 9999;
            display: flex;
            gap: 12px;
          }
          .modern-print-btn {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 14px 28px;
            border-radius: 16px;
            font-family: 'Tajawal', sans-serif;
            font-weight: 800;
            font-size: 15px;
            cursor: pointer;
            box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            display: flex;
            align-items: center;
            gap: 10px;
            text-decoration: none;
          }
          .modern-print-btn:hover {
            background: #4338ca;
            transform: translateY(-3px);
            box-shadow: 0 15px 30px -5px rgba(79, 70, 229, 0.5);
          }
          .modern-print-btn.pdf-btn {
            background: #0f172a;
            box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.4);
          }
          .modern-print-btn.pdf-btn:hover {
            background: #1e293b;
          }
          .close-btn {
            background: #f8fafc;
            color: #64748b;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
          }
          .close-btn:hover {
            background: #f1f5f9;
            color: #475569;
          }
          
          .footer { 
            text-align: center; 
            margin-top: 40px; 
            font-size: 10px; 
            color: #94a3b8; 
            border-top: 1px dashed #e2e8f0; 
            padding-top: 15px; 
          }
          
          @media print { 
            .print-button-container { display: none !important; } 
            body { padding: 0mm; }
            @page { margin: 15mm 15mm; size: A4 portrait; }
          }
        </style>
      </head>
      <body>
        <div class="print-button-container">
          <button class="modern-print-btn pdf-btn" onclick="window.print()">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            تحميل PDF / طباعة التموين
          </button>
          <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق المعاينة
          </button>
        </div>
        
        <div class="container">
          <div class="header-banner">
            <div>${logoHtml}</div>
            <div class="header-meta">
              <span class="report-badge">تقرير الأداء والملخص المالي المعتمد</span>
              <h1 class="title">${storeSettings.name}</h1>
              <p class="subtitle">الفترة القياسية: من ${new Date(fromDate).toLocaleDateString('ar-EG')} إلى ${new Date(toDate).toLocaleDateString('ar-EG')}</p>
            </div>
          </div>
          
          <div class="section-title">
            📜 مؤشرات الأداء والتحليل المالي الكلي للمركز
          </div>
          
          <div class="stats-grid">
            <div class="stat-card">
              <span class="stat-label">المبيعات الصافية</span>
              <div class="stat-val" style="color: #4f46e5;">${financialStats.totalSales.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">إجمالي قيم التذاكر والخدمات بعد الخصم</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">المقبوضات (كاش)</span>
              <div class="stat-val" style="color: #10b981;">${financialStats.totalPaid.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">المحصل الفعلي المستلم في الخزينة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">الذمم والآجل المعلق</span>
              <div class="stat-val" style="color: #ef4444;">${financialStats.totalOutstanding.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">المتبقي المطلوب سداده من العملاء</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">إجمالي الخصومات</span>
              <div class="stat-val" style="color: #71717a;">${financialStats.totalDiscount.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">مجموع التخفيضات والاعفاءات الممنوحة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">تكاليف قطع الصيانة</span>
              <div class="stat-val" style="color: #ef4444;">${financialStats.totalPartsCost.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">مجموع تكاليف شراء قطع الغيار المستخدمة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">صافي أرباح الصيانة</span>
              <div class="stat-val" style="color: #0d9488;">${financialStats.netProfit.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
              <div class="stat-desc">الربح الصافي الفعلي بعد خصم تكلفة القطع</div>
            </div>
          </div>
          
          <div class="section-title">
            📊 كشف التدفق وحركة النشاط المالي اليومي بالتفصيل
          </div>
          
          <table>
            <thead>
              <tr>
                <th style="text-align:right">التاريخ واليوم</th>
                <th>إجمالي المبيعات (الصافي)</th>
                <th>المحصل الفعلي (نقداً)</th>
                <th>المتبقي المستحق (آجل)</th>
                <th>تطور ونسبة التحصيل</th>
              </tr>
            </thead>
            <tbody>
              ${timelineData.length > 0 
                ? timelineData.map(d => {
                    const diff = Math.max(0, d.sales - d.collected);
                    const ratio = d.sales > 0 ? ((d.collected / d.sales) * 100).toFixed(0) : "100";
                    return `
                      <tr>
                        <td class="font-bold text-right" style="color:#0f172a; white-space:nowrap;">${new Date(d.rawDate).toLocaleDateString('ar-EG', {weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'})}</td>
                        <td class="price-val">${d.sales.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                        <td class="price-paid">${d.collected.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                        <td class="${diff > 0 ? 'price-due font-bold' : 'price-paid'}" style="font-weight: 700;">${diff.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                        <td class="font-bold text-center" style="color: ${parseInt(ratio) >= 80 ? '#10b981' : parseInt(ratio) >= 50 ? '#f59e0b' : '#ef4444'}">${ratio}% تحصيل</td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="5">لا يوجد تدفق مالي مسجل في الفترة المحددة</td></tr>`
              }
              <tr class="bg-sum">
                <td class="text-right font-black" style="font-size:12px;">الإجمالي الكلي الموحد لجميع الأنشطة</td>
                <td class="price-val font-black" style="font-size:12px;">${financialStats.totalSales.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                <td class="price-paid font-black" style="font-size:12px;">${financialStats.totalPaid.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                <td class="price-due font-black" style="font-size:12px;">${financialStats.totalOutstanding.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                <td class="font-black" style="color:#4f46e5; text-align:center; font-size:11px;">
                  ${financialStats.totalSales > 0 ? ((financialStats.totalPaid / financialStats.totalSales) * 100).toFixed(1) : "0.0"}% نسبة التحصيل العام
                </td>
              </tr>
            </tbody>
          </table>
          
          <div class="footer">
            <div>تاريخ استخراج هذا الملخص: ${new Date().toLocaleString('ar-EG')} | رقم التواصل: ${storeSettings.phone} ${storeSettings.website ? ` | الموقع الإلكتروني: ${storeSettings.website}` : ''}</div>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.title = `الملخص المالي - ${storeSettings.name}`;
    printWindow.document.close();
  };

  const handlePrintTicketsList = () => {
    const width = 1200;
    const height = 800;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top}`);
    if (!printWindow) return;
    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height:55px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>سجل التذاكر التفصيلي - ${storeSettings.name}</title>
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { 
            font-family: 'Tajawal', sans-serif; 
            padding: 30px; 
            color: #1e293b; 
            background: #ffffff;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          
          .container { max-width: 1150px; margin: 0 auto; }
          
          .header-banner {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 25px;
          }
          .title-meta h1 {
            font-size: 20px;
            font-weight: 900;
            color: #0f172a;
            margin: 0;
          }
          .title-meta p {
            font-size: 11.5px;
            color: #64748b;
            margin-top: 5px;
            font-weight: 500;
          }

          table { 
            width: 100%; 
            border-collapse: collapse; 
            font-size: 11px; 
            margin-top: 10px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
            border-radius: 12px;
            overflow: hidden;
            border: 1px solid #e2e8f0;
          }
          th { 
            background: #f8fafc; 
            padding: 12px 10px; 
            border-bottom: 2px solid #e2e8f0; 
            border-left: 1px solid #e2e8f0;
            font-weight: 800; 
            color: #334155; 
            text-align: center;
          }
          th:last-child { border-left: none; }
          td { 
            padding: 10px 8px; 
            border-bottom: 1px solid #e2e8f0; 
            border-left: 1px solid #e2e8f0;
            text-align: center; 
            vertical-align: middle; 
            color: #475569; 
          }
          td:last-child { border-left: none; }
          tr:nth-child(even) { background: #fafbfc; }
          tr:hover { background-color: #f1f5f9; }
          
          .status-tag { 
            display: inline-block; 
            padding: 4px 10px; 
            border-radius: 50px; 
            font-weight: 800; 
            font-size: 10px; 
            text-align: center;
            white-space: nowrap;
          }
          
          .status-PENDING { background-color: #fef3c7 !important; color: #d97706 !important; border: 1px solid #fde68a !important; }
          .status-WAITING_APPROVAL { background-color: #ffedd5 !important; color: #ea580c !important; border: 1px solid #fed7aa !important; }
          .status-REPAIRING { background-color: #dbeafe !important; color: #2563eb !important; border: 1px solid #bfdbfe !important; }
          .status-COMPLETED { background-color: #ecfdf5 !important; color: #059669 !important; border: 1px solid #a7f3d0 !important; }
          .status-DELIVERED { background-color: #f0fdf4 !important; color: #16a34a !important; border: 1px solid #bbf7d0 !important; }
          
          .price-val { font-weight: 800; color: #0f172a; }
          .price-due { font-weight: 800; color: #ef4444; }
          .price-paid { font-weight: 800; color: #10b981; }

          .customer-info, .device-info {
            line-height: 1.3;
          }
          .customer-name { font-weight: 700; color: #0f172a; }
          .customer-phone { font-size: 10px; color: #64748b; font-family: monospace; }
          .device-model { font-weight: 700; color: #0f172a; }
          .device-details { font-size: 10px; color: #64748b; }

          @page { size: landscape; margin: 15mm; }
          
          .print-button-container {
            position: fixed;
            bottom: 24px;
            left: 24px;
            z-index: 9999;
            display: flex;
            gap: 12px;
          }
          .modern-print-btn {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 14px 28px;
            border-radius: 16px;
            font-family: 'Tajawal', sans-serif;
            font-weight: 800;
            font-size: 16px;
            cursor: pointer;
            box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            display: flex;
            align-items: center;
            gap: 10px;
            text-decoration: none;
          }
          .modern-print-btn:hover {
            background: #4338ca;
            transform: translateY(-3px);
            box-shadow: 0 15px 30px -5px rgba(79, 70, 229, 0.5);
          }
          .modern-print-btn:active {
            transform: translateY(-1px);
          }
          .close-btn {
            background: #f8fafc;
            color: #64748b;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
          }
          .close-btn:hover {
            background: #f1f5f9;
            color: #475569;
          }
          @media print { .print-button-container { display: none !important; } }
          
          .footer-info { 
            margin-top: 35px; 
            text-align: center; 
            font-size: 10px; 
            color: #94a3b8; 
            border-top: 1px dashed #e2e8f0; 
            padding-top: 15px; 
          }
        </style>
      </head>
      <body>
        <div class="print-button-container">
          <button class="modern-print-btn" onclick="window.print()">
            <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            تأكيد طباعة السجل
          </button>
          <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق المعاينة
          </button>
        </div>
        
        <div class="container">
          <div class="header-banner">
            <div>${logoHtml}</div>
            <div class="title-meta" style="text-align: left;">
              <h1>سجل التذاكر التفصيلي والشامل</h1>
              <p>الفترة: من ${new Date(fromDate).toLocaleDateString('ar-EG')} إلى ${new Date(toDate).toLocaleDateString('ar-EG')} | عدد التذاكر: ${filteredTickets.length}</p>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>رقم التذكرة</th>
                <th>التاريخ والوقت</th>
                <th>اصاحب التذكرة / العميل</th>
                <th>الجهاز وموديله</th>
                <th>العطل و المشكلة</th>
                <th>قطع الغيار المستهلكة</th>
                <th>الحالة الحالية</th>
                <th>صافي التكلفة</th>
                <th>المجموع المدفوع</th>
                <th>المتبقي المطلوب</th>
              </tr>
            </thead>
            <tbody>
              ${filteredTickets.map(t => {
                const net = (t.costEstimate || 0) - (t.discount || 0);
                const rem = Math.max(0, net - (t.paidAmount || 0));
                const statusClass = `status-${t.status}`;
                return `
                  <tr>
                    <td style="font-weight:900; color:#1e293b;">#${t.id}</td>
                    <td style="white-space:nowrap">${new Date(t.createdAt).toLocaleDateString('ar-EG')}</td>
                    <td class="customer-info">
                      <div class="customer-name">${t.customerName}</div>
                      <div class="customer-phone" dir="ltr">${t.customerPhone}</div>
                    </td>
                    <td class="device-info">
                      <div class="device-model">${t.deviceModel}</div>
                      <div class="device-details">${t.deviceType}</div>
                    </td>
                    <td style="text-align:right; font-size:10px; max-width:180px; font-weight:500;">${t.issueDescription}</td>
                    <td style="font-size:10px;">${t.partsUsed?.map(p => p.name).join(', ') || '-'}</td>
                    <td><span class="status-tag ${statusClass}">${getStatusLabel(t.status)}</span></td>
                    <td class="price-val">${net.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                    <td class="price-paid">${(t.paidAmount || 0).toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                    <td class="${rem > 0 ? 'price-due' : 'price-paid'}">${rem.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
          
          <div class="footer-info">
            <div>تاريخ طباعة التقرير: ${new Date().toLocaleString('ar-EG')} | رقم الهاتف: ${storeSettings.phone} ${storeSettings.website ? ` | الموقع الإلكتروني: ${storeSettings.website}` : ''}</div>
          </div>
        </div>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handlePrintPerformanceReport = () => {
    const width = 1100;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
    if (!printWindow) return;

    const totalTickets = filteredTickets.length;
    const deliveredCount = filteredTickets.filter(t => t.status === 'DELIVERED').length;
    const completedCount = filteredTickets.filter(t => t.status === 'COMPLETED').length;
    const repairingCount = filteredTickets.filter(t => t.status === 'REPAIRING').length;
    const pendingCount = filteredTickets.filter(t => ['PENDING', 'WAITING_APPROVAL'].includes(t.status)).length;
    const successRate = totalTickets > 0 ? (((deliveredCount + completedCount) / totalTickets) * 100).toFixed(1) : "0.0";
    
    // Group by month
    const monthlyGroups: Record<string, { label: string; count: number; completed: number; sales: number; collected: number; discount: number }> = {};
    filteredTickets.forEach(t => {
      const dateObj = new Date(t.createdAt);
      const year = dateObj.getFullYear();
      const monthNum = dateObj.getMonth();
      const key = `${year}-${String(monthNum + 1).padStart(2, '0')}`;
      const label = dateObj.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long' });
      
      if (!monthlyGroups[key]) {
        monthlyGroups[key] = { label, count: 0, completed: 0, sales: 0, collected: 0, discount: 0 };
      }
      const group = monthlyGroups[key];
      group.count += 1;
      if (t.status === 'COMPLETED' || t.status === 'DELIVERED') {
        group.completed += 1;
      }
      const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      group.sales += netTotal;
      group.collected += (t.paidAmount || 0);
      group.discount += (t.discount || 0);
    });
    
    const monthlyStatsSorted = Object.keys(monthlyGroups)
      .sort((a, b) => a.localeCompare(b))
      .map(k => monthlyGroups[k]);

    // Group by device type
    const deviceTypeGroups: Record<string, { name: string; count: number; sales: number }> = {};
    filteredTickets.forEach(t => {
      const type = t.deviceType || 'أخرى';
      if (!deviceTypeGroups[type]) {
        deviceTypeGroups[type] = { name: type, count: 0, sales: 0 };
      }
      const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      deviceTypeGroups[type].count += 1;
      deviceTypeGroups[type].sales += netTotal;
    });

    const deviceStatsSorted = Object.values(deviceTypeGroups)
      .sort((a, b) => b.sales - a.sales);

    // Group by device model (Top 5)
    const modelGroups: Record<string, { name: string; count: number; sales: number }> = {};
    filteredTickets.forEach(t => {
      const model = t.deviceModel || 'غير محدد';
      if (!modelGroups[model]) {
        modelGroups[model] = { name: model, count: 0, sales: 0 };
      }
      const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
      modelGroups[model].count += 1;
      modelGroups[model].sales += netTotal;
    });

    const topModels = Object.values(modelGroups)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const avgTicketValue = totalTickets > 0 ? (financialStats.totalSales / totalTickets).toFixed(2) : "0.00";
    const reportTitle = "تقرير الأداء التشغيلي والمالي الشامل";

    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height:65px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>تقرير الأداء - ${storeSettings.name}</title>
        <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body { 
            font-family: 'Tajawal', sans-serif; 
            background: #ffffff; 
            color: #0c111d; 
            line-height: 1.5; 
            padding: 30px;
          }
          
          .container { max-width: 1000px; margin: 0 auto; }
          
          .header-banner {
            display: flex;
            justify-content: space-between;
            align-items: center;
            border-bottom: 3px double #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .header-meta { text-align: left; }
          .report-badge {
            display: inline-block;
            background: #e0f2fe;
            color: #0369a1;
            padding: 4px 12px;
            border-radius: 50px;
            font-size: 11px;
            font-weight: 800;
            margin-bottom: 6px;
          }
          .title { 
            font-size: 22px; 
            font-weight: 900; 
            color: #0f172a; 
            margin: 0;
            line-height: 1.2;
          }
          .subtitle {
            font-size: 12px;
            color: #475569;
            margin-top: 6px;
            font-weight: 500;
          }
          
          .section-title {
            font-size: 14px;
            font-weight: 800;
            color: #0f172a;
            margin: 25px 0 12px 0;
            padding-bottom: 6px;
            border-bottom: 2px solid #f1f5f9;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          
          .stats-grid { 
            display: grid; 
            grid-template-columns: repeat(3, 1fr); 
            gap: 15px; 
            margin-bottom: 25px; 
          }
          .stat-card { 
            background: #fafafc; 
            border: 1px solid #e4e4e7; 
            padding: 16px; 
            border-radius: 14px; 
          }
          .stat-label { 
            font-size: 11px; 
            color: #64748b; 
            font-weight: bold; 
            margin-bottom: 4px; 
            display: block; 
          }
          .stat-val { 
            font-size: 18px; 
            font-weight: 950; 
            color: #0f172a; 
          }
          .stat-desc {
            font-size: 10px;
            color: #94a3b8;
            margin-top: 4px;
            font-weight: 500;
          }
          
          table { 
            width: 100%; 
            border-collapse: collapse; 
            margin-bottom: 25px; 
          }
          th { 
            background: #f8fafc; 
            padding: 12px 10px; 
            border: 1px solid #e2e8f0; 
            text-align: center; 
            font-size: 11px; 
            font-weight: 800;
            color: #334155; 
          }
          td { 
            padding: 11px 10px; 
            border: 1px solid #e2e8f0; 
            text-align: center; 
            font-size: 11px; 
            color: #475569;
          }
          .text-right { text-align: right; }
          .text-left { text-align: left; }
          .font-bold { font-weight: 700; }
          .bg-sum { background: #fafafa; font-weight: 800; }
          
          .details-layout {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 25px;
          }
          
          .list-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 10px 12px;
            border-bottom: 1px solid #f1f5f9;
            font-size: 11px;
          }
          .list-item:last-child { border-bottom: none; }
          .list-item .name { font-weight: 700; color: #334155; }
          .list-item .val { font-weight: 900; color: #0f172a; }
          .list-card {
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            overflow: hidden;
          }
          
          .progress-bar-container {
            width: 100%;
            height: 6px;
            background: #e2e8f0;
            border-radius: 10px;
            overflow: hidden;
            margin-top: 4px;
            width: 110px;
          }
          .progress-bar {
            height: 100%;
            border-radius: 10px;
          }
          
          .print-button-container {
            position: fixed;
            bottom: 24px;
            left: 24px;
            z-index: 9999;
            display: flex;
            gap: 12px;
          }
          .modern-print-btn {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 14px 28px;
            border-radius: 16px;
            font-family: 'Tajawal', sans-serif;
            font-weight: 800;
            font-size: 15px;
            cursor: pointer;
            box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4);
            transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
            display: flex;
            align-items: center;
            gap: 10px;
            text-decoration: none;
          }
          .modern-print-btn:hover {
            background: #4338ca;
            transform: translateY(-3px);
            box-shadow: 0 15px 30px -5px rgba(79, 70, 229, 0.5);
          }
          .modern-print-btn.pdf-btn {
            background: #0f172a;
            box-shadow: 0 10px 25px -5px rgba(15, 23, 42, 0.4);
          }
          .modern-print-btn.pdf-btn:hover {
            background: #1e293b;
          }
          .close-btn {
            background: #f8fafc;
            color: #64748b;
            border: 1px solid #e2e8f0;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
          }
          .close-btn:hover {
            background: #f1f5f9;
            color: #475569;
          }
          
          .footer { 
            text-align: center; 
            margin-top: 40px; 
            font-size: 10px; 
            color: #94a3b8; 
            border-top: 1px dashed #e2e8f0; 
            padding-top: 15px; 
          }
          
          @media print { 
            .print-button-container { display: none !important; } 
            body { padding: 0mm; }
            @page { margin: 15mm 15mm; size: A4 portrait; }
          }
        </style>
      </head>
      <body>
        <div class="print-button-container">
          <button class="modern-print-btn pdf-btn" onclick="window.print()">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
            تحميل PDF / طباعة التقرير
          </button>
          <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق المعاينة
          </button>
        </div>
        
        <div class="container">
          <div class="header-banner">
            <div>${logoHtml}</div>
            <div class="header-meta">
              <span class="report-badge">تقرير الأداء التشغيلي والمالي الشامل</span>
              <h1 class="title">${storeSettings.name}</h1>
              <p class="subtitle">الفترة: من ${new Date(fromDate).toLocaleDateString('ar-EG')} إلى ${new Date(toDate).toLocaleDateString('ar-EG')}</p>
            </div>
          </div>
          
          <div class="section-title">
            📜 مؤشرات الأداء التشغيلي والمالي للمركز
          </div>
          
          <div class="stats-grid">
            <div class="stat-card">
              <span class="stat-label">المبيعات الصافية</span>
              <div class="stat-val" style="color: #4f46e5;">${financialStats.totalSales.toLocaleString()} ر.س</div>
              <div class="stat-desc">إجمالي قيم التذاكر بعد الخصم</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">المحصل نقداً</span>
              <div class="stat-val" style="color: #10b981;">${financialStats.totalPaid.toLocaleString()} ر.س</div>
              <div class="stat-desc">المقبوضات والمدفوعات المستلمة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">الذمم المعلقة (آجل)</span>
              <div class="stat-val" style="color: #ef4444;">${financialStats.totalOutstanding.toLocaleString()} ر.س</div>
              <div class="stat-desc">المتبقي المطلوب سداده</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">متوسط التذكرة</span>
              <div class="stat-val">${parseFloat(avgTicketValue).toLocaleString()} ر.س</div>
              <div class="stat-desc">معدل الإيراد لكل تذكرة</div>
            </div>
          </div>

          <div class="stats-grid">
            <div class="stat-card">
              <span class="stat-label">إجمالي التذاكر</span>
              <div class="stat-val">${totalTickets}</div>
              <div class="stat-desc">تذكرة مسجلة خلال الفترة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">تذاكر منجزة</span>
              <div class="stat-val" style="color: #10b981;">${deliveredCount + completedCount}</div>
              <div class="stat-desc">أجهزة جاهزة أو تم تسليمها</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">قيد الصيانة الفنية</span>
              <div class="stat-val" style="color: #f59e0b;">${repairingCount}</div>
              <div class="stat-desc">أجهزة تحت العمل حالياً</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">نسبة الإنجاز النجاح</span>
              <div class="stat-val" style="color: #8b5cf6;">${successRate}%</div>
              <div class="stat-desc">التذاكر المغلقة من إجمالي الوارد</div>
            </div>
          </div>
          
          <div class="section-title">
            📊 تفاصيل الأداء والتدفق والنشاط الشهري
          </div>
          
          <table>
            <thead>
              <tr>
                <th style="text-align:right">الشهر</th>
                <th>عدد التذاكر</th>
                <th>المنجز منها</th>
                <th>الأجهزة النشطة</th>
                <th>نسبة الإنجاز</th>
                <th>إجمالي المبيعات</th>
                <th>المحصل كاش</th>
                <th>المتبقي المعلق</th>
              </tr>
            </thead>
            <tbody>
              ${monthlyStatsSorted.length > 0 
                ? monthlyStatsSorted.map(m => {
                    const mRate = m.count > 0 ? ((m.completed / m.count) * 100).toFixed(1) : "0.0";
                    const remDebt = Math.max(0, m.sales - m.collected);
                    const activeCount = Math.max(0, m.count - m.completed);
                    return `
                      <tr>
                        <td class="font-bold text-right" style="color:#0f172a;">${m.label}</td>
                        <td class="font-bold">${m.count}</td>
                        <td>${m.completed}</td>
                        <td>${activeCount}</td>
                        <td class="font-bold" style="color:#8b5cf6">${mRate}%</td>
                        <td class="font-bold" style="color:#4f46e5">${m.sales.toLocaleString()} ر.س</td>
                        <td style="color:#10b981; font-weight:700;">${m.collected.toLocaleString()} ر.س</td>
                        <td style="color:#ef4444; font-weight:700;">${remDebt.toLocaleString()} ر.س</td>
                      </tr>
                    `;
                  }).join('')
                : `<tr><td colspan="8">لا تتوفر تفاصيل شهرية كافية للفترة المحددة</td></tr>`
              }
              <tr class="bg-sum">
                <td class="text-right">الإجمالي الكلي الموحد</td>
                <td>${totalTickets}</td>
                <td>${deliveredCount + completedCount}</td>
                <td>${totalTickets - (deliveredCount + completedCount)}</td>
                <td style="color:#8b5cf6">${successRate}%</td>
                <td style="color:#4f46e5">${financialStats.totalSales.toLocaleString()} ر.س</td>
                <td style="color:#10b981;">${financialStats.totalPaid.toLocaleString()} ر.س</td>
                <td style="color:#ef4444;">${financialStats.totalOutstanding.toLocaleString()} ر.س</td>
              </tr>
            </tbody>
          </table>
          
          <div class="details-layout">
            <div>
              <div class="section-title">
                📱 إيرادات المبيعات والتشغيل حسب فئة الجهاز
              </div>
              <div class="list-card">
                ${deviceStatsSorted.slice(0, 5).map((item, idx) => {
                  const perc = financialStats.totalSales > 0 ? ((item.sales / financialStats.totalSales) * 100).toFixed(1) : "0.0";
                  const COLORS_LIST = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
                  const barColor = COLORS_LIST[idx % COLORS_LIST.length];
                  return `
                    <div class="list-item">
                      <div>
                        <span class="name">${item.name}</span>
                        <div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">التذاكر: ${item.count}</div>
                        <div class="progress-bar-container">
                          <div class="progress-bar" style="width: ${perc}%; background: ${barColor};"></div>
                        </div>
                      </div>
                      <div class="val text-left">
                        <div>${item.sales.toLocaleString()} ر.س</div>
                        <div style="font-size:9px; color:#4f46e5; font-weight:700;">${perc}% من الإيراد</div>
                      </div>
                    </div>
                  `;
                }).join('')}
                ${deviceStatsSorted.length === 0 ? '<div style="padding: 15px; text-align: center; color: #94a3b8; font-size:12px;">لا تتوفر إحصائيات بالفترة</div>' : ''}
              </div>
            </div>
            
            <div>
              <div class="section-title">
                🔥 الموديلات والأجهزة الأكثر صيانة وطلباً
              </div>
              <div class="list-card">
                ${topModels.map(item => {
                  const modelRatio = totalTickets > 0 ? ((item.count / totalTickets) * 100).toFixed(1) : "0.0";
                  return `
                    <div class="list-item">
                      <div>
                        <span class="name" style="color: #0f172a;">${item.name}</span>
                        <div style="font-size: 9px; color: #64748b;">قيمة فواتير الصيانة: ${item.sales.toLocaleString()} ر.س</div>
                      </div>
                      <div class="val text-left">
                        <div>${item.count} طلب صيانة</div>
                        <span style="font-size:10px; color:#8b5cf6; font-weight:bold;">${modelRatio}% من الإجمالي</span>
                      </div>
                    </div>
                  `;
                }).join('')}
                ${topModels.length === 0 ? '<div style="padding: 15px; text-align: center; color: #94a3b8; font-size:12px;">لا توجد بيانات متاحة</div>' : ''}
              </div>
            </div>
          </div>
          
          <div class="footer">
            <div>نظام إدارة الصيانة الذكي للخدمات الفنية والمالية | تم استخراج التقرير بنجاح للمركز</div>
            <div style="margin-top: 5px;">تاريخ إصدار التقرير: ${new Date().toLocaleString('ar-EG')} | رقم الهاتف: ${storeSettings.phone}  |  الموقع الإلكتروني: ${storeSettings.website || '.....'}</div>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.title = `${reportTitle} - ${storeSettings.name}`;
    printWindow.document.close();
  };

  const exportCSV = () => {
    const headers = ['رقم التذكرة', 'التاريخ', 'العميل', 'الجهاز', 'التكلفة', 'الخصم', 'الصافي', 'المدفوع', 'المتبقي', 'الحالة'];
    const rows = filteredTickets.map(t => {
       const net = (t.costEstimate || 0) - (t.discount || 0);
       const remaining = Math.max(0, net - (t.paidAmount || 0));
       return [t.id, new Date(t.createdAt).toLocaleDateString(), t.customerName, t.deviceModel, t.costEstimate, t.discount, net, t.paidAmount, remaining, getStatusLabel(t.status)];
    });
    const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `report_${fromDate}_to_${toDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // If reports is encrypted with PIN and not yet unlocked in this session
  if (!isUnlocked && isLockConfigured) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center p-4 animate-fade-in">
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
            صفحة التقارير مشفرة ومحمية
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed max-w-sm mx-auto">
            تم تشفير وقفل صفحة التقارير المالية والتشغيلية لحماية الأرقام والإيرادات الحساسة. يرجى إدخال رمز الأمان السري للمتابعة.
          </p>

          {/* Form */}
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleUnlockReports();
            }}
            className="space-y-4"
          >
            {/* PIN Display Input */}
            <div className="relative">
              <input
                type={showLockPin ? "text" : "password"}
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
                onClick={() => setShowLockPin(!showLockPin)}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1.5 rounded-lg transition-colors cursor-pointer"
                title={showLockPin ? "إخفاء الرمز" : "إظهار الرمز"}
              >
                {showLockPin ? <EyeOff size={18} /> : <Eye size={18} />}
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
              <span>فتح قفل التقارير</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-slate-700/80 text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
            <span>رمز الأمان موحد لحماية التقارير والإعدادات ولوحة التحكم</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      
      {/* 1. Enhanced Header Section */}
      <div className="bg-white dark:bg-slate-800 p-6 rounded-[2.5rem] shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col md:flex-row md:items-center justify-between gap-6 overflow-hidden relative">
        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-primary-500 text-white flex items-center justify-center shadow-lg shadow-primary-500/20">
               <Activity size={28} />
            </div>
            <h2 className="text-3xl font-black text-gray-800 dark:text-white tracking-tight">التقارير المتقدمة</h2>
          </div>
          <p className="text-gray-500 dark:text-gray-400 font-medium mr-14">متابعة دقيقة للأداء المالي والنشاط التشغيلي للمركز</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 relative z-10">
            {isLockConfigured && (
              <button 
                type="button"
                onClick={handleLockReports}
                className="group flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-amber-500/10 hover:bg-rose-500 text-amber-700 dark:text-amber-300 hover:text-white border border-amber-500/30 hover:border-rose-500 font-bold text-xs shadow-sm hover:shadow-md transition-all cursor-pointer active:scale-95"
                title="قفل صفحة التقارير فورياً وحجب البيانات (Alt + L)"
              >
                <Lock size={16} className="text-amber-500 group-hover:text-white transition-transform group-hover:scale-110" />
                <span>قفل التقارير الآن</span>
                <kbd className="hidden sm:inline-block text-[9px] font-mono font-bold bg-white/40 dark:bg-slate-800/40 px-1 py-0.5 rounded border border-amber-300/40">Alt+L</kbd>
              </button>
            )}

            {activeTab === 'FINANCIAL' ? (
                <button 
                  onClick={handlePrintFinancialSummary}
                  className="flex items-center gap-2 bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 px-6 py-3 rounded-2xl font-bold shadow-sm hover:bg-gray-50 transition-all active:scale-95"
                >
                  <Printer size={20} className="text-primary-600" />
                  طباعة الملخص
                </button>
            ) : (
                <button 
                  onClick={handlePrintTicketsList}
                  className="flex items-center gap-2 bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 px-6 py-3 rounded-2xl font-bold shadow-sm hover:bg-gray-50 transition-all active:scale-95"
                >
                  <Printer size={20} className="text-purple-600" />
                  طباعة الكشف التفصيلي
                </button>
            )}

            <button 
                onClick={exportCSV}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-3 rounded-2xl font-bold shadow-xl shadow-emerald-500/20 transition-all active:scale-95"
            >
                <Download size={20} />
                تصدير Excel
            </button>

            <button 
                onClick={handlePrintPerformanceReport}
                className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 rounded-2xl font-bold shadow-xl shadow-primary-500/20 transition-all active:scale-95"
            >
                <FileText size={20} />
                تقرير الأداء والتحليل (PDF)
            </button>
        </div>

        {/* Decorative Background Element */}
        <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-primary-500 opacity-[0.03] rounded-full blur-3xl"></div>
      </div>

      {/* 2. Unified Filter Bar */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700">
           <div className="flex flex-col lg:flex-row items-end gap-6">
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-2 flex items-center gap-1.5">
                            <Calendar size={12} className="text-primary-500" /> من تاريخ
                        </label>
                        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none text-gray-800 dark:text-white font-bold transition-all shadow-inner" />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest mr-2 flex items-center gap-1.5">
                            <Calendar size={12} className="text-primary-500" /> إلى تاريخ
                        </label>
                        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full px-4 py-2.5 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none text-gray-800 dark:text-white font-bold transition-all shadow-inner" />
                    </div>
                    
                    <div className="md:col-span-2 flex items-end">
                        <div className="flex bg-gray-100 dark:bg-slate-900/50 p-1.5 rounded-2xl w-full border border-gray-200 dark:border-slate-700">
                            {(['WEEK', 'MONTH', 'YEAR', 'ALL'] as const).map((r) => (
                            <button
                                key={r}
                                onClick={() => setDateRangePreset(r)}
                                className="flex-1 px-3 py-2 text-[11px] font-black rounded-xl transition-all text-gray-500 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-white dark:hover:bg-slate-800"
                            >
                                {r === 'WEEK' ? 'الأسبوع' : r === 'MONTH' ? 'الشهر' : r === 'YEAR' ? 'السنة' : 'الكل'}
                            </button>
                            ))}
                        </div>
                    </div>
                </div>
           </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex gap-8 border-b border-gray-200 dark:border-slate-700 px-4 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => setActiveTab('FINANCIAL')}
            className={`pb-4 px-2 text-sm font-black flex items-center gap-2.5 transition-all whitespace-nowrap relative ${activeTab === 'FINANCIAL' ? 'text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
              <LineChart size={20} />
              تحليل الإيرادات والنمو
              {activeTab === 'FINANCIAL' && <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary-500 rounded-t-full shadow-[0_-2px_10px_rgba(59,130,246,0.5)]"></div>}
          </button>
          <button
            onClick={() => setActiveTab('LOGS')}
            className={`pb-4 px-2 text-sm font-black flex items-center gap-2.5 transition-all whitespace-nowrap relative ${activeTab === 'LOGS' ? 'text-primary-600' : 'text-gray-400 hover:text-gray-600'}`}
          >
              <History size={20} />
              استعلام سجل التذاكر
              {activeTab === 'LOGS' && <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary-500 rounded-t-full shadow-[0_-2px_10px_rgba(59,130,246,0.5)]"></div>}
          </button>
      </div>

      {/* 4. Financial Tab View */}
      {activeTab === 'FINANCIAL' && (
      <div className="space-y-8 animate-fade-in">
        
        {/* Quick Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 sm:gap-6">
            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <TrendingUp size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">إجمالي المبيعات</p>
                        <h3 className="text-xl font-black text-gray-900 dark:text-white mt-0.5">{financialStats.totalSales.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <ArrowDownRight size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">المحصل (كاش)</p>
                        <h3 className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">{financialStats.totalPaid.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <ArrowUpRight size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">المتبقي (ديون)</p>
                        <h3 className="text-xl font-black text-red-500 mt-0.5">{financialStats.totalOutstanding.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <CreditCard size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">إجمالي الخصم</p>
                        <h3 className="text-xl font-black text-orange-500 mt-0.5">{financialStats.totalDiscount.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-rose-50 dark:bg-rose-900/20 text-rose-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <ShoppingCart size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">تكلفة قطع الصيانة</p>
                        <h3 className="text-xl font-black text-rose-500 mt-0.5">{financialStats.totalPartsCost.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden group">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-2xl group-hover:scale-110 transition-transform">
                        <DollarSign size={24} />
                    </div>
                    <div>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">صافي الأرباح</p>
                        <h3 className="text-xl font-black text-teal-600 dark:text-teal-400 mt-0.5">{financialStats.netProfit.toLocaleString()} <span className="text-[10px] font-normal opacity-50">ر.س</span></h3>
                    </div>
                </div>
            </div>
        </div>

        {/* Charts & Visualization */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 bg-white dark:bg-slate-800 p-8 rounded-[2.5rem] shadow-sm border border-gray-100 dark:border-slate-700">
                <div className="flex items-center justify-between mb-8">
                    <h3 className="text-lg font-black text-gray-800 dark:text-white flex items-center gap-3">
                        <div className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-xl"><LineChart size={20}/></div>
                        مخطط النمو الزمني
                    </h3>
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-1.5"><div className="w-3 h-1 bg-primary-500 rounded-full"></div><span className="text-[10px] font-bold text-gray-400">المبيعات</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-3 h-1 bg-emerald-500 rounded-full"></div><span className="text-[10px] font-bold text-gray-400">التحصيل</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-3 h-1 bg-rose-500 rounded-full"></div><span className="text-[10px] font-bold text-gray-400">التكلفة</span></div>
                        <div className="flex items-center gap-1.5"><div className="w-3 h-1 bg-teal-500 rounded-full"></div><span className="text-[10px] font-bold text-gray-400">صافي الربح</span></div>
                    </div>
                </div>
                <div className="h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={timelineData}>
                         <defs>
                         <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3b82f6" stopOpacity={0.15}/><stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/></linearGradient>
                         <linearGradient id="colorPaid" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10b981" stopOpacity={0.15}/><stop offset="95%" stopColor="#10b981" stopOpacity={0}/></linearGradient>
                         <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#f43f5e" stopOpacity={0.15}/><stop offset="95%" stopColor="#f43f5e" stopOpacity={0}/></linearGradient>
                         <linearGradient id="colorProfit" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#14b8a6" stopOpacity={0.15}/><stop offset="95%" stopColor="#14b8a6" stopOpacity={0}/></linearGradient>
                         </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                        <XAxis dataKey="date" tick={{fill: '#94a3b8', fontSize: 10, fontWeight: 'bold'}} axisLine={false} tickLine={false} dy={10} />
                        <YAxis tick={{fill: '#94a3b8', fontSize: 10}} axisLine={false} tickLine={false} />
                        <Tooltip 
                            contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)', background:'#fff' }} 
                            formatter={(value: number) => [`${value} ر.س`, '']} 
                        />
                        <Area type="monotone" name="الصافي" dataKey="sales" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                        <Area type="monotone" name="المحصل" dataKey="collected" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorPaid)" />
                        <Area type="monotone" name="التكاليف" dataKey="cost" stroke="#f43f5e" strokeWidth={2} strokeDasharray="5 5" fillOpacity={1} fill="url(#colorCost)" />
                        <Area type="monotone" name="صافي الربح" dataKey="profit" stroke="#14b8a6" strokeWidth={3} fillOpacity={1} fill="url(#colorProfit)" />
                    </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-8 rounded-[2.5rem] shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col h-[475px]">
                <h3 className="text-lg font-black text-gray-800 dark:text-white mb-8 flex items-center gap-3">
                    <div className="p-2 bg-purple-50 dark:bg-purple-900/20 text-purple-600 rounded-xl"><PieChartIcon size={20}/></div>
                    مبيعات فئات الأجهزة
                </h3>
                <div className="flex-1 w-full relative">
                    <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie 
                            data={revenueByDeviceData} 
                            cx="50%" cy="45%" 
                            innerRadius={70} outerRadius={100} 
                            paddingAngle={8} 
                            dataKey="value"
                            stroke="none"
                        >
                            {revenueByDeviceData.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                        </Pie>
                        <Tooltip formatter={(value: number) => `${value.toLocaleString()} ر.س`} />
                    </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute top-[45%] left-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
                        <span className="block text-xs font-black text-gray-400 uppercase tracking-widest">إجمالي المبيعات</span>
                        <span className="text-2xl font-black text-gray-800 dark:text-white">{financialStats.totalSales.toLocaleString()}</span>
                    </div>
                </div>
                <div className="mt-4 space-y-2 overflow-y-auto custom-scrollbar p-1">
                    {revenueByDeviceData.slice(0, 4).map((entry, idx) => (
                        <div key={idx} className="flex items-center justify-between p-2 rounded-xl bg-gray-50 dark:bg-slate-900/50 border border-gray-100 dark:border-slate-700">
                            <div className="flex items-center gap-2">
                                <div className="w-2.5 h-2.5 rounded-full" style={{backgroundColor: COLORS[idx % COLORS.length]}}></div>
                                <span className="text-xs font-bold text-gray-700 dark:text-gray-300 truncate w-24">{entry.name}</span>
                            </div>
                            <span className="text-xs font-mono font-black text-gray-900 dark:text-white">{entry.value.toLocaleString()}</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
      </div>
      )}

      {/* 5. Logs Tab View (Querying) */}
      {activeTab === 'LOGS' && (
        <div className="space-y-6 animate-fade-in">
            <div className="bg-white dark:bg-slate-800 p-8 rounded-[2.5rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden relative">
                
                {/* Advanced Search & Filter Row */}
                <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6 mb-8 pb-8 border-b border-gray-100 dark:border-slate-700">
                   <div className="flex items-center gap-5">
                       <div className="w-16 h-16 rounded-[1.5rem] bg-purple-50 dark:bg-purple-900/20 text-purple-600 flex items-center justify-center shadow-inner">
                           <History size={32} />
                       </div>
                       <div>
                          <h3 className="text-2xl font-black text-gray-800 dark:text-white tracking-tight">سجل التذاكر التفصيلي</h3>
                          <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">بحث متقدم في الأرشيف والحالات المالية والتقنية</p>
                       </div>
                   </div>

                   <div className="flex flex-wrap items-center gap-4 bg-gray-50/50 dark:bg-slate-900/50 p-2 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-inner">
                        <div className="relative group min-w-[240px]">
                            <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-purple-500 transition-colors" size={18} />
                            <input 
                                type="text" 
                                placeholder="ابحث باسم العميل، رقم التذكرة، الموديل..." 
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pr-12 pl-4 py-3 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-2xl focus:ring-2 focus:ring-purple-500 outline-none text-sm font-bold text-gray-800 dark:text-white transition-all shadow-sm"
                            />
                        </div>

                        <div className="px-4 py-1.5 border-r border-gray-200 dark:border-slate-700 flex flex-col">
                             <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest mb-1 mr-1">تصفية الحالة</label>
                             <select 
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="bg-transparent border-none outline-none text-sm font-black text-gray-700 dark:text-gray-200 cursor-pointer min-w-[140px]"
                            >
                                <option value="ALL">جميع الحالات</option>
                                {storeSettings.ticketStatuses.map(status => (
                                    <option key={status.key} value={status.key}>{cleanStatusText(status.label)}</option>
                                ))}
                            </select>
                        </div>
                   </div>
                </div>
                
                {/* Data Table */}
                <div className="overflow-x-auto rounded-[2rem] border border-gray-100 dark:border-slate-700 shadow-inner bg-slate-50/30 dark:bg-slate-900/20">
                    <table className="w-full text-right text-xs min-w-[750px]">
                        <thead>
                            <tr className="bg-white dark:bg-slate-800 text-gray-500 dark:text-gray-400 font-bold uppercase tracking-widest border-b border-gray-100 dark:border-slate-700">
                                <th className="px-8 py-5">المستند</th>
                                <th className="px-8 py-5">العميل والجهاز</th>
                                <th className="px-8 py-5">التفاصيل الفنية</th>
                                <th className="px-8 py-5 text-center">الحالة</th>
                                <th className="px-8 py-5 text-center">البيانات المالية</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                            {filteredTickets.map(ticket => {
                                const net = (ticket.costEstimate || 0) - (ticket.discount || 0);
                                const remaining = Math.max(0, net - (ticket.paidAmount || 0));
                                return (
                                    <tr key={ticket.id} className="group hover:bg-white dark:hover:bg-slate-800 transition-colors">
                                        <td className="px-8 py-6">
                                            <div className="flex flex-col gap-1">
                                                <span className="font-mono font-black text-gray-400 text-sm tracking-tighter">#{ticket.id}</span>
                                                <span className="text-[10px] font-bold text-gray-400 flex items-center gap-1">
                                                    <Calendar size={10} /> {new Date(ticket.createdAt).toLocaleDateString('ar-EG')}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6">
                                            <div className="flex flex-col gap-1.5">
                                                <div className="font-black text-gray-900 dark:text-white text-sm">{ticket.customerName}</div>
                                                <div className="flex items-center gap-2">
                                                    <div className="p-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-600 rounded-lg"><Smartphone size={14}/></div>
                                                    <div className="flex flex-col">
                                                        <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300">{ticket.deviceModel}</span>
                                                        <span className="text-[9px] text-gray-400 font-bold uppercase">{ticket.deviceType}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 max-w-[320px]">
                                            <div className="bg-white dark:bg-slate-800/50 p-3 rounded-2xl border border-gray-100 dark:border-slate-700 group-hover:border-purple-200 dark:group-hover:border-purple-800 transition-colors">
                                                <div className="flex items-start gap-2 mb-2">
                                                    <FileText size={16} className="text-slate-300 shrink-0 mt-0.5" />
                                                    <p className="text-gray-600 dark:text-gray-400 leading-relaxed font-medium line-clamp-2" title={ticket.issueDescription}>{ticket.issueDescription}</p>
                                                </div>
                                                {ticket.partsUsed && ticket.partsUsed.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-50 dark:border-slate-700/50">
                                                        {ticket.partsUsed.map((p, pi) => (
                                                            <span key={pi} className="text-[9px] font-black bg-orange-50 dark:bg-orange-900/20 text-orange-600 px-2 py-0.5 rounded-full border border-orange-100 dark:border-orange-800">{p.name}</span>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-8 py-6 text-center">
                                            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] font-black border shadow-sm ${getStatusBadgeClass(ticket.status)}`}>
                                                <div className="w-1.5 h-1.5 rounded-full bg-current opacity-70"></div>
                                                {getStatusLabel(ticket.status)}
                                            </span>
                                        </td>
                                        <td className="px-8 py-6 text-center">
                                            <div className="flex flex-col items-center">
                                                <div className="flex items-baseline gap-1">
                                                    <span className="text-lg font-black text-gray-900 dark:text-white">{net.toLocaleString()}</span>
                                                    <span className="text-[9px] font-bold text-gray-400">ر.س</span>
                                                </div>
                                                {remaining > 0 ? (
                                                    <div className="flex items-center gap-1 text-[10px] font-black text-red-500 mt-1 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-full">
                                                        <ArrowUpRight size={10} /> متبقي: {remaining.toLocaleString()}
                                                    </div>
                                                ) : (
                                                    <div className="flex items-center gap-1 text-[10px] font-black text-emerald-600 mt-1 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-0.5 rounded-full">
                                                        <Check size={10} strokeWidth={3} /> تم السداد
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredTickets.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-8 py-32 text-center">
                                        <div className="flex flex-col items-center gap-4 opacity-30">
                                            <div className="w-24 h-24 bg-gray-100 dark:bg-slate-700 rounded-full flex items-center justify-center">
                                                <Search size={48} />
                                            </div>
                                            <div className="space-y-1">
                                                <h4 className="text-xl font-bold text-gray-900 dark:text-white">لا توجد سجلات</h4>
                                                <p className="text-sm font-medium">جرب تغيير الفترة الزمنية أو معايير البحث</p>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                
                {/* Summary Footer in Table View */}
                <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 bg-gray-50/50 dark:bg-slate-900/50 p-6 rounded-[2rem] border border-gray-100 dark:border-slate-700">
                    <div className="flex justify-between items-center px-4">
                        <span className="text-xs font-bold text-gray-500">إجمالي الصافي للمستعلم:</span>
                        <span className="text-lg font-black text-primary-600">{financialStats.totalSales.toLocaleString()} <small className="text-[10px] font-normal opacity-70">ر.س</small></span>
                    </div>
                    <div className="flex justify-between items-center px-4 border-r border-gray-200 dark:border-slate-700">
                        <span className="text-xs font-bold text-gray-500">إجمالي المحصل:</span>
                        <span className="text-lg font-black text-emerald-600">{financialStats.totalPaid.toLocaleString()} <small className="text-[10px] font-normal opacity-70">ر.س</small></span>
                    </div>
                    <div className="flex justify-between items-center px-4 border-r border-gray-200 dark:border-slate-700">
                        <span className="text-xs font-bold text-gray-500">إجمالي المتبقي:</span>
                        <span className="text-lg font-black text-red-500">{financialStats.totalOutstanding.toLocaleString()} <small className="text-[10px] font-normal opacity-70">ر.س</small></span>
                    </div>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default Reports;

// Custom Icons for better look
const Check = ({ size, strokeWidth }: { size: number, strokeWidth?: number }) => (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth || 2} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
);
