import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  saveDirectoryHandle,
  getDirectoryHandle,
  removeDirectoryHandle,
  verifyFolderPermission,
  requestFolderPermission
} from "../lib/localFolderBackup";
import {
  findOrCreateFolder,
  uploadBackupToDrive,
  listDriveBackups,
  downloadDriveBackup,
  deleteDriveBackup,
  DriveFile,
  setCachedToken,
  getCachedToken,
  reauthorizePrimaryGoogleDrive,
} from "../lib/googleDriveBackup";
import { motion, AnimatePresence } from "motion/react";
import {
  onAuthStateChanged,
} from "firebase/auth";
import { auth } from "../lib/firebase";
import { getActiveSettingsCacheKey, normalizeBackupData, restoreAccountBackup } from "../lib/useFirestore";
import { getCachedOrGenerateQr } from "../lib/qrCode";
import { aiService } from "../lib/aiService";
import {
  StoreSettings,
  Ticket,
  User,
  WhatsAppTemplates,
  Customer,
  TaxSettings,
  TicketStatusDefinition,
  ApiKeySettings,
} from "../types";
import {
  syncCustomerToGoogleContacts,
  fetchAllGoogleContacts,
  isGoogleAutoSyncEnabled,
  setGoogleAutoSyncEnabled,
  getStoredGoogleEmail,
} from "../lib/googlePeopleSync";
import { GoogleDuplicatesModal } from "./GoogleDuplicatesModal";
import {
  Save,
  Upload,
  Building,
  Phone,
  MapPin,
  Mail,
  Globe,
  FileText,
  Image as ImageIcon,
  Laptop,
  Plus,
  X,
  Edit2,
  Printer,
  StickyNote,
  Database,
  Download,
  UploadCloud,
  AlertTriangle,
  User as UserIcon,
  Smartphone,
  AlertCircle,
  DollarSign,
  Type,
  Moon,
  Sun,
  Monitor,
  Palette,
  AlignCenter,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Wrench,
  Eye,
  MessageCircle,
  HelpCircle,
  Users,
  CheckCircle,
  Gift,
  MessageSquare,
  ScanLine,
  Layout,
  Trash2,
  RefreshCw,
  Check,
  FileJson,
  Info,
  QrCode,
  Heading,
  Calculator,
  List,
  Plug,
  MoveUp,
  MoveDown,
  MoveRight,
  MoveLeft,
  Minimize,
  Minus,
  AlignJustify,
  Sliders,
  Type as TypeIcon,
  Tag,
  PenTool,
  CheckCircle2,
  Cloud,
  Sparkles,
  Clock as ClockIcon,
  FolderCheck,
  FolderUp,
  Key,
  ShieldCheck,
  Search,
  ShieldAlert,
  FileCheck2,
  FileSpreadsheet,
  History,
  HardDrive,
  Shield,
  Zap,
  Loader2,
  CheckSquare,
  Layers,
  LogOut,
  ArrowLeftRight,
  RotateCcw,
  Lock,
  Unlock,
  EyeOff,
  MessageSquareWarning,
} from "lucide-react";
import {
  saveSnapshot,
  getSnapshots,
  deleteSnapshot,
  clearAllSnapshots,
  BackupSnapshot,
} from "../lib/localSnapshots";
import {
  exportTicketsToCSV,
  exportCustomersToCSV,
} from "../lib/csvExport";
import {
  COLOR_PALETTES,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_CANCELLATION_REASONS,
  STATUS_COLOR_CLASSES,
  cleanStatusText,
  getStatusColorClassesByColor,
  resolveLogoUrl,
} from "../constants";
import {
  APP_THEMES,
  PALETTE_OPTIONS,
  AMBIANCE_OPTIONS,
  DENSITY_OPTIONS,
  FONT_SCALE_OPTIONS,
  applyThemeToDOM,
} from "../themeConstants";
import { ThemeModal } from "./ThemeModal";
import UserManagement from "./UserManagement";

interface SettingsProps {
  settings: StoreSettings;
  setSettings: (settings: StoreSettings) => void;
  users: User[];
  setUsers: (users: User[]) => void;
  currentUser: User;
  tickets: Ticket[];
  setTickets: (tickets: Ticket[]) => void;
  customers: Customer[];
  setCustomers: (customers: Customer[]) => void;
  initialTab?: "GENERAL" | "WHATSAPP" | "TAX" | "PRINTING" | "USERS" | "BACKUP" | "CUSTOMERS";
  hideOtherTabs?: boolean;
}

interface BackupData {
  timestamp: string;
  settings?: StoreSettings;
  tickets?: Ticket[];
  customers?: Customer[];
  users?: User[];
}

type ResetType = "TICKETS" | "CUSTOMERS" | "ALL" | null;

const QrPreviewImage: React.FC<{ value: string }> = ({ value }) => {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    getCachedOrGenerateQr(value || "Device-Repair-Pro", 80).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [value]);

  if (!dataUrl) {
    return <div className="w-12 h-12 bg-slate-100 dark:bg-slate-700 animate-pulse rounded" />;
  }

  return (
    <img
      src={dataUrl}
      alt="QR Code Preview"
      className="w-12 h-12 bg-white rounded object-contain"
    />
  );
};

const normalizeDigits = (val: any): string => {
  if (val === undefined || val === null) return '';
  return String(val)
    .trim()
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
};

const Settings: React.FC<SettingsProps> = ({
  settings,
  setSettings,
  users,
  setUsers,
  currentUser,
  tickets,
  setTickets,
  customers,
  setCustomers,
  initialTab,
  hideOtherTabs = false,
}) => {
  const [activeTab, setActiveTab] = useState<
    "GENERAL" | "WHATSAPP" | "TAX" | "PRINTING" | "USERS" | "BACKUP" | "CUSTOMERS" | "API_KEYS"
  >(initialTab || "GENERAL");
  const [formData, setFormData] = useState<StoreSettings>(settings);
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  const [showDashboardPin, setShowDashboardPin] = useState(false);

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
      ...(settings || {}),
      ...(formData || {}),
    };
  }, [settings, formData, syncTick]);

  const isLockConfigured = Boolean(
    effectiveSettings?.dashboardLockEnabled === true || 
    effectiveSettings?.dashboardLockEnabled === 'true'
  );
  const correctPin = normalizeDigits(effectiveSettings?.dashboardPin || '1234') || '1234';

  const checkIsSessionUnlocked = (pin: string) => {
    try {
      const isSettingsUnlocked = sessionStorage.getItem('settings_session_unlocked') === 'true';
      const isDashboardUnlocked = sessionStorage.getItem('dashboard_session_unlocked') === 'true';
      const isReportsUnlocked = sessionStorage.getItem('reports_session_unlocked') === 'true';
      const storedSettingsPin = sessionStorage.getItem('settings_unlocked_pin');
      const storedDashboardPin = sessionStorage.getItem('dashboard_unlocked_pin');
      const storedReportsPin = sessionStorage.getItem('reports_unlocked_pin');

      if (isSettingsUnlocked && (!storedSettingsPin || storedSettingsPin === pin)) return true;
      if (isDashboardUnlocked && (!storedDashboardPin || storedDashboardPin === pin)) return true;
      if (isReportsUnlocked && (!storedReportsPin || storedReportsPin === pin)) return true;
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

  const handleUnlockSettings = (customPin?: string) => {
    const pin = normalizeDigits(customPin !== undefined ? customPin : enteredPin);
    if (!pin) {
      setPinError('يرجى إدخال رمز الأمان السري');
      return;
    }

    if (pin === correctPin) {
      try {
        sessionStorage.setItem('settings_session_unlocked', 'true');
        sessionStorage.setItem('settings_unlocked_pin', correctPin);
        sessionStorage.setItem('dashboard_session_unlocked', 'true');
        sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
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
            sessionStorage.setItem('settings_session_unlocked', 'true');
            sessionStorage.setItem('settings_unlocked_pin', correctPin);
            sessionStorage.setItem('dashboard_session_unlocked', 'true');
            sessionStorage.setItem('dashboard_unlocked_pin', correctPin);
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

  const handleLockSettings = () => {
    try {
      sessionStorage.removeItem('settings_session_unlocked');
      sessionStorage.removeItem('settings_unlocked_pin');
      sessionStorage.removeItem('dashboard_session_unlocked');
      sessionStorage.removeItem('dashboard_unlocked_pin');
      sessionStorage.removeItem('reports_session_unlocked');
      sessionStorage.removeItem('reports_unlocked_pin');
    } catch {}
    setIsUnlocked(false);
    setEnteredPin('');
    setPinError(null);
  };

  // API Keys Section States
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showWhatsappKey, setShowWhatsappKey] = useState(false);
  const [showCustomKey, setShowCustomKey] = useState(false);
  const [geminiTestStatus, setGeminiTestStatus] = useState<'idle' | 'testing' | 'success' | 'error'>('idle');
  const [geminiTestMessage, setGeminiTestMessage] = useState('');

  const handleApiKeyChange = (key: keyof ApiKeySettings, value: any) => {
    setFormData((prev) => ({
      ...prev,
      apiKeys: {
        ...(prev.apiKeys || {
          geminiApiKey: '',
          enableGeminiAi: true,
          whatsappGatewayApiKey: '',
          whatsappApiUrl: '',
          customWebhookUrl: '',
          customApiKey: ''
        }),
        [key]: value,
      },
    }));
  };

  const testGeminiApiKey = async () => {
    setGeminiTestStatus('testing');
    setGeminiTestMessage('جاري الاتصال بمحرك الذكاء الاصطناعي Google Gemini وفحص سرعة الاستجابة...');

    try {
      const res = await aiService.testConnection(formData.apiKeys?.geminiApiKey);
      setGeminiTestStatus('success');
      setGeminiTestMessage(`تم التحقق بنجاح! محرك الذكاء الاصطناعي متصل وجاهز للعمل الفوري (زمن الاستجابة: ${res.latencyMs || 450}ms، النموذج: ${res.model || 'Gemini Flash'}).`);
    } catch (err: any) {
      setGeminiTestStatus('error');
      setGeminiTestMessage(`تنبيه: ${err.message || 'تعذر الاتصال بخادم الذكاء الاصطناعي'}`);
    }
  };
  
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const handleCopyTag = (tag: string) => {
    navigator.clipboard.writeText(tag);
    setCopiedTag(tag);
    setTimeout(() => setCopiedTag(null), 2000);
  };

  // Google Contacts Integration states for Settings tab
  const [googleToken, setGoogleToken] = useState<string | null>(getCachedToken());
  const [googleEmail, setGoogleEmail] = useState<string | null>(() => getStoredGoogleEmail());
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState<boolean>(() => isGoogleAutoSyncEnabled());
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);
  const [googleContacts, setGoogleContacts] = useState<any[]>([]);
  const [isGoogleContactsLoading, setIsGoogleContactsLoading] = useState(false);
  const [isGoogleImportModalOpen, setIsGoogleImportModalOpen] = useState(false);
  const [showPortalPreview, setShowPortalPreview] = useState(false);
  const [simulationAction, setSimulationAction] = useState<'APPROVED' | 'REJECTED' | null>(null);
  const [previewTicket, setPreviewTicket] = useState<Ticket | null>(null);

  // Sync Google auth state with global changes (e.g. from Customers screen)
  useEffect(() => {
    const handleAuthChange = (e: any) => {
      if (e?.detail) {
        setGoogleToken(e.detail.token || null);
        setGoogleDriveToken(e.detail.token || null);
        setGdriveConnectedState(!!e.detail.token);
        setGoogleEmail(e.detail.email || null);
      } else {
        const cached = getCachedToken();
        setGoogleToken(cached);
        setGoogleDriveToken(cached);
        setGdriveConnectedState(!!cached);
        setGoogleEmail(getStoredGoogleEmail());
      }
    };
    window.addEventListener('google_account_changed', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      window.removeEventListener('google_account_changed', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, []);

  useEffect(() => {
    if (showPortalPreview) {
      setSimulationAction(null);
      setPreviewTicket({
        id: "SAMPLE-997",
        customerId: "c1",
        customerName: "عبدالرحمن الشمري",
        customerPhone: "0501235678",
        deviceType: "جوال ذكي",
        deviceBrand: "Apple",
        deviceModel: "iPhone 15 Pro Max - 256GB Titanium",
        serialNumber: "SN-987654321-XYZ",
        issueDescription: "كسر كامل في الشاشة الخارجية وتلف جزء من الحساسات السفلية مع رغبة بفحص البطارية واستبدالها إن لزم الأمر.",
        technicianNotes: "تم فحص الدوائر الفنية الداخلية والتأكد من سلامة البورد الرئيسي. يتطلب استبدال الشاشة بأخرى أصلية واستخدام لاصق مقاوم للماء جديد بالكامل.",
        status: "WAITING_APPROVAL",
        costEstimate: 1450,
        paidAmount: 0,
        accessories: ["بدون ملحقات"],
        partsUsed: [
          { name: "شاشة شاشة أصلية iPhone 15 Pro Max", quantity: 1, total: 1100, price: 1100 },
          { name: "لاصق الحماية الداخلي والترميم المائي", quantity: 1, total: 100, price: 100 }
        ],
        discount: 50,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        reportedBy: "f1",
        assignedTo: "t1",
        wasRepaired: false,
        history: []
      });
    } else {
      setPreviewTicket(null);
    }
  }, [showPortalPreview]);

  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [isBulkExporting, setIsBulkExporting] = useState(false);
  const [bulkExportProgress, setBulkExportProgress] = useState(0);

  const ensureGoogleToken = async (forceRefresh = false): Promise<string | null> => {
    const activeToken = forceRefresh ? null : (googleToken || getCachedToken());
    if (activeToken) return activeToken;

    try {
      const { token, email } = await reauthorizePrimaryGoogleDrive();
      setGoogleToken(token);
      setGoogleDriveToken(token);
      setGdriveConnectedState(true);
      if (email) setGoogleEmail(email);
      return token;
    } catch (err: any) {
      if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
        showNotification(err?.message || "فشل تفعيل صلاحية المزامنة لحساب Google الرئيسي.", "error");
      }
      return null;
    }
  };

  const sanitizeSaudiPhone = (phoneStr: string): string => {
    if (!phoneStr) return "";
    let cleaned = phoneStr.replace(/[^\d]/g, '');
    if (cleaned.startsWith('9665') && cleaned.length === 12) {
      cleaned = '05' + cleaned.substring(4);
    } else if (cleaned.startsWith('009665') && cleaned.length === 14) {
      cleaned = '05' + cleaned.substring(6);
    }
    if (cleaned.startsWith('5') && cleaned.length === 9) {
      cleaned = '0' + cleaned;
    }
    return cleaned;
  };

  const handleToggleAutoSync = () => {
    const nextVal = !isAutoSyncEnabled;
    setIsAutoSyncEnabled(nextVal);
    setGoogleAutoSyncEnabled(nextVal);
  };

  const handleExportAllToGoogle = async () => {
    if (customers.length === 0) {
      alert("لا يوجد عملاء لمزامنتهم.");
      return;
    }

    const confirmed = window.confirm(
      `هل أنت متأكد من مزامنة جميع العملاء (${customers.length}) مع جهات اتصال Google؟\nسيقوم النظام بالتحقق من كل رقم هاتف وتحديث جهات الاتصال الموجودة وتفادي تكرار نفس الرقم وحذف أي نسخ مكررة.`
    );
    if (!confirmed) return;

    setIsBulkExporting(true);
    setBulkExportProgress(0);
    
    let createdCount = 0;
    let updatedCount = 0;
    let failCount = 0;
    let totalDeletedDuplicates = 0;

    try {
      const token = await ensureGoogleToken();
      if (!token) {
        setIsBulkExporting(false);
        return;
      }

      let existingContactsCache: any[] = [];
      try {
        existingContactsCache = await fetchAllGoogleContacts(token);
      } catch (cacheErr) {
        console.warn("Could not pre-fetch contacts:", cacheErr);
      }

      for (let i = 0; i < customers.length; i++) {
        const customer = customers[i];
        try {
          const res = await syncCustomerToGoogleContacts(customer, true, existingContactsCache);
          if (res.success) {
            if (res.action === 'created') createdCount++;
            else updatedCount++;
            totalDeletedDuplicates += res.deletedCount || 0;
          } else {
            failCount++;
          }
        } catch (singleErr) {
          console.error(`Error syncing customer ${customer.name}:`, singleErr);
          failCount++;
        }

        setBulkExportProgress(i + 1);
        await new Promise(resolve => setTimeout(resolve, 80));
      }

      let completionMsg = `اكتملت مزامنة العملاء مع Google بنجاح:\n` +
        `• تم إنشاء: ${createdCount} جهة اتصال جديدة\n` +
        `• تم تحديث وتفادي تكرار: ${updatedCount} جهة اتصال\n`;
      if (failCount > 0) {
        completionMsg += `• فشل: ${failCount} عميل\n`;
      }
      if (totalDeletedDuplicates > 0) {
        completionMsg += `\n💡 تم رصد وحذف ${totalDeletedDuplicates} جهة اتصال مكررة لنفس الأرقام لحفظ حساب Google نظيفاً ومنع التكرار.`;
      }
      alert(completionMsg);
    } catch (err: any) {
      console.error(err);
      alert('حدث خطأ أثناء مزامنة العملاء مع Google: ' + err.message);
    } finally {
      setIsBulkExporting(false);
      setBulkExportProgress(0);
    }
  };

  const processConnectionsInSettings = (connections: any[]) => {
    const formatted: any[] = connections.flatMap((conn: any, idx: number) => {
      const displayName = conn.names?.[0]?.displayName || 'بلا اسم';
      const email = conn.emailAddresses?.[0]?.value || '';
      const phones = conn.phoneNumbers || [];
      if (phones.length === 0) return [];
      
      return phones.map((p: any, pIdx: number) => {
        const rawPhone = p.value || '';
        const sanitizedPhone = sanitizeSaudiPhone(rawPhone);
        return {
          uniqueId: `${(conn.resourceName || 'r' + idx).replace(/\//g, '_')}_${pIdx}`,
          resourceName: conn.resourceName,
          name: displayName,
          rawPhone: rawPhone,
          phone: sanitizedPhone,
          email: email,
        };
      });
    });

    setGoogleContacts(formatted);
    setSelectedContactIds(formatted.map(c => c.uniqueId)); // default select all
    setIsGoogleImportModalOpen(true);
  };

  const handleLoadGoogleContacts = async () => {
    setIsGoogleContactsLoading(true);
    setContactsError(null);
    try {
      let token = await ensureGoogleToken();
      if (!token) {
        setIsGoogleContactsLoading(false);
        return;
      }

      const res = await fetch('https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses&pageSize=1000', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (res.status === 401) {
        setGoogleToken(null);
        setCachedToken(null);
        token = await ensureGoogleToken(true);
        if (!token) {
          setIsGoogleContactsLoading(false);
          return;
        }
        const retryRes = await fetch('https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses&pageSize=1000', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        if (!retryRes.ok) {
          throw new Error('فشل استرجاع جهات الاتصال بعد تجديد تسجيل الدخول');
        }
        const data = await retryRes.json();
        processConnectionsInSettings(data.connections || []);
      } else if (!res.ok) {
        throw new Error('فشل جلب جهات الاتصال من Google People API');
      } else {
        const data = await res.json();
        processConnectionsInSettings(data.connections || []);
      }
    } catch (err: any) {
      console.error(err);
      setContactsError(err.message || 'فشل تحميل جهات الاتصال من حسابك.');
    } finally {
      setIsGoogleContactsLoading(false);
    }
  };

  const handlePhoneChange = (uniqueId: string, newValue: string) => {
    setGoogleContacts(prev => prev.map(c => c.uniqueId === uniqueId ? { ...c, phone: newValue.replace(/[^\d]/g, '') } : c));
  };

  const handleImportSelected = () => {
    if (selectedContactIds.length === 0) {
      alert("يرجى اختيار جهة اتصال واحدة على الأقل للاستيراد.");
      return;
    }

    const toImport = googleContacts.filter(c => selectedContactIds.includes(c.uniqueId));
    
    const validToImport = toImport.filter(c => c.phone && c.phone.length === 10);
    const invalidToImport = toImport.filter(c => !c.phone || c.phone.length !== 10);

    if (validToImport.length === 0) {
      alert("خطأ: يرجى التأكد من أن جهات الاتصال المختارة تحتوي على أرقام هواتف صالحة ومصاغة بشكل صحيح (10 أرقام تبدأ بـ 05).");
      return;
    }

    const newCustomersList: Customer[] = validToImport.map(contact => ({
      id: 'cust-' + Date.now() + Math.floor(Math.random() * 10000),
      createdAt: new Date().toISOString(),
      name: contact.name,
      phone: contact.phone,
      email: contact.email || undefined,
      address: '',
      notes: 'مستورد تلقائياً من جهات اتصال Google عبر صفحة الإعدادات'
    }));

    const existingPhones = new Set(customers.map(c => c.phone));
    const finalCustomersToAdd = newCustomersList.filter(nc => !existingPhones.has(nc.phone));
    
    const duplicatesCount = newCustomersList.length - finalCustomersToAdd.length;

    if (finalCustomersToAdd.length > 0) {
      setCustomers([...finalCustomersToAdd, ...customers]);
      
      let successMsg = `تم استيراد ${finalCustomersToAdd.length} عميل بنجاح!`;
      if (duplicatesCount > 0) {
        successMsg += `\n- تم تخطي ${duplicatesCount} أرقام مكررة مسبقاً.`;
      }
      if (invalidToImport.length > 0) {
        successMsg += `\n- تم تخطي ${invalidToImport.length} جهات اتصال لعدم صلاحية أرقام الهواتف.`;
      }
      alert(successMsg);
    } else {
      let failMsg = `جميع جهات الاتصال المحددة (${newCustomersList.length}) مسجلة بالفعل بنفس الهواتف.`;
      if (invalidToImport.length > 0) {
        failMsg += `\n- تم تخطي ${invalidToImport.length} جهات اتصال لعدم صلاحية أرقام الهواتف.`;
      }
      alert(failMsg);
    }

    setIsGoogleImportModalOpen(false);
  };

  useEffect(() => {
    if (settings) {
      setFormData({
        ...settings,
        deviceBrands: (settings.deviceBrands || []).map((b) => b.trim()),
        deviceAccessories: (settings.deviceAccessories || []).map((a) => a.trim()),
        spareParts: (settings.spareParts || []).map((p) => p.trim()),
        deviceCategories: (settings.deviceCategories || []).map((c) => c.trim()),
        commonIssues: (settings.commonIssues || []).map((i) => i.trim()),
        technicians: (settings.technicians || []).map((t) => t.trim()),
        cancellationReasons: (
          Array.isArray(settings.cancellationReasons)
            ? settings.cancellationReasons
            : DEFAULT_CANCELLATION_REASONS
        ).map((r) => r.trim()),
        apiKeys: {
          geminiApiKey: '',
          enableGeminiAi: true,
          whatsappGatewayApiKey: '',
          whatsappApiUrl: '',
          customWebhookUrl: '',
          customApiKey: '',
          ...(settings.apiKeys || {})
        }
      });
    }
  }, [settings]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  const [isSaved, setIsSaved] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newPart, setNewPart] = useState("");
  const [newAccessory, setNewAccessory] = useState("");
  const [newBrand, setNewBrand] = useState("");
  const [newIssue, setNewIssue] = useState("");
  const [newTechnician, setNewTechnician] = useState("");
  const [newCancellationReason, setNewCancellationReason] = useState("");

  const [editingBrandIdx, setEditingBrandIdx] = useState<number | null>(null);
  const [editingBrandValue, setEditingBrandValue] = useState("");

  const [editingPartIdx, setEditingPartIdx] = useState<number | null>(null);
  const [editingPartValue, setEditingPartValue] = useState("");

  const [editingAccessoryIdx, setEditingAccessoryIdx] = useState<number | null>(null);
  const [editingAccessoryValue, setEditingAccessoryValue] = useState("");

  const [editingCategoryIdx, setEditingCategoryIdx] = useState<number | null>(null);
  const [editingCategoryValue, setEditingCategoryValue] = useState("");

  const [editingIssueIdx, setEditingIssueIdx] = useState<number | null>(null);
  const [editingIssueValue, setEditingIssueValue] = useState("");

  const [editingTechnicianIdx, setEditingTechnicianIdx] = useState<number | null>(null);
  const [editingTechnicianValue, setEditingTechnicianValue] = useState("");

  const [editingCancellationReasonIdx, setEditingCancellationReasonIdx] = useState<number | null>(null);
  const [editingCancellationReasonValue, setEditingCancellationReasonValue] = useState("");

  // New Status State
  const [newStatus, setNewStatus] = useState<Partial<TicketStatusDefinition>>({
    label: "",
    color: "gray",
    type: "ACTIVE",
  });
  const [editingStatusKey, setEditingStatusKey] = useState<string | null>(null);
  const [editStatusForm, setEditStatusForm] = useState<Partial<TicketStatusDefinition>>({});

  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  // Backup & Restore State
  const [exportSelection, setExportSelection] = useState({
    settings: true,
    tickets: true,
    customers: true,
    users: true,
  });
  const [importData, setImportData] = useState<BackupData | null>(null);
  const [importSelection, setImportSelection] = useState({
    settings: true,
    tickets: true,
    customers: true,
    users: true,
  });
  const [restoreMode, setRestoreMode] = useState<'OVERWRITE' | 'MERGE'>('OVERWRITE');
  const [showRestoreSuccess, setShowRestoreSuccess] = useState(false);

  // Local Snapshots State (IndexedDB)
  const [localSnapshots, setLocalSnapshots] = useState<BackupSnapshot[]>([]);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [snapshotToRestore, setSnapshotToRestore] = useState<BackupSnapshot | null>(null);

  const fetchSnapshots = async () => {
    setIsLoadingSnapshots(true);
    try {
      const list = await getSnapshots();
      setLocalSnapshots(list);
    } catch (err) {
      console.error("Failed loading local snapshots:", err);
    } finally {
      setIsLoadingSnapshots(false);
    }
  };

  useEffect(() => {
    if (activeTab === "BACKUP") {
      fetchSnapshots();
    }
  }, [activeTab]);

  const handleTakeLocalSnapshot = async (desc = "لقطة أمان محلية فورية") => {
    try {
      const backupData: BackupData = {
        timestamp: new Date().toISOString(),
        settings: settings,
        tickets: tickets,
        customers: customers,
        users: users,
      };
      await saveSnapshot(backupData, "MANUAL", desc);
      showNotification("تم أخذ لقطة أمان محلية بنجاح وحفظها في ذاكرة المتصفح!", "success");
      await fetchSnapshots();
    } catch (err: any) {
      showNotification(`فشل أخذ لقطة الأمان: ${err.message || err}`, "error");
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    const confirmed = window.confirm("هل أنت متأكد من حذف هذه اللقطة المحلية؟");
    if (!confirmed) return;
    try {
      await deleteSnapshot(id);
      showNotification("تم حذف اللقطة المحلية بنجاح", "success");
      await fetchSnapshots();
    } catch (err: any) {
      showNotification(`فشل الحذف: ${err.message || err}`, "error");
    }
  };

  const handleClearAllSnapshots = async () => {
    const confirmed = window.confirm("هل أنت متأكد من حذف جميع اللقطات المحلية المحفوظة في المتصفح؟ لا يمكن التراجع.");
    if (!confirmed) return;
    try {
      await clearAllSnapshots();
      showNotification("تم تفريغ سجل اللقطات المحلية بنجاح", "success");
      await fetchSnapshots();
    } catch (err: any) {
      showNotification(`فشل التفريغ: ${err.message || err}`, "error");
    }
  };

  // Danger Zone Confirmation State
  const [resetConfirmation, setResetConfirmation] = useState<ResetType>(null);

  // Google Drive states (Bound directly to Primary Login Account)
  const [googleDriveToken, setGoogleDriveToken] = useState<string | null>(getCachedToken());
  const [gdriveConnectedState, setGdriveConnectedState] = useState<boolean>(true);
  const primaryAccountEmail = auth?.currentUser?.email || currentUser?.email || googleEmail || null;
  const [googleDriveBackups, setGoogleDriveBackups] = useState<DriveFile[]>([]);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [driveFolderId, setDriveFolderId] = useState<string>("");
  const [isDriveBackingUp, setIsDriveBackingUp] = useState(false);
  const [isDriveRestoring, setIsDriveRestoring] = useState(false);
  const [showDriveRestoreModal, setShowDriveRestoreModal] = useState<string | null>(null);

  useEffect(() => {
    const activeToken = googleDriveToken || getCachedToken();
    if (activeToken && activeTab === "BACKUP") {
      refreshDriveFiles(activeToken);
    }
  }, [googleDriveToken, activeTab]);
  
  const [showRestoreSuccessModal, setShowRestoreSuccessModal] = useState(false);
  const [notification, setNotification] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const [cloudRestoreSelection, setCloudRestoreSelection] = useState({
    settings: true,
    tickets: true,
    customers: true,
    users: true,
  });
  const isIframe = typeof window !== "undefined" && window.self !== window.top;

  const [selectedFolderHandle, setSelectedFolderHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [selectedFolderName, setSelectedFolderName] = useState<string | null>(null);
  const [folderPermissionGranted, setFolderPermissionGranted] = useState<boolean>(false);

  useEffect(() => {
    const checkFolderLocal = async () => {
      try {
        const handle = await getDirectoryHandle();
        if (handle) {
          setSelectedFolderHandle(handle);
          setSelectedFolderName(handle.name);
          const hasPerm = await verifyFolderPermission(handle, true);
          setFolderPermissionGranted(hasPerm);
        }
      } catch (err) {
        console.error("Error loading folder handle on mount", err);
      }
    };
    checkFolderLocal();
  }, []);

  const handleSelectSaveDirectory = async () => {
    try {
      if (!('showDirectoryPicker' in window)) {
        showNotification("متصفحك لا يدعم ميزة تحديد مجلد مباشر ومستقل. يرجى استخدام متصفح حديث مثل Chrome أو Edge.", "error");
        return;
      }
      const handle = await (window as any).showDirectoryPicker({
        mode: "readwrite"
      });
      if (handle) {
        await saveDirectoryHandle(handle);
        setSelectedFolderHandle(handle);
        setSelectedFolderName(handle.name);
        const hasPerm = await requestFolderPermission(handle, true);
        setFolderPermissionGranted(hasPerm);
        showNotification(`تم تحديد مجلد الحفظ التلقائي: ${handle.name}`, "success");
      }
    } catch (err: any) {
      if (err.name !== "AbortError") {
        console.error("Error choosing directory:", err);
        const isSecurityErr = err.name === "SecurityError" || String(err).includes("Cross origin") || String(err).includes("sub frames");
        if (isSecurityErr) {
          showNotification("لا يمكن فتح اختيار المجلدات من داخل الإطار المصغر. يرجى فتح التطبيق في علامة تبويب جديدة مستقلة.", "error");
        } else {
          showNotification(`فشل تحديد المجلد: ${err.message || err}`, "error");
        }
      }
    }
  };

  const handleRemoveSaveDirectory = async () => {
    try {
      await removeDirectoryHandle();
      setSelectedFolderHandle(null);
      setSelectedFolderName(null);
      setFolderPermissionGranted(false);
      showNotification("تم إزالة مجلد الحفظ بنجاح، سيتم الحفظ بطريقة التنزيل الافتراضية.", "success");
    } catch (err) {
      console.error("Error removing directory handle:", err);
    }
  };

  const handleAuthorizeFolder = async () => {
    if (selectedFolderHandle) {
      const authorized = await requestFolderPermission(selectedFolderHandle, true);
      setFolderPermissionGranted(authorized);
      if (authorized) {
        showNotification("تم تفعيل صلاحية كتابة ملفات النسخ المجدول بنجاح!", "success");
      } else {
        showNotification("لم يتم تفعيل الصلاحية المطلوبة لكتابة الملفات تلقائياً.", "error");
      }
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user?.email) {
        localStorage.setItem("google_user_email", user.email);
        setGoogleEmail(user.email);
      }
    });
    return () => unsubscribe();
  }, []);

  const showNotification = (
    message: string,
    type: "success" | "error" | "info" = "success",
  ) => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  };

  const handleChange = (field: keyof StoreSettings, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    setIsSaved(false);
  };

  const handleTaxChange = (field: keyof TaxSettings, value: any) => {
    setFormData((prev) => ({
      ...prev,
      taxSettings: {
        ...(prev.taxSettings || DEFAULT_STORE_SETTINGS.taxSettings),
        [field]: value,
      },
    }));
    setIsSaved(false);
  };

  const handlePrintSettingChange = (
    field: keyof StoreSettings["printSettings"],
    value: any,
  ) => {
    setFormData((prev) => ({
      ...prev,
      printSettings: {
        ...(prev.printSettings || DEFAULT_STORE_SETTINGS.printSettings),
        [field]: value,
      },
    }));
    setIsSaved(false);
  };

  const handleWhatsAppChange = (
    field: keyof WhatsAppTemplates,
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      whatsappTemplates: {
        ...prev.whatsappTemplates,
        [field]: value,
      },
    }));
    setIsSaved(false);
  };

  const handleBackupSettingChange = (
    field: keyof StoreSettings["backupSettings"],
    value: any,
  ) => {
    setFormData((prev) => {
      const updated = {
        ...prev,
        backupSettings: {
          ...prev.backupSettings,
          [field]: value,
        },
      };
      setSettings(updated);
      localStorage.setItem("store_settings", JSON.stringify(updated));
      return updated;
    });
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2000);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        let width = img.width;
        let height = img.height;
        const maxWidth = 400;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx?.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL(file.type, 0.9);
        setFormData((prev) => ({ ...prev, logo: dataUrl }));
        setIsSaved(false);
      };
      img.src = event.target?.result as string;
    };
    reader.readAsDataURL(file);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = () => {
    setFormData((prev) => ({ ...prev, logo: null }));
    setIsSaved(false);
  };

  const handleAddCategory = () => {
    if (
      newCategory.trim() &&
      !formData.deviceCategories.includes(newCategory.trim())
    ) {
      setFormData((prev) => ({
        ...prev,
        deviceCategories: [...prev.deviceCategories, newCategory.trim()],
      }));
      setNewCategory("");
      setIsSaved(false);
    }
  };

  const handleRemoveCategory = (cat: string) => {
    setFormData((prev) => ({
      ...prev,
      deviceCategories: prev.deviceCategories.filter((c) => c !== cat),
    }));
    setIsSaved(false);
  };

  const handleAddBrand = () => {
    const brands = formData.deviceBrands || [];
    if (newBrand.trim() && !brands.includes(newBrand.trim())) {
      setFormData((prev) => ({
        ...prev,
        deviceBrands: [...brands, newBrand.trim()],
      }));
      setNewBrand("");
      setIsSaved(false);
    }
  };

  const handleRemoveBrand = (brand: string) => {
    const brands = formData.deviceBrands || [];
    setFormData((prev) => ({
      ...prev,
      deviceBrands: brands.filter((b) => b !== brand),
    }));
    setIsSaved(false);
  };

  const handleAddPart = () => {
    const parts = formData.spareParts || [];
    if (newPart.trim() && !parts.includes(newPart.trim())) {
      setFormData((prev) => ({
        ...prev,
        spareParts: [...parts, newPart.trim()],
      }));
      setNewPart("");
      setIsSaved(false);
    }
  };

  const handleRemovePart = (part: string) => {
    const parts = formData.spareParts || [];
    setFormData((prev) => ({
      ...prev,
      spareParts: parts.filter((p) => p !== part),
    }));
    setIsSaved(false);
  };

  const handleAddAccessory = () => {
    const items = formData.deviceAccessories || [];
    if (newAccessory.trim() && !items.includes(newAccessory.trim())) {
      setFormData((prev) => ({
        ...prev,
        deviceAccessories: [...items, newAccessory.trim()],
      }));
      setNewAccessory("");
      setIsSaved(false);
    }
  };

  const handleRemoveAccessory = (item: string) => {
    const items = formData.deviceAccessories || [];
    setFormData((prev) => ({
      ...prev,
      deviceAccessories: items.filter((p) => p !== item),
    }));
    setIsSaved(false);
  };

  const handleUpdateBrand = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const brands = [...(formData.deviceBrands || [])];
    brands[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      deviceBrands: brands,
    }));
    setIsSaved(false);
  };

  const handleUpdatePart = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const parts = [...(formData.spareParts || [])];
    parts[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      spareParts: parts,
    }));
    setIsSaved(false);
  };

  const handleUpdateAccessory = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const items = [...(formData.deviceAccessories || [])];
    items[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      deviceAccessories: items,
    }));
    setIsSaved(false);
  };

  const handleUpdateCategory = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const items = [...(formData.deviceCategories || [])];
    items[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      deviceCategories: items,
    }));
    setIsSaved(false);
  };

  const handleUpdateTechnician = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const items = [...(formData.technicians || [])];
    items[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      technicians: items,
    }));
    setIsSaved(false);
  };

  const handleUpdateIssue = (index: number, updatedValue: string) => {
    const trimmed = updatedValue.trim();
    if (!trimmed) return;
    const items = [...(formData.commonIssues || [])];
    items[index] = trimmed;
    setFormData((prev) => ({
      ...prev,
      commonIssues: items,
    }));
    setIsSaved(false);
  };

  const handleAddTechnician = () => {
    const items = formData.technicians || [];
    if (newTechnician.trim() && !items.includes(newTechnician.trim())) {
      setFormData((prev) => ({
        ...prev,
        technicians: [...items, newTechnician.trim()],
      }));
      setNewTechnician("");
      setIsSaved(false);
    }
  };

  const handleRemoveTechnician = (item: string) => {
    const items = formData.technicians || [];
    setFormData((prev) => ({
      ...prev,
      technicians: items.filter((p) => p !== item),
    }));
    setIsSaved(false);
  };

  const handleAddIssue = () => {
    const items = formData.commonIssues || [];
    if (newIssue.trim() && !items.includes(newIssue.trim())) {
      setFormData((prev) => ({
        ...prev,
        commonIssues: [...items, newIssue.trim()],
      }));
      setNewIssue("");
      setIsSaved(false);
    }
  };

  const handleRemoveIssue = (item: string) => {
    const items = formData.commonIssues || [];
    setFormData((prev) => ({
      ...prev,
      commonIssues: items.filter((p) => p !== item),
    }));
    setIsSaved(false);
  };

  const handleAddCancellationReason = () => {
    const items = Array.isArray(formData.cancellationReasons)
      ? formData.cancellationReasons
      : DEFAULT_CANCELLATION_REASONS;
    const trimmed = newCancellationReason.trim();
    if (trimmed && !items.includes(trimmed)) {
      setFormData((prev) => ({
        ...prev,
        cancellationReasons: [...items, trimmed],
      }));
      setNewCancellationReason("");
      setIsSaved(false);
    }
  };

  const handleUpdateCancellationReason = (idx: number, newVal: string) => {
    const trimmed = newVal.trim();
    if (!trimmed) return;
    const items = [
      ...(Array.isArray(formData.cancellationReasons)
        ? formData.cancellationReasons
        : DEFAULT_CANCELLATION_REASONS),
    ];
    items[idx] = trimmed;
    setFormData((prev) => ({
      ...prev,
      cancellationReasons: items,
    }));
    setIsSaved(false);
  };

  const handleRemoveCancellationReason = (item: string) => {
    const items = Array.isArray(formData.cancellationReasons)
      ? formData.cancellationReasons
      : DEFAULT_CANCELLATION_REASONS;
    setFormData((prev) => ({
      ...prev,
      cancellationReasons: items.filter((r) => r !== item),
    }));
    setIsSaved(false);
  };

  const handleAddStatus = () => {
    if (!newStatus.label) return;
    const cleanLabel = cleanStatusText(newStatus.label);
    const key = cleanLabel.toUpperCase().replace(/\s+/g, "_");
    const statusToAdd: TicketStatusDefinition = {
      key: key,
      label: cleanLabel,
      color: newStatus.color || "gray",
      type: newStatus.type || "ACTIVE",
      isSystem: false,
    };
    if (formData.ticketStatuses.some((s) => s.key === key)) {
      alert("هذه الحالة موجودة بالفعل");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      ticketStatuses: [...(prev.ticketStatuses || []), statusToAdd],
    }));
    setNewStatus({ label: "", color: "gray", type: "ACTIVE" });
    setIsSaved(false);
  };

  const handleRemoveStatus = (key: string) => {
    setFormData((prev) => ({
      ...prev,
      ticketStatuses: prev.ticketStatuses.filter((s) => s.key !== key),
    }));
    setIsSaved(false);
  };

  const startEditingStatus = (status: TicketStatusDefinition) => {
    setEditingStatusKey(status.key);
    setEditStatusForm({ ...status, label: cleanStatusText(status.label) });
  };

  const handleUpdateStatus = () => {
    if (!editingStatusKey || !editStatusForm.label) return;
    const cleanLabel = cleanStatusText(editStatusForm.label);
    
    setFormData((prev) => ({
      ...prev,
      ticketStatuses: prev.ticketStatuses.map(s => 
        s.key === editingStatusKey ? { ...s, ...editStatusForm, label: cleanLabel } : s
      ) as TicketStatusDefinition[]
    }));
    setEditingStatusKey(null);
    setEditStatusForm({});
    setIsSaved(false);
  };

  const handleSave = () => {
    setSettings(formData);
    try {
      localStorage.setItem(getActiveSettingsCacheKey(), JSON.stringify(formData));
      window.dispatchEvent(new Event('app-fast-refresh'));
    } catch (e) {
      console.error("Failed saving to localStorage", e);
    }
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 3000);
  };

  const calculateRemaining = (
    cost: number = 0,
    discount: number = 0,
    paid: number = 0,
  ) => {
    return Math.max(0, cost - discount - paid);
  };

  const handlePreviewPrint = async () => {
    const ticket: Ticket = {
      id: "12345",
      customerId: "CUST-001",
      customerName: "عميل افتراضي للتجربة",
      customerPhone: "0501234567",
      deviceType: "هاتف ذكي",
      deviceBrand: "Apple",
      deviceModel: "iPhone 13 Pro",
      issueDescription:
        "شاشة مكسورة واللمس لا يعمل بشكل جيد.\nتجربة النص متعدد الأسطر.",
      technicianNotes: "",
      partsUsed: [{ name: "شاشة", price: 400, quantity: 1, total: 400 }],
      accessories: ["شاحن", "شنطة"],
      status: "IN_PROGRESS",
      costEstimate: 450,
      paidAmount: 100,
      discount: 50,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const isThermal = formData.printSettings.paperSize === "THERMAL";
    const width = isThermal ? 450 : 900;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open(
      "",
      "_blank",
      `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`
    );
    if (!printWindow) return;
    const currentSettings = formData;
    const total = ticket.costEstimate || 0;
    const discount = ticket.discount || 0;
    const netTotal = Math.max(0, total - discount);
    const paid = ticket.paidAmount || 0;
    const remaining = calculateRemaining(total, discount, paid);
    const taxEnabled = currentSettings.taxSettings?.enabled;
    const taxRate = currentSettings.taxSettings?.taxRate || 15;
    let taxAmount = 0;
    let baseAmount = netTotal;
    if (taxEnabled) {
      taxAmount = netTotal - netTotal / (1 + taxRate / 100);
      baseAmount = netTotal - taxAmount;
    }
    const printSettings = currentSettings.printSettings;
    const primaryColorHex =
      COLOR_PALETTES[currentSettings.primaryColor]?.[600] || "#2563eb";
    const primaryColorBg =
      COLOR_PALETTES[currentSettings.primaryColor]?.[50] || "#eff6ff";
    const isA4 = printSettings.paperSize === "A4";
    const logoWidth = printSettings.logoWidth || 120;
    const termsHtml = currentSettings.termsAndConditions
      .split("\n")
      .map((term) => `<div>${term}</div>`)
      .join("");
    const logoImgHtml = printSettings.showLogo
      ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
      : "";
    const storeNameHtml = printSettings.showStoreName
      ? `<div class="logo-text">${currentSettings.name}</div>`
      : "";
    const customerSection = printSettings.showCustomerInfo
      ? `<div><div class="section-title">بيانات العميل</div><div class="info-row"><span class="label">العميل:</span><span class="value">${ticket.customerName}</span></div><div class="info-row"><span class="label">رقم الهاتف:</span><span class="value" dir="ltr">${ticket.customerPhone}</span></div></div>`
      : "";
    const deviceSection = printSettings.showDeviceInfo
      ? `<div><div class="section-title" style="margin-top: ${isA4 && printSettings.showCustomerInfo ? "20px" : "0"}">بيانات الجهاز</div><div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType}</span></div>${printSettings.showDeviceBrand && ticket.deviceBrand ? `<div class="info-row"><span class="label">الماركة:</span><span class="value">${ticket.deviceBrand}</span></div>` : ""}<div class="info-row"><span class="label">الموديل:</span><span class="value">${ticket.deviceModel}</span></div>${printSettings.showAccessories && ticket.accessories && ticket.accessories.length > 0 ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${ticket.accessories.join("، ")}</span></div>` : ""}</div>`
      : "";
    const problemSection = printSettings.showProblemDescription
      ? `<div style="margin-top: 12px;"><div class="label" style="margin-bottom: 4px;">وصف المشكلة:</div><div style="font-size: 13px; color: #1f2937; background: #fff; border: 1px solid #e5e7eb; padding: ${isA4 ? "10px" : "5px"}; border-radius: 4px; min-height: 40px;">${ticket.issueDescription}</div></div>`
      : "";
    const financialSection = printSettings.showFinancials
      ? `<div><div class="section-title">التفاصيل المالية</div><div class="financial-box">${discount > 0 ? `<div class="fin-row"><span>الإجمالي قبل الخصم:</span><span>${total.toFixed(2)} ر.س</span></div><div class="fin-row" style="font-weight: 700; color: #047857;"><span>الخصم:</span><span><bdi>-${discount.toFixed(2)}</bdi> ر.س</span></div>` : ""}${taxEnabled ? `<div class="fin-row"><span>المبلغ (قبل الضريبة):</span><span>${baseAmount.toFixed(2)}</span></div><div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%):</span><span>${taxAmount.toFixed(2)}</span></div>` : ""}<div class="fin-row total"><span>${discount > 0 ? "الصافي بعد الخصم" : "الإجمالي"} ${taxEnabled ? "(شامل الضريبة)" : ""}:</span><span>${netTotal.toFixed(2)} ر.س</span></div><div style="margin: 8px 0; border-top: 1px dashed #ddd;"></div><div class="fin-row"><span>المدفوع:</span><span>${paid.toFixed(2)} ر.س</span></div><div class="fin-row total"><span>المتبقي:</span><span>${remaining.toFixed(2)} ر.س</span></div></div></div>`
      : "";
    const mainContent = isA4
      ? `<div class="main-content" style="${!printSettings.showFinancials ? "display: block;" : ""}"><div>${customerSection}${printSettings.showCustomerInfo && printSettings.showDeviceInfo ? '<div class="divider"></div>' : ""}${deviceSection}${problemSection}</div>${financialSection}</div>`
      : `<div class="main-content">${customerSection}${deviceSection}${problemSection}${printSettings.showFinancials ? '<div class="divider"></div>' : ""}${financialSection}</div>`;
    let qrData = printSettings.customQrLink ? printSettings.customQrLink.trim() : "";
    if (qrData) {
      qrData = qrData
        .replace(/{ticketId}/gi, ticket.id)
        .replace(/{id}/gi, ticket.id)
        .replace(/{customerPhone}/gi, ticket.customerPhone || "")
        .replace(/{customerName}/gi, encodeURIComponent(ticket.customerName || ""));
    } else {
      qrData = `Preview-Receipt`;
    }
    const qrDataUrl = printSettings.showQrCode
      ? await getCachedOrGenerateQr(qrData, 100)
      : "";
    const qrTitleHtml = printSettings.qrTitle
      ? `<div style="font-size: 11px; font-weight: bold; color: #374151; margin-bottom: 5px;">${printSettings.qrTitle}</div>`
      : "";
    const qrCodeHtml = printSettings.showQrCode
      ? `<div style="text-align: center; margin-top: 20px;">${qrTitleHtml}<div style="display: inline-block; padding: 5px; border: 1px solid #eee;"><img src="${qrDataUrl}" alt="QR" width="100" height="100" /></div>${taxEnabled ? '<div style="font-size: 9px; color: #666; margin-top: 2px;">فاتورة ضريبية مبسطة</div>' : ""}</div>`
      : "";
    const receiptDisplayTitle = taxEnabled ? "فاتورة ضريبية مبسطة" : (printSettings.receiptTitle || "إيصال صيانة");
    const receiptHtml = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
          <meta charset="UTF-8">
          <title>معاينة الإيصال #${ticket.id}</title>
          <link rel="preconnect" href="https://fonts.googleapis.com">
          <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
          <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
          <style>
              body { 
                  font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Tahoma, Arial, sans-serif; 
                  margin: 0; 
                  padding: 0; 
                  color: #000; 
                  background: #f1f5f9; 
                  display: flex;
                  justify-content: center;
                  align-items: flex-start;
                  min-height: 100vh;
              }
              .receipt-container { 
                  max-width: ${isA4 ? "800px" : "100%"}; 
                  width: ${isA4 ? "800px" : "300px"};
                  margin: 20px auto; 
                  border: ${isA4 ? "none" : "1px solid #e2e8f0"}; 
                  padding: ${isA4 ? "40px" : "15px"}; 
                  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1); 
                  background: #fff;
                  border-radius: ${isA4 ? "0" : "8px"};
              }
              .header { text-align: center; margin-bottom: ${isA4 ? "40px" : "15px"}; border-bottom: 2px ${isA4 ? "solid" : "dashed"} #000; padding-bottom: 15px; }
              .receipt-title { font-size: 16px; font-weight: 800; margin-bottom: 10px; color: #000; text-transform: uppercase; letter-spacing: 1px; }
              .header-text-custom { font-size: 14px; margin-bottom: 10px; font-weight: bold; color: #000; }
              .logo-img { max-width: ${logoWidth}px; max-height: 150px; margin-bottom: 5px; filter: grayscale(100%); }
              .logo-text { font-size: ${isA4 ? "32px" : "22px"}; font-weight: 800; margin-bottom: 5px; color: #000; }
              .store-info { font-size: ${isA4 ? "14px" : "11px"}; color: #000; line-height: 1.6; }
              .vat-number { font-weight: bold; margin-top: 4px; display: block; color: #000; }
              .main-content { display: ${isA4 ? "grid" : "block"}; grid-template-columns: 1fr 1fr; gap: 40px; }
              .info-row { display: flex; justify-content: space-between; margin-bottom: ${isA4 ? "15px" : "6px"}; font-size: ${isA4 ? "16px" : "13px"}; align-items: baseline; border-bottom: ${isA4 ? "1px solid #eee" : "none"}; padding-bottom: ${isA4 ? "5px" : "0"}; }
              .label { font-weight: 700; color: #000; min-width: 80px; }
              .value { text-align: left; color: #000; font-weight: 500; }
              .divider { border-top: 1px dashed #000; margin: 15px 0; display: ${isA4 ? "none" : "block"}; }
              .ticket-id { text-align: center; font-family: monospace; font-size: ${isA4 ? "32px" : "20px"}; font-weight: bold; margin: 10px 0 20px 0; background: #fff; padding: 8px; border-radius: 6px; letter-spacing: 2px; border: 2px solid #000; color: #000; }
              .section-title { font-weight: 800; font-size: 18px; margin-bottom: 15px; color: #000; border-bottom: 2px solid #000; padding-bottom: 5px; display: ${isA4 ? "block" : "none"}; }
              .financial-box { background: #fff; border: 1px solid #000; border-radius: 6px; padding: ${isA4 ? "20px" : "10px"}; margin-top: 15px; color: #000; }
              .fin-row { display: flex; justify-content: space-between; font-size: ${isA4 ? "16px" : "13px"}; margin-bottom: ${isA4 ? "10px" : "6px"}; }
              .fin-row.total { border-top: 1px solid #000; padding-top: 10px; font-weight: bold; font-size: ${isA4 ? "20px" : "14px"}; margin-top: ${isA4 ? "10px" : "0"}; color: #000; }
              .terms { font-size: ${isA4 ? "12px" : "9px"}; color: #000; text-align: justify; margin-top: 25px; line-height: 1.6; background: #fff; padding: 15px; border-radius: 4px; border: 1px solid #000; display: ${printSettings.showTerms ? "block" : "none"}; }
              .footer-text { text-align: center; margin-top: 20px; font-size: 14px; font-weight: bold; color: #000; }
              .print-button-container {
                  position: fixed;
                  bottom: 24px;
                  left: 24px;
                  z-index: 9999;
                  display: flex;
                  align-items: center;
                  gap: 12px;
                  direction: rtl;
              }
              .modern-print-btn {
                  box-sizing: border-box;
                  height: 48px;
                  min-width: 155px;
                  padding: 0 22px;
                  border-radius: 14px;
                  font-family: 'Tajawal', sans-serif;
                  font-weight: 700;
                  font-size: 15px;
                  line-height: 1;
                  cursor: pointer;
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  gap: 8px;
                  text-decoration: none;
                  white-space: nowrap;
                  border: none;
                  background: #4f46e5;
                  color: white;
                  box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4);
                  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
              }
              .modern-print-btn svg {
                  width: 20px;
                  height: 20px;
                  flex-shrink: 0;
              }
              .modern-print-btn:hover {
                  background: #4338ca;
                  transform: translateY(-2px);
                  box-shadow: 0 14px 28px -5px rgba(79, 70, 229, 0.5);
              }
              .modern-print-btn:active {
                  transform: translateY(0);
              }
              .modern-print-btn.close-btn {
                  background: #ffffff;
                  color: #475569;
                  border: 1.5px solid #cbd5e1;
                  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
              }
              .modern-print-btn.close-btn:hover {
                  background: #f1f5f9;
                  color: #0f172a;
                  border-color: #94a3b8;
                  transform: translateY(-2px);
              }
              @media (max-width: 640px) {
                  .print-button-container {
                      bottom: 12px;
                      left: 12px;
                      right: 12px;
                      gap: 8px;
                      justify-content: center;
                      flex-wrap: wrap;
                  }
                  .modern-print-btn {
                      height: 42px;
                      min-width: 0;
                      padding: 0 14px;
                      font-size: 13px;
                      flex: 1 1 auto;
                  }
                  .modern-print-btn svg {
                      width: 17px;
                      height: 17px;
                  }
              }
              @media print {
                  body { padding: 0; margin: 0; }
                  .receipt-container { border: none; box-shadow: none; padding: 0; max-width: 100%; }
                  @page { margin: ${printSettings.marginTop || 0}mm ${printSettings.marginRight || 0}mm ${printSettings.marginBottom || 0}mm ${printSettings.marginLeft || 0}mm; size: ${isA4 ? "A4" : "auto"}; }
                  .print-button-container { display: none !important; }
              }
          </style>
      </head>
      <body>
          <div class="print-button-container">
              <button class="modern-print-btn" onclick="window.print()">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
                  <span>طباعة الإيصال</span>
              </button>
              <button class="modern-print-btn close-btn" onclick="window.close()">
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                  <span>إغلاق المعاينة</span>
              </button>
          </div>
          <div class="receipt-container">
              <div class="header">
                  ${printSettings.headerText ? `<div class="header-text-custom">${printSettings.headerText}</div>` : ""}
                  ${logoImgHtml}
                  ${storeNameHtml}
                  <div class="receipt-title">${receiptDisplayTitle}</div>
                  <div class="store-info">
                  <div class="store-address" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 800; font-size: ${isA4 ? "18px" : "15px"}; color: #000; width: 100%; margin-bottom: 2px;">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                          <circle cx="12" cy="10" r="3"></circle>
                      </svg>
                      <span>${currentSettings.address}</span>
                  </div>
                  <div class="store-phone" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 800; font-size: ${isA4 ? "18px" : "15px"}; margin-top: 6px; color: #000; width: 100%;">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                          <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect>
                          <path d="M12 18h.01"></path>
                      </svg>
                      <span dir="ltr">${currentSettings.phone}</span>
                  </div>
                  ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<span class="vat-number">الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</span>` : ""}</div>
                  <div style="font-size: 12px; margin-top: 8px; color: #000;">${new Date(ticket.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
              </div>
              <div class="ticket-id">#${ticket.id}</div>
              ${mainContent}
              ${qrCodeHtml}
              <div class="terms"><strong>شروط الخدمة:</strong><br>${termsHtml}</div>
              ${printSettings.footerText ? `<div class="footer-text">${printSettings.footerText}</div>` : ""}
              <div style="margin-top: 30px; text-align: center; font-size: 10px; color: #000;">${currentSettings.website || "نظام الصيانة الذكي"}</div>
          </div>
          <script>
              (function() {
                  function doPrint() {
                      window.focus();
                      try {
                          window.print();
                      } catch(e) {
                          console.error(e);
                      }
                  }
                  if (document.readyState === 'complete' || document.readyState === 'interactive') {
                      setTimeout(doPrint, 80);
                  } else {
                      window.addEventListener('DOMContentLoaded', function() {
                          setTimeout(doPrint, 80);
                      });
                  }
              })();
          </script>
      </body>
      </html>
    `;
    printWindow.document.open();
    printWindow.document.write(receiptHtml);
    printWindow.document.close();
  };

  const ensurePrimaryDriveToken = async (): Promise<string | null> => {
    const existing = googleDriveToken || getCachedToken();
    if (existing) return existing;

    setIsDriveLoading(true);
    try {
      const { token, email } = await reauthorizePrimaryGoogleDrive();
      setGoogleDriveToken(token);
      setGdriveConnectedState(true);
      if (email) {
        setGoogleEmail(email);
      }

      const updated = {
        ...formData,
        backupSettings: {
          ...formData.backupSettings,
          googleDriveBackupEnabled: true,
        },
      };
      setFormData(updated);
      setSettings(updated);
      localStorage.setItem("store_settings", JSON.stringify(updated));

      showNotification("تم تفعيل الوصول إلى Google Drive لحسابك الرئيسي بنجاح!", "success");
      await refreshDriveFiles(token);
      return token;
    } catch (err: any) {
      if (err?.code !== "auth/popup-closed-by-user" && err?.code !== "auth/cancelled-popup-request") {
        console.error("Google Drive Auth Error: ", err);
        showNotification(err?.message || "فشل تفعيل الوصول إلى Google Drive لحسابك الرئيسي.", "error");
      }
      return null;
    } finally {
      setIsDriveLoading(false);
    }
  };

  const refreshDriveFiles = async (tokenString?: string) => {
    const activeToken = tokenString || googleDriveToken || getCachedToken();
    if (!activeToken) return;
    setIsDriveLoading(true);
    try {
      const folderId = await findOrCreateFolder(activeToken);
      setDriveFolderId(folderId);
      const files = await listDriveBackups(activeToken, folderId);
      setGoogleDriveBackups(files);
    } catch (err: any) {
      console.error("Error listing backups on Google Drive:", err);
      if (err?.message?.includes("401") || !getCachedToken()) {
        setGoogleDriveToken(null);
        setGoogleDriveBackups([]);
      } else {
        showNotification(`فشل جلب قائمة نسخ Google Drive: ${err?.message || err}`, "error");
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleUploadToDrive = async () => {
    const activeToken = await ensurePrimaryDriveToken();
    if (!activeToken) return;

    let activeFolderId = driveFolderId;
    setIsDriveBackingUp(true);
    try {
      if (!activeFolderId) {
        activeFolderId = await findOrCreateFolder(activeToken);
        setDriveFolderId(activeFolderId);
      }

      const backup: BackupData = {
        timestamp: new Date().toISOString(),
        settings: exportSelection.settings ? settings : undefined,
        tickets: exportSelection.tickets ? tickets : undefined,
        customers: exportSelection.customers ? customers : undefined,
        users: exportSelection.users ? users : undefined,
      };

      await uploadBackupToDrive(activeToken, backup, activeFolderId);
      showNotification("تم رفع النسخة الاحتياطية بنجاح إلى Google Drive في حسابك الرئيسي!", "success");
      await refreshDriveFiles(activeToken);
    } catch (err: any) {
      console.error("Error uploading to Google Drive:", err);
      showNotification(`فشل رفع النسخة الاحتياطية: ${err.message || err}`, "error");
      if (!getCachedToken()) {
        setGoogleDriveToken(null);
        setGoogleDriveBackups([]);
      }
    } finally {
      setIsDriveBackingUp(false);
    }
  };

  const executeDriveRestore = async (fileId: string) => {
    const activeToken = await ensurePrimaryDriveToken();
    if (!activeToken) return;

    setIsDriveRestoring(true);
    try {
      const rawParsed = await downloadDriveBackup(activeToken, fileId);
      const parsed = normalizeBackupData(rawParsed) as BackupData;
      if (!parsed || (!parsed.settings && !parsed.tickets && !parsed.customers)) {
        throw new Error("بيانات النسخة الاحتياطية فارغة أو غير صالحة");
      }

      await restoreAccountBackup({
        settings: cloudRestoreSelection.settings && parsed.settings ? parsed.settings : undefined,
        tickets: cloudRestoreSelection.tickets && Array.isArray(parsed.tickets) ? parsed.tickets : undefined,
        customers: cloudRestoreSelection.customers && Array.isArray(parsed.customers) ? parsed.customers : undefined,
        mode: "OVERWRITE",
      });

      setShowRestoreSuccessModal(true);
      setTimeout(() => setShowRestoreSuccessModal(false), 5000);
      showNotification("تمت استعادة البيانات من Google Drive وحفظها في حسابك بنجاح!", "success");
    } catch (err: any) {
      console.error("Restore from Google Drive error:", err);
      showNotification(`فشل استرجاع النسخة: ${err.message || err}`, "error");
      if (!getCachedToken()) {
        setGoogleDriveToken(null);
        setGoogleDriveBackups([]);
      }
    } finally {
      setIsDriveRestoring(false);
      setShowDriveRestoreModal(null);
    }
  };

  const handleDeleteDriveBackup = async (fileId: string) => {
    const activeToken = await ensurePrimaryDriveToken();
    if (!activeToken) return;

    const confirmed = window.confirm("هل أنت متأكد من رغبتك في حذف هذا الملف الاحتياطي نهائياً من Google Drive؟");
    if (!confirmed) return;

    try {
      setIsDriveLoading(true);
      await deleteDriveBackup(activeToken, fileId);
      showNotification("تم حذف النسخة الاحتياطية من Google Drive بنجاح.", "success");
      await refreshDriveFiles(activeToken);
    } catch (err: any) {
      console.error("Delete GDrive backup error:", err);
      showNotification(`خطأ في الحذف: ${err.message || err}`, "error");
      if (!getCachedToken()) {
        setGoogleDriveToken(null);
        setGoogleDriveBackups([]);
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleBackup = () => {
    const backup: BackupData = {
      timestamp: new Date().toISOString(),
      settings: exportSelection.settings ? settings : undefined,
      tickets: exportSelection.tickets ? tickets : undefined,
      customers: exportSelection.customers ? customers : undefined,
      users: exportSelection.users ? users : undefined,
    };
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(backup, null, 2));
    const downloadAnchorNode = document.createElement("a");
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute(
      "download",
      `repair_pro_backup_${new Date().toISOString().split("T")[0]}.json`,
    );
    document.body.appendChild(downloadAnchorNode);
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string;
        const rawParsed = JSON.parse(content);
        const parsed = normalizeBackupData(rawParsed) as BackupData;
        if (!parsed.settings && !parsed.tickets && !parsed.customers) {
          showNotification("الملف لا يحتوي على بيانات صالحة للاستعادة.", "error");
          return;
        }
        setImportData(parsed);
      } catch (err) {
        showNotification("فشل قراءة ملف النسخة الاحتياطية. تأكد من صحة الملف.", "error");
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const handleConfirmRestore = async () => {
    if (!importData) return;

    // Take safety snapshot of current state before restore!
    try {
      const currentBackup: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      await saveSnapshot(currentBackup, "RESTORE_SAFETY", "لقطة أمان تلقائية قبل استعادة البيانات");
    } catch (e) {
      console.error("Failed saving safety snapshot before restore:", e);
    }

    try {
      let targetSettings: StoreSettings | undefined;
      let targetTickets: Ticket[] | undefined;
      let targetCustomers: Customer[] | undefined;

      if (restoreMode === 'OVERWRITE') {
        if (importSelection.settings && importData.settings) {
          targetSettings = importData.settings;
        }
        if (importSelection.tickets && Array.isArray(importData.tickets)) {
          targetTickets = importData.tickets;
        }
        if (importSelection.customers && Array.isArray(importData.customers)) {
          targetCustomers = importData.customers;
        }
      } else {
        if (importSelection.settings && importData.settings) {
          targetSettings = { ...settings, ...importData.settings };
        }
        if (importSelection.tickets && Array.isArray(importData.tickets)) {
          const existingIds = new Set(tickets.map(t => t.id));
          const newTickets = importData.tickets.filter(t => !existingIds.has(t.id));
          targetTickets = [...tickets, ...newTickets];
        }
        if (importSelection.customers && Array.isArray(importData.customers)) {
          const existingIds = new Set(customers.map(c => c.id));
          const existingPhones = new Set(customers.map(c => c.phone));
          const newCustomers = importData.customers.filter(c => !existingIds.has(c.id) && !existingPhones.has(c.phone));
          targetCustomers = [...customers, ...newCustomers];
        }
      }

      await restoreAccountBackup({
        settings: targetSettings,
        tickets: targetTickets,
        customers: targetCustomers,
        mode: restoreMode,
      });

      setImportData(null);
      setShowRestoreSuccess(true);
      showNotification("تمت استعادة البيانات وحفظها في حسابك بنجاح!", "success");
      await fetchSnapshots();
    } catch (err: any) {
      showNotification(`فشلت عملية الاستعادة: ${err?.message || err}`, "error");
    }
  };

  const handleRestoreSnapshot = async (snapshot: BackupSnapshot) => {
    if (!snapshot?.data) return;

    // Safety snapshot of current state before restore
    try {
      const currentBackup: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      await saveSnapshot(currentBackup, "RESTORE_SAFETY", `لقطة أمان قبل الاستعادة من لقطة (${new Date(snapshot.timestamp).toLocaleDateString('ar-EG')})`);
    } catch (e) {
      console.error("Failed saving safety snapshot:", e);
    }

    try {
      const data = normalizeBackupData(snapshot.data);
      await restoreAccountBackup({
        settings: data.settings ? data.settings : undefined,
        tickets: Array.isArray(data.tickets) ? data.tickets : undefined,
        customers: Array.isArray(data.customers) ? data.customers : undefined,
        mode: "OVERWRITE",
      });

      showNotification("تمت استعادة البيانات من اللقطة المحلية وحفظها بنجاح!", "success");
      setSnapshotToRestore(null);
      await fetchSnapshots();
    } catch (err: any) {
      showNotification(`فشلت استعادة اللقطة: ${err?.message || err}`, "error");
    }
  };

  const requestReset = (type: ResetType) => {
    setResetConfirmation(type);
  };

  const executeReset = () => {
    if (resetConfirmation === "TICKETS") {
      setTickets([]);
      localStorage.setItem("repair_tickets", JSON.stringify([]));
      showNotification("تم حذف جميع التذاكر بنجاح.", "success");
    } else if (resetConfirmation === "CUSTOMERS") {
      setCustomers([]);
      localStorage.setItem("repair_customers", JSON.stringify([]));
      showNotification("تم حذف جميع العملاء والمرافقين بنجاح.", "success");
    } else if (resetConfirmation === "ALL") {
      localStorage.clear();
      window.location.reload();
      return;
    }
    setResetConfirmation(null);
  };

  const MarginStepper = ({
    value,
    onChange,
  }: {
    value: number;
    onChange: (val: number) => void;
  }) => (
    <div className="flex items-center bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-600 shadow-sm overflow-hidden">
      <button
        onClick={() => onChange(Math.max(0, value - 1))}
        className="w-10 h-10 flex items-center justify-center bg-gray-50 dark:bg-slate-700 hover:bg-gray-100 dark:hover:bg-slate-600 border-l border-gray-200 dark:border-slate-600 text-gray-500 transition-colors"
      >
        <Minus size={16} />
      </button>
      <div className="w-16 h-10 flex items-center justify-center relative bg-white dark:bg-slate-800">
        <span className="font-bold text-gray-900 dark:text-white text-lg">
          {value}
        </span>
        <span className="text-[10px] text-gray-400 absolute bottom-0.5 right-1">
          mm
        </span>
      </div>
      <button
        onClick={() => onChange(value + 1)}
        className="w-10 h-10 flex items-center justify-center bg-cyan-50 dark:bg-cyan-900/20 hover:bg-cyan-100 dark:hover:bg-cyan-900/40 border-r border-gray-200 dark:border-slate-600 text-cyan-600 dark:text-cyan-400 transition-colors"
      >
        <Plus size={16} />
      </button>
    </div>
  );

  // If settings is encrypted with PIN and not yet unlocked in this session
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
            صفحة الإعدادات مشفرة ومحمية
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mb-6 leading-relaxed max-w-sm mx-auto">
            تم تشفير وقفل صفحة الإعدادات لحماية إعدادات المتجر وبيانات النظام الحساسة. يرجى إدخال رمز الأمان السري للمتابعة.
          </p>

          {/* Form */}
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handleUnlockSettings();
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
              <span>فتح قفل الإعدادات</span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-gray-100 dark:border-slate-700/80 text-[11px] text-gray-400 dark:text-gray-500 leading-relaxed">
            <span>رمز الأمان موحد لحماية الإعدادات ولوحة التحكم الإحصائية</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-10">
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-white">
            {hideOtherTabs && activeTab === "BACKUP" ? "النسخ الاحتياطي والاستعادة" : "الإعدادات"}
          </h2>
          <p className="text-gray-500 dark:text-gray-400 text-sm">
            {hideOtherTabs && activeTab === "BACKUP" 
              ? "مزامنة قاعدة البيانات السحابية، تحميل النسخ الاحتياطية وتأمين بيانات المتجر" 
              : "تخصيص المظهر، المعلومات، والطباعة"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isLockConfigured && (
            <button
              type="button"
              onClick={handleLockSettings}
              className="group flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500/10 hover:bg-rose-500 text-amber-700 dark:text-amber-300 hover:text-white border border-amber-500/30 hover:border-rose-500 font-bold text-xs shadow-2xs hover:shadow-md transition-all cursor-pointer active:scale-95"
              title="قفل صفحة الإعدادات فورياً وحجب البيانات (Alt + L)"
            >
              <Lock size={14} className="text-amber-500 group-hover:text-white transition-transform group-hover:scale-110" />
              <span>قفل الإعدادات الآن</span>
              <kbd className="hidden sm:inline-block text-[9px] font-mono font-bold bg-white/40 dark:bg-slate-800/40 px-1 py-0.5 rounded border border-amber-300/40">Alt+L</kbd>
            </button>
          )}

          <button
            onClick={handleSave}
            className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-lg shadow-primary-500/30 transition-all cursor-pointer active:scale-95"
          >
            <Save size={18} />
            {isSaved ? "تم الحفظ!" : "حفظ التغييرات"}
          </button>
        </div>
      </div>
      
      {!hideOtherTabs && (
        <div className="flex gap-4 border-b border-gray-200 dark:border-slate-700 mb-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab("GENERAL")}
            className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "GENERAL" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
          >
            <Building size={18} />
            الإعدادات العامة
          </button>
          {currentUser.role === "ADMIN" && (
            <button
              onClick={() => setActiveTab("USERS")}
              className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "USERS" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
            >
              <Users size={18} />
              حساب Google
            </button>
          )}
          <button
            onClick={() => setActiveTab("WHATSAPP")}
            className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "WHATSAPP" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
          >
            <MessageCircle size={18} />
            إعدادات واتساب
          </button>
          <button
            onClick={() => setActiveTab("TAX")}
            className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "TAX" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
          >
            <Calculator size={18} />
            إعدادات الضريبة
          </button>
          <button
            onClick={() => setActiveTab("PRINTING")}
            className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "PRINTING" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
          >
            <Printer size={18} />
            إعدادات الطباعة
          </button>
          <button
            onClick={() => setActiveTab("API_KEYS")}
            className={`pb-3 px-2 text-sm font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === "API_KEYS" ? "text-primary-600 border-b-2 border-primary-600" : "text-gray-500 hover:text-gray-700 dark:text-gray-400"}`}
          >
            <Key size={18} />
            ربط الخدمات و API Keys
          </button>
        </div>
      )}
      {activeTab === "USERS" && currentUser.role === "ADMIN" ? (
        <UserManagement
          users={users}
          setUsers={setUsers}
          currentUser={currentUser}
        />
      ) : activeTab === "WHATSAPP" ? (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-gradient-to-r from-indigo-50/50 to-blue-50/50 dark:from-indigo-950/20 dark:to-blue-950/20 border border-indigo-100 dark:border-indigo-800/30 rounded-2xl p-6">
            <div className="mb-4">
              <h3 className="text-indigo-800 dark:text-indigo-300 font-extrabold text-base flex items-center gap-2">
                <Sparkles size={20} className="text-indigo-500 animate-pulse text-right" />
                دليل المتغيرات الذكية والرموز لرسائل الواتساب
              </h3>
              <p className="text-xs text-indigo-650 dark:text-indigo-400 mt-1 leading-relaxed">
                استخدم هذه الرموز الذكية داخل حقول نصوص الرسائل أدناه لتخصيص بيانات العميل والجهاز تلقائياً عند الإرسال. <strong className="text-indigo-600 dark:text-indigo-300">انقر على أي كرت لنسخ الرمز الذكي مباشرة</strong> ولصقه في قالب الرسائل.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {[
                { tag: "{customerName}", title: "اسم العميل", desc: "الاسم الكامل للعميل وتلقائياً يُعرض", placeholder: "محمد أحمد" },
                { tag: "{ticketId}", title: "رقم التذكرة", desc: "الرقم التعريفي الفريد للتذكرة المحددة", placeholder: "T-1025" },
                { tag: "{deviceType}", title: "نوع الجهاز", desc: "نوع الجهاز المسجّل بالصيانة", placeholder: "هاتف محمول" },
                { tag: "{deviceBrand}", title: "ماركة الجهاز", desc: "الشركة المصنعة للجهاز", placeholder: "Apple" },
                { tag: "{deviceModel}", title: "موديل الجهاز", desc: "رقم ومسمى الموديل التفصيلي", placeholder: "iPhone 15 Pro Max" },
                { tag: "{status}", title: "حالة التذكرة (مع رمز)", desc: "الحالة الحالية مع رمز تعبيري (أيقونة) مميز", placeholder: "جاهز للاستلام ✨" },
                { tag: "{statusSimple}", title: "حالة التذكرة (مبسط)", desc: "مسمى حالة التذكرة كنص مبسط بدون أيقونات", placeholder: "جاهز" },
                { tag: "{cost}", title: "التكلفة (totalCost)", desc: "التكلفة الكلية المقدرة للصيانة وقطع الغيار", placeholder: "150.00" },
                { tag: "{paid}", title: "المبلغ المدفوع", desc: "الدفعة المقدمة أو العربون المستلم", placeholder: "50.00" },
                { tag: "{discount}", title: "قيمة الخصم", desc: "قيمة التخفيض الممنوحة على التذكرة", placeholder: "10.00" },
                { tag: "{remaining}", title: "المبلغ المتبقي", desc: "المبلغ المتبقي للتحصيل والواجب دفعه", placeholder: "90.00" },
                { tag: "{issueDescription}", title: "وصف العطل", desc: "شرح للمشكلة المراد صيانتها بالجهاز", placeholder: "كسر في زجاج الشاشة الخلفية" },
                { tag: "{storeName}", title: "اسم المحل/المركز", desc: "اسم المتجر المسجل في إعداداتك العامة", placeholder: formData?.name || "مركز الصيانة الذهبي" },
                { tag: "{storeAddress}", title: "عنوان المحل", desc: "موقع وعنوان مركز الصيانة الخاص بك", placeholder: formData?.address || "الرياض، حي العليا" },
                { tag: "{date}", title: "تاريخ التذكرة", desc: "تاريخ تسجيل واستلام الجهاز بالمركز", placeholder: new Date().toLocaleDateString("ar-EG") },
                { tag: "{approvalLink}", title: "رابط الموافقة والاعتماد", desc: "بوابة إلكترونية مخصصة للتوقيع الرقمي والموافقة", placeholder: `${window.location.origin}/#/ap/...` },
              ].map((item) => {
                const isCopied = copiedTag === item.tag;
                return (
                  <div
                    key={item.tag}
                    onClick={() => handleCopyTag(item.tag)}
                    className={`p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between text-right relative select-none ${
                      isCopied 
                        ? "bg-indigo-500/10 border-indigo-500/40 shadow-sm" 
                        : "bg-white dark:bg-slate-800 border-gray-100 dark:border-slate-700/60 hover:border-indigo-300 dark:hover:border-indigo-600/50 hover:shadow-sm"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-extrabold text-[11px] text-gray-800 dark:text-gray-100">
                        {item.title}
                      </span>
                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold transition-all ${
                        isCopied 
                          ? "bg-indigo-500 text-white" 
                          : "bg-indigo-50 dark:bg-slate-700/60 text-indigo-600 dark:text-indigo-300"
                      }`}>
                        {isCopied ? "تم النسخ" : item.tag}
                      </span>
                    </div>
                    <p className="text-[10px] text-gray-400 dark:text-gray-400 mt-1 leading-snug">
                      {item.desc}
                    </p>
                    <div className="border-t border-gray-50 dark:border-slate-700/30 mt-2 pt-1.5 flex items-center justify-between">
                      <span className="text-[9px] text-gray-300 dark:text-gray-500">مظهر القيمة المستبدلة:</span>
                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 font-mono truncate max-w-[150px]">
                        {item.placeholder}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-blue-200 dark:hover:border-blue-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                  <MessageSquare size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة التحديث العامة
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    تستخدم عند إرسال تحديث يدوي
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.generalMessage}
                  onChange={(e) =>
                    handleWhatsAppChange("generalMessage", e.target.value)
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-orange-200 dark:hover:border-orange-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-600 flex items-center justify-center">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    قالب الإيصال الإلكتروني
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    يتم إرساله عند إنشاء تذكرة جديدة
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.receiptMessage}
                  onChange={(e) =>
                    handleWhatsAppChange("receiptMessage", e.target.value)
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-green-200 dark:hover:border-green-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 flex items-center justify-center">
                  <CheckCircle size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة "تم الإصلاح"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    إشعار جاهزية الجهاز للاستلام
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.statusCompletedMessage}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "statusCompletedMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-green-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-purple-200 dark:hover:border-purple-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 flex items-center justify-center">
                  <Gift size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة الشكر "تم التسليم"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    تلقائي عند تسليم الجهاز للعميل
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.statusDeliveredMessage}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "statusDeliveredMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-purple-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-indigo-200 dark:hover:border-indigo-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center">
                  <ClockIcon size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة "انتظار موافقة العميل"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    عند طلب الموافقة على تكلفة الصيانة
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.waitingApprovalMessage}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "waitingApprovalMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-indigo-200 dark:hover:border-indigo-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
                  <Search size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة "كشف وإصلاح من الشركة"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    عند اختيار حالة التذكرة: كشف وإصلاح من الشركة
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.companyInspectionMessage || ""}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "companyInspectionMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-red-200 dark:hover:border-red-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 flex items-center justify-center">
                  <RotateCcw size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة "تم إلغاء الإصلاح من الشركة وجاري الاستلام"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    عند اختيار حالة التذكرة: تم إلغاء الإصلاح من الشركة وجاري الاستلام
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.companyCancelledReceivingMessage || ""}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "companyCancelledReceivingMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-red-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-rose-200 dark:hover:border-rose-700 transition-colors">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-900/30 text-rose-600 flex items-center justify-center">
                  <AlertCircle size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة "إلغاء الصيانة / الجهاز ملغي"
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    عند تصنيف الجهاز كملغي أو مسترجع بدون إصلاح
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.statusCancelledMessage || ""}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "statusCancelledMessage",
                      e.target.value,
                    )
                  }
                  rows={5}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-rose-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-cyan-200 dark:hover:border-cyan-700 transition-colors lg:col-span-1">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-cyan-100 dark:bg-cyan-900/30 text-cyan-600 flex items-center justify-center">
                  <UserIcon size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    رسالة التواصل المباشر
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    عند الضغط على أيقونة واتساب في قائمة العملاء
                  </p>
                </div>
              </div>
              <div className="p-5">
                <textarea
                  value={formData.whatsappTemplates?.customerContactMessage}
                  onChange={(e) =>
                    handleWhatsAppChange(
                      "customerContactMessage",
                      e.target.value,
                    )
                  }
                  rows={3}
                  className="w-full p-4 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-cyan-500 outline-none resize-none text-sm text-gray-900 dark:text-white transition-all focus:bg-white dark:focus:bg-slate-600"
                />
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "TAX" ? (
        <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-emerald-100 dark:border-emerald-900/30 animate-fade-in max-w-4xl mx-auto">
          <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-6 flex items-center gap-2">
            <Calculator size={20} className="text-emerald-500" />
            إعدادات الفاتورة الضريبية (ZATCA)
          </h3>
          <div className="space-y-6">
            <button
              onClick={() =>
                handleTaxChange("enabled", !formData.taxSettings?.enabled)
              }
              className={`flex items-center gap-2 text-sm font-medium w-full p-4 rounded-xl border-2 transition-all mb-4 ${formData.taxSettings?.enabled ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 text-emerald-700 dark:text-emerald-300" : "bg-gray-50 dark:bg-slate-700/50 border-gray-200 dark:border-slate-600 text-gray-500"}`}
            >
              <div
                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${formData.taxSettings?.enabled ? "border-emerald-500 bg-emerald-500 text-white" : "border-gray-400"}`}
              >
                {formData.taxSettings?.enabled && (
                  <Check size={14} strokeWidth={3} />
                )}
              </div>
              <span className="text-lg">تفعيل حساب الضريبة المضافة (VAT)</span>
            </button>
            <div
              className={`p-6 bg-gray-50 dark:bg-slate-700/30 rounded-2xl border border-gray-100 dark:border-slate-600 transition-all ${!formData.taxSettings?.enabled ? "opacity-50 pointer-events-none grayscale" : ""}`}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
                    الرقم الضريبي (VAT ID)
                  </label>
                  <div className="relative">
                    <FileText
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                      size={18}
                    />
                    <input
                      type="text"
                      value={formData.taxSettings?.taxNumber || ""}
                      onChange={(e) =>
                        handleTaxChange("taxNumber", e.target.value)
                      }
                      placeholder="مثال: 300000000000003"
                      className="w-full pr-10 pl-4 py-3 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-gray-900 dark:text-white bg-white dark:bg-slate-800 transition-shadow"
                    />
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    يجب أن يتكون من 15 رقماً ويبدأ وينتهي بـ 3
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-300 mb-2">
                    نسبة الضريبة (%)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      value={formData.taxSettings?.taxRate || 15}
                      onChange={(e) =>
                        handleTaxChange("taxRate", parseFloat(e.target.value))
                      }
                      className="w-full pl-10 pr-4 py-3 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none text-gray-900 dark:text-white bg-white dark:bg-slate-800 transition-shadow"
                    />
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500 font-bold">
                      %
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1">
                    النسبة القياسية في السعودية هي 15%
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "PRINTING" ? (
        <div className="max-w-[1400px] mx-auto space-y-8 animate-fade-in text-right" dir="rtl">
          {/* Header Section */}
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-100 dark:border-slate-700/60 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold text-gray-900 dark:text-white flex items-center gap-3">
                <span className="p-2.5 rounded-2xl bg-cyan-50 dark:bg-cyan-900/30 text-cyan-500 dark:text-cyan-400 block shrink-0">
                  <Printer size={24} />
                </span>
                إعدادات طباعة الفواتير والإيصالات
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 mr-1 pr-12">
                قم بتخصيص مقاس ورق الطباعة وهوامش المستندات والبيانات التي تظهر لعملائك في إيصالات الصيانة.
              </p>
            </div>
            
            <button
              onClick={handlePreviewPrint}
              className="relative overflow-hidden group flex items-center justify-center gap-2 text-sm font-extrabold text-white bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-600 hover:to-indigo-700 px-6 py-3 rounded-2xl transition-all duration-300 shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 transform hover:-translate-y-0.5 shrink-0"
            >
              <Eye size={18} />
              <span>معاينة إيصال تجريبي</span>
            </button>
          </div>

          {/* Paper Size Selector Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <button
              onClick={() => handlePrintSettingChange("paperSize", "THERMAL")}
              className={`group relative p-8 rounded-3xl border-2 transition-all duration-300 text-right flex flex-col sm:flex-row items-center sm:items-start gap-6 
                ${formData.printSettings?.paperSize === "THERMAL" 
                  ? "border-cyan-500 bg-gradient-to-br from-cyan-50/60 to-white dark:from-cyan-950/20 dark:to-slate-800 shadow-xl shadow-cyan-100/50 dark:shadow-none scale-[1.01]" 
                  : "border-gray-200 dark:border-slate-700 hover:border-cyan-300 bg-white dark:bg-slate-800"
                }`}
            >
              {formData.printSettings?.paperSize === "THERMAL" && (
                <div className="absolute top-4 left-4 bg-cyan-500 text-white p-1 rounded-full animate-scale-in">
                  <Check size={16} strokeWidth={3} />
                </div>
              )}
              <div
                className={`w-18 h-18 rounded-2xl flex items-center justify-center transition-all shrink-0 duration-300 
                  ${formData.printSettings?.paperSize === "THERMAL" 
                    ? "bg-cyan-500 text-white shadow-lg shadow-cyan-500/30 scale-110" 
                    : "bg-gray-100 dark:bg-slate-700 text-gray-400 group-hover:bg-cyan-100 dark:group-hover:bg-slate-700 group-hover:text-cyan-500"
                  }`}
              >
                <Printer size={36} />
              </div>
              <div>
                <h3
                  className={`font-black text-lg mb-1.5 transition-colors ${formData.printSettings?.paperSize === "THERMAL" ? "text-cyan-900 dark:text-cyan-300" : "text-gray-800 dark:text-white"}`}
                >
                  طابعة إيصالات حرارية (Thermal 80mm)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm">
                  مصمم خصيصاً لطابعات الفواتير الفورية كطابعات الكاشير مقاس 80 ملم. يقلل من المساحات الفارغة للحفاظ على استهلاك الورق.
                </p>
              </div>
            </button>

            <button
              onClick={() => handlePrintSettingChange("paperSize", "A4")}
              className={`group relative p-8 rounded-3xl border-2 transition-all duration-300 text-right flex flex-col sm:flex-row items-center sm:items-start gap-6 
                ${formData.printSettings?.paperSize === "A4" 
                  ? "border-indigo-500 bg-gradient-to-br from-indigo-50/60 to-white dark:from-indigo-950/20 dark:to-slate-800 shadow-xl shadow-indigo-100/50 dark:shadow-none scale-[1.01]" 
                  : "border-gray-200 dark:border-slate-700 hover:border-indigo-300 bg-white dark:bg-slate-800"
                }`}
            >
              {formData.printSettings?.paperSize === "A4" && (
                <div className="absolute top-4 left-4 bg-indigo-500 text-white p-1 rounded-full animate-scale-in">
                  <Check size={16} strokeWidth={3} />
                </div>
              )}
              <div
                className={`w-18 h-18 rounded-2xl flex items-center justify-center transition-all shrink-0 duration-300 
                  ${formData.printSettings?.paperSize === "A4" 
                    ? "bg-indigo-500 text-white shadow-lg shadow-indigo-500/30 scale-110" 
                    : "bg-gray-100 dark:bg-slate-700 text-gray-400 group-hover:bg-indigo-100 dark:group-hover:bg-slate-700 group-hover:text-indigo-500"
                  }`}
              >
                <FileText size={36} />
              </div>
              <div>
                <h3
                  className={`font-black text-lg mb-1.5 transition-colors ${formData.printSettings?.paperSize === "A4" ? "text-indigo-900 dark:text-indigo-300" : "text-gray-800 dark:text-white"}`}
                >
                  ورق قياسي كامل (A4)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm">
                  مناسب للمؤسسات والشركات التي تطبع على أوراق A4 الكبيرة الرسمية، لتظهر كفاتورة متكاملة أو تقرير وجدول أعمال الصيانة.
                </p>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* Column 1: Layout Controls */}
            <div className="space-y-6">
              {/* Layout Card */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700/60 space-y-6">
                <h3 className="text-md font-bold text-gray-800 dark:text-white flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-cyan-100/60 dark:bg-cyan-950 text-cyan-600 dark:text-cyan-400">
                    <Sliders size={18} />
                  </span>
                  تنسيق ترويسة الإيصال
                </h3>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                      مسمى رأس الإيصال المكتوب
                    </label>
                    <div className="relative">
                      <Heading
                        size={16}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                      <input
                        type="text"
                        value={formData.printSettings?.receiptTitle || ""}
                        onChange={(e) =>
                          handlePrintSettingChange("receiptTitle", e.target.value)
                        }
                        placeholder="مثال: فاتورة ضريبية، سند استلام"
                        className="w-full pr-11 pl-4 py-2 bg-gray-50 dark:bg-slate-700/40 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-cyan-500 outline-none text-gray-900 dark:text-white text-xs transition-shadow duration-200"
                      />
                    </div>
                  </div>

                  {/* QR Toggle Button Switcher */}
                  <div className="flex items-center justify-between p-3.5 bg-gray-50 dark:bg-slate-700/30 rounded-2xl border border-gray-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-white dark:bg-slate-800 rounded-xl text-cyan-600 dark:text-cyan-400 shadow-sm border border-gray-100 dark:border-slate-700">
                        <QrCode size={18} />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-gray-800 dark:text-gray-200 block">
                          إظهار رمز الـ QR Code
                        </span>
                        <span className="text-[10px] text-gray-400 block mt-0.5">
                          تضمين رمز استجابة سريعة في ذيل الفاتورة
                        </span>
                      </div>
                    </div>
                    
                    <button
                      onClick={() =>
                        handlePrintSettingChange(
                          "showQrCode",
                          !formData.printSettings?.showQrCode,
                        )
                      }
                      className={`relative w-12 h-6.5 rounded-full p-1 transition-colors duration-300 flex items-center ${formData.printSettings?.showQrCode ? "bg-cyan-500 justify-end" : "bg-gray-300 dark:bg-slate-600 justify-start"}`}
                    >
                      <motion.div 
                        layout 
                        className="w-4.5 h-4.5 bg-white rounded-full shadow-md" 
                      />
                    </button>
                  </div>

                  {/* Interactive QR parameters */}
                  <AnimatePresence>
                    {formData.printSettings?.showQrCode && (
                      <motion.div
                        initial={{ opacity: 0, height: 0, y: -8 }}
                        animate={{ opacity: 1, height: "auto", y: 0 }}
                        exit={{ opacity: 0, height: 0, y: -8 }}
                        className="p-4 bg-slate-50 dark:bg-slate-900/40 border border-cyan-100 dark:border-cyan-950/40 rounded-2xl space-y-4 mt-2 overflow-hidden"
                      >
                        <div>
                          <label className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5 block">
                            العنوان المكتوب فوق رمز الـ QR
                          </label>
                          <input
                            type="text"
                            value={formData.printSettings?.qrTitle || ""}
                            onChange={(e) =>
                              handlePrintSettingChange("qrTitle", e.target.value)
                            }
                            placeholder="مثال: امسح لمتابعة حالة الصيانة"
                            className="w-full px-31.5 py-2.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-cyan-500 text-gray-900 dark:text-white"
                          />
                        </div>

                        <div>
                          <label className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5 block">
                            رابط رمز الـ QR المخصص (اختياري)
                          </label>
                          <input
                            type="url"
                            value={formData.printSettings?.customQrLink || ""}
                            onChange={(e) =>
                              handlePrintSettingChange("customQrLink", e.target.value)
                            }
                            placeholder="مثال: https://mywebsite.com أو {ticketId}"
                            className="w-full px-31.5 py-2.5 bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl text-xs outline-none focus:ring-2 focus:ring-cyan-500 text-gray-900 dark:text-white"
                          />
                          <p className="text-[10px] text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
                            يقبل الرموز الديناميكية مثل <code className="bg-gray-100 dark:bg-slate-800 px-1 py-0.5 rounded text-rose-500 font-mono text-[10px]">{"{ticketId}"}</code> للحصول على رابط تذكرة ديناميكي أو تركه فارغاً للاستمرار بالمعرف الأصلي توماتيكياً.
                          </p>
                        </div>

                        {/* Interactive QR live rendering */}
                        <div className="flex flex-col gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-xl border border-gray-100 dark:border-slate-800">
                          {formData.printSettings?.qrTitle && (
                            <div className="text-center text-[10px] font-black text-cyan-700 dark:text-cyan-400 border-b border-gray-50 dark:border-slate-800/60 pb-1.5 leading-relaxed">
                              {formData.printSettings.qrTitle}
                            </div>
                          )}
                          <div className="flex items-center gap-3">
                            <div className="p-1 px-[5px] bg-slate-50 dark:bg-slate-800 rounded-lg border border-gray-100 dark:border-slate-700 shrink-0">
                              <QrPreviewImage value={formData.printSettings?.customQrLink || "Device-Repair-Pro"} />
                            </div>
                            <div className="overflow-hidden">
                              <span className="text-[9px] font-bold text-gray-400 uppercase block mb-0.5">
                                معاينة فورية للـ QR الموجه
                              </span>
                              <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-mono block truncate max-w-[170px]" dir="ltr">
                                {formData.printSettings?.customQrLink || "Device-Repair-Pro"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              {/* Enhanced Print Margins widget */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700/60 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider flex items-center gap-1.5">
                    <span className="p-1 bg-cyan-50 dark:bg-cyan-950/40 text-cyan-500 rounded">
                      <Sliders size={13} />
                    </span>
                    ضبط هوامش الصفحة (مليميتر)
                  </h3>
                  <button
                    onClick={() => {
                      handlePrintSettingChange("marginTop", 0);
                      handlePrintSettingChange("marginBottom", 0);
                      handlePrintSettingChange("marginLeft", 0);
                      handlePrintSettingChange("marginRight", 0);
                    }}
                    className="text-[10px] text-cyan-600 hover:text-cyan-700 dark:text-cyan-400 dark:hover:text-cyan-300 font-extrabold bg-cyan-50/50 dark:bg-cyan-950/50 px-2 py-1 rounded-md transition-colors"
                  >
                    إعادة الاقتراضي
                  </button>
                </div>

                <div className="flex flex-col items-center gap-3 bg-gray-50/50 dark:bg-slate-900/30 p-5 rounded-2xl border border-gray-100 dark:border-slate-700/60 w-full">
                  <div className="relative">
                    <MarginStepper
                      value={formData.printSettings?.marginTop || 0}
                      onChange={(val) =>
                        handlePrintSettingChange("marginTop", val)
                      }
                    />
                    <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 text-cyan-500 opacity-60">
                      <MoveUp size={15} />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 w-full justify-center">
                    <div className="relative">
                      <MarginStepper
                        value={formData.printSettings?.marginRight || 0}
                        onChange={(val) =>
                          handlePrintSettingChange("marginRight", val)
                        }
                      />
                      <div className="absolute left-1/2 -bottom-5.5 -translate-x-1/2 text-cyan-500 opacity-60">
                        <MoveRight size={15} />
                      </div>
                    </div>

                    {/* Styled Mock Document sheet */}
                    <div className="w-14 h-18 bg-white dark:bg-slate-700 border-2 border-dashed border-cyan-300 dark:border-cyan-800 rounded flex items-center justify-center relative shadow-sm shrink-0">
                      <div className="absolute inset-1 border border-cyan-100 dark:border-cyan-900 bg-cyan-50/50 dark:bg-cyan-950/20 flex items-center justify-center">
                        <Minimize
                          size={14}
                          className="text-cyan-400 opacity-70 animate-pulse"
                        />
                      </div>
                    </div>

                    <div className="relative">
                      <MarginStepper
                        value={formData.printSettings?.marginLeft || 0}
                        onChange={(val) =>
                          handlePrintSettingChange("marginLeft", val)
                        }
                      />
                      <div className="absolute left-1/2 -bottom-5.5 -translate-x-1/2 text-cyan-500 opacity-60">
                        <MoveLeft size={15} />
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-2">
                    <div className="absolute right-full mr-3 top-1/2 -translate-y-1/2 text-cyan-500 opacity-60">
                      <MoveDown size={15} />
                    </div>
                    <MarginStepper
                      value={formData.printSettings?.marginBottom || 0}
                      onChange={(val) =>
                        handlePrintSettingChange("marginBottom", val)
                      }
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Column 2 & 3: Content Customization Toggle Options (large card) */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700/60 lg:col-span-2 space-y-6">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-md font-bold text-gray-800 dark:text-white flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-indigo-100/60 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
                      <Eye size={18} />
                    </span>
                    تخصيص البيانات المعروضة في الإيصال
                  </h3>
                  <p className="text-xs text-gray-400 mt-1">
                    أشر أو ارفع العلامات لتحديد ما يتم عرضه وطباعته لحفظ سرية بعض البيانات.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[
                  {
                    key: "showCustomerInfo",
                    label: "بيانات العميل",
                    desc: "إدراج الاسم ورقم الهاتف الخاص بالعميل في ترويسة الصفحة العامة",
                    icon: UserIcon,
                  },
                  {
                    key: "showDeviceInfo",
                    label: "بيانات الجهاز الأساسية",
                    desc: "عرض نوع الجهاز وموديله ومواصفاته",
                    icon: Laptop,
                  },
                  {
                    key: "showDeviceBrand",
                    label: "ماركة الجهاز المحمول",
                    desc: "عرض مسمى الشركة المصنعة واللوحة أو الماركة التجارية",
                    icon: Tag,
                  },
                  {
                    key: "showAccessories",
                    label: "ملحقات الصيانة المستلمة",
                    desc: "ظهور قائمة الملحقات المستلمة كالشاحن أو العلبة",
                    icon: Plug,
                  },
                  {
                    key: "showProblemDescription",
                    label: "تفاصيل ووصف العطل",
                    desc: "كتابة شكوى العميل وتشخيص المهندس بشكل دقيق في المتن",
                    icon: AlertCircle,
                  },
                  {
                    key: "showFinancials",
                    label: "الإيصال المالي والرسوم",
                    desc: "أرقام وتكاليف الخدمة العامة والقطع والمدفوع لحفظ الحسابات",
                    icon: DollarSign,
                  },
                  {
                    key: "showLogo",
                    label: "شعار المحل/المؤسسة",
                    desc: "عرض الشعار الصوري الخاص بالنشاط في الترويسة الرئيسية",
                    icon: ImageIcon,
                  },
                  {
                    key: "showStoreName",
                    label: "اسم المحل/المؤسسة",
                    desc: "إظهار مسمى المتجر كنص مكتوب في منتصف الترويسة العليا",
                    icon: TypeIcon,
                  },
                  {
                    key: "showTerms",
                    label: "وثيقة الضمان والشروط والأحكام",
                    desc: "ظهور الشروط ومحددات استلام وصيانة الأجهزة في نهاية المستند",
                    icon: FileText,
                  },
                ].map((item) => {
                  const isActive =
                    formData.printSettings?.[
                      item.key as keyof StoreSettings["printSettings"]
                    ];
                  return (
                    <button
                      key={item.key}
                      onClick={() =>
                        handlePrintSettingChange(item.key as any, !isActive)
                      }
                      className={`relative flex items-start gap-4 p-4 rounded-2xl border-2 transition-all duration-300 text-right group ${isActive ? "border-indigo-500 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-sm" : "border-gray-100 dark:border-slate-700 bg-gray-50/50 dark:bg-slate-700/20 hover:border-gray-200 dark:hover:border-slate-600"}`}
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center transition-all duration-300 shrink-0 ${isActive ? "bg-indigo-500 text-white shadow-md shadow-indigo-500/10" : "bg-white dark:bg-slate-800 text-gray-400 group-hover:scale-105"}`}
                      >
                        <item.icon size={19} />
                      </div>
                      <div className="flex-1 mt-0.5">
                        <span
                          className={`block font-extrabold text-sm mb-0.5 ${isActive ? "text-indigo-900 dark:text-indigo-200" : "text-gray-800 dark:text-white"}`}
                        >
                          {item.label}
                        </span>
                        <span
                          className={`text-[10px] block leading-relaxed ${isActive ? "text-indigo-600 dark:text-indigo-400" : "text-gray-400 dark:text-gray-500"}`}
                        >
                          {item.desc}
                        </span>
                      </div>
                      <div
                        className={`w-5.5 h-5.5 rounded-full border-2 flex items-center justify-center transition-colors shrink-0 mt-1 ${isActive ? "border-indigo-500 bg-indigo-500 text-white" : "border-gray-300 dark:border-slate-600"}`}
                      >
                        {isActive && <Check size={11} strokeWidth={4} />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Detailed Custom Texts layout section */}
          <div className="bg-gradient-to-br from-slate-50 to-gray-50 dark:from-slate-800/50 dark:to-slate-900 p-8 rounded-3xl border border-gray-150 dark:border-slate-700/60 space-y-6">
            <div>
              <h3 className="text-md font-bold text-gray-800 dark:text-white flex items-center gap-3">
                <span className="p-2 bg-white dark:bg-slate-800 rounded-xl shadow-sm block text-indigo-500">
                  <Type size={20} />
                </span>
                صياغة وتعديل نصوص الإيصالات الموثقة
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                تخصيص الملاحظات والافتتاحيات والبنود القانونية التي تذيل بها مذكرات الاستلام والتسليم الخاصة بك.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Header Box Text */}
              <div className="bg-white dark:bg-slate-800 rounded-2xl p-1.5 shadow-sm border border-gray-100 dark:border-slate-700/60 group focus-within:border-violet-300 dark:focus-within:border-violet-700/80 transition-all duration-300">
                <div className="p-3 border-b border-gray-50 dark:border-slate-700/60 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-violet-100 dark:bg-violet-900/30 text-violet-600 flex items-center justify-center">
                    <ArrowUp size={16} />
                  </div>
                  <div>
                    <span className="font-extrabold text-xs text-gray-800 dark:text-gray-200 block">
                      نص مستهل رأس الإيصال الأعلى (Header)
                    </span>
                    <span className="text-[9px] text-gray-400 block mt-0.5">
                      يظهر في المطلع العام قبل الشعار وعنوان المؤسسة
                    </span>
                  </div>
                </div>
                <div className="p-2">
                  <textarea
                    value={formData.printSettings?.headerText || ""}
                    onChange={(e) =>
                      handlePrintSettingChange("headerText", e.target.value)
                    }
                    className="w-full p-2.5 bg-transparent border-none outline-none text-xs text-gray-900 dark:text-white resize-none placeholder-gray-400/60 leading-relaxed"
                    rows={3}
                    placeholder="مثال: بسم الله الرحمن الرحيم&#10;شعارنا الفوقي المعتمد للصيانة العالية"
                  />
                </div>
              </div>

              {/* Footer Box Text */}
              <div className="bg-white dark:bg-slate-800 rounded-2xl p-1.5 shadow-sm border border-gray-100 dark:border-slate-700/60 group focus-within:border-pink-300 dark:focus-within:border-pink-700/80 transition-all duration-300">
                <div className="p-3 border-b border-gray-50 dark:border-slate-700/60 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-pink-100 dark:bg-pink-900/30 text-pink-600 flex items-center justify-center">
                    <ArrowDown size={16} />
                  </div>
                  <div>
                    <span className="font-extrabold text-xs text-gray-800 dark:text-gray-200 block">
                      نص تذييل الإيصال الأسفل (Footer)
                    </span>
                    <span className="text-[9px] text-gray-400 block mt-0.5">
                      ملاحظة شكر وترحيب لعملائك تظهر تحت الباركود مباشرة
                    </span>
                  </div>
                </div>
                <div className="p-2">
                  <textarea
                    value={formData.printSettings?.footerText || ""}
                    onChange={(e) =>
                      handlePrintSettingChange("footerText", e.target.value)
                    }
                    className="w-full p-2.5 bg-transparent border-none outline-none text-xs text-gray-900 dark:text-white resize-none placeholder-gray-400/60 leading-relaxed"
                    rows={3}
                    placeholder="مثال: شكراً لاختياركم خدماتنا المميزة&#10;نتطلع دائماً لخدمتكم وإرضائكم بالضمان الكامل."
                  />
                </div>
              </div>

              {/* Terms and Conditions detailed area */}
              <div className="md:col-span-2 bg-white dark:bg-slate-800 rounded-2xl p-1.5 shadow-sm border border-gray-100 dark:border-slate-700/60 group focus-within:border-indigo-300 dark:focus-within:border-indigo-700 transition-all duration-300">
                <div className="p-4 border-b border-gray-50 dark:border-slate-700/10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8.5 h-8.5 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <AlignJustify size={16} />
                    </div>
                    <div>
                      <span className="font-extrabold text-sm text-gray-800 dark:text-gray-100 block">
                        وثيقة الشروط والأحكام ووثيقة الصيانة واستلام الأجهزة والضمان القانوني
                      </span>
                      <span className="text-[10px] text-gray-400 block mt-0.5">
                        البنود والاتفاقيات المصاحبة لعملية التسليم والاستقبال متضمنة حقوق الطرفين ومقتضيات الصيانة.
                      </span>
                    </div>
                  </div>
                  <div className="text-[10px] font-bold text-indigo-600 bg-indigo-50 dark:bg-indigo-950 px-2.5 py-1 rounded-md">
                    يدعم السطور المتعددة
                  </div>
                </div>
                <div className="p-3">
                  <textarea
                    value={formData.termsAndConditions}
                    onChange={(e) =>
                      handleChange("termsAndConditions", e.target.value)
                    }
                    className="w-full p-3 bg-transparent border-none outline-none text-xs text-gray-900 dark:text-white resize-none placeholder-gray-400/50 leading-relaxed focus:ring-0"
                    rows={8}
                    placeholder="قم بكتابة البنود بالتفصيل هنا، مثال:&#10;1. المحل غير مسؤول عن الأجهزة التي لا يستلمها أصحابها بعد مرور 30 يوماً من جاهزيتها.&#10;2. الضمان يسري فقط على القطع التي تم استبدالها من قبلنا ولا يشمل الكسور أو سوء الاستعمال البدني."
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "API_KEYS" ? (
        <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
          {/* Main Title Banner */}
          <div className="bg-gradient-to-r from-indigo-600 via-indigo-700 to-blue-700 rounded-3xl p-6 text-white shadow-lg relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px]"></div>
            <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-md px-3 py-1 rounded-full text-xs font-bold mb-2 border border-white/20">
                  <Key size={14} className="text-amber-300" />
                  <span>إعدادات مفاتيح الربط البرمجي (API Keys)</span>
                </div>
                <h3 className="text-xl font-extrabold">ربط الخدمات والذكاء الاصطناعي والـ Webhooks</h3>
                <p className="text-indigo-100 text-xs mt-1 max-w-xl leading-relaxed">
                  ربط المركز بمفتاح Google Gemini AI لتفعيل التشخيص الذكي وصياغة الردود، إضافة لمفاتيح بوابات رسائل الواتساب والـ Webhooks التلقائية.
                </p>
              </div>
              <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/20 shrink-0">
                <ShieldCheck size={28} className="text-emerald-300" />
                <div className="text-right">
                  <span className="text-xs font-bold block">تشفير محلي آمن</span>
                  <span className="text-[10px] text-indigo-200 block">تُحفظ المفاتيح في ذاكرة متجرك</span>
                </div>
              </div>
            </div>
          </div>

          {/* Section 1: Gemini AI Cloud Engine */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-gray-100 dark:border-slate-700 shadow-sm space-y-5">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-700 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
                  <Sparkles size={22} />
                </div>
                <div>
                  <h4 className="font-extrabold text-gray-800 dark:text-white text-base flex items-center gap-2">
                    محرك الذكاء الاصطناعي Google Gemini AI
                    <span className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <CheckCircle2 size={12} />
                      مفعّل سحابياً وجاهز للعمل
                    </span>
                  </h4>
                  <p className="text-xs text-gray-400 mt-0.5">
                    مدمج بالكامل في الخادم لتشخيص الأعطال، فحص الصور بالميكروسكوب، صياغة تقارير الفنيين، والردود الذكية.
                  </p>
                </div>
              </div>

              {/* Gemini Toggle */}
              <button
                type="button"
                onClick={() => handleApiKeyChange("enableGeminiAi", !formData.apiKeys?.enableGeminiAi)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  formData.apiKeys?.enableGeminiAi
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "bg-gray-100 dark:bg-slate-700 text-gray-500"
                }`}
              >
                <span>{formData.apiKeys?.enableGeminiAi ? "مفعل" : "معطل"}</span>
              </button>
            </div>

            <div className="space-y-4">
              {/* Features summary grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 rounded-2xl">
                  <div className="flex items-center gap-2 text-indigo-700 dark:text-indigo-300 font-bold text-xs mb-1">
                    <Wrench size={14} />
                    <span>تشخيص الأعطال الذكي</span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    تحليل أعطال البوردات ومسارات الطاقة واقتراح القطع البديلة وتنبيهات الأمان.
                  </p>
                </div>

                <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-100 dark:border-emerald-900/50 rounded-2xl">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold text-xs mb-1">
                    <Sparkles size={14} />
                    <span>فحص الأضرار بالصور</span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    معاينة صور الأجهزة واكتشاف الكسور، انحناءات الشاسيه، وآثار السوائل والتفحم.
                  </p>
                </div>

                <div className="p-3 bg-amber-50/60 dark:bg-amber-950/30 border border-amber-100 dark:border-amber-900/50 rounded-2xl">
                  <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs mb-1">
                    <MessageSquare size={14} />
                    <span>المساعد الفني Smart AI</span>
                  </div>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
                    محادثة فورية للإجابة على أصعب استفسارات الفنيين وصياغة رسائل الواتساب.
                  </p>
                </div>
              </div>

              {/* Action Buttons & Test Status */}
              <div className="flex items-center justify-between gap-3 pt-1 flex-wrap">
                <button
                  type="button"
                  onClick={testGeminiApiKey}
                  disabled={geminiTestStatus === 'testing'}
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-md shadow-indigo-500/20 active:scale-95 cursor-pointer"
                >
                  {geminiTestStatus === 'testing' ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Zap size={15} className="text-amber-300" />
                  )}
                  <span>فحص استجابة الذكاء الاصطناعي (اختبار حي)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowGeminiKey(!showGeminiKey)}
                  className="text-xs text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 font-bold flex items-center gap-1.5 transition-colors"
                >
                  <Key size={13} />
                  <span>{showGeminiKey ? "إخفاء إعدادات المفتاح المخصص" : "إعدادات متقدمة (مفتاح مخصص اختياري)"}</span>
                </button>
              </div>

              {/* Optional Custom API Key accordion */}
              {showGeminiKey && (
                <div className="p-4 bg-gray-50 dark:bg-slate-700/40 rounded-2xl border border-gray-200 dark:border-slate-600 space-y-2">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center justify-between">
                    <span>مفتاح Gemini API إضافي مخصص (اختياري - النظام يعمل تلقائياً دونه):</span>
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 dark:text-indigo-400 hover:underline text-[11px] font-bold flex items-center gap-1"
                    >
                      <span>Google AI Studio</span>
                      <Globe size={11} />
                    </a>
                  </label>
                  <input
                    type="password"
                    value={formData.apiKeys?.geminiApiKey || ""}
                    onChange={(e) => handleApiKeyChange("geminiApiKey", e.target.value)}
                    placeholder="مفعل تلقائياً في السيرفر (اتركه فارغاً للاستخدام المدمج)"
                    className="w-full px-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                  />
                  <p className="text-[11px] text-gray-400">
                    ملاحظة: محرك الذكاء الاصطناعي مهيأ وجاهز في السيرفر تلقائياً ولا يلزم تعبئة هذا الحقل إلا إذا رغبت باستخدام حساب Google خاص بك.
                  </p>
                </div>
              )}

              {/* Test Output Box */}
              {geminiTestStatus !== 'idle' && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-medium transition-all ${
                    geminiTestStatus === 'success'
                      ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                      : geminiTestStatus === 'error'
                      ? "bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
                      : "bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-300"
                  }`}
                >
                  <p className="flex items-center gap-2 font-bold">
                    {geminiTestStatus === 'success' && <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />}
                    {geminiTestStatus === 'error' && <AlertCircle size={16} className="text-rose-500 shrink-0" />}
                    {geminiTestStatus === 'testing' && <Loader2 size={16} className="animate-spin text-blue-500 shrink-0" />}
                    <span>{geminiTestMessage}</span>
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: WhatsApp & SMS Gateway Key */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-gray-100 dark:border-slate-700 shadow-sm space-y-5">
            <div className="flex items-center gap-3 border-b border-gray-100 dark:border-slate-700 pb-4">
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
                <MessageCircle size={22} />
              </div>
              <div>
                <h4 className="font-extrabold text-gray-800 dark:text-white text-base">
                  ربط بوابة رسائل الواتساب و SMS
                </h4>
                <p className="text-xs text-gray-400 mt-0.5">
                  توفير مفاتيح الربط البرمجي لإرسال إشعارات التذاكر تلقائياً عبر بوابتك المخصصة.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  مفتاح بوابة الواتساب (WhatsApp Gateway API Key)
                </label>
                <div className="relative">
                  <input
                    type={showWhatsappKey ? "text" : "password"}
                    value={formData.apiKeys?.whatsappGatewayApiKey || ""}
                    onChange={(e) => handleApiKeyChange("whatsappGatewayApiKey", e.target.value)}
                    placeholder="أدخل مفتاح API الخاص بالبوابة..."
                    className="w-full pr-4 pl-20 py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWhatsappKey(!showWhatsappKey)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 px-2 py-1 bg-white dark:bg-slate-600 rounded-md border"
                  >
                    {showWhatsappKey ? "إخفاء" : "إظهار"}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  رابط API الإرسال (Endpoint URL)
                </label>
                <input
                  type="text"
                  value={formData.apiKeys?.whatsappApiUrl || ""}
                  onChange={(e) => handleApiKeyChange("whatsappApiUrl", e.target.value)}
                  placeholder="https://api.yourgateway.com/v1/messages"
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Custom Webhook & External API Key */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-gray-100 dark:border-slate-700 shadow-sm space-y-5">
            <div className="flex items-center gap-3 border-b border-gray-100 dark:border-slate-700 pb-4">
              <div className="w-11 h-11 rounded-2xl bg-cyan-100 dark:bg-cyan-900/30 text-cyan-600 flex items-center justify-center">
                <Plug size={22} />
              </div>
              <div>
                <h4 className="font-extrabold text-gray-800 dark:text-white text-base">
                  الربط البرمجي العام (Custom Webhooks & External API)
                </h4>
                <p className="text-xs text-gray-400 mt-0.5">
                  إرسال الأحداث وتحديثات التذاكر إلى أنظمتك الخارجية أو برنامج المحاسبة الخاص بك.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  رابط الـ Webhook الخارجي (Webhook Target URL)
                </label>
                <input
                  type="text"
                  value={formData.apiKeys?.customWebhookUrl || ""}
                  onChange={(e) => handleApiKeyChange("customWebhookUrl", e.target.value)}
                  placeholder="https://yourserver.com/api/webhook/repair-events"
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">
                  مفتاح المصادقة والتحقق (Secret API Bearer Token)
                </label>
                <div className="relative">
                  <input
                    type={showCustomKey ? "text" : "password"}
                    value={formData.apiKeys?.customApiKey || ""}
                    onChange={(e) => handleApiKeyChange("customApiKey", e.target.value)}
                    placeholder="sk_live_..."
                    className="w-full pr-4 pl-20 py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl text-xs font-mono text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-cyan-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCustomKey(!showCustomKey)}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-gray-500 hover:text-gray-700 dark:hover:text-gray-200 px-2 py-1 bg-white dark:bg-slate-600 rounded-md border"
                  >
                    {showCustomKey ? "إخفاء" : "إظهار"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === "BACKUP" ? (
        <>
          <div className="max-w-5xl mx-auto space-y-8 animate-fade-in">
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <Database size={20} className="text-indigo-500" />
                النسخ الاحتياطي والاستعادة المتقدم
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-indigo-50 dark:bg-indigo-900/10 rounded-xl p-5 border border-indigo-100 dark:border-indigo-800/50">
                  <h4 className="text-indigo-900 dark:text-indigo-300 font-bold mb-3 flex items-center gap-2">
                    <Download size={18} />
                    تصدير البيانات (Backup)
                  </h4>
                  <div className="space-y-2 mb-4">
                    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportSelection.settings}
                        onChange={(e) =>
                          setExportSelection({
                            ...exportSelection,
                            settings: e.target.checked,
                          })
                        }
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>الإعدادات العامة</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportSelection.tickets}
                        onChange={(e) =>
                          setExportSelection({
                            ...exportSelection,
                            tickets: e.target.checked,
                          })
                        }
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>التذاكر ({tickets.length})</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportSelection.customers}
                        onChange={(e) =>
                          setExportSelection({
                            ...exportSelection,
                            customers: e.target.checked,
                          })
                        }
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>العملاء ({customers.length})</span>
                    </label>
                    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={exportSelection.users}
                        onChange={(e) =>
                          setExportSelection({
                            ...exportSelection,
                            users: e.target.checked,
                          })
                        }
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span>المستخدمين ({users.length})</span>
                    </label>
                  </div>
                  <button
                    onClick={handleBackup}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded-lg text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-200 dark:shadow-none"
                  >
                    <Download size={16} />
                    تحميل النسخة الاحتياطية
                  </button>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-900/10 rounded-xl p-5 border border-emerald-100 dark:border-emerald-800/50">
                  <h4 className="text-emerald-900 dark:text-emerald-300 font-bold mb-3 flex items-center gap-2">
                    <UploadCloud size={18} />
                    استعادة بيانات من ملف (Restore / Merge)
                  </h4>
                  {!importData ? (
                    <div className="text-center py-6 border-2 border-dashed border-emerald-300 dark:border-emerald-700 rounded-lg bg-white/50 dark:bg-transparent">
                      <input
                        type="file"
                        ref={backupInputRef}
                        className="hidden"
                        accept=".json"
                        onChange={handleFileSelect}
                      />
                      <button
                        onClick={() => backupInputRef.current?.click()}
                        className="text-emerald-600 dark:text-emerald-400 font-bold text-sm hover:underline"
                      >
                        اضغط هنا لرفع ملف النسخة (.json)
                      </button>
                      <p className="text-[11px] text-gray-500 mt-1">
                        سيتم أخذ لقطة أمان تلقائياً قبل الاستعادة
                      </p>
                    </div>
                  ) : (
                    <div className="animate-fade-in space-y-3">
                      <div className="flex items-center gap-2 bg-white dark:bg-slate-700 p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
                        <FileJson size={18} className="text-emerald-500 shrink-0" />
                        <span className="text-xs font-bold text-gray-700 dark:text-gray-200 truncate">
                          ملف محدد جاهز للاستعادة
                        </span>
                        <button
                          onClick={() => setImportData(null)}
                          className="mr-auto text-gray-400 hover:text-red-500 p-1"
                          title="إلغاء الملف"
                        >
                          <X size={14} />
                        </button>
                      </div>

                      {/* Restore Mode Toggle */}
                      <div className="bg-white/80 dark:bg-slate-800/80 p-2 rounded-lg border border-emerald-200/60 dark:border-emerald-900/40">
                        <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 block mb-1.5">طريقة معالجة البيانات:</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setRestoreMode('OVERWRITE')}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-all text-center ${
                              restoreMode === 'OVERWRITE'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            🔄 استبدال كامل
                          </button>
                          <button
                            type="button"
                            onClick={() => setRestoreMode('MERGE')}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-all text-center ${
                              restoreMode === 'MERGE'
                                ? 'bg-emerald-600 text-white shadow-sm'
                                : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300'
                            }`}
                          >
                            🔀 دمج ذكي بدون تكرار
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 bg-white/50 dark:bg-slate-800/50 p-2.5 rounded-lg border border-emerald-100 dark:border-emerald-900/30">
                        {importData.settings && (
                          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importSelection.settings}
                              onChange={(e) =>
                                setImportSelection({
                                  ...importSelection,
                                  settings: e.target.checked,
                                })
                              }
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>إعدادات النظام والطباعة</span>
                          </label>
                        )}
                        {importData.tickets && (
                          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importSelection.tickets}
                              onChange={(e) =>
                                setImportSelection({
                                  ...importSelection,
                                  tickets: e.target.checked,
                                })
                              }
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>{importData.tickets.length} تذكرة</span>
                          </label>
                        )}
                        {importData.customers && (
                          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importSelection.customers}
                              onChange={(e) =>
                                setImportSelection({
                                  ...importSelection,
                                  customers: e.target.checked,
                                })
                              }
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>{importData.customers.length} عميل</span>
                          </label>
                        )}
                        {importData.users && (
                          <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={importSelection.users}
                              onChange={(e) =>
                                setImportSelection({
                                  ...importSelection,
                                  users: e.target.checked,
                                })
                              }
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>{importData.users.length} مستخدم</span>
                          </label>
                        )}
                      </div>

                      <button
                        onClick={handleConfirmRestore}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-2 shadow-sm"
                      >
                        <RefreshCw size={14} />
                        تنفيذ الاستعادة الآن
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-8 pt-6 border-t border-gray-100 dark:border-slate-700">
                <h4 className="text-sky-900 dark:text-sky-300 font-bold mb-4 flex items-center gap-2">
                  <Cloud size={18} className="text-sky-500" />
                  النسخ الاحتياطي عبر Google Drive والجدولة التلقائية
                </h4>
                <div className="bg-sky-50 dark:bg-sky-900/10 rounded-xl p-5 border border-sky-100 dark:border-sky-800/50 flex flex-col gap-6">
                  {/* Google Drive Integration Section */}
                  <div>
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-4">
                      <div>
                        <h5 className="font-bold text-sky-800 dark:text-sky-200 mb-1 flex items-center gap-1.5 text-base">
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-yellow-500 shrink-0">
                            <path d="M19.43 12.98L12.98 1.83C12.78 1.48 12.41 1.27 12 1.27C11.59 1.27 11.22 1.48 11.02 1.83L4.57 12.98C4.38 13.33 4.38 13.76 4.57 14.11L7.8 19.72C8 20.07 8.37 20.28 8.78 20.28H15.22C15.63 20.28 16 20.07 16.2 19.72L19.43 14.11C19.62 13.76 19.62 13.33 19.43 12.98ZM15.22 18.28H8.78L5.55 12.67L12 1.54L18.45 12.67L15.22 18.28Z" fill="currentColor"/>
                          </svg>
                          إدارة النسخ الاحتياطي عبر Google Drive
                        </h5>
                        <p className="text-xs text-sky-600 dark:text-sky-400">
                          مرتبط تلقائياً بحساب الدخول الرئيسي في Google لحفظ واستعادة الملفات الاحتياطية في مجلدك الخاص داخل Google Drive بدون الحاجة لربط حساب مستقل.
                        </p>
                      </div>
                    </div>

                    {/* Drive management UI (Always bound to primary login account) */}
                    <div className="bg-slate-50/70 dark:bg-slate-800/20 border border-slate-100 dark:border-slate-800/60 rounded-xl p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          <FolderCheck size={14} className="text-yellow-600" />
                          <span>مجلد الحفظ: <strong className="font-mono text-slate-700 dark:text-slate-200 font-extrabold">Smart Repair Pro Backups</strong></span>
                        </div>

                        <div className="flex gap-2 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={handleUploadToDrive}
                            disabled={isDriveBackingUp || isDriveLoading}
                            className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-sm shadow-sky-500/10 disabled:opacity-50"
                          >
                            {isDriveBackingUp ? (
                              <RefreshCw size={12} className="animate-spin" />
                            ) : (
                              <UploadCloud size={12} />
                            )}
                            حفظ نسخة لـ Google Drive
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (googleDriveBackups.length > 0) {
                                setShowDriveRestoreModal(googleDriveBackups[0].id);
                              } else {
                                showNotification("لا توجد نسخ احتياطية متوفرة في Google Drive للاستعادة.", "info");
                              }
                            }}
                            disabled={isDriveRestoring || isDriveLoading}
                            className="flex-1 sm:flex-none justify-center inline-flex items-center gap-1.5 bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-sm shadow-yellow-500/10 disabled:opacity-50"
                          >
                            {isDriveRestoring ? (
                              <RefreshCw size={12} className="animate-spin" />
                            ) : (
                              <Download size={12} />
                            )}
                            استعادة آخر نسخة
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              if (!googleDriveToken) {
                                await ensurePrimaryDriveToken();
                              } else {
                                refreshDriveFiles();
                              }
                            }}
                            disabled={isDriveLoading}
                            className="justify-center inline-flex items-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 px-3 py-2 rounded-lg text-xs font-bold transition-all disabled:opacity-50"
                          >
                            <RefreshCw size={12} className={isDriveLoading ? "animate-spin" : ""} />
                            تحديث
                          </button>
                        </div>
                      </div>

                      {/* List of Google Drive uploads */}
                      {!googleDriveToken ? (
                        <div className="py-6 px-4 text-center text-xs bg-sky-500/5 border border-dashed border-sky-500/25 rounded-xl flex flex-col items-center justify-center gap-2">
                          <Info size={18} className="text-sky-500" />
                          <span className="font-bold leading-relaxed text-slate-700 dark:text-slate-300">
                            تفعيل جلسة Google Drive لحساب الدخول الرئيسي
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 max-w-md">
                            النسخ الاحتياطي مرتبط مباشرة بحسابك الرئيسي{primaryAccountEmail ? ` (${primaryAccountEmail})` : ""}. اضغط الزر أدناه لتجديد صلاحية الوصول المؤقتة وعرض ملفاتك في Google Drive.
                          </span>
                          <button
                            type="button"
                            onClick={() => ensurePrimaryDriveToken()}
                            disabled={isDriveLoading}
                            className="mt-2 inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 rounded-lg text-[11px] font-bold transition-all shadow-sm disabled:opacity-60"
                          >
                            <RefreshCw size={11} className={isDriveLoading ? "animate-spin" : ""} />
                            تفعيل الوصول وعرض النسخ الاحتياطية
                          </button>
                        </div>
                      ) : (
                        isDriveLoading && googleDriveBackups.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-2">
                            <RefreshCw size={18} className="animate-spin text-sky-500" />
                            <span>جاري جلب ملفات النسخ الاحتياطي من Google Drive...</span>
                          </div>
                        ) : googleDriveBackups.length > 0 ? (
                          <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900/40">
                            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                              {googleDriveBackups.map((file) => (
                                <div key={file.id} className="flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                  <div className="min-w-0 pr-2">
                                    <p className="text-xs font-extrabold text-slate-800 dark:text-slate-200 font-mono truncate" dir="ltr">
                                      {file.name}
                                    </p>
                                    <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                                      {file.createdTime ? new Date(file.createdTime).toLocaleString("ar-EG") : ""} • {file.size ? `${(parseInt(file.size) / 1024).toFixed(1)} KB` : "تفاصيل غير متوفرة"}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => setShowDriveRestoreModal(file.id)}
                                      disabled={isDriveRestoring}
                                      className="inline-flex items-center gap-1 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 dark:bg-yellow-950/40 dark:hover:bg-yellow-900/60 dark:text-yellow-300 px-2.5 py-1.5 rounded-md text-[11px] font-bold transition-all"
                                    >
                                      <Download size={11} />
                                      استعادة
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => handleDeleteDriveBackup(file.id)}
                                      className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-md transition-all"
                                      title="حذف النسخة نهائياً"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="py-6 text-center text-xs text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900/20 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                            لا توجد أي ملفات نسخ احتياطي محفوظة في حسابك بمجلد "Smart Repair Pro Backups" حتى الآن.
                          </div>
                        )
                      )}

                      {/* Enable Auto drive backups toggle */}
                      <div className="border-t border-slate-100 dark:border-slate-800/80 pt-3 mt-3 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-slate-700 dark:text-slate-300 text-xs block">
                            مزامنة النسخ التلقائية مع Google Drive
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">
                            عند تفعيل النسخ التلقائي العام، سيتم أيضاً رفع النسخ تلقائياً إلى Google Drive في حسابك الرئيسي.
                          </span>
                        </div>

                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            className="sr-only peer"
                            checked={formData.backupSettings?.googleDriveBackupEnabled || false}
                            onChange={(e) =>
                              handleBackupSettingChange(
                                "googleDriveBackupEnabled",
                                e.target.checked
                              )
                            }
                          />
                          <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-sky-500"></div>
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-sky-200 dark:border-sky-800/50 pt-6 mt-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h5 className="font-bold text-sky-800 dark:text-sky-200 mb-1">
                          النسخ الاحتياطي التلقائي عبر Google Drive
                        </h5>
                        <p className="text-sm text-sky-600 dark:text-sky-400">
                          سيتم حفظ البيانات تلقائيًا في Google Drive حسب الفترة المحددة إذا كان
                          التطبيق مفتوحًا وحساب Google Drive متصلاً.
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={formData.backupSettings?.enabled || false}
                          onChange={(e) =>
                            handleBackupSettingChange(
                              "enabled",
                              e.target.checked,
                            )
                          }
                        />
                        <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-sky-500"></div>
                      </label>
                    </div>

                    {formData.backupSettings?.enabled && (
                      <div className="flex gap-4">
                        <div className="w-48">
                          <label className="text-xs text-sky-700 dark:text-sky-300 mb-1 block">
                            تكرار النسخ
                          </label>
                          <select
                            value={
                              formData.backupSettings?.autoBackupInterval ||
                              "DAILY"
                            }
                            onChange={(e) =>
                              handleBackupSettingChange(
                                "autoBackupInterval",
                                e.target.value,
                              )
                            }
                            className="w-full px-3 py-2 border border-sky-200 dark:border-sky-800 rounded-lg text-sm bg-white dark:bg-slate-800 text-sky-900 dark:text-sky-100 outline-none"
                          >
                            <option value="HOURLY">كل ساعة</option>
                            <option value="DAILY">يومياً</option>
                            <option value="WEEKLY">أسبوعياً</option>
                            <option value="MONTHLY">شهرياً</option>
                          </select>
                        </div>
                        {formData.backupSettings?.lastBackupDate && (
                          <div className="flex-1 flex items-end">
                            <span className="text-sm text-sky-600 dark:text-sky-400">
                              آخر نسخة تلقائية:{" "}
                              {new Date(
                                formData.backupSettings.lastBackupDate,
                              ).toLocaleString("ar-SA")}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-sky-200 dark:border-sky-800/50 pt-6 mt-6">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <h5 className="font-bold text-sky-800 dark:text-sky-200 mb-1 flex items-center gap-1.5">
                          <ClockIcon size={16} className="text-sky-500" />
                          النسخ الاحتياطي المحلي المجدول (ملف)
                        </h5>
                        <p className="text-sm text-sky-600 dark:text-sky-400">
                          تنبيه تلقائي لحفظ نسخة احتياطية محلية بصيغة ملف JSON في وقت محدد يومياً وتحديد مكان حفظها.
                        </p>
                      </div>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          className="sr-only peer"
                          checked={formData.backupSettings?.localBackupEnabled || false}
                          onChange={(e) =>
                            handleBackupSettingChange(
                              "localBackupEnabled",
                              e.target.checked,
                            )
                          }
                        />
                        <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-sky-500"></div>
                      </label>
                    </div>

                    {formData.backupSettings?.localBackupEnabled && (
                      <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row gap-4">
                          <div className="w-full sm:w-48">
                            <label className="text-xs text-sky-700 dark:text-sky-300 mb-1 block font-bold">
                              وقت التنبيه اليومي
                            </label>
                            <input
                              type="time"
                              value={formData.backupSettings?.localBackupTime || "17:00"}
                              onChange={(e) =>
                                handleBackupSettingChange(
                                  "localBackupTime",
                                  e.target.value,
                                )
                              }
                              className="w-full px-3 py-2 border border-sky-200 dark:border-sky-800 rounded-lg text-sm bg-white dark:bg-slate-800 text-sky-900 dark:text-sky-100 outline-none focus:ring-2 focus:ring-sky-500 font-bold"
                            />
                          </div>
                          {formData.backupSettings?.lastLocalBackupDate && (
                            <div className="flex-1 flex items-end">
                              <span className="text-sm text-sky-600 dark:text-sky-400 font-medium">
                                آخر نسخة محلية مجدولة:{" "}
                                {new Date(
                                  formData.backupSettings.lastLocalBackupDate,
                                ).toLocaleString("ar-SA")}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* File System Access API save folder selection */}
                        <div className="bg-slate-50 dark:bg-slate-800/40 border border-sky-100/60 dark:border-sky-900/40 rounded-xl p-4 mt-3">
                          <div className="flex items-center gap-2 mb-2">
                            <FolderCheck size={16} className="text-sky-500" />
                            <span className="font-bold text-sky-800 dark:text-sky-200 text-xs">
                              مجلد الحفظ التلقائي في الكمبيوتر (اختياري)
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
                            اختر مجلداً مخصصاً في جهاز الكمبيوتر ليقوم النظام بحفظ نسخة ملقائياً فيه كملف JSON مشفر في الوقت المحدد تماماً، مما يمنع النوافذ المنبثقة للتأكيد ويسهّل أرشفتها.
                          </p>
                          
                          {selectedFolderName ? (
                            <div className="space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-800/80 p-3 rounded-lg border border-sky-100 dark:border-sky-950">
                                <div className="flex items-center gap-2">
                                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                    المجلد الحالي: <span className="text-sky-600 dark:text-sky-400 font-mono text-[11px] bg-sky-50 dark:bg-sky-950 px-2 py-0.5 rounded border border-sky-100 dark:border-sky-900">{selectedFolderName}</span>
                                  </span>
                                </div>

                                <div className="flex gap-2">
                                  {!folderPermissionGranted ? (
                                    <button
                                      type="button"
                                      onClick={handleAuthorizeFolder}
                                      className="text-[11px] font-bold text-slate-100 bg-amber-500 hover:bg-amber-600 px-3 py-1.5 rounded-md transition-all flex items-center gap-1"
                                    >
                                      <Key size={12} />
                                      تنشيط الصلاحية
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-100 dark:border-emerald-950 px-2.5 py-1.5 rounded-md flex items-center gap-1">
                                      <ShieldCheck size={12} />
                                      نشط وآمن
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    onClick={handleRemoveSaveDirectory}
                                    className="text-[11px] font-bold text-red-600 hover:text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:text-red-350 dark:hover:bg-red-950/20 px-2.5 py-1.5 rounded-md transition-all"
                                  >
                                    إلغاء المجلد
                                  </button>
                                </div>
                              </div>
                              
                              {!folderPermissionGranted && (
                                <div className="p-2.5 bg-amber-50 dark:bg-amber-950/20 text-[11px] text-amber-700 dark:text-amber-400 rounded-lg border border-amber-100/60 dark:border-amber-900/40 flex items-start gap-1.5 leading-relaxed">
                                  <AlertTriangle size={14} className="shrink-0 text-amber-500 mt-0.5" />
                                  <span>
                                    نظراً لشروط الأمان بالمتصفح، يجب الموافقة بطلب الإذن عند كل إعادة تشغيل للتطبيق لتتم العملية بالخلفية. يرجى الضغط على <strong>تنشيط الصلاحية</strong> أعلاه.
                                  </span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {isIframe ? (
                                <div className="p-4 bg-amber-500/10 dark:bg-amber-500/5 rounded-2xl border border-amber-500/20 text-xs text-amber-800 dark:text-amber-400 font-medium leading-relaxed space-y-3">
                                  <div className="flex items-center gap-2 font-black text-amber-600 dark:text-amber-500">
                                    <AlertTriangle size={16} className="shrink-0" />
                                    <span>ميزة تحديد المجلد غير متاحة من داخل الإطار المصغر</span>
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-400 text-xs">
                                    تمنع المتصفحات الحديثة (لأسباب أمنية) الوصول للملفات والمجلدات المحلية عندما يتواجد التطبيق داخل إطار مصغر (iframe).
                                    برجاء <strong>فتح التطبيق في علامة تبويب جديدة مستقلة</strong> لتفعيل ميزة الحفظ التلقائي الصامت في مجلد من جهازك بنجاح وبأمان تام.
                                  </p>
                                  <div className="pt-1">
                                    <a
                                      href={window.location.href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-xl font-bold text-xs shadow-md shadow-amber-500/10 hover:shadow-lg transition-all"
                                    >
                                      <span>فتح التطبيق في علامة تبويب جديدة ↗</span>
                                    </a>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={handleSelectSaveDirectory}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-550 hover:bg-sky-600 text-white dark:bg-sky-600 dark:hover:bg-sky-700 font-bold text-xs rounded-lg shadow-sm transition-all focus:ring-1 focus:ring-sky-550"
                                  style={{ backgroundColor: "var(--color-sky-600, #0284c7)" }}
                                >
                                  <FolderUp size={14} />
                                  اختيار مجلد حفظ تلقائي مباشر
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="max-w-5xl mx-auto mt-8 space-y-8 text-right" dir="rtl">
            {/* Main Google Sync Card (Bound to Primary Login Account) */}
            <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700">
              <div className="flex items-start gap-4">
                <div className="p-4 bg-emerald-500/10 rounded-2xl text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Cloud size={32} />
                </div>
                <div className="text-right">
                  <h3 className="text-xl font-black text-gray-800 dark:text-white">
                    مزامنة العملاء مع Google (Google Sync)
                  </h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                    مرتبطة تلقائياً بحساب الدخول الرئيسي في Google لاستيراد جهات الاتصال كعملاء جدد، أو تصدير ومزامنة قاعدة عملاء المتجر مباشرةً إلى حسابك الرئيسي بدون الحاجة لربط حساب مستقل.
                  </p>
                </div>
              </div>
            </div>

            {/* Auto-Sync & Smart Settings Banner */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3">
                <div className="p-3 bg-emerald-500/10 rounded-2xl text-emerald-600 dark:text-emerald-400 shrink-0">
                  <RefreshCw size={24} className={isAutoSyncEnabled ? "text-emerald-500" : "text-gray-400"} />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-base font-black text-gray-800 dark:text-white">
                      المزامنة التلقائية لجهات اتصال Google (Auto-Sync)
                    </h4>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      isAutoSyncEnabled
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
                        : "bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-gray-400"
                    }`}>
                      {isAutoSyncEnabled ? "مفعلة وتعمل تلقائياً" : "معطلة"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    عند تفعيل هذا الخيار، يتم حفظ وتحديث العميل مباشرةً في جهات اتصال Google فور إضافته أو تعديله مع التحقق من عدم التكرار.
                  </p>
                </div>
              </div>

              <button
                onClick={handleToggleAutoSync}
                className={`flex items-center gap-2.5 px-5 py-3 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer shadow-sm ${
                  isAutoSyncEnabled
                    ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-500/20"
                    : "bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200"
                }`}
              >
                <div className={`w-3 h-3 rounded-full ${isAutoSyncEnabled ? "bg-white animate-pulse" : "bg-gray-400"}`} />
                {isAutoSyncEnabled ? "تعطيل المزامنة التلقائية" : "تفعيل المزامنة التلقائية"}
              </button>
            </div>

            {/* Sync Operations Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Import Card */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2.5 bg-sky-500/10 rounded-xl text-sky-600 dark:text-sky-400">
                      <Download size={22} />
                    </div>
                    <h4 className="text-base font-bold text-gray-800 dark:text-white">
                      استيراد جهات الاتصال
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-6">
                    استيراد جهات الاتصال المخزنة في حساب Google الخاص بك واختيار الأرقام المرغوبة مع تخطي المكرر تلقائياً.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-500 bg-gray-50 dark:bg-slate-900/50 p-3 rounded-xl border border-gray-100/50 dark:border-slate-800">
                    <span>إجمالي العملاء:</span>
                    <span className="text-gray-800 dark:text-white font-mono text-sm">{customers.length} عميل</span>
                  </div>
                  <button
                    onClick={handleLoadGoogleContacts}
                    disabled={isGoogleContactsLoading || isBulkExporting}
                    className="w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-850 dark:bg-slate-700 dark:hover:bg-slate-600 text-white py-3.5 px-4 rounded-xl font-bold transition-all text-xs disabled:opacity-50"
                  >
                    {isGoogleContactsLoading ? (
                      <RefreshCw size={16} className="animate-spin text-white" />
                    ) : (
                      <Download size={16} />
                    )}
                    {isGoogleContactsLoading ? "جاري التحميل..." : "استيراد جهات الاتصال"}
                  </button>
                </div>
              </div>

              {/* Export & Sync Card */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2.5 bg-emerald-500/10 rounded-xl text-emerald-600 dark:text-emerald-400">
                      <UploadCloud size={22} />
                    </div>
                    <h4 className="text-base font-bold text-gray-800 dark:text-white">
                      مزامنة العملاء إلى Google
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-6">
                    مزامنة وتحديث كافة عملاء المتجر في حساب Google الخاص بك، مع فحص الأرقام وتفادي إنشاء تكرار لنفس الرقم.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-500 bg-gray-50 dark:bg-slate-900/50 p-3 rounded-xl border border-gray-100/50 dark:border-slate-800">
                    <span>العملاء للمزامنة:</span>
                    <span className="text-gray-800 dark:text-white font-mono text-sm">{customers.length} عميل</span>
                  </div>
                  <button
                    onClick={handleExportAllToGoogle}
                    disabled={isBulkExporting || isGoogleContactsLoading || customers.length === 0}
                    className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 px-4 rounded-xl font-bold transition-all text-xs disabled:opacity-50 shadow-md shadow-emerald-500/20"
                  >
                    {isBulkExporting ? (
                      <RefreshCw size={16} className="animate-spin text-white" />
                    ) : (
                      <UploadCloud size={16} />
                    )}
                    {isBulkExporting ? `مزامنة جارية... (${bulkExportProgress}/${customers.length})` : "مزامنة كافة العملاء لـ Google"}
                  </button>
                </div>
              </div>

              {/* Duplicates Cleaner Card */}
              <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-3 mb-4">
                    <div className="p-2.5 bg-red-500/10 rounded-xl text-red-600 dark:text-red-400">
                      <Trash2 size={22} />
                    </div>
                    <h4 className="text-base font-bold text-gray-800 dark:text-white">
                      تنظيف ومسح المكرر
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed mb-6">
                    فحص جهات الاتصال في حساب Google الخاص بك ورصد أي أرقام هواتف مكررة ومسح النسخ المكررة بضغطة زر.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-gray-500 bg-gray-50 dark:bg-slate-900/50 p-3 rounded-xl border border-gray-100/50 dark:border-slate-800">
                    <span>أداة منع التكرار:</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold text-xs">مطابقة ذكية للأرقام</span>
                  </div>
                  <button
                    onClick={() => setIsDuplicatesModalOpen(true)}
                    className="w-full flex items-center justify-center gap-2 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-900/60 text-red-600 dark:text-red-400 border border-red-200/80 dark:border-red-900/50 py-3.5 px-4 rounded-xl font-bold transition-all text-xs"
                  >
                    <Trash2 size={16} />
                    فحص ومسح المكرر في Google
                  </button>
                </div>
              </div>
            </div>

            {/* Tips Card */}
            <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-6 flex items-start gap-4 text-right">
              <Info className="text-amber-500 mt-0.5 shrink-0" size={20} />
              <div>
                <h5 className="font-bold text-amber-800 dark:text-amber-400 text-sm">ملاحظات هامة حول المزامنة:</h5>
                <ul className="list-disc list-inside text-xs text-amber-700/80 dark:text-amber-400/80 mt-2 space-y-1.5 leading-relaxed">
                  <li>يرجى التأكد من الموافقة على صلاحية "إدارة جهات الاتصال" (Google Contacts) عند قيام نافذة جوجل بطلب الإذن.</li>
                  <li>تتم معالجة أرقام الهواتف السعودية تلقائياً لتوافق الصيغ المعتمدة للمتجر (05xxxxxxxx).</li>
                  <li>في حال واجهت أي انقطاع في الاتصال أو صلاحيات منتهية، قم بالضغط على "إلغاء ربط الحساب" ثم أعد الضغط على "ربط الحساب" لتجديد رمز الوصول.</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-12 overflow-hidden rounded-3xl border border-red-200/60 dark:border-rose-950/40 bg-red-50/20 dark:bg-rose-950/5 p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 pb-6 border-b border-red-100 dark:border-rose-950/20">
              <div className="flex items-start gap-3.5 text-right">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-red-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-red-500/20 shrink-0">
                  <AlertTriangle size={24} className="animate-pulse" />
                </div>
                <div>
                  <h4 className="text-lg font-black text-rose-700 dark:text-rose-400 tracking-tight">
                    منطقة العمليات الحساسة (تصفير البيانات)
                  </h4>
                  <p className="text-xs text-rose-600/80 dark:text-rose-400/70 font-bold mt-1 leading-relaxed">
                    مسح وتصفير قواعد البيانات يتلف السجلات بصورة نهائية. يرجى تكرار النسخ الاحتياطي المحلي والتأكد قبل المتابعة.
                  </p>
                </div>
              </div>
              <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 bg-red-100 dark:bg-rose-950/50 text-red-700 dark:text-rose-300 rounded-full text-[10px] font-black tracking-wide shrink-0">
                ⚠️ إجراء غير قابل للتراجع
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Reset Tickets Card */}
              <div className="flex flex-col justify-between bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-gray-100 dark:border-slate-700/60 shadow-sm hover:shadow-md transition-all group hover:border-red-200 dark:hover:border-red-950/50 text-right">
                <div className="mb-4">
                  <div className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3 group-hover:bg-red-500/10 group-hover:text-red-500 transition-colors">
                    <Trash2 size={18} />
                  </div>
                  <h5 className="font-bold text-sm text-gray-900 dark:text-white mb-1">
                    تصفير تذاكر الصيانة
                  </h5>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed font-semibold">
                    مسح كافة تذاكر الصيانة المسجلة في النظام. ستبقى سجلات وبيانات العملاء سليمة تماماً.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => requestReset("TICKETS")}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-black text-red-600 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/45 transition-all text-center border border-red-100/60 dark:border-rose-950/30 active:scale-[0.98]"
                >
                  حذف التذاكر فقط
                </button>
              </div>

              {/* Reset Customers Card */}
              <div className="flex flex-col justify-between bg-white dark:bg-slate-800/80 p-5 rounded-2xl border border-gray-100 dark:border-slate-700/60 shadow-sm hover:shadow-md transition-all group hover:border-red-200 dark:hover:border-red-950/50 text-right">
                <div className="mb-4">
                  <div className="w-9 h-9 rounded-xl bg-slate-50 dark:bg-slate-700 flex items-center justify-center text-slate-500 dark:text-slate-400 mb-3 group-hover:bg-red-500/10 group-hover:text-red-500 transition-colors">
                    <Trash2 size={18} />
                  </div>
                  <h5 className="font-bold text-sm text-gray-900 dark:text-white mb-1">
                    تصفير سجلات العملاء
                  </h5>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed font-semibold">
                    مسح كامل قائمة العملاء المسجلة وعناوينهم. ستبقى تذاكر الصيانة الحالية ولكن خالية من إشارات الاتصال.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => requestReset("CUSTOMERS")}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-black text-red-600 dark:text-red-400 bg-red-50 hover:bg-red-100 dark:bg-rose-950/20 dark:hover:bg-rose-950/45 transition-all text-center border border-red-100/60 dark:border-rose-950/30 active:scale-[0.98]"
                >
                  حذف العملاء فقط
                </button>
              </div>

              {/* Factory Reset Card */}
              <div className="flex flex-col justify-between bg-gradient-to-br from-red-500/5 to-rose-500/5 dark:from-red-950/15 dark:to-rose-950/5 p-5 rounded-2xl border border-red-200/60 dark:border-rose-950/55 shadow-sm relative overflow-hidden group text-right">
                <div className="absolute top-0 left-0 w-24 h-24 bg-red-500/5 rounded-full blur-xl pointer-events-none -translate-x-4 -translate-y-4"></div>
                <div className="mb-4 relative z-10">
                  <div className="w-9 h-9 rounded-xl bg-red-100 dark:bg-red-950 text-red-600 flex items-center justify-center mb-3">
                    <AlertTriangle size={18} />
                  </div>
                  <h5 className="font-black text-sm text-red-700 dark:text-red-400 mb-1">
                    إعادة ضبط المصنع الكامل
                  </h5>
                  <p className="text-[11px] text-red-600/80 dark:text-rose-300/70 leading-relaxed font-bold">
                    إجراء شامل ومصيري! تصفير وحذف كافة البيانات والعملاء وباقي المستخدمين والعودة لتهيئة التشغيل الأولى.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => requestReset("ALL")}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-black text-white bg-gradient-to-br from-red-600 to-rose-600 hover:from-red-700 hover:to-rose-700 shadow-md shadow-red-500/25 dark:shadow-red-900/35 transition-all text-center active:scale-[0.98]"
                >
                  تصفير كامل النظام
                </button>
              </div>
            </div>
          </div>

          {/* Google Contacts Import Modal inside Settings (Backup view) */}
          {isGoogleImportModalOpen && (
            <div className="fixed inset-0 bg-black/60 z-[350] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in text-right" dir="rtl">
              <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-slate-700 flex flex-col max-h-[85vh]">
                <div className="p-8 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between bg-gray-50/50 dark:bg-slate-800">
                  <div>
                    <h3 className="text-2xl font-black text-gray-800 dark:text-white flex items-center gap-3">
                      <div className="p-2 bg-emerald-500 rounded-xl text-white shadow-lg">
                        <Users size={20} />
                      </div>
                      استيراد جهات الاتصال من Google
                    </h3>
                    <p className="text-xs text-gray-400 mt-1 font-bold">حدد جهات الاتصال التي ترغب في استيرادها كعملاء في متجرك.</p>
                  </div>
                  <button onClick={() => setIsGoogleImportModalOpen(false)} className="w-10 h-10 rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center text-gray-500 hover:bg-red-100 hover:text-red-500 transition-colors">
                    <X size={20} />
                  </button>
                </div>
                
                {/* Search and select actions */}
                <div className="p-6 bg-gray-50 dark:bg-slate-900 border-b border-gray-100 dark:border-slate-800 flex flex-col sm:flex-row gap-4 items-center justify-between">
                  <div className="relative w-full sm:max-w-xs">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                    <input 
                      type="text" 
                      placeholder="ابحث بالاسم أو رقم الهاتف..." 
                      value={contactSearch}
                      onChange={(e) => setContactSearch(e.target.value)}
                      className="w-full pr-10 pl-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:outline-none dark:text-white font-medium"
                    />
                  </div>

                  <div className="flex gap-4 items-center shrink-0">
                    <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-gray-600 dark:text-gray-300">
                      <input 
                        type="checkbox" 
                        checked={googleContacts.length > 0 && selectedContactIds.length === googleContacts.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedContactIds(googleContacts.map(c => c.uniqueId));
                          } else {
                            setSelectedContactIds([]);
                          }
                        }}
                        className="w-4 h-4 text-emerald-600 border-gray-300 rounded focus:ring-emerald-500"
                      />
                      تحديد الكل ({googleContacts.length})
                    </label>

                    <div className="text-xs bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 px-3 py-1.5 rounded-full font-bold">
                      المحدد: {selectedContactIds.length} جهات اتصال
                    </div>
                  </div>
                </div>

                <div className="p-6 overflow-y-auto flex-1 custom-scrollbar space-y-3">
                  {contactsError && (
                    <div className="p-4 bg-red-50 dark:bg-red-950/20 text-red-600 dark:text-red-400 rounded-2xl text-sm font-bold">
                      {contactsError}
                    </div>
                  )}

                  {googleContacts.filter(c => 
                    c.name.toLowerCase().includes(contactSearch.toLowerCase()) || 
                    c.phone.includes(contactSearch)
                  ).length === 0 ? (
                    <div className="py-12 text-center text-gray-400">
                      {contactSearch ? 'لم يتم العثور على نتائج للبحث الحالي.' : 'لا توجد جهات اتصال صالحة للاستيراد (تأكد من وجود أرقام هواتف لجهات اتصالك).'}
                    </div>
                  ) : (
                    <div className="divide-y divide-gray-100 dark:divide-slate-700">
                      {googleContacts.filter(c => 
                        c.name.toLowerCase().includes(contactSearch.toLowerCase()) || 
                        c.phone.includes(contactSearch)
                      ).map((contact) => {
                        const isSelected = selectedContactIds.includes(contact.uniqueId);
                        const isPhoneInvalid = !contact.phone || contact.phone.length !== 10;
                        return (
                          <div 
                            key={contact.uniqueId} 
                            className={`py-4 flex items-center justify-between gap-4 transition-colors ${isSelected ? 'bg-emerald-500/5' : ''}`}
                          >
                            <div className="flex items-center gap-4 flex-1">
                              <input 
                                type="checkbox" 
                                checked={isSelected}
                                onChange={() => {
                                  if (isSelected) {
                                    setSelectedContactIds(prev => prev.filter(id => id !== contact.uniqueId));
                                  } else {
                                    setSelectedContactIds(prev => [...prev, contact.uniqueId]);
                                  }
                                }}
                                className="w-5 h-5 text-emerald-650 border-gray-300 rounded focus:ring-emerald-500 cursor-pointer"
                              />
                              <div className="min-w-0 flex-1 text-right">
                                <h4 className="font-bold text-gray-850 dark:text-white truncate">{contact.name}</h4>
                                <p className="text-xs text-gray-400 truncate">{contact.email || 'بلا بريد إلكتروني'}</p>
                                <p className="text-[10px] text-gray-400 mt-0.5" dir="rtl">رقم Google الأصلي: <span dir="ltr" className="font-mono">{contact.rawPhone}</span></p>
                              </div>
                            </div>

                            <div className="w-48 shrink-0">
                              <div className="relative">
                                <Phone className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input 
                                  type="text" 
                                  value={contact.phone}
                                  maxLength={10}
                                  onChange={(e) => handlePhoneChange(contact.uniqueId, e.target.value)}
                                  placeholder="05xxxxxxxx"
                                  className={`w-full pr-9 pl-3 py-1.5 border rounded-xl text-xs font-mono font-bold dark:bg-slate-900 dark:text-white ${isPhoneInvalid ? 'border-amber-400 focus:ring-amber-500' : 'border-gray-200 dark:border-slate-700 focus:ring-emerald-500'}`}
                                  dir="ltr"
                                />
                              </div>
                              {isPhoneInvalid && (
                                <span className="text-[9px] text-amber-500 font-bold block mt-1 text-left">مطلوب 10 أرقام (05xxxxxxxx)</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="p-8 border-t border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 flex justify-end gap-3">
                  <button 
                    onClick={() => setIsGoogleImportModalOpen(false)} 
                    className="px-8 py-3.5 text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-gray-200 dark:hover:border-slate-600 rounded-2xl font-bold transition-all"
                  >
                    إلغاء
                  </button>
                  <button 
                    onClick={handleImportSelected} 
                    disabled={selectedContactIds.length === 0}
                    className="px-10 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl font-bold shadow-xl shadow-emerald-500/30 transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2 disabled:opacity-50 disabled:hover:scale-100"
                  >
                    <Check size={20} />
                    استيراد جهات الاتصال ({selectedContactIds.length})
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="space-y-6 animate-fade-in">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-6">
            {/* Gallery of Themes & Appearance Studio */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700 space-y-6">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-gray-800 dark:text-white flex items-center gap-2">
                  <Palette size={20} className="text-primary-500" />
                  <span>المظهر والسمات</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsThemeModalOpen(true)}
                  className="px-3 py-1.5 bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/40 dark:hover:bg-primary-900/50 text-primary-600 dark:text-primary-400 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer border border-primary-200/60 dark:border-primary-800/60"
                >
                  <Sparkles size={14} />
                  <span>معرض المظاهر ({APP_THEMES.length})</span>
                </button>
              </div>

              {/* 1. Mode Switcher (Light / Dark / System) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                  وضع الإضاءة
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-slate-700/60 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      handleChange("themeMode", "light");
                      applyThemeToDOM("light", formData.primaryColor, COLOR_PALETTES, formData.themeAmbiance, formData.uiDensity, formData.themePreset, formData.fontScale);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                      formData.themeMode === "light" || !formData.themeMode
                        ? "bg-white text-gray-900 shadow-sm"
                        : "text-gray-500 dark:text-gray-400 hover:text-gray-700"
                    }`}
                  >
                    <Sun size={15} />
                    فاتح
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleChange("themeMode", "dark");
                      applyThemeToDOM("dark", formData.primaryColor, COLOR_PALETTES, formData.themeAmbiance, formData.uiDensity, formData.themePreset, formData.fontScale);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                      formData.themeMode === "dark"
                        ? "bg-slate-600 text-white shadow-sm"
                        : "text-gray-500 dark:text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    <Moon size={15} />
                    داكن
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleChange("themeMode", "system");
                      applyThemeToDOM("system", formData.primaryColor, COLOR_PALETTES, formData.themeAmbiance, formData.uiDensity, formData.themePreset, formData.fontScale);
                    }}
                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold transition-all ${
                      formData.themeMode === "system"
                        ? "bg-primary-600 text-white shadow-sm"
                        : "text-gray-500 dark:text-gray-400 hover:text-gray-200"
                    }`}
                  >
                    <Monitor size={15} />
                    تلقائي
                  </button>
                </div>
              </div>

              {/* 2. Quick Popular Themes Grid */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    مظاهر سريعة متكاملة
                  </label>
                  <span className="text-[10px] text-gray-400">انقر لتطبيق المظهر مباشرة</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {APP_THEMES.slice(0, 8).map((preset) => {
                    const isSelected = formData.themePreset === preset.id || (!formData.themePreset && preset.id === 'classic-blue');
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setFormData((prev) => ({
                            ...prev,
                            themeMode: preset.mode,
                            primaryColor: preset.primaryColor,
                            themePreset: preset.id,
                            themeAmbiance: preset.ambiance,
                          }));
                          applyThemeToDOM(preset.mode, preset.primaryColor, COLOR_PALETTES, preset.ambiance, formData.uiDensity, preset.id, formData.fontScale);
                          setIsSaved(false);
                        }}
                        className={`p-2 rounded-xl border text-right transition-all flex items-center justify-between gap-1.5 cursor-pointer ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50/30 dark:bg-primary-950/40 ring-1 ring-primary-500'
                            : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 dark:hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                            style={{ backgroundColor: preset.accentHex }}
                          />
                          <span className="text-xs font-bold text-gray-800 dark:text-white truncate">
                            {preset.name}
                          </span>
                        </div>
                        {isSelected && <Check size={13} className="text-primary-600 dark:text-primary-400 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. System Color Palette */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">
                  لون النظام المخصص
                </label>
                <div className="flex flex-wrap gap-2.5">
                  {PALETTE_OPTIONS.map((pal) => (
                    <button
                      key={pal.key}
                      type="button"
                      onClick={() => {
                        handleChange("primaryColor", pal.key);
                        applyThemeToDOM(formData.themeMode || 'light', pal.key, COLOR_PALETTES, formData.themeAmbiance, formData.uiDensity, formData.themePreset, formData.fontScale);
                      }}
                      className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all ${
                        formData.primaryColor === pal.key
                          ? "border-gray-900 dark:border-white scale-110 shadow-sm"
                          : "border-transparent hover:scale-105"
                      }`}
                      title={pal.label}
                    >
                      <div
                        className="w-5 h-5 rounded-full flex items-center justify-center text-white"
                        style={{ backgroundColor: pal.hex }}
                      >
                        {formData.primaryColor === pal.key && <Check size={11} strokeWidth={3} />}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Density & Ambiance */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-100 dark:border-slate-700/60">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                    كثافة العرض
                  </label>
                  <select
                    value={formData.uiDensity || 'standard'}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      handleChange("uiDensity", val);
                      applyThemeToDOM(formData.themeMode || 'light', formData.primaryColor, COLOR_PALETTES, formData.themeAmbiance, val, formData.themePreset, formData.fontScale);
                    }}
                    className="w-full text-xs py-1.5 px-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg text-gray-800 dark:text-white outline-none font-bold"
                  >
                    <option value="compact">مدمج (بيانات أكثر)</option>
                    <option value="standard">قياسي متوازن</option>
                    <option value="spacious">رحب للمس</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-600 dark:text-gray-400 mb-1">
                    نقشة وتأثير الخلفية
                  </label>
                  <select
                    value={formData.themeAmbiance || 'clean'}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      handleChange("themeAmbiance", val);
                      applyThemeToDOM(formData.themeMode || 'light', formData.primaryColor, COLOR_PALETTES, val, formData.uiDensity, formData.themePreset, formData.fontScale);
                    }}
                    className="w-full text-xs py-1.5 px-2 bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg text-gray-800 dark:text-white outline-none font-bold"
                  >
                    <option value="glass">زجاجي شفاف (Glassmorphism) ✨</option>
                    <option value="clean">كلاسيكي ناعم</option>
                    <option value="grid">شبكة تقنية</option>
                    <option value="glow">توهج أملس</option>
                  </select>
                </div>
              </div>

              {/* 5. Responsive Font Scaling Controls */}
              <div className="pt-3 border-t border-gray-100 dark:border-slate-700/60">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                    <Type size={14} className="text-primary-500" />
                    <span>تكبير مقاس الخط (متناسق مع عرض الشاشة)</span>
                  </label>
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-700 dark:text-primary-300">
                    {FONT_SCALE_OPTIONS.find(o => o.key === (formData.fontScale || 'normal'))?.badge || '100%'}
                  </span>
                </div>
                <p className="text-[10px] text-gray-400 mb-2.5 leading-relaxed">
                  يضبط حجم خط النظام بالكامل ويتناسق تلقائياً مع حجم الجوال أو الشاشة الكبيرة لمنع انكسار القوائم
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {FONT_SCALE_OPTIONS.map((opt) => {
                    const isSelected = (formData.fontScale || 'normal') === opt.key;
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => {
                          handleChange("fontScale", opt.key);
                          applyThemeToDOM(
                            formData.themeMode || 'light',
                            formData.primaryColor,
                            COLOR_PALETTES,
                            formData.themeAmbiance,
                            formData.uiDensity,
                            formData.themePreset,
                            opt.key
                          );
                        }}
                        className={`py-2 px-1 rounded-xl border text-center transition-all flex flex-col items-center justify-center cursor-pointer ${
                          isSelected
                            ? 'border-primary-500 bg-primary-50/60 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 font-black shadow-xs ring-1 ring-primary-500'
                            : 'border-gray-200 dark:border-slate-700 hover:border-gray-300 text-gray-700 dark:text-gray-300 bg-white/60 dark:bg-slate-800/40'
                        }`}
                        title={opt.description}
                      >
                        <span className="text-xs font-black">{opt.badge}</span>
                        <span className="text-[9px] opacity-80 truncate max-w-full">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Dashboard PIN & Security Encryption Card */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl shadow-sm border border-gray-100 dark:border-slate-700 space-y-5 transition-all">
              <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-700/80 gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-11 h-11 rounded-2xl flex items-center justify-center transition-all ${
                    formData.dashboardLockEnabled 
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 shadow-sm' 
                      : 'bg-gray-100 dark:bg-slate-700 text-gray-400'
                  }`}>
                    <ShieldCheck size={22} className={formData.dashboardLockEnabled ? 'animate-pulse' : ''} />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-gray-800 dark:text-white text-base flex items-center gap-2 flex-wrap">
                      <span>تشفير وقفل لوحة التحكم، الإعدادات، وصفحة التقارير</span>
                      {formData.dashboardLockEnabled ? (
                        <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 flex items-center gap-1">
                          <CheckCircle2 size={11} />
                          مفعّل ومحمي
                        </span>
                      ) : (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-gray-150 dark:bg-slate-700 text-gray-600 dark:text-gray-400">
                          معطل
                        </span>
                      )}
                    </h3>
                    <p className="text-xs text-gray-400 mt-0.5">
                      قفل صفحة الإحصائيات، الإعدادات، والتقارير برمز سري خاص موحد (PIN)
                    </p>
                  </div>
                </div>

                {/* Modern Toggle Switch with immediate auto-save */}
                <label className="relative inline-flex items-center cursor-pointer select-none shrink-0" title="تفعيل أو إيقاف التشفير برمز">
                  <input
                    type="checkbox"
                    checked={!!formData.dashboardLockEnabled}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      const rawPin = (formData.dashboardPin || '1234').trim() || '1234';
                      const cleanPin = rawPin
                        .replace(/[٠-٩]/g, (d: string) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                        .replace(/[۰-۹]/g, (d: string) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

                      const updated: StoreSettings = {
                        ...formData,
                        dashboardLockEnabled: enabled,
                        dashboardPin: cleanPin,
                      };

                      setFormData(updated);
                      setSettings(updated);

                      try {
                        localStorage.setItem(getActiveSettingsCacheKey(), JSON.stringify(updated));
                        sessionStorage.removeItem('dashboard_session_unlocked');
                        sessionStorage.removeItem('dashboard_unlocked_pin');
                        sessionStorage.removeItem('settings_session_unlocked');
                        sessionStorage.removeItem('settings_unlocked_pin');
                        sessionStorage.removeItem('reports_session_unlocked');
                        sessionStorage.removeItem('reports_unlocked_pin');
                        window.dispatchEvent(new Event('app-fast-refresh'));
                      } catch (err) {
                        console.error("Failed saving dashboard lock settings", err);
                      }

                      if (enabled) {
                        showNotification("تم تفعيل تشفير وقفل لوحة التحكم، الإعدادات، والتقارير فورياً وحفظ الرمز! جميعها مقفلة الآن.", "success");
                      } else {
                        showNotification("تم إيقاف تشفير لوحة التحكم، الإعدادات، والتقارير بنجاح. الصفحات مفتوحة للجميع الآن دون رمز.", "info");
                      }
                    }}
                    className="sr-only peer"
                  />
                  <div className="w-12 h-6.5 bg-gray-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5.5 after:w-5.5 after:transition-all peer-checked:bg-amber-500 shadow-inner"></div>
                </label>
              </div>

              {formData.dashboardLockEnabled ? (
                <div className="space-y-4 pt-1 animate-fade-in">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Key size={14} className="text-amber-500" />
                        رمز القفل السري الموحد (PIN / Passcode)
                      </span>
                      <span className={`text-[10px] font-bold ${
                        (formData.dashboardPin || '').trim().length >= 4 
                          ? 'text-emerald-600 dark:text-emerald-400' 
                          : 'text-amber-500'
                      }`}>
                        {(formData.dashboardPin || '').trim().length >= 4 
                          ? 'الرمز جاهز وصالح' 
                          : 'يرجى إدخال 4 أرقام أو أكثر'}
                      </span>
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showDashboardPin ? "text" : "password"}
                          value={formData.dashboardPin || ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData(prev => ({ ...prev, dashboardPin: val }));
                            setIsSaved(false);
                          }}
                          placeholder="أدخل الرمز السري (مثال: 1234)"
                          className="w-full pr-4 pl-24 py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl text-sm font-mono tracking-widest text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-amber-500 transition-all font-bold"
                          maxLength={16}
                          dir="ltr"
                        />
                        <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setShowDashboardPin(!showDashboardPin)}
                            className="text-[11px] font-bold text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white px-2.5 py-1 bg-white dark:bg-slate-600 rounded-lg border border-gray-200 dark:border-slate-500 shadow-2xs transition-colors flex items-center gap-1"
                          >
                            {showDashboardPin ? <EyeOff size={13} /> : <Eye size={13} />}
                            <span>{showDashboardPin ? "إخفاء" : "إظهار"}</span>
                          </button>
                        </div>
                      </div>

                      {/* Direct Save & Lock Button */}
                      <button
                        type="button"
                        onClick={() => {
                          const rawPin = (formData.dashboardPin || '').trim();
                          if (!rawPin) {
                            showNotification("يرجى إدخال رمز أمان سري", "error");
                            return;
                          }
                          const cleanPin = rawPin
                            .replace(/[٠-٩]/g, (d: string) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                            .replace(/[۰-۹]/g, (d: string) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

                          const updated: StoreSettings = {
                            ...formData,
                            dashboardLockEnabled: true,
                            dashboardPin: cleanPin,
                          };

                          setFormData(updated);
                          setSettings(updated);

                          try {
                            localStorage.setItem(getActiveSettingsCacheKey(), JSON.stringify(updated));
                            sessionStorage.removeItem('dashboard_session_unlocked');
                            sessionStorage.removeItem('dashboard_unlocked_pin');
                            sessionStorage.removeItem('settings_session_unlocked');
                            sessionStorage.removeItem('settings_unlocked_pin');
                            sessionStorage.removeItem('reports_session_unlocked');
                            sessionStorage.removeItem('reports_unlocked_pin');
                            window.dispatchEvent(new Event('app-fast-refresh'));
                          } catch (err) {
                            console.error("Failed saving dashboard lock settings", err);
                          }

                          showNotification("تم حفظ الرمز السري بنجاح وتفعيل قفل لوحة التحكم، الإعدادات، والتقارير فورياً!", "success");
                        }}
                        className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Save size={14} />
                        <span>حفظ الرمز وتأكيد القفل</span>
                      </button>
                    </div>
                  </div>

                  <div className="p-3 bg-amber-50/70 dark:bg-amber-950/25 rounded-2xl border border-amber-200/70 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5 leading-relaxed">
                    <Info size={16} className="text-amber-500 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-bold">آلية عمل القفل الموحد:</p>
                      <p className="text-[11px] opacity-90">
                        عند فتح "لوحة التحكم الإحصائية" أو "صفحة الإعدادات" أو "صفحة التقارير"، سيتم حجب المحتوى فورياً ولن يفتح إلا بعد كتابة هذا الرمز السري بدقة.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        const rawPin = (formData.dashboardPin || '1234').trim() || '1234';
                        const cleanPin = rawPin
                          .replace(/[٠-٩]/g, (d: string) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
                          .replace(/[۰-۹]/g, (d: string) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));

                        const updated: StoreSettings = {
                          ...formData,
                          dashboardLockEnabled: true,
                          dashboardPin: cleanPin,
                        };

                        setFormData(updated);
                        setSettings(updated);

                        try {
                          localStorage.setItem(getActiveSettingsCacheKey(), JSON.stringify(updated));
                          sessionStorage.removeItem('dashboard_session_unlocked');
                          sessionStorage.removeItem('dashboard_unlocked_pin');
                          sessionStorage.removeItem('settings_session_unlocked');
                          sessionStorage.removeItem('settings_unlocked_pin');
                          sessionStorage.removeItem('reports_session_unlocked');
                          sessionStorage.removeItem('reports_unlocked_pin');
                          window.dispatchEvent(new Event('app-fast-refresh'));
                        } catch (err) {
                          console.error("Failed locking dashboard, settings, and reports", err);
                        }

                        showNotification("تم قفل لوحة التحكم، الإعدادات، والتقارير فورياً! عند الانتقال إليها سيطلب منك إدخال الرمز.", "info");
                      }}
                      className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock size={13} />
                      <span>قفل اللوحة والإعدادات والتقارير الآن فورياً (لتجربة إدخال الرمز)</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-gray-50 dark:bg-slate-700/30 rounded-2xl border border-gray-150 dark:border-slate-700 text-xs text-gray-500 dark:text-gray-400 flex items-center gap-2">
                  <Info size={15} className="text-gray-400 shrink-0" />
                  <span>لوحة التحكم الإحصائية وصفحة الإعدادات مفتوحة حالياً للجميع. لتأمين أرقام المبيعات وبيانات النظام برمز سري، قم بتفعيل المفتاح أعلاه.</span>
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-bold text-gray-800 dark:text-white flex items-center gap-2">
                  <ImageIcon size={20} className="text-primary-500" />
                  شعار المؤسسة
                </h3>
                {formData.logo && (
                  <button
                    onClick={handleRemoveLogo}
                    className="text-xs text-red-500 hover:text-red-600 font-bold bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded flex items-center gap-1 transition-colors"
                  >
                    <Trash2 size={12} />
                    حذف
                  </button>
                )}
              </div>
              <div className="flex flex-col items-center justify-center space-y-4">
                <div
                  className="w-full h-40 rounded-2xl border-2 border-dashed border-gray-300 dark:border-slate-600 flex items-center justify-center overflow-hidden bg-gray-50 dark:bg-slate-900 relative group cursor-pointer transition-all hover:border-primary-400 dark:hover:border-primary-600"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {formData.logo ? (
                    <img
                      src={formData.logo}
                      alt="Logo"
                      className="h-full object-contain p-2"
                    />
                  ) : (
                    <div className="text-center text-gray-400 dark:text-slate-500">
                      <UploadCloud
                        size={40}
                        className="mx-auto mb-2 opacity-50"
                      />
                      <span className="text-sm font-medium">
                        اضغط لرفع الشعار
                      </span>
                      <span className="text-xs block mt-1 opacity-70">
                        PNG, JPG
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <span className="bg-white text-gray-800 px-4 py-2 rounded-lg text-sm font-bold shadow-sm">
                      {formData.logo ? "تغيير الشعار" : "رفع صورة"}
                    </span>
                  </div>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="hidden"
                  accept="image/*"
                  onChange={handleLogoUpload}
                />
                {formData.logo && (
                  <div className="w-full bg-gray-50 dark:bg-slate-700/50 p-3 rounded-xl border border-gray-200 dark:border-slate-600">
                    <div className="flex justify-between items-center mb-2">
                      <label className="text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1">
                        <Sliders size={12} />
                        حجم الشعار في الفاتورة
                      </label>
                      <span className="text-xs font-mono bg-white dark:bg-slate-600 px-1.5 rounded border border-gray-200 dark:border-slate-500">
                        {formData.printSettings?.logoWidth || 120}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min="50"
                      max="300"
                      step="10"
                      value={formData.printSettings?.logoWidth || 120}
                      onChange={(e) =>
                        handlePrintSettingChange(
                          "logoWidth",
                          parseInt(e.target.value),
                        )
                      }
                      className="w-full h-2 bg-gray-200 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer accent-primary-600"
                    />
                  </div>
                )}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <Laptop size={20} className="text-purple-500" />
                أنواع الأجهزة
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddCategory()}
                    placeholder="إضافة نوع جديد..."
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-purple-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    onClick={handleAddCategory}
                    className="bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 hover:bg-purple-200 dark:hover:bg-purple-900/50 p-2 rounded-lg"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {formData.deviceCategories?.map((cat, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingCategoryIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingCategoryValue}
                            onChange={(e) => setEditingCategoryValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateCategory(idx, editingCategoryValue);
                                setEditingCategoryIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingCategoryIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-purple-400 dark:border-purple-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-purple-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdateCategory(idx, editingCategoryValue);
                              setEditingCategoryIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingCategoryIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{cat}</span>
                          <button
                            onClick={() => {
                              setEditingCategoryIdx(idx);
                              setEditingCategoryValue(cat);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-purple-500 transition-opacity p-0.5"
                            title="تعديل النوع"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemoveCategory(cat)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <Plug size={20} className="text-pink-500" />
                ملحقات الجهاز (المستلمة)
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAccessory}
                    onChange={(e) => setNewAccessory(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddAccessory()}
                    placeholder="إضافة ملحق (شاحن، شنطة...)"
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-pink-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    onClick={handleAddAccessory}
                    className="bg-pink-100 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 hover:bg-pink-200 dark:hover:bg-pink-900/50 p-2 rounded-lg"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(formData.deviceAccessories || []).map((item, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingAccessoryIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingAccessoryValue}
                            onChange={(e) => setEditingAccessoryValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateAccessory(idx, editingAccessoryValue);
                                setEditingAccessoryIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingAccessoryIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-pink-400 dark:border-pink-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-pink-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdateAccessory(idx, editingAccessoryValue);
                              setEditingAccessoryIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingAccessoryIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{item}</span>
                          <button
                            onClick={() => {
                              setEditingAccessoryIdx(idx);
                              setEditingAccessoryValue(item);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-pink-500 transition-opacity p-0.5"
                            title="تعديل الملحق"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemoveAccessory(item)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <UserIcon size={20} className="text-blue-500" />
                الفنيين
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTechnician}
                    onChange={(e) => setNewTechnician(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddTechnician()}
                    placeholder="إضافة اسم فني..."
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    onClick={handleAddTechnician}
                    className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-200 dark:hover:bg-blue-900/50 p-2 rounded-lg"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(formData.technicians || []).map((item, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingTechnicianIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingTechnicianValue}
                            onChange={(e) => setEditingTechnicianValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateTechnician(idx, editingTechnicianValue);
                                setEditingTechnicianIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingTechnicianIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-blue-400 dark:border-blue-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-blue-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdateTechnician(idx, editingTechnicianValue);
                              setEditingTechnicianIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingTechnicianIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{item}</span>
                          <button
                            onClick={() => {
                              setEditingTechnicianIdx(idx);
                              setEditingTechnicianValue(item);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-blue-500 transition-opacity p-0.5"
                            title="تعديل الفني"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemoveTechnician(item)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <Wrench size={20} className="text-orange-500" />
                قطع الغيار
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newPart}
                    onChange={(e) => setNewPart(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddPart()}
                    placeholder="إضافة قطعة غيار..."
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    onClick={handleAddPart}
                    className="bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 hover:bg-orange-200 dark:hover:bg-orange-900/50 p-2 rounded-lg"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(formData.spareParts || []).map((part, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingPartIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingPartValue}
                            onChange={(e) => setEditingPartValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdatePart(idx, editingPartValue);
                                setEditingPartIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingPartIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-orange-400 dark:border-orange-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-orange-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdatePart(idx, editingPartValue);
                              setEditingPartIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingPartIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{part}</span>
                          <button
                            onClick={() => {
                              setEditingPartIdx(idx);
                              setEditingPartValue(part);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-orange-500 transition-opacity p-0.5"
                            title="تعديل القطعة"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemovePart(part)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-6 flex items-center gap-2">
                <Building size={20} className="text-primary-500" />
                البيانات الأساسية
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    اسم المؤسسة
                  </label>
                  <div className="relative">
                    <Building
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => handleChange("name", e.target.value)}
                      className="w-full pr-10 pl-4 py-2 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    رقم الهاتف
                  </label>
                  <div className="relative">
                    <Phone
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={(e) => handleChange("phone", e.target.value)}
                      className="w-full pr-10 pl-4 py-2 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    البريد الإلكتروني
                  </label>
                  <div className="relative">
                    <Mail
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => handleChange("email", e.target.value)}
                      className="w-full pr-10 pl-4 py-2 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    العنوان
                  </label>
                  <div className="relative">
                    <MapPin
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={formData.address}
                      onChange={(e) => handleChange("address", e.target.value)}
                      className="w-full pr-10 pl-4 py-2 border border-gray-200 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-1 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700 group hover:border-indigo-200 dark:hover:border-indigo-800 transition-all duration-300">
              <div className="p-5 border-b border-gray-50 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 flex items-center justify-center">
                  <Tag size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-800 dark:text-white">
                    ماركات الأجهزة
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    الشركات المصنعة المعتمدة (Samsung, Apple, ...)
                  </p>
                </div>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex gap-2 relative">
                  <div className="relative flex-1">
                    <Smartphone
                      size={18}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                    />
                    <input
                      type="text"
                      value={newBrand}
                      onChange={(e) => setNewBrand(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddBrand()}
                      placeholder="أضف ماركة جديدة..."
                      className="w-full pr-10 pl-4 py-3 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-gray-900 dark:text-white text-sm transition-all"
                    />
                  </div>
                  <button
                    onClick={handleAddBrand}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white p-3 rounded-xl shadow-lg shadow-indigo-500/20 transition-all active:scale-95"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 max-h-48 overflow-y-auto p-1">
                  {(formData.deviceBrands || []).map((brand, idx) => (
                    <div
                      key={idx}
                      className="group/tag flex items-center gap-2 bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 pl-1 pr-3 py-1.5 rounded-lg text-sm text-gray-700 dark:text-gray-200 shadow-sm hover:border-indigo-300 dark:hover:border-indigo-500 transition-colors"
                    >
                      {editingBrandIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingBrandValue}
                            onChange={(e) => setEditingBrandValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateBrand(idx, editingBrandValue);
                                setEditingBrandIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingBrandIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-indigo-400 dark:border-indigo-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-indigo-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdateBrand(idx, editingBrandValue);
                              setEditingBrandIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingBrandIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span className="font-medium">{brand}</span>
                          <button
                            onClick={() => {
                              setEditingBrandIdx(idx);
                              setEditingBrandValue(brand);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-indigo-500 transition-opacity p-0.5"
                            title="تعديل الماركة"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemoveBrand(brand)}
                            className="w-5 h-5 flex items-center justify-center rounded-md text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                  {(formData.deviceBrands || []).length === 0 && (
                    <div className="text-center w-full py-4 text-gray-400 text-xs italic border-2 border-dashed border-gray-100 dark:border-slate-700 rounded-xl">
                      لا توجد ماركات مضافة
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <PenTool size={20} className="text-teal-500" />
                وصف المشاكل الشائعة
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newIssue}
                    onChange={(e) => setNewIssue(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleAddIssue()}
                    placeholder="إضافة وصف مشكلة (مثلاً: كسر شاشة)"
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-teal-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    onClick={handleAddIssue}
                    className="bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 hover:bg-teal-200 dark:hover:bg-teal-900/50 p-2 rounded-lg"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(formData.commonIssues || []).map((issue, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingIssueIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingIssueValue}
                            onChange={(e) => setEditingIssueValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateIssue(idx, editingIssueValue);
                                setEditingIssueIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingIssueIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[120px] bg-white dark:bg-slate-800 border border-teal-400 dark:border-teal-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-teal-500"
                            autoFocus
                          />
                          <button
                            onClick={() => {
                              handleUpdateIssue(idx, editingIssueValue);
                              setEditingIssueIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            onClick={() => setEditingIssueIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{issue}</span>
                          <button
                            onClick={() => {
                              setEditingIssueIdx(idx);
                              setEditingIssueValue(issue);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-teal-500 transition-opacity p-0.5"
                            title="تعديل المشكلة"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            onClick={() => handleRemoveIssue(issue)}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <MessageSquareWarning size={20} className="text-rose-500" />
                أسباب الإلغاء
              </h3>
              <div className="space-y-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCancellationReason}
                    onChange={(e) => setNewCancellationReason(e.target.value)}
                    onKeyDown={(e) =>
                      e.key === "Enter" && handleAddCancellationReason()
                    }
                    placeholder="إضافة سبب إلغاء جديد (مثلاً: ارتفاع تكلفة الإصلاح)"
                    className="flex-1 px-3 py-2 border border-gray-200 dark:border-slate-600 rounded-lg text-sm focus:ring-2 focus:ring-rose-500 outline-none text-gray-900 bg-white dark:bg-slate-700 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleAddCancellationReason}
                    className="bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 hover:bg-rose-200 dark:hover:bg-rose-900/50 p-2 rounded-lg cursor-pointer"
                    title="إضافة سبب إلغاء"
                  >
                    <Plus size={20} />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Array.isArray(formData.cancellationReasons)
                    ? formData.cancellationReasons
                    : DEFAULT_CANCELLATION_REASONS
                  ).map((reason, idx) => (
                    <span
                      key={idx}
                      className="group/tag flex items-center gap-1.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 px-2.5 py-1.5 rounded-md text-sm border border-gray-200 dark:border-slate-600 shadow-sm"
                    >
                      {editingCancellationReasonIdx === idx ? (
                        <div className="flex items-center gap-1.5 animate-fade-in">
                          <input
                            type="text"
                            value={editingCancellationReasonValue}
                            onChange={(e) =>
                              setEditingCancellationReasonValue(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                handleUpdateCancellationReason(
                                  idx,
                                  editingCancellationReasonValue,
                                );
                                setEditingCancellationReasonIdx(null);
                              } else if (e.key === "Escape") {
                                setEditingCancellationReasonIdx(null);
                              }
                            }}
                            className="px-1.5 py-0.5 max-w-[160px] bg-white dark:bg-slate-800 border border-rose-400 dark:border-rose-500 rounded text-xs text-gray-900 dark:text-white outline-none focus:ring-1 focus:ring-rose-500"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => {
                              handleUpdateCancellationReason(
                                idx,
                                editingCancellationReasonValue,
                              );
                              setEditingCancellationReasonIdx(null);
                            }}
                            className="text-green-600 hover:text-green-700 p-0.5 cursor-pointer"
                            title="حفظ"
                          >
                            <Check size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCancellationReasonIdx(null)}
                            className="text-gray-400 hover:text-red-500 p-0.5 cursor-pointer"
                            title="إلغاء"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <>
                          <span>{reason}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCancellationReasonIdx(idx);
                              setEditingCancellationReasonValue(reason);
                            }}
                            className="opacity-0 group-hover/tag:opacity-100 text-gray-400 hover:text-rose-500 transition-opacity p-0.5 cursor-pointer"
                            title="تعديل السبب"
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveCancellationReason(reason)}
                            className="text-gray-400 hover:text-red-500 cursor-pointer"
                            title="حذف السبب"
                          >
                            <X size={14} />
                          </button>
                        </>
                      )}
                    </span>
                  ))}
                  {(Array.isArray(formData.cancellationReasons)
                    ? formData.cancellationReasons
                    : DEFAULT_CANCELLATION_REASONS
                  ).length === 0 && (
                    <div className="text-center w-full py-4 text-gray-400 text-xs italic border-2 border-dashed border-gray-100 dark:border-slate-700 rounded-xl">
                      لا توجد أسباب إلغاء مضافة
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-slate-700">
              <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center gap-2">
                <List size={20} className="text-green-500" />
                حالات التذاكر
              </h3>
              <div className="flex flex-wrap items-end gap-3 mb-4 bg-gray-50 dark:bg-slate-700/50 p-3 rounded-xl border border-gray-100 dark:border-slate-600">
                <div className="flex-1 min-w-[150px]">
                  <label className="text-xs text-gray-500 mb-1 block">
                    اسم الحالة
                  </label>
                  <input
                    type="text"
                    value={newStatus.label}
                    onChange={(e) =>
                      setNewStatus({ ...newStatus, label: e.target.value })
                    }
                    placeholder="مثال: قيد الفحص"
                    className="w-full px-3 py-2 border border-gray-200 dark:border-slate-500 rounded-lg text-sm focus:ring-2 focus:ring-green-500 outline-none text-gray-900 bg-white dark:bg-slate-600 dark:text-white"
                  />
                </div>
                <div className="w-32">
                  <label className="text-xs text-gray-500 mb-1 block">
                    اللون
                  </label>
                  <select
                    value={newStatus.color}
                    onChange={(e) =>
                      setNewStatus({ ...newStatus, color: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-200 dark:border-slate-500 rounded-lg text-sm bg-white dark:bg-slate-600 text-gray-900 dark:text-white outline-none"
                  >
                    {[
                      { value: "gray", label: "⚪ رمادي" },
                      { value: "blue", label: "🔵 أزرق" },
                      { value: "green", label: "🟢 أخضر" },
                      { value: "red", label: "🔴 أحمر" },
                      { value: "yellow", label: "🟡 أصفر" },
                      { value: "orange", label: "🟠 برتقالي" },
                      { value: "purple", label: "🟣 بنفسجي" },
                      { value: "pink", label: "🪷 وردي" },
                      { value: "indigo", label: "🟣 نيلي" },
                    ].map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="w-36">
                  <label className="text-xs text-gray-500 mb-1 block">
                    النوع
                  </label>
                  <select
                    value={newStatus.type}
                    onChange={(e) =>
                      setNewStatus({
                        ...newStatus,
                        type: e.target.value as any,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-200 dark:border-slate-500 rounded-lg text-sm bg-white dark:bg-slate-600 text-gray-900 dark:text-white outline-none"
                  >
                    <option value="ACTIVE">جارية (نشطة)</option>
                    <option value="COMPLETED">منتهية (مكتملة)</option>
                    <option value="CANCELLED">ملغية</option>
                  </select>
                </div>
                <button
                  onClick={handleAddStatus}
                  className="bg-green-600 hover:bg-green-700 text-white p-2 rounded-lg h-[38px] w-[38px] flex items-center justify-center transition-colors"
                >
                  <Plus size={20} />
                </button>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {(formData.ticketStatuses || []).map((status) => (
                  <div
                    key={status.key}
                    className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-700/50 rounded-lg border border-gray-200 dark:border-slate-600 space-x-2"
                  >
                    {editingStatusKey === status.key ? (
                      <div className="flex items-center gap-2 w-full flex-wrap">
                        <input
                          type="text"
                          value={editStatusForm.label || ""}
                          onChange={(e) =>
                            setEditStatusForm({ ...editStatusForm, label: e.target.value })
                          }
                          className="flex-1 min-w-[120px] px-2 py-1 border border-gray-200 dark:border-slate-500 rounded-lg text-sm bg-white dark:bg-slate-600 text-gray-900 dark:text-white outline-none"
                          placeholder="الاسم"
                        />
                        <select
                          value={editStatusForm.color || "gray"}
                          onChange={(e) =>
                            setEditStatusForm({ ...editStatusForm, color: e.target.value })
                          }
                          className={`px-2 py-1 border border-gray-200 dark:border-slate-500 rounded-lg text-sm bg-white dark:bg-slate-600 outline-none w-28 text-${editStatusForm.color}-600 font-bold`}
                        >
                          <option value="gray">⚪ رمادي</option>
                          <option value="blue">🔵 أزرق</option>
                          <option value="green">🟢 أخضر</option>
                          <option value="yellow">🟡 أصفر</option>
                          <option value="orange">🟠 برتقالي</option>
                          <option value="red">🔴 أحمر</option>
                          <option value="purple">🟣 بنفسجي</option>
                          <option value="pink">🪷 وردي</option>
                          <option value="indigo">🟣 نيلي</option>
                        </select>
                        <select
                          value={editStatusForm.type || "ACTIVE"}
                          onChange={(e) =>
                            setEditStatusForm({ ...editStatusForm, type: e.target.value as any })
                          }
                          className="px-2 py-1 border border-gray-200 dark:border-slate-500 rounded-lg text-sm bg-white dark:bg-slate-600 text-gray-900 dark:text-white outline-none w-24"
                        >
                          <option value="ACTIVE">جارية</option>
                          <option value="COMPLETED">منتهية</option>
                          <option value="CANCELLED">ملغية</option>
                        </select>
                        <div className="flex gap-1 mr-auto shrink-0">
                           <button
                             onClick={handleUpdateStatus}
                             className="text-green-600 hover:text-green-700 bg-green-50 dark:bg-green-900/30 p-1 rounded-md"
                             disabled={!editStatusForm.label}
                           >
                             <Check size={16} />
                           </button>
                           <button
                             onClick={() => {
                               setEditingStatusKey(null);
                               setEditStatusForm({});
                             }}
                             className="text-gray-500 hover:text-gray-700 bg-gray-100 dark:bg-slate-600 p-1 rounded-md"
                           >
                             <X size={16} />
                           </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-3">
                          <span
                            className={`w-3 h-3 rounded-full ${getStatusColorClassesByColor(status.color).dotClass} shadow-xs shrink-0`}
                          ></span>
                          <span className="font-medium text-gray-800 dark:text-white text-sm">
                            {cleanStatusText(status.label)}
                          </span>
                          <span className="text-xs text-gray-400">
                            (
                            {status.type === "ACTIVE"
                              ? "جارية"
                              : status.type === "COMPLETED"
                                ? "منتهية"
                                : "ملغية"}
                            )
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => startEditingStatus(status)}
                            className="text-blue-500 hover:text-blue-600 p-1 rounded-md hover:bg-blue-50 dark:hover:bg-blue-900/20"
                            title="تعديل"
                          >
                            <PenTool size={16} />
                          </button>
                          {!status.isSystem && (
                            <button
                              onClick={() => handleRemoveStatus(status.key)}
                              className="text-gray-400 hover:text-red-500 p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-900/20"
                              title="حذف"
                            >
                              <X size={16} />
                            </button>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        </div>
      )}

      {/* DANGER ZONE CONFIRMATION MODAL */}
      {resetConfirmation && (
        <div className="fixed inset-0 bg-slate-950/60 z-[100] flex items-center justify-center p-4 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-[2.5rem] p-6 md:p-8 shadow-[0_30px_75px_rgba(239,68,68,0.15)] border border-red-100 dark:border-red-950/60 text-center overflow-hidden animate-scale-up">
            <div className="absolute -top-10 -left-10 w-40 h-40 bg-red-500/5 rounded-full blur-2xl pointer-events-none" />
            
            <div className="flex flex-col items-center">
              <div className="relative mb-6">
                <div className="absolute inset-0 rounded-full bg-red-500/20 animate-ping opacity-75" />
                <div className="relative w-20 h-20 rounded-full bg-gradient-to-tr from-red-500 to-rose-600 flex items-center justify-center text-white shadow-xl shadow-red-500/30">
                  <AlertTriangle size={36} />
                </div>
              </div>
              
              <span className="px-3.5 py-1 bg-red-50 dark:bg-rose-950/50 text-red-700 dark:text-rose-300 rounded-full text-[11px] font-black tracking-wider mb-3">
                {resetConfirmation === "ALL" ? "إجراء مصيري وحرج" : "تأكيد مسح البيانات"}
              </span>

              <h3 className="text-2xl font-black text-slate-900 dark:text-white mb-3 tracking-tight">
                {resetConfirmation === "ALL" ? "تحذير أمني شديد الـخـطورة!" : "هل أنت متأكد من الحذف؟"}
              </h3>
              
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-350 leading-relaxed max-w-xs mb-8">
                {resetConfirmation === "TICKETS" &&
                  "أنت على وشك حذف جميع تذاكر الصيانة نهائياً. سيتم حذف التواريخ، والأعطال، وتكاليف الإصلاح ولن تتمكن من استعادتها."}
                {resetConfirmation === "CUSTOMERS" &&
                  "سيتم حذف كافة الأسماء والعملاء والشركاء المسجلين تماماً. لن يؤثر ذلك على كود التذاكر لكنها لن ترتبط بأي حساب."}
                {resetConfirmation === "ALL" &&
                  "إعادة ضبط مصنع شاملة! سيقوم النظام بتصفير كافة الإعدادات، التذاكر، العملاء، وحسابات الفنيين ليعود كأنك قمت بتحميله للتو."}
              </p>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                <button
                  type="button"
                  onClick={() => setResetConfirmation(null)}
                  className="w-full py-3.5 px-6 rounded-2xl text-slate-600 dark:text-slate-300 font-bold text-sm bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-755 transition-all active:scale-[0.98] order-last sm:order-first"
                >
                  تراجع وإلغاء
                </button>
                <button
                  type="button"
                  onClick={executeReset}
                  className="w-full py-3.5 px-6 rounded-2xl text-white font-black text-sm bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-755 hover:to-rose-755 transition-all shadow-lg shadow-red-500/20 active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <Trash2 size={16} />
                  <span>تأكيد ومسح الآن</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RESTORE SUCCESS MODAL */}
      {showRestoreSuccess && (
        <div className="fixed inset-0 bg-black/60 z-[110] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-sm shadow-2xl border border-emerald-100 dark:border-emerald-900/50 p-8 text-center animate-scale-up">
            <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 rounded-full flex items-center justify-center mx-auto mb-6 text-emerald-600">
              <CheckCircle2
                size={48}
                strokeWidth={2.5}
                className="animate-in zoom-in duration-500"
              />
            </div>
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3">
              تمت الاستعادة بنجاح!
            </h3>
            <p className="text-gray-500 dark:text-gray-400 mb-8 leading-relaxed font-medium">
              لقد تم تحديث قاعدة بيانات النظام بالكامل من ملف النسخة الاحتياطية
              المختار.
            </p>
            <button
              onClick={() => setShowRestoreSuccess(false)}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-2xl font-bold shadow-lg shadow-emerald-500/30 transition-all active:scale-95"
            >
              موافق، ممتاز
            </button>
          </div>
        </div>
      )}

      {notification && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 px-6 py-3 rounded-2xl shadow-xl flex items-center gap-3 z-[200] animate-in slide-in-from-bottom border ${
            notification.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-900 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200"
              : "bg-red-50 dark:bg-red-900 border-red-200 dark:border-red-800 text-red-800 dark:text-red-200"
          }`}
        >
          {notification.type === "success" ? (
            <CheckCircle2 size={24} className="text-emerald-500 shrink-0" />
          ) : (
            <AlertCircle size={24} className="text-red-500 shrink-0" />
          )}
          <span className="font-bold">{notification.message}</span>
        </div>
      )}

      <AnimatePresence>
        {showRestoreSuccessModal && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowRestoreSuccessModal(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-8 shadow-2xl dark:bg-slate-800"
            >
              <div className="absolute top-0 left-0 h-2 w-full bg-gradient-to-r from-emerald-400 to-teal-500" />

              <div className="flex flex-col items-center text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.1, type: "spring", damping: 15 }}
                  className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-emerald-100 text-emerald-500 dark:bg-emerald-900/30"
                >
                  <Sparkles size={48} className="animate-pulse" />
                </motion.div>

                <h3 className="mb-2 text-2xl font-black text-gray-900 dark:text-white">
                  تم الاستعادة بنجاح!
                </h3>
                <p className="mb-8 text-gray-500 dark:text-gray-400">
                  تمت مزامنة جميع الإعدادات، التذاكر، والعملاء من نسختك السحابية
                  بنجاح، النظام جاهز للعمل.
                </p>

                <button
                  onClick={() => setShowRestoreSuccessModal(false)}
                  className="w-full rounded-2xl bg-gray-900 px-6 py-4 text-base font-bold text-white transition-all hover:bg-gray-800 hover:shadow-lg dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100"
                >
                  متابعة العمل
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDriveRestoreModal && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowDriveRestoreModal(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="relative w-full max-w-md overflow-hidden rounded-3xl bg-white p-8 shadow-2xl dark:bg-slate-800"
            >
              <div className="absolute top-0 left-0 h-2 w-full bg-gradient-to-r from-yellow-400 to-amber-500" />

              <div className="flex flex-col">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-yellow-100 text-yellow-600 dark:bg-yellow-900/30 dark:text-yellow-400 self-center">
                  <Download size={28} />
                </div>

                <h3 className="mb-2 text-xl font-black text-slate-900 dark:text-white text-center">
                  استعادة نسخة Google Drive
                </h3>
                <p className="mb-4 text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
                  اختر أقسام البيانات التي ترغب في استرجاعها من هذا الملف الاحتياطي. سيتم استبدال البيانات الحالية بالأقسام المحددة.
                </p>

                {/* File information */}
                {googleDriveBackups.find(f => f.id === showDriveRestoreModal) && (() => {
                  const file = googleDriveBackups.find(f => f.id === showDriveRestoreModal)!;
                  return (
                    <div className="mb-4 p-3 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800 text-right">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-300 truncate" dir="ltr">
                        {file.name}
                      </p>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                        الحجم: {file.size ? `${(parseInt(file.size) / 1024).toFixed(1)} KB` : "غير معروف"} • {new Date(file.createdTime).toLocaleString("ar-EG")}
                      </p>
                    </div>
                  );
                })()}

                {/* Selection options */}
                <div className="space-y-3 mb-6 bg-slate-50/50 dark:bg-slate-900/20 p-4 rounded-xl border border-slate-100 dark:border-slate-800/85">
                  <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cloudRestoreSelection.settings}
                      onChange={(e) =>
                        setCloudRestoreSelection({
                          ...cloudRestoreSelection,
                          settings: e.target.checked,
                        })
                      }
                      className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                    />
                    <span>استعادة الإعدادات العامة للمتجر</span>
                  </label>

                  <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cloudRestoreSelection.tickets}
                      onChange={(e) =>
                        setCloudRestoreSelection({
                          ...cloudRestoreSelection,
                          tickets: e.target.checked,
                        })
                      }
                      className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                    />
                    <span>استعادة التذاكر وقائمة الصيانة</span>
                  </label>

                  <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cloudRestoreSelection.customers}
                      onChange={(e) =>
                        setCloudRestoreSelection({
                          ...cloudRestoreSelection,
                          customers: e.target.checked,
                        })
                      }
                      className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                    />
                    <span>استعادة سجلات وبيانات العملاء</span>
                  </label>

                  <label className="flex items-center gap-3 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={cloudRestoreSelection.users}
                      onChange={(e) =>
                        setCloudRestoreSelection({
                          ...cloudRestoreSelection,
                          users: e.target.checked,
                        })
                      }
                      className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                    />
                    <span>استعادة حسابات المستخدمين وصلاحياتهم</span>
                  </label>
                </div>

                <div className="flex w-full gap-3">
                  <button
                    onClick={() => setShowDriveRestoreModal(null)}
                    type="button"
                    disabled={isDriveRestoring}
                    className="flex-1 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-white dark:hover:bg-slate-600 py-3 text-sm font-bold transition-all"
                  >
                    إلغاء
                  </button>
                  <button
                    onClick={() => executeDriveRestore(showDriveRestoreModal)}
                    type="button"
                    disabled={isDriveRestoring || (!cloudRestoreSelection.settings && !cloudRestoreSelection.tickets && !cloudRestoreSelection.customers && !cloudRestoreSelection.users)}
                    className="flex-1 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white py-3 text-sm font-bold transition-all hover:shadow-lg disabled:opacity-40 flex items-center justify-center gap-1"
                  >
                    {isDriveRestoring ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Download size={14} />
                    )}
                    بدء الاستعادة
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Google Duplicates Modal */}

      {/* Google Contacts Duplicates Cleaner Modal */}
      <GoogleDuplicatesModal
        isOpen={isDuplicatesModalOpen}
        onClose={() => setIsDuplicatesModalOpen(false)}
        token={googleToken}
        googleEmail={primaryAccountEmail}
        onEnsureToken={ensureGoogleToken}
        onDuplicatesCleaned={(deletedCount) => {
          alert(`تم تنظيف وحذف ${deletedCount} جهة اتصال مكررة بنجاح من حساب Google!`);
        }}
      />

      {/* Theme & Appearance Customizer Modal */}
      <ThemeModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
        storeSettings={formData}
        onUpdateSettings={(updated) => {
          setFormData(updated);
          setSettings(updated);
          setIsSaved(true);
          setTimeout(() => setIsSaved(false), 2500);
        }}
      />
    </div>
  );
};

export default Settings;
const ReceiptIcon = ({ size }: { size: number }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2 1-2 1-2 1-2 1Z" />
    <path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8" />
    <path d="M12 17V7" />
  </svg>
);
