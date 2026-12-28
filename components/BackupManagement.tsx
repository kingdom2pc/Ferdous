import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Database,
  Cloud,
  Download,
  UploadCloud,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Trash2,
  FolderUp,
  FolderCheck,
  Clock,
  Key,
  ArrowLeftRight,
  FileJson,
  FileSpreadsheet,
  Layers,
  Activity,
  Check,
  X,
  Info,
  Calendar,
  HardDrive,
  Users,
  Smartphone,
  LogOut,
  FolderSync,
  History,
  Lock,
  Search,
  ShieldAlert,
  Wrench,
  Gauge,
  FileCheck,
  FileWarning,
  Filter,
  Sparkles,
  Share2,
  Copy,
  Mail,
  MessageCircle,
  Laptop,
  Tablet,
} from 'lucide-react';
import { StoreSettings, Ticket, Customer, User } from '../types';
import {
  BackupSnapshot,
  saveSnapshot,
  getSnapshots,
  deleteSnapshot,
  clearAllSnapshots,
} from '../lib/localSnapshots';
import {
  DriveFile,
  findOrCreateFolder,
  uploadBackupToDrive,
  listDriveBackups,
  downloadDriveBackup,
  deleteDriveBackup,
  setCachedToken,
  getCachedToken,
  reauthorizePrimaryGoogleDrive,
} from '../lib/googleDriveBackup';
import {
  saveDirectoryHandle,
  getDirectoryHandle,
  removeDirectoryHandle,
  verifyFolderPermission,
  requestFolderPermission,
  writeBackupToFolder,
} from '../lib/localFolderBackup';
import { exportTicketsToCSV, exportCustomersToCSV } from '../lib/csvExport';
import { auth } from '../lib/firebase';
import { normalizeBackupData, restoreAccountBackup } from '../lib/useFirestore';

export interface IntegrityIssue {
  id: string;
  type: 'TICKET_ORPHAN' | 'INVALID_PRICE' | 'DUPLICATE_PHONE' | 'MISSING_DEVICE' | 'CORRUPTED_DATE';
  severity: 'WARNING' | 'ERROR';
  description: string;
  affectedId: string;
  fixable: boolean;
}

interface BackupData {
  timestamp: string;
  version?: string;
  settings?: StoreSettings;
  tickets?: Ticket[];
  customers?: Customer[];
  users?: User[];
  meta?: {
    appName?: string;
    exportDate?: string;
    totalTickets?: number;
    totalCustomers?: number;
    totalRevenue?: number;
    integrityHash?: string;
    formatVersion?: string;
  };
}

interface BackupManagementProps {
  settings: StoreSettings;
  setSettings: React.Dispatch<React.SetStateAction<StoreSettings>> | ((settings: StoreSettings) => void);
  tickets: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>> | ((tickets: Ticket[]) => void);
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>> | ((customers: Customer[]) => void);
  users: User[];
  setUsers: React.Dispatch<React.SetStateAction<User[]>> | ((users: User[]) => void);
  currentUser: User;
}

type TabType = 'OVERVIEW' | 'SNAPSHOTS' | 'INTEGRITY' | 'DRIVE' | 'SCHEDULE' | 'EXPORT_RESET';

export const BackupManagement: React.FC<BackupManagementProps> = ({
  settings,
  setSettings,
  tickets,
  setTickets,
  customers,
  setCustomers,
  users,
  setUsers,
  currentUser,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('OVERVIEW');

  // --- Drag and Drop File State ---
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  // --- Snapshot Search & Filter State ---
  const [snapshotFilter, setSnapshotFilter] = useState<'ALL' | 'MANUAL' | 'AUTO' | 'SCHEDULED' | 'RESTORE_SAFETY'>('ALL');
  const [snapshotSearch, setSnapshotSearch] = useState('');

  // --- Database Integrity & Health State ---
  const [integrityIssues, setIntegrityIssues] = useState<IntegrityIssue[]>([]);
  const [isAuditing, setIsAuditing] = useState(false);
  const [hasAudited, setHasAudited] = useState(false);
  const [isAutoRepairing, setIsAutoRepairing] = useState(false);

  // --- Local Snapshots State ---
  const [localSnapshots, setLocalSnapshots] = useState<BackupSnapshot[]>([]);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [snapshotDescription, setSnapshotDescription] = useState('');
  const [isTakingSnapshot, setIsTakingSnapshot] = useState(false);

  // --- Google Drive State (Bound directly to Primary Login Account) ---
  const [googleDriveToken, setGoogleDriveToken] = useState<string | null>(getCachedToken());
  const [googleDriveBackups, setGoogleDriveBackups] = useState<DriveFile[]>([]);
  const [isDriveLoading, setIsDriveLoading] = useState(false);
  const [isDriveBackingUp, setIsDriveBackingUp] = useState(false);
  const [isDriveRestoring, setIsDriveRestoring] = useState(false);
  const [googleEmail, setGoogleEmail] = useState<string | null>(
    () => auth?.currentUser?.email || currentUser?.email || localStorage.getItem('google_user_email') || null
  );
  const primaryAccountEmail = auth?.currentUser?.email || currentUser?.email || googleEmail || null;
  const hasActiveDriveSession = Boolean(googleDriveToken);

  // --- Local Folder Handle State ---
  const [folderHandle, setFolderHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [selectedFolderName, setSelectedFolderName] = useState<string>('');
  const [folderPermissionGranted, setFolderPermissionGranted] = useState(false);
  const isIframe = typeof window !== 'undefined' && window.self !== window.top;

  // --- 1-Click Instant Full Backup State ---
  const [isInstantBackingUp, setIsInstantBackingUp] = useState(false);

  // --- Cross-Device Backup File Sharing State (Mobile, iPad, Computer) ---
  const [isSharingBackup, setIsSharingBackup] = useState(false);
  const [copiedShareJson, setCopiedShareJson] = useState(false);
  const [shareModalPayload, setShareModalPayload] = useState<{
    filename: string;
    jsonStr: string;
    sizeKb: string;
    title: string;
    summaryText: string;
    ticketsCount: number;
    customersCount: number;
  } | null>(null);

  // --- Inspection & Restore Modal State ---
  const [inspectedBackup, setInspectedBackup] = useState<{
    source: 'FILE' | 'SNAPSHOT' | 'DRIVE';
    filename?: string;
    data: BackupData;
    fileSizeStr?: string;
  } | null>(null);
  const [restoreMode, setRestoreMode] = useState<'OVERWRITE' | 'MERGE'>('OVERWRITE');
  const [restoreSelection, setRestoreSelection] = useState({
    settings: true,
    tickets: true,
    customers: true,
    users: true,
  });
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreSuccessReport, setRestoreSuccessReport] = useState<{
    mode: 'OVERWRITE' | 'MERGE';
    ticketsCount: number;
    customersCount: number;
    usersCount: number;
    hasSettings: boolean;
  } | null>(null);

  // --- Custom Export Selection ---
  const [exportSelection, setExportSelection] = useState({
    settings: true,
    tickets: true,
    customers: true,
    users: true,
  });

  // --- Danger Zone / Reset State ---
  const [resetModalType, setResetModalType] = useState<'TICKETS' | 'CUSTOMERS' | 'ALL' | null>(null);
  const [resetConfirmInput, setResetConfirmInput] = useState('');

  // --- Toast Notification ---
  const [notification, setNotification] = useState<{
    message: string;
    type: 'success' | 'error' | 'info';
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 5500);
  };

  const fileInputRef = useRef<HTMLInputElement>(null);

  // -------------------------------------------------------------
  // Data Safety Health Calculation
  // -------------------------------------------------------------
  const backupHealth = useMemo(() => {
    const lastDates: number[] = [];
    if (settings.backupSettings?.lastBackupDate) {
      lastDates.push(new Date(settings.backupSettings.lastBackupDate).getTime());
    }
    if (settings.backupSettings?.lastLocalBackupDate) {
      lastDates.push(new Date(settings.backupSettings.lastLocalBackupDate).getTime());
    }
    if (settings.backupSettings?.lastDriveBackupDate) {
      lastDates.push(new Date(settings.backupSettings.lastDriveBackupDate).getTime());
    }
    if (localSnapshots.length > 0) {
      lastDates.push(new Date(localSnapshots[0].timestamp).getTime());
    }

    if (lastDates.length === 0) {
      return {
        score: 30,
        status: 'CRITICAL',
        label: 'خطر! لم يتم أخذ نسخة مؤخراً',
        color: 'text-rose-600 dark:text-rose-400',
        bg: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900',
        lastDate: null,
      };
    }

    const latest = Math.max(...lastDates);
    const diffHours = (Date.now() - latest) / (1000 * 60 * 60);

    if (diffHours <= 24) {
      return {
        score: 100,
        status: 'EXCELLENT',
        label: 'ممتاز وآمن (محدث خلال 24 ساعة)',
        color: 'text-emerald-600 dark:text-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900',
        lastDate: new Date(latest),
      };
    } else if (diffHours <= 168) {
      return {
        score: 75,
        status: 'GOOD',
        label: 'جيد (آخر نسخة منذ عدة أيام)',
        color: 'text-amber-600 dark:text-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900',
        lastDate: new Date(latest),
      };
    } else {
      return {
        score: 40,
        status: 'WARNING',
        label: 'تحذير! النسخة الاحتياطية قديمة (> 7 أيام)',
        color: 'text-rose-600 dark:text-rose-400',
        bg: 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900',
        lastDate: new Date(latest),
      };
    }
  }, [settings.backupSettings, localSnapshots]);

  // Financial total of tickets
  const totalRevenueCalculated = useMemo(() => {
    return tickets.reduce((sum, t) => sum + (Number(t.costEstimate) || 0) - (Number(t.discount) || 0), 0);
  }, [tickets]);

  // Storage Telemetry Metrics
  const storageMetrics = useMemo(() => {
    let localStorageBytes = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key) {
          const val = localStorage.getItem(key) || '';
          localStorageBytes += (key.length + val.length) * 2;
        }
      }
    } catch (e) {}

    const activeJsonBytes = new Blob([
      JSON.stringify({ settings, tickets, customers, users })
    ]).size;

    const totalSnapshotsBytes = localSnapshots.reduce((sum, s) => sum + (s.sizeBytes || 0), 0);
    const approxQuota = 5 * 1024 * 1024; // 5 MB typical browser localStorage limit
    const percentUsed = Math.min(100, Math.max(1, Math.round((localStorageBytes / approxQuota) * 100)));

    return {
      activeJsonKb: (activeJsonBytes / 1024).toFixed(1),
      localStorageKb: (localStorageBytes / 1024).toFixed(1),
      percentUsed,
      totalSnapshotsCount: localSnapshots.length,
      totalSnapshotsKb: (totalSnapshotsBytes / 1024).toFixed(1),
    };
  }, [settings, tickets, customers, users, localSnapshots]);

  // Filtered Snapshots
  const filteredSnapshots = useMemo(() => {
    return localSnapshots.filter((s) => {
      if (snapshotFilter !== 'ALL' && s.type !== snapshotFilter) return false;
      if (snapshotSearch.trim()) {
        const q = snapshotSearch.toLowerCase();
        const matchDesc = (s.description || '').toLowerCase().includes(q);
        const matchDate = new Date(s.timestamp).toLocaleString('ar-SA').toLowerCase().includes(q);
        if (!matchDesc && !matchDate) return false;
      }
      return true;
    });
  }, [localSnapshots, snapshotFilter, snapshotSearch]);

  // Load local snapshots
  const fetchSnapshots = async () => {
    setIsLoadingSnapshots(true);
    try {
      const list = await getSnapshots();
      setLocalSnapshots(list);
    } catch (err) {
      console.error('Failed loading snapshots:', err);
    } finally {
      setIsLoadingSnapshots(false);
    }
  };

  useEffect(() => {
    fetchSnapshots();
  }, []);

  // Check saved directory handle
  useEffect(() => {
    const checkHandle = async () => {
      try {
        const handle = await getDirectoryHandle();
        if (handle) {
          setFolderHandle(handle);
          setSelectedFolderName(handle.name);
          const hasPerm = await verifyFolderPermission(handle, false);
          setFolderPermissionGranted(hasPerm);
        }
      } catch (err) {
        console.error('Failed reading directory handle:', err);
      }
    };
    checkHandle();
  }, []);

  // Fetch Google Drive backups if token is present
  const refreshDriveFiles = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || googleDriveToken || getCachedToken();
    if (!activeToken) return;
    setIsDriveLoading(true);
    try {
      const folderId = await findOrCreateFolder(activeToken);
      const files = await listDriveBackups(activeToken, folderId);
      setGoogleDriveBackups(files);
    } catch (err: any) {
      if (err?.status === 401 || (err?.message && err.message.includes('401')) || !getCachedToken()) {
        console.warn('Drive refresh: session expired (401), resetting token');
        setGoogleDriveToken(null);
        setCachedToken(null);
        setGoogleDriveBackups([]);
      } else {
        console.error('Drive refresh error:', err);
      }
    } finally {
      setIsDriveLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'DRIVE' || activeTab === 'OVERVIEW') {
      const token = googleDriveToken || getCachedToken();
      if (token) {
        refreshDriveFiles(token);
      }
    }
  }, [activeTab, googleDriveToken]);

  // Synchronize primary Google account Drive session state globally
  useEffect(() => {
    const handleAuthChange = (e: any) => {
      if (e?.detail) {
        const token = e.detail.token || null;
        setGoogleDriveToken(token);
        setGoogleEmail(e.detail.email || auth?.currentUser?.email || currentUser?.email || null);
        if (token) {
          refreshDriveFiles(token);
        } else {
          setGoogleDriveBackups([]);
        }
      } else {
        const cached = getCachedToken();
        setGoogleDriveToken(cached);
        setGoogleEmail(auth?.currentUser?.email || currentUser?.email || localStorage.getItem('google_user_email'));
        if (cached) refreshDriveFiles(cached);
      }
    };
    window.addEventListener('google_account_changed', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    return () => {
      window.removeEventListener('google_account_changed', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
    };
  }, [currentUser?.email]);

  // -------------------------------------------------------------
  // Instant 1-Click Complete Backup
  // -------------------------------------------------------------
  const handleInstantFullBackup = async () => {
    setIsInstantBackingUp(true);
    try {
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;

      const backupPayload: BackupData = {
        timestamp: now.toISOString(),
        version: '1.2.0',
        settings,
        tickets,
        customers,
        users,
        meta: {
          appName: settings.name || 'Smart Repair Pro',
          exportDate: now.toLocaleString('ar-SA'),
          totalTickets: tickets.length,
          totalCustomers: customers.length,
          totalRevenue: totalRevenueCalculated,
        },
      };

      // 1. Download file to device
      const jsonStr = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `repair_pro_backup_${dateStr}_${timeStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // 2. Save local snapshot to IndexedDB
      await saveSnapshot(backupPayload, 'MANUAL', `نسخ شامل يدوي بضغطة زر (${tickets.length} تذكرة)`);
      await fetchSnapshots();

      // 3. If Google Drive is connected, upload to Drive
      let driveSuccess = false;
      const activeToken = googleDriveToken || getCachedToken();
      if (activeToken) {
        try {
          const folderId = await findOrCreateFolder(activeToken);
          await uploadBackupToDrive(activeToken, backupPayload, folderId);
          driveSuccess = true;
          await refreshDriveFiles(activeToken);
        } catch (dErr) {
          console.warn('Google Drive automatic sync in 1-click backup failed:', dErr);
        }
      }

      // 4. If directory handle is permitted, save to local folder
      let folderSuccess = false;
      if (folderHandle && folderPermissionGranted) {
        try {
          await writeBackupToFolder(folderHandle, backupPayload);
          folderSuccess = true;
        } catch (fErr) {
          console.warn('Folder handle automatic save failed:', fErr);
        }
      }

      // 5. Update settings metadata
      const updatedSettings: StoreSettings = {
        ...settings,
        backupSettings: {
          ...settings.backupSettings,
          lastBackupDate: now.toISOString(),
          lastLocalBackupDate: now.toISOString(),
          lastDriveBackupDate: driveSuccess ? now.toISOString() : settings.backupSettings?.lastDriveBackupDate,
        },
      };
      setSettings(updatedSettings);
      localStorage.setItem('store_settings', JSON.stringify(updatedSettings));

      const extraNotes: string[] = ['تم تنزيل ملف النسخة لجهازك بنجاح'];
      extraNotes.push('تم حفظ لقطة أمان محلية سريعة');
      if (driveSuccess) extraNotes.push('تم رفع النسخة إلى Google Drive');
      if (folderSuccess) extraNotes.push(`تم الحفظ في المجلد المحلي (${selectedFolderName})`);

      showToast(`تم إنشاء النسخة الاحتياطية الشاملة بنجاح! ✨\n${extraNotes.join(' • ')}`, 'success');
    } catch (err: any) {
      showToast(`تعذر إتمام النسخ الاحتياطي: ${err.message || err}`, 'error');
    } finally {
      setIsInstantBackingUp(false);
    }
  };

  // -------------------------------------------------------------
  // Cross-Device Backup File Sharing (Mobile / iPad / Computer)
  // -------------------------------------------------------------
  const triggerJsonDownload = (filename: string, jsonStr: string) => {
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const canUseNativeFileShare = (filename: string, jsonStr: string): File | null => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof File === 'undefined') {
      return null;
    }
    try {
      const jsonFile = new File([jsonStr], filename, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [jsonFile] })) {
        return jsonFile;
      }
      // Some iOS / iPadOS Safari versions require text/plain MIME for .json attachments
      const textJsonFile = new File([jsonStr], filename, { type: 'text/plain;charset=utf-8' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [textJsonFile] })) {
        return textJsonFile;
      }
    } catch {
      return null;
    }
    return null;
  };

  const tryNativeShareFile = async (
    filename: string,
    jsonStr: string,
    title: string,
    summaryText: string
  ): Promise<'SHARED' | 'CANCELLED' | 'UNSUPPORTED'> => {
    const shareFile = canUseNativeFileShare(filename, jsonStr);
    if (!shareFile) return 'UNSUPPORTED';

    try {
      await navigator.share({
        files: [shareFile],
        title,
        text: summaryText,
      });
      return 'SHARED';
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        return 'CANCELLED';
      }
      return 'UNSUPPORTED';
    }
  };

  const shareBackupPayload = async (
    backupData: BackupData,
    filename: string,
    titleLabel?: string
  ) => {
    setIsSharingBackup(true);
    try {
      const jsonStr = JSON.stringify(backupData, null, 2);
      const sizeBytes = new Blob([jsonStr]).size;
      const sizeKb = (sizeBytes / 1024).toFixed(1);
      const tCount = Array.isArray(backupData.tickets) ? backupData.tickets.length : 0;
      const cCount = Array.isArray(backupData.customers) ? backupData.customers.length : 0;
      const storeTitle = backupData.meta?.appName || settings.name || 'مدير الصيانة الذكي';
      const title = titleLabel || `نسخة احتياطية - ${storeTitle}`;
      const summaryText = `ملف النسخة الاحتياطية لنظام ${storeTitle}\nالملف: ${filename}\nالتذاكر: ${tCount} | العملاء: ${cCount}\nالحجم: ${sizeKb} KB`;

      // Try native OS share sheet first (iOS, iPadOS, Android, macOS Safari, Windows Edge/Chrome)
      const nativeResult = await tryNativeShareFile(filename, jsonStr, title, summaryText);
      if (nativeResult === 'SHARED') {
        showToast('تمت مشاركة ملف النسخة الاحتياطية بنجاح!', 'success');
        return;
      }
      if (nativeResult === 'CANCELLED') {
        return;
      }

      // Fallback: Open dedicated cross-device share modal (Computer / unsupported browsers / iframe)
      setCopiedShareJson(false);
      setShareModalPayload({
        filename,
        jsonStr,
        sizeKb,
        title,
        summaryText,
        ticketsCount: tCount,
        customersCount: cCount,
      });
    } catch (err: any) {
      showToast(`تعذر تجهيز ملف المشاركة: ${err?.message || err}`, 'error');
    } finally {
      setIsSharingBackup(false);
    }
  };

  const handleShareInstantBackup = async () => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const timeStr = `${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
    const filename = `repair_pro_backup_${dateStr}_${timeStr}.json`;

    const backupPayload: BackupData = {
      timestamp: now.toISOString(),
      version: '1.2.0',
      settings,
      tickets,
      customers,
      users,
      meta: {
        appName: settings.name || 'Smart Repair Pro',
        exportDate: now.toLocaleString('ar-SA'),
        totalTickets: tickets.length,
        totalCustomers: customers.length,
        totalRevenue: totalRevenueCalculated,
      },
    };

    await shareBackupPayload(backupPayload, filename);
  };

  const handleShareSelectiveBackup = async () => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const filename = `repair_pro_custom_backup_${dateStr}.json`;

    const payload: BackupData = {
      timestamp: now.toISOString(),
      version: '1.2.0',
      settings: exportSelection.settings ? settings : undefined,
      tickets: exportSelection.tickets ? tickets : undefined,
      customers: exportSelection.customers ? customers : undefined,
      users: exportSelection.users ? users : undefined,
      meta: {
        appName: settings.name,
        exportDate: now.toLocaleString('ar-SA'),
        totalTickets: exportSelection.tickets ? tickets.length : 0,
        totalCustomers: exportSelection.customers ? customers.length : 0,
      },
    };

    await shareBackupPayload(payload, filename, `نسخة احتياطية مخصصة - ${settings.name || 'مدير الصيانة'}`);
  };

  const handleShareDriveFile = async (file: DriveFile) => {
    let activeToken = googleDriveToken || getCachedToken();
    if (!activeToken) {
      activeToken = await ensurePrimaryDriveToken();
      if (!activeToken) return;
    }
    setIsSharingBackup(true);
    try {
      const data = await downloadDriveBackup(activeToken, file.id);
      const fname = file.name.endsWith('.json') ? file.name : `${file.name}.json`;
      await shareBackupPayload(data as BackupData, fname, `نسخة احتياطية (Google Drive) - ${settings.name || 'مدير الصيانة'}`);
    } catch (err: any) {
      showToast(`تعذر تجهيز ملف Google Drive للمشاركة: ${err?.message || err}`, 'error');
      setIsSharingBackup(false);
    }
  };

  // -------------------------------------------------------------
  // Manual Local Snapshot Creation
  // -------------------------------------------------------------
  const handleTakeManualSnapshot = async () => {
    setIsTakingSnapshot(true);
    try {
      const backupPayload: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      const desc = snapshotDescription.trim() || `لقطة أمان يدوية (${new Date().toLocaleTimeString('ar-SA')})`;
      await saveSnapshot(backupPayload, 'MANUAL', desc);
      setSnapshotDescription('');
      await fetchSnapshots();
      showToast('تم أخذ لقطة أمان محلية وحفظها في ذاكرة النظام بنجاح! 📸', 'success');
    } catch (err: any) {
      showToast(`فشل إنشاء لقطة الأمان: ${err.message || err}`, 'error');
    } finally {
      setIsTakingSnapshot(false);
    }
  };

  // -------------------------------------------------------------
  // Inspect Backup File / Snapshot / Drive File Before Restoring
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // Inspect Backup File / Snapshot / Drive File Before Restoring
  // -------------------------------------------------------------
  const processJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const rawParsed = JSON.parse(content);

        if (!rawParsed || typeof rawParsed !== 'object') {
          throw new Error('الملف لا يحتوي على كائن بيانات صالح');
        }

        const parsed = normalizeBackupData(rawParsed) as BackupData;
        if (!parsed.settings && !parsed.tickets && !parsed.customers) {
          throw new Error('الملف لا يحتوي على تذاكر أو عملاء أو إعدادات صالحة للاستعادة');
        }

        const sizeKb = (file.size / 1024).toFixed(1);
        setInspectedBackup({
          source: 'FILE',
          filename: file.name,
          data: parsed,
          fileSizeStr: `${sizeKb} KB`,
        });

        // Set default selections based on what exists in the file
        setRestoreSelection({
          settings: !!parsed.settings,
          tickets: Array.isArray(parsed.tickets),
          customers: Array.isArray(parsed.customers),
          users: Array.isArray(parsed.users) && parsed.users.length > 0,
        });

        showToast(`تم فحص ملف النسخة الاحتياطية (${file.name}) بنجاح! جاهز للمعاينة والاستعادة.`, 'info');
      } catch (err: any) {
        showToast(`ملف النسخ الاحتياطي غير صالح: ${err.message || err}`, 'error');
      }
    };
    reader.readAsText(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processJsonFile(file);
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      showToast('يرجى إفلات ملف نسخ احتياطي بصيغة JSON (.json) فقط.', 'error');
      return;
    }
    processJsonFile(file);
  };

  // -------------------------------------------------------------
  // Database Health & Integrity Audit
  // -------------------------------------------------------------
  const runIntegrityAudit = () => {
    setIsAuditing(true);
    const issues: IntegrityIssue[] = [];

    // 1. Duplicate phone check across customers
    const phoneMap = new Map<string, string[]>();
    customers.forEach((c) => {
      const clean = (c.phone || '').trim().replace(/[\s\-\(\)]/g, '');
      if (clean && clean.length >= 7) {
        if (!phoneMap.has(clean)) phoneMap.set(clean, []);
        phoneMap.get(clean)!.push(c.name || c.id);
      }
    });

    phoneMap.forEach((names, phone) => {
      if (names.length > 1) {
        issues.push({
          id: `dup_phone_${phone}`,
          type: 'DUPLICATE_PHONE',
          severity: 'WARNING',
          description: `رقم الهاتف (${phone}) مكرر لدى ${names.length} عملاء: (${names.slice(0, 3).join(', ')}${names.length > 3 ? '...' : ''})`,
          affectedId: phone,
          fixable: true,
        });
      }
    });

    // 2. Orphaned tickets check (customerId not found in customer list)
    const validCustomerIds = new Set(customers.map((c) => c.id));
    tickets.forEach((t) => {
      if (t.customerId && !validCustomerIds.has(t.customerId)) {
        issues.push({
          id: `orphan_ticket_${t.id}`,
          type: 'TICKET_ORPHAN',
          severity: 'WARNING',
          description: `التذكرة رقم #${t.ticketNumber || t.id.slice(0, 5)} تحمل معرّف عميل غير مسجل بقائمة العملاء الحالية (${t.customerName || 'عميل غير مسمى'})`,
          affectedId: t.id,
          fixable: true,
        });
      }

      // Missing device info
      if (!t.deviceBrand && !t.deviceModel) {
        issues.push({
          id: `missing_device_${t.id}`,
          type: 'MISSING_DEVICE',
          severity: 'WARNING',
          description: `التذكرة رقم #${t.ticketNumber || t.id.slice(0, 5)} لا تحتوي على اسم الشركة المصنعة أو طراز الجهاز`,
          affectedId: t.id,
          fixable: false,
        });
      }

      // Invalid pricing values
      const cost = Number(t.costEstimate) || 0;
      const discount = Number(t.discount) || 0;
      if (cost < 0 || discount < 0 || (discount > 0 && discount > cost && cost > 0)) {
        issues.push({
          id: `price_err_${t.id}`,
          type: 'INVALID_PRICE',
          severity: 'ERROR',
          description: `التذكرة #${t.ticketNumber || t.id.slice(0, 5)} بها خطأ حسابي: تكلفة سالبة أو خصم (${discount}) أكبر من التكلفة (${cost})`,
          affectedId: t.id,
          fixable: true,
        });
      }
    });

    setIntegrityIssues(issues);
    setIsAuditing(false);
    setHasAudited(true);
    if (issues.length === 0) {
      showToast('تهانينا! قاعدة البيانات سليمة بنسبة 100% ولا توجد أي مشاكل.', 'success');
    } else {
      showToast(`تم فحص البيانات: تم رصد ${issues.length} ملاحظة بحاجة للمراجعة أو الإصلاح.`, 'info');
    }
  };

  const handleAutoRepairIntegrity = async () => {
    if (integrityIssues.length === 0) return;
    setIsAutoRepairing(true);

    try {
      // 1. Take safety snapshot before auto repair
      const safetyPayload: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      await saveSnapshot(safetyPayload, 'RESTORE_SAFETY', 'لقطة أمان تلقائية قبل الإصلاح الآلي للبيانات');
      await fetchSnapshots();

      let repairedTickets = [...tickets];
      let repairedCustomers = [...customers];
      let fixedCount = 0;

      // Fix 1: Prices & negative discounts
      repairedTickets = repairedTickets.map((t) => {
        let changed = false;
        let cost = Number(t.costEstimate) || 0;
        let discount = Number(t.discount) || 0;

        if (cost < 0) {
          cost = 0;
          changed = true;
        }
        if (discount < 0) {
          discount = 0;
          changed = true;
        }
        if (discount > cost && cost > 0) {
          discount = 0;
          changed = true;
        }

        if (changed) {
          fixedCount++;
          return {
            ...t,
            costEstimate: cost,
            discount: discount,
          };
        }
        return t;
      });

      // Fix 2: Orphaned tickets - link to existing customer by phone or create missing customer
      const customerMapByPhone = new Map<string, Customer>();
      repairedCustomers.forEach((c) => {
        const clean = (c.phone || '').trim().replace(/[\s\-\(\)]/g, '');
        if (clean) customerMapByPhone.set(clean, c);
      });

      const existingCustIds = new Set(repairedCustomers.map((c) => c.id));
      const newlyCreatedCustomers: Customer[] = [];

      repairedTickets = repairedTickets.map((t) => {
        if (t.customerId && !existingCustIds.has(t.customerId)) {
          const cleanPhone = (t.customerPhone || '').trim().replace(/[\s\-\(\)]/g, '');
          if (cleanPhone && customerMapByPhone.has(cleanPhone)) {
            fixedCount++;
            return {
              ...t,
              customerId: customerMapByPhone.get(cleanPhone)!.id,
            };
          } else {
            const newCustId = `cust_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
            const newCust: Customer = {
              id: newCustId,
              name: t.customerName || 'عميل مسجل تلقائياً',
              phone: t.customerPhone || '',
              createdAt: t.createdAt || new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
            newlyCreatedCustomers.push(newCust);
            existingCustIds.add(newCustId);
            if (cleanPhone) customerMapByPhone.set(cleanPhone, newCust);
            fixedCount++;
            return {
              ...t,
              customerId: newCustId,
            };
          }
        }
        return t;
      });

      if (newlyCreatedCustomers.length > 0) {
        repairedCustomers = [...repairedCustomers, ...newlyCreatedCustomers];
      }

      setTickets(repairedTickets);
      localStorage.setItem('tickets', JSON.stringify(repairedTickets));

      setCustomers(repairedCustomers);
      localStorage.setItem('customers', JSON.stringify(repairedCustomers));

      runIntegrityAudit();

      showToast(`تم إصلاح ${fixedCount} مشكلة بنجاح، وتأمين لقطة تراجع أمان تلقائياً! ✨`, 'success');
    } catch (err: any) {
      showToast(`فشل الإصلاح التلقائي: ${err.message || err}`, 'error');
    } finally {
      setIsAutoRepairing(false);
    }
  };

  const handleInspectSnapshot = (snap: BackupSnapshot) => {
    const sizeKb = (snap.sizeBytes / 1024).toFixed(1);
    const normalized = normalizeBackupData(snap.data) as BackupData;
    setInspectedBackup({
      source: 'SNAPSHOT',
      filename: snap.description,
      data: normalized,
      fileSizeStr: `${sizeKb} KB`,
    });
    setRestoreSelection({
      settings: !!normalized.settings,
      tickets: Array.isArray(normalized.tickets),
      customers: Array.isArray(normalized.customers),
      users: Array.isArray(normalized.users) && normalized.users.length > 0,
    });
  };

  const handleInspectDriveFile = async (file: DriveFile) => {
    let activeToken = googleDriveToken || getCachedToken();
    if (!activeToken) {
      activeToken = await ensurePrimaryDriveToken();
      if (!activeToken) return;
    }
    setIsDriveRestoring(true);
    try {
      const rawData = await downloadDriveBackup(activeToken, file.id);
      const data = normalizeBackupData(rawData) as BackupData;
      const sizeKb = file.size ? `${(parseInt(file.size) / 1024).toFixed(1)} KB` : 'حجم غير معروف';
      setInspectedBackup({
        source: 'DRIVE',
        filename: file.name,
        data,
        fileSizeStr: sizeKb,
      });
      setRestoreSelection({
        settings: !!data.settings,
        tickets: Array.isArray(data.tickets),
        customers: Array.isArray(data.customers),
        users: Array.isArray(data.users) && data.users.length > 0,
      });
    } catch (err: any) {
      showToast(`فشل تنزيل النسخة من Google Drive: ${err.message || err}`, 'error');
    } finally {
      setIsDriveRestoring(false);
    }
  };

  // -------------------------------------------------------------
  // Execute Restore (OVERWRITE or MERGE)
  // -------------------------------------------------------------
  const handleExecuteRestore = async () => {
    if (!inspectedBackup) return;
    setIsRestoring(true);

    try {
      const incomingData = inspectedBackup.data;

      // 1. CRITICAL: Take a safety snapshot of CURRENT state BEFORE making changes!
      const currentSafetyPayload: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      await saveSnapshot(
        currentSafetyPayload,
        'RESTORE_SAFETY',
        `لقطة أمان تلقائية قبل استعادة (${inspectedBackup.filename || 'نسخة خارجية'})`
      );
      await fetchSnapshots();

      let finalTickets = [...tickets];
      let finalCustomers = [...customers];
      let finalUsers = [...users];
      let finalSettings = { ...settings };

      if (restoreMode === 'OVERWRITE') {
        // Complete Overwrite for selected entities
        if (restoreSelection.tickets && Array.isArray(incomingData.tickets)) {
          finalTickets = incomingData.tickets;
        }
        if (restoreSelection.customers && Array.isArray(incomingData.customers)) {
          finalCustomers = incomingData.customers;
        }
        if (restoreSelection.users && Array.isArray(incomingData.users)) {
          finalUsers = incomingData.users;
        }
        if (restoreSelection.settings && incomingData.settings) {
          finalSettings = {
            ...settings,
            ...incomingData.settings,
            // Preserve current sensitive credentials & theme session
            apiKeys: incomingData.settings.apiKeys || settings.apiKeys,
          };
        }
      } else {
        // Smart Merge
        if (restoreSelection.tickets && Array.isArray(incomingData.tickets)) {
          const ticketMap = new Map<string, Ticket>();
          // Put existing tickets
          tickets.forEach((t) => ticketMap.set(t.id, t));
          // Merge incoming tickets
          incomingData.tickets.forEach((inTicket) => {
            if (!ticketMap.has(inTicket.id)) {
              ticketMap.set(inTicket.id, inTicket);
            } else {
              // Compare timestamps if available
              const existing = ticketMap.get(inTicket.id)!;
              const inDate = new Date(inTicket.updatedAt || inTicket.createdAt || 0).getTime();
              const exDate = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
              if (inDate > exDate) {
                ticketMap.set(inTicket.id, inTicket);
              }
            }
          });
          finalTickets = Array.from(ticketMap.values());
        }

        if (restoreSelection.customers && Array.isArray(incomingData.customers)) {
          const phoneMap = new Map<string, Customer>();
          const idMap = new Map<string, Customer>();
          customers.forEach((c) => {
            if (c.phone) phoneMap.set(c.phone.trim(), c);
            idMap.set(c.id, c);
          });

          incomingData.customers.forEach((inCust) => {
            const cleanPhone = (inCust.phone || '').trim();
            if (cleanPhone && phoneMap.has(cleanPhone)) {
              // Update customer info if incoming has newer fields
              const existing = phoneMap.get(cleanPhone)!;
              phoneMap.set(cleanPhone, {
                ...existing,
                additionalPhones: Array.from(
                  new Set([...(existing.additionalPhones || []), ...(inCust.additionalPhones || [])])
                ),
                address: inCust.address || existing.address,
                email: inCust.email || existing.email,
              });
            } else if (!idMap.has(inCust.id)) {
              idMap.set(inCust.id, inCust);
              if (cleanPhone) phoneMap.set(cleanPhone, inCust);
            }
          });
          finalCustomers = Array.from(new Set([...idMap.values(), ...phoneMap.values()]));
        }

        if (restoreSelection.users && Array.isArray(incomingData.users)) {
          const userMap = new Map<string, User>();
          users.forEach((u) => userMap.set(u.username, u));
          incomingData.users.forEach((inUser) => {
            if (!userMap.has(inUser.username)) {
              userMap.set(inUser.username, inUser);
            }
          });
          finalUsers = Array.from(userMap.values());
        }

        if (restoreSelection.settings && incomingData.settings) {
          finalSettings = {
            ...settings,
            ...incomingData.settings,
            deviceCategories: Array.from(
              new Set([...(settings.deviceCategories || []), ...(incomingData.settings.deviceCategories || [])])
            ),
            deviceBrands: Array.from(
              new Set([...(settings.deviceBrands || []), ...(incomingData.settings.deviceBrands || [])])
            ),
            deviceModels: Array.from(
              new Set([...(settings.deviceModels || []), ...(incomingData.settings.deviceModels || [])])
            ),
            commonIssues: Array.from(
              new Set([...(settings.commonIssues || []), ...(incomingData.settings.commonIssues || [])])
            ),
            spareParts: Array.from(
              new Set([...(settings.spareParts || []), ...(incomingData.settings.spareParts || [])])
            ),
          };
        }
      }

      // Persist atomically to Firestore under the active Google account & update account-scoped cache
      const shouldRestoreTickets = restoreSelection.tickets && Array.isArray(incomingData.tickets);
      const shouldRestoreCustomers = restoreSelection.customers && Array.isArray(incomingData.customers);
      const shouldRestoreSettings = restoreSelection.settings && !!incomingData.settings;

      const restored = await restoreAccountBackup({
        tickets: shouldRestoreTickets ? finalTickets : undefined,
        customers: shouldRestoreCustomers ? finalCustomers : undefined,
        settings: shouldRestoreSettings ? finalSettings : undefined,
        mode: restoreMode,
      });

      const appliedTicketsCount = restored.tickets ? restored.tickets.length : finalTickets.length;
      const appliedCustomersCount = restored.customers ? restored.customers.length : finalCustomers.length;

      setRestoreSuccessReport({
        mode: restoreMode,
        ticketsCount: appliedTicketsCount,
        customersCount: appliedCustomersCount,
        usersCount: finalUsers.length,
        hasSettings: shouldRestoreSettings,
      });

      setInspectedBackup(null);
      showToast('تمت استعادة البيانات وحفظها في حسابك بنجاح تام! تم إنشاء نقطة تراجع أمان تلقائياً.', 'success');
    } catch (err: any) {
      showToast(`فشلت عملية الاستعادة: ${err.message || err}`, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  // -------------------------------------------------------------
  // Rollback to Most Recent Safety Snapshot
  // -------------------------------------------------------------
  const handleRollback = async () => {
    const safetySnapshot = localSnapshots.find((s) => s.type === 'RESTORE_SAFETY');
    if (!safetySnapshot) {
      showToast('لا توجد نقطة تراجع أمان سابقة متاحة.', 'info');
      return;
    }
    const confirmed = window.confirm(
      `هل ترغب بالتراجع عن آخر عملية استعادة والعودة إلى الحالة المؤرخة في:\n${new Date(
        safetySnapshot.timestamp
      ).toLocaleString('ar-SA')}؟`
    );
    if (!confirmed) return;

    setIsRestoring(true);
    try {
      const snapData = normalizeBackupData(safetySnapshot.data);
      await restoreAccountBackup({
        tickets: Array.isArray(snapData.tickets) ? snapData.tickets : undefined,
        customers: Array.isArray(snapData.customers) ? snapData.customers : undefined,
        settings: snapData.settings ? snapData.settings : undefined,
        mode: 'OVERWRITE',
      });
      showToast('تم التراجع بنجاح واستعادة الحالة السابقة كما كانت!', 'success');
    } catch (err: any) {
      showToast(`فشل التراجع: ${err.message || err}`, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  // -------------------------------------------------------------
  // Google Drive (Bound exclusively to Primary Login Account)
  // -------------------------------------------------------------
  const ensurePrimaryDriveToken = async (): Promise<string | null> => {
    const existing = googleDriveToken || getCachedToken();
    if (existing) return existing;

    setIsDriveLoading(true);
    try {
      const { token, email } = await reauthorizePrimaryGoogleDrive();
      setGoogleDriveToken(token);
      if (email) setGoogleEmail(email);
      await refreshDriveFiles(token);
      showToast('تم تفعيل صلاحية Google Drive لحساب الدخول الرئيسي بنجاح!', 'success');
      return token;
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user' && err?.code !== 'auth/cancelled-popup-request') {
        showToast(err?.message || 'تعذر تفعيل صلاحية Google Drive لحسابك الرئيسي.', 'error');
      }
      return null;
    } finally {
      setIsDriveLoading(false);
    }
  };

  const handleUploadCurrentToDrive = async () => {
    const activeToken = await ensurePrimaryDriveToken();
    if (!activeToken) return;

    setIsDriveBackingUp(true);
    try {
      const backupPayload: BackupData = {
        timestamp: new Date().toISOString(),
        version: '1.2.0',
        settings,
        tickets,
        customers,
        users,
      };
      const folderId = await findOrCreateFolder(activeToken);
      await uploadBackupToDrive(activeToken, backupPayload, folderId);
      await refreshDriveFiles(activeToken);

      const updatedSettings = {
        ...settings,
        backupSettings: {
          ...settings.backupSettings,
          lastDriveBackupDate: new Date().toISOString(),
        },
      };
      setSettings(updatedSettings);
      localStorage.setItem('store_settings', JSON.stringify(updatedSettings));

      showToast('تم رفع النسخة الاحتياطية إلى Google Drive في حسابك الرئيسي بنجاح!', 'success');
    } catch (err: any) {
      showToast(`فشل رفع النسخة لـ Google Drive: ${err.message || err}`, 'error');
    } finally {
      setIsDriveBackingUp(false);
    }
  };

  const handleDeleteDriveFile = async (fileId: string) => {
    const activeToken = await ensurePrimaryDriveToken();
    if (!activeToken) return;
    const confirmed = window.confirm('هل أنت متأكد من حذف هذه النسخة نهائياً من Google Drive؟');
    if (!confirmed) return;
    try {
      await deleteDriveBackup(activeToken, fileId);
      await refreshDriveFiles(activeToken);
      showToast('تم حذف النسخة من Google Drive بنجاح', 'success');
    } catch (err: any) {
      showToast(`فشل الحذف من Drive: ${err.message || err}`, 'error');
    }
  };

  // -------------------------------------------------------------
  // Local Folder Scheduling (File System Access API)
  // -------------------------------------------------------------
  const handleSelectSaveDirectory = async () => {
    try {
      if (!('showDirectoryPicker' in window)) {
        showToast('متصفحك لا يدعم ميزة اختيار المجلد المباشر. يرجى استخدام متصفح حديث (Chrome أو Edge).', 'info');
        return;
      }
      const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' });
      await saveDirectoryHandle(handle);
      setFolderHandle(handle);
      setSelectedFolderName(handle.name);
      setFolderPermissionGranted(true);
      showToast(`تم ربط المجلد (${handle.name}) بنجاح للحفظ التلقائي المباشر! 📁`, 'success');
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        showToast(`تعذر اختيار المجلد: ${err.message || err}`, 'error');
      }
    }
  };

  const handleAuthorizeFolder = async () => {
    if (!folderHandle) return;
    try {
      const granted = await requestFolderPermission(folderHandle, true);
      setFolderPermissionGranted(granted);
      if (granted) {
        showToast('تم تنشيط تصريح الوصول إلى المجلد بنجاح!', 'success');
      }
    } catch (err: any) {
      showToast(`فشل تنشيط الصلاحية: ${err.message || err}`, 'error');
    }
  };

  const handleRemoveFolder = async () => {
    try {
      await removeDirectoryHandle();
      setFolderHandle(null);
      setSelectedFolderName('');
      setFolderPermissionGranted(false);
      showToast('تم إلغاء ربط مجلد الحفظ التلقائي.', 'info');
    } catch (err: any) {
      showToast(`فشل الإلغاء: ${err.message || err}`, 'error');
    }
  };

  // -------------------------------------------------------------
  // Custom Selective Export
  // -------------------------------------------------------------
  const handleSelectiveExport = () => {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const payload: BackupData = {
      timestamp: now.toISOString(),
      version: '1.2.0',
      settings: exportSelection.settings ? settings : undefined,
      tickets: exportSelection.tickets ? tickets : undefined,
      customers: exportSelection.customers ? customers : undefined,
      users: exportSelection.users ? users : undefined,
      meta: {
        appName: settings.name,
        exportDate: now.toLocaleString('ar-SA'),
        totalTickets: exportSelection.tickets ? tickets.length : 0,
        totalCustomers: exportSelection.customers ? customers.length : 0,
      },
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `repair_pro_custom_backup_${dateStr}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('تم تحميل ملف النسخة الاحتياطية المخصصة بنجاح!', 'success');
  };

  // -------------------------------------------------------------
  // Reset / Danger Zone Handlers
  // -------------------------------------------------------------
  const handleExecuteReset = async () => {
    if (!resetModalType) return;
    if (resetConfirmInput !== 'تأكيد') {
      showToast('يرجى كتابة كلمة "تأكيد" بالضبط للمتابعة.', 'error');
      return;
    }

    try {
      // Automatic safety snapshot before destructive reset!
      const safetyPayload: BackupData = {
        timestamp: new Date().toISOString(),
        settings,
        tickets,
        customers,
        users,
      };
      await saveSnapshot(safetyPayload, 'RESTORE_SAFETY', `لقطة أمان قبل تصفير (${resetModalType})`);
      await fetchSnapshots();

      if (resetModalType === 'TICKETS') {
        setTickets([]);
        localStorage.setItem('tickets', JSON.stringify([]));
        showToast('تم تصفير تذاكر الصيانة بالكامل. تم حفظ نسخة أمان تلقائية.', 'success');
      } else if (resetModalType === 'CUSTOMERS') {
        setCustomers([]);
        localStorage.setItem('customers', JSON.stringify([]));
        showToast('تم مسح سجل العملاء بالكامل. تم حفظ نسخة أمان تلقائية.', 'success');
      } else if (resetModalType === 'ALL') {
        setTickets([]);
        localStorage.setItem('tickets', JSON.stringify([]));
        setCustomers([]);
        localStorage.setItem('customers', JSON.stringify([]));
        // Keep current admin user
        const adminUsers = users.filter((u) => u.role === 'ADMIN');
        setUsers(adminUsers);
        localStorage.setItem('users', JSON.stringify(adminUsers));
        showToast('تم إعادة ضبط المصنع للنظام مع الاحتفاظ بحساب المسؤول.', 'success');
      }
      setResetModalType(null);
      setResetConfirmInput('');
    } catch (err: any) {
      showToast(`فشلت عملية التصفير: ${err.message || err}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in text-right max-w-7xl mx-auto pb-12" dir="rtl">
      {/* Page Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-6 sm:p-8 rounded-3xl shadow-xl border border-indigo-900/40 relative overflow-hidden">
        <div className="absolute top-0 left-0 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none -translate-x-20 -translate-y-20"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-black border border-indigo-400/30">
              <ShieldCheck size={14} className="text-emerald-400" />
              <span>نظام الأمان والنسخ الاحتياطي الذكي المتقدم</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              النسخ الاحتياطي والاستعادة الشاملة
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
              تأمين قواعد البيانات بالكامل، إنشاء لقطات أمان سريعة ونقاط تراجع فورية، مزامنة Google Drive السحابية، والجدولة التلقائية لحماية متجرك من أي طارئ.
            </p>
          </div>

          {/* Quick Action Buttons in Header */}
          <div className="flex flex-wrap sm:flex-nowrap gap-2.5 shrink-0">
            <button
              onClick={handleInstantFullBackup}
              disabled={isInstantBackingUp}
              type="button"
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white rounded-2xl font-black text-xs sm:text-sm shadow-xl shadow-emerald-500/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-75"
            >
              <RotateCw size={17} className={isInstantBackingUp ? 'animate-spin' : ''} />
              <span>{isInstantBackingUp ? 'جاري النسخ الشامل...' : 'نسخ احتياطي شامل فوري'}</span>
            </button>

            <button
              onClick={handleShareInstantBackup}
              disabled={isSharingBackup}
              type="button"
              title="مشاركة ملف النسخة الاحتياطية عبر الجوال أو iPad أو الكمبيوتر"
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-sky-500 to-indigo-600 hover:from-sky-600 hover:to-indigo-700 text-white rounded-2xl font-black text-xs sm:text-sm shadow-xl shadow-sky-500/25 transition-all transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer disabled:opacity-75"
            >
              <Share2 size={16} />
              <span>{isSharingBackup ? 'جاري التجهيز...' : 'مشاركة النسخة'}</span>
            </button>

            <button
              onClick={() => fileInputRef.current?.click()}
              type="button"
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3.5 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-bold text-xs sm:text-sm border border-white/20 backdrop-blur-md transition-all active:scale-[0.98] cursor-pointer"
            >
              <UploadCloud size={16} />
              <span>استعادة من ملف (.json)</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
        </div>

        {/* Health Status Ribbon */}
        <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-white/5 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span>حالة الأمان والجاهزية</span>
              <Activity size={14} className={backupHealth.color} />
            </div>
            <div className={`text-xs sm:text-sm font-black ${backupHealth.color}`}>
              {backupHealth.label}
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span>تذاكر الصيانة المؤمنة</span>
              <Smartphone size={14} className="text-sky-400" />
            </div>
            <div className="text-base sm:text-lg font-black font-mono text-white">
              {tickets.length} <span className="text-[11px] font-normal text-slate-400">تذكرة</span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span>سجلات العملاء</span>
              <Users size={14} className="text-amber-400" />
            </div>
            <div className="text-base sm:text-lg font-black font-mono text-white">
              {customers.length} <span className="text-[11px] font-normal text-slate-400">عميل</span>
            </div>
          </div>

          <div className="bg-white/5 backdrop-blur-md p-3.5 rounded-2xl border border-white/10">
            <div className="flex items-center justify-between text-xs text-slate-300 mb-1">
              <span>Google Drive</span>
              <Cloud size={14} className={hasActiveDriveSession ? 'text-emerald-400' : 'text-sky-400'} />
            </div>
            <div className="text-xs sm:text-sm font-black text-white truncate">
              {hasActiveDriveSession ? (
                <span className="text-emerald-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  الحساب الرئيسي ({googleDriveBackups.length} نسخة)
                </span>
              ) : (
                <span className="text-sky-300 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-sky-400"></span>
                  مرتبط بالحساب الرئيسي
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-slate-800 overflow-x-auto custom-scrollbar pb-1">
        <button
          onClick={() => setActiveTab('OVERVIEW')}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'OVERVIEW'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <Database size={16} />
          <span>لوحة التحكم السريعة</span>
        </button>

        <button
          onClick={() => setActiveTab('SNAPSHOTS')}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer relative ${
            activeTab === 'SNAPSHOTS'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <History size={16} />
          <span>لقطات الأمان ونقاط الاستعادة</span>
          {localSnapshots.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'SNAPSHOTS'
                  ? 'bg-white text-primary-700'
                  : 'bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300'
              }`}
            >
              {localSnapshots.length}
            </span>
          )}
        </button>

        <button
          onClick={() => {
            setActiveTab('INTEGRITY');
            if (!hasAudited) runIntegrityAudit();
          }}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer relative ${
            activeTab === 'INTEGRITY'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <ShieldAlert size={16} />
          <span>سلامة وتدقيق البيانات</span>
          {integrityIssues.length > 0 && (
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'INTEGRITY'
                  ? 'bg-rose-500 text-white'
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300'
              }`}
            >
              {integrityIssues.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('DRIVE')}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'DRIVE'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <Cloud size={16} />
          <span>سحابة Google Drive</span>
        </button>

        <button
          onClick={() => setActiveTab('SCHEDULE')}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'SCHEDULE'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <Clock size={16} />
          <span>الجدولة والحفظ الآلي</span>
        </button>

        <button
          onClick={() => setActiveTab('EXPORT_RESET')}
          type="button"
          className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-bold text-xs sm:text-sm transition-all whitespace-nowrap cursor-pointer ${
            activeTab === 'EXPORT_RESET'
              ? 'bg-primary-600 text-white shadow-md shadow-primary-600/30 font-black'
              : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800'
          }`}
        >
          <Layers size={16} />
          <span>تصدير مخصص وتصفير</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: OVERVIEW & QUICK ACTIONS */}
      {/* ========================================================= */}
      {activeTab === 'OVERVIEW' && (
        <div className="space-y-6">
          {/* Rollback safety banner if available */}
          {localSnapshots.some((s) => s.type === 'RESTORE_SAFETY') && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500 text-white rounded-xl shadow-sm">
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h4 className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                    تتوفر نقطة تراجع أمان تلقائية (Restore Rollback Point)
                  </h4>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-0.5">
                    قام النظام بأخذ لقطة سريعة للبيانات قبل آخر استعادة أجريتها. يمكنك التراجع بضغطة زر إذا دعت الحاجة.
                  </p>
                </div>
              </div>
              <button
                onClick={handleRollback}
                type="button"
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all shrink-0 cursor-pointer"
              >
                تراجع عن آخر استعادة ↩
              </button>
            </div>
          )}

          {/* Storage Telemetry & Quota Bar */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <Gauge size={18} className="text-primary-600" />
                <h4 className="font-black text-sm text-gray-900 dark:text-white">
                  مؤشرات التخزين وسلامة قواعد البيانات
                </h4>
              </div>
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="text-gray-500">حجم البيانات الحالية:</span>
                <span className="font-mono text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/50 px-2 py-0.5 rounded">
                  {storageMetrics.activeJsonKb} KB
                </span>
                <span className="text-gray-300 dark:text-slate-600">•</span>
                <span className="text-gray-500">سجل اللقطات:</span>
                <span className="font-mono text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded">
                  {storageMetrics.totalSnapshotsCount} لقطة ({storageMetrics.totalSnapshotsKb} KB)
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-gray-500 font-bold">
                <span>استهلاك الذاكرة المحلية للمتصفح (LocalStorage): {storageMetrics.localStorageKb} KB / 5 MB</span>
                <span className={`${storageMetrics.percentUsed > 80 ? 'text-rose-600' : storageMetrics.percentUsed > 50 ? 'text-amber-600' : 'text-emerald-600'}`}>
                  {storageMetrics.percentUsed}%
                </span>
              </div>
              <div className="w-full h-2.5 bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    storageMetrics.percentUsed > 80
                      ? 'bg-rose-500'
                      : storageMetrics.percentUsed > 50
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${storageMetrics.percentUsed}%` }}
                />
              </div>
            </div>
          </div>

          {/* Interactive Drag & Drop File Restore Zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-3xl p-6 sm:p-8 text-center transition-all cursor-pointer group ${
              isDraggingFile
                ? 'border-primary-500 bg-primary-50/70 dark:bg-primary-950/40 scale-[1.01]'
                : 'border-gray-200 dark:border-slate-700 bg-gray-50/50 dark:bg-slate-800/40 hover:bg-gray-50 dark:hover:bg-slate-800/80 hover:border-primary-400 dark:hover:border-primary-600'
            }`}
          >
            <div className="flex flex-col items-center justify-center space-y-3">
              <div className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-110 ${
                isDraggingFile ? 'bg-primary-600 text-white shadow-lg' : 'bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400'
              }`}>
                <UploadCloud size={28} />
              </div>
              <div className="space-y-1">
                <h4 className="font-black text-sm sm:text-base text-gray-800 dark:text-white">
                  اسحب وأفلت ملف النسخة الاحتياطية (.json) هنا، أو اضغط للتصفح
                </h4>
                <p className="text-xs text-gray-400 max-w-md mx-auto">
                  يدعم فحص محتويات النسخة، معاينة التذاكر والعملاء بدقة، واختيار طريقة الاستبدال الكامل أو الدمج الذكي بدون فقدان أي بيانات.
                </p>
              </div>
              <span className="inline-block px-3 py-1 bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300 text-xs font-bold rounded-xl border border-gray-200/80 dark:border-slate-600 shadow-2xs">
                تصفح الملفات من جهازك
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Quick Card 1: 1-Click Backup */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Download size={24} />
                </div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  تصدير نسخة احتياطية فورية
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  تنزيل ملف بصيغة JSON مشفر وشامل لكافة التذاكر والعملاء والإعدادات وحفظ لقطة سريعة في النظام.
                </p>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  onClick={handleInstantFullBackup}
                  disabled={isInstantBackingUp}
                  type="button"
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-75"
                >
                  <Download size={15} />
                  <span>تحميل النسخة الاحتياطية الآن</span>
                </button>
                <button
                  onClick={handleShareInstantBackup}
                  disabled={isSharingBackup}
                  type="button"
                  className="w-full py-2.5 px-4 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-75"
                >
                  <Share2 size={14} />
                  <span>مشاركة الملف (جوال / iPad / كمبيوتر)</span>
                </button>
              </div>
            </div>

            {/* Quick Card 2: Take Instant Local Snapshot */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                  <History size={24} />
                </div>
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  أخذ لقطة أمان سريعة (Snapshot)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  حفظ لقطة فورية في الذاكرة المحلية للمتصفح (IndexedDB) للاستعادة السريعة بدون الحاجة لتنزيل ملفات.
                </p>
                <input
                  type="text"
                  placeholder="وصف اختياري (مثال: قبل إغلاق الوردية)..."
                  value={snapshotDescription}
                  onChange={(e) => setSnapshotDescription(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
              <button
                onClick={handleTakeManualSnapshot}
                disabled={isTakingSnapshot}
                type="button"
                className="mt-3 w-full py-3 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-75"
              >
                <CheckCircle2 size={15} />
                <span>حفظ اللقطة السريعة</span>
              </button>
            </div>

            {/* Quick Card 3: Google Drive Sync */}
            <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                  <Cloud size={24} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-black text-gray-900 dark:text-white">
                    Google Drive السحابي
                  </h3>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400 shrink-0">
                    الحساب الرئيسي
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  مرتبط تلقائياً بحساب الدخول الرئيسي لحفظ نسخك السحابية في مجلدك الخاص والوصول لها من أي جهاز.
                </p>
                {primaryAccountEmail && (
                  <span className="block text-[11px] font-mono text-slate-500 truncate" dir="ltr">
                    {primaryAccountEmail}
                  </span>
                )}
              </div>

              <div className="mt-5 flex gap-2">
                <button
                  onClick={handleUploadCurrentToDrive}
                  disabled={isDriveBackingUp || isDriveLoading}
                  type="button"
                  className="flex-1 py-3 px-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-75"
                >
                  <UploadCloud size={14} className={isDriveBackingUp ? 'animate-spin' : ''} />
                  <span>حفظ في Drive</span>
                </button>
                <button
                  onClick={() => setActiveTab('DRIVE')}
                  type="button"
                  className="py-3 px-3 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 text-gray-700 dark:text-gray-200 rounded-xl font-bold text-xs transition-all cursor-pointer"
                >
                  إدارة
                </button>
              </div>
            </div>
          </div>

          {/* Recent Snapshots Preview Widget */}
          <div className="bg-white dark:bg-slate-800 rounded-3xl border border-gray-150 dark:border-slate-700/80 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History size={18} className="text-primary-600" />
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  أحدث لقطات الأمان المحلية المحفوظة في الجهاز ({localSnapshots.length})
                </h3>
              </div>
              <button
                onClick={() => setActiveTab('SNAPSHOTS')}
                type="button"
                className="text-xs font-bold text-primary-600 hover:underline cursor-pointer"
              >
                عرض الكل وإدارة السجل ←
              </button>
            </div>

            {localSnapshots.length === 0 ? (
              <div className="py-8 text-center text-gray-400 text-xs border border-dashed border-gray-200 dark:border-slate-700 rounded-2xl">
                لا توجد لقطات أمان محلية حتى الآن. اضغط "أخذ لقطة أمان سريعة" أو قم بعمل نسخة احتياطية لتبدأ بالتسجيل.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-slate-700/60">
                {localSnapshots.slice(0, 4).map((snap) => (
                  <div key={snap.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          snap.type === 'RESTORE_SAFETY'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : snap.type === 'SCHEDULED'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                        }`}
                      >
                        <Database size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-gray-800 dark:text-white truncate">
                          {snap.description}
                        </div>
                        <div className="text-[11px] text-gray-400 flex items-center gap-2 mt-0.5">
                          <span>{new Date(snap.timestamp).toLocaleString('ar-SA')}</span>
                          <span>•</span>
                          <span>{snap.ticketsCount} تذكرة</span>
                          <span>•</span>
                          <span>{snap.customersCount} عميل</span>
                          <span>•</span>
                          <span className="font-mono">{(snap.sizeBytes / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => handleInspectSnapshot(snap)}
                        type="button"
                        className="px-3 py-1.5 bg-primary-50 dark:bg-primary-950/50 hover:bg-primary-100 text-primary-700 dark:text-primary-300 rounded-lg text-xs font-bold transition-all cursor-pointer"
                      >
                        معاينة واستعادة
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: LOCAL SNAPSHOTS & ROLLBACK */}
      {/* ========================================================= */}
      {activeTab === 'SNAPSHOTS' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="font-black text-base text-gray-900 dark:text-white flex items-center gap-2">
                  <History size={18} className="text-primary-600" />
                  سجل لقطات الأمان السريعة ونقاط التراجع (IndexedDB)
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  يقوم النظام بحفظ لقطات أمان تلقائية قبل كل عملية استعادة، وعند التصدير، وحسب الجدول اليومي. يمكنك الرجوع لأي نقطة سابقة بضغطة واحدة.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleTakeManualSnapshot}
                  disabled={isTakingSnapshot}
                  type="button"
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-75"
                >
                  <CheckCircle2 size={14} />
                  <span>أخذ لقطة الآن</span>
                </button>
                {localSnapshots.length > 0 && (
                  <button
                    onClick={async () => {
                      const confirmed = window.confirm('هل أنت متأكد من تفريغ سجل اللقطات بالكامل؟');
                      if (confirmed) {
                        await clearAllSnapshots();
                        await fetchSnapshots();
                        showToast('تم تفريغ سجل اللقطات بنجاح.', 'info');
                      }
                    }}
                    type="button"
                    className="px-3 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    تفريغ السجل
                  </button>
                )}
              </div>
            </div>

            {/* Search & Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between pt-2">
              <div className="flex items-center gap-1.5 overflow-x-auto custom-scrollbar pb-1">
                {(
                  [
                    { id: 'ALL', label: 'الكل' },
                    { id: 'MANUAL', label: 'يدوي' },
                    { id: 'SCHEDULED', label: 'مجدول' },
                    { id: 'RESTORE_SAFETY', label: 'أمان قبل الاستعادة' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setSnapshotFilter(f.id)}
                    type="button"
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                      snapshotFilter === f.id
                        ? 'bg-primary-600 text-white shadow-2xs'
                        : 'bg-gray-100 dark:bg-slate-700/60 text-gray-600 dark:text-gray-300 hover:bg-gray-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="ابحث في وصف أو تاريخ اللقطات..."
                  value={snapshotSearch}
                  onChange={(e) => setSnapshotSearch(e.target.value)}
                  className="w-full pr-8 pl-3 py-1.5 text-xs bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-xl outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>

            {/* Snapshots Table / List */}
            {localSnapshots.length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-xs border border-dashed border-gray-200 dark:border-slate-700 rounded-2xl">
                لا توجد لقطات أمان مسجلة حالياً. يتم أخذ لقطة تلقائياً عند إجراء أي استعادة أو نسخ كامل.
              </div>
            ) : filteredSnapshots.length === 0 ? (
              <div className="py-10 text-center text-gray-400 text-xs border border-dashed border-gray-200 dark:border-slate-700 rounded-2xl">
                لم يتم العثور على أي لقطات تطابق معايير التصفية والبحث المحددة.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 dark:divide-slate-700/60 border border-gray-100 dark:border-slate-700/60 rounded-2xl overflow-hidden">
                {filteredSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/60 dark:hover:bg-slate-750/50 transition-colors"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                          snap.type === 'RESTORE_SAFETY'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : snap.type === 'SCHEDULED'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                        }`}
                      >
                        <Database size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">
                            {snap.description}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              snap.type === 'RESTORE_SAFETY'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300'
                                : snap.type === 'SCHEDULED'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300'
                                : 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300'
                            }`}
                          >
                            {snap.type === 'RESTORE_SAFETY'
                              ? 'أمان قبل الاستعادة'
                              : snap.type === 'SCHEDULED'
                              ? 'حفظ مجدول'
                              : 'لقطة يدوية'}
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-400 flex items-center gap-2 sm:gap-3 mt-1 flex-wrap">
                          <span>{new Date(snap.timestamp).toLocaleString('ar-SA')}</span>
                          <span>•</span>
                          <span>{snap.ticketsCount} تذكرة صيانة</span>
                          <span>•</span>
                          <span>{snap.customersCount} عميل</span>
                          <span>•</span>
                          <span className="font-mono">{(snap.sizeBytes / 1024).toFixed(1)} KB</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => handleInspectSnapshot(snap)}
                        type="button"
                        className="px-3.5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <RotateCw size={13} />
                        <span>معاينة واستعادة</span>
                      </button>

                      <button
                        onClick={() => shareBackupPayload(snap.data, `snapshot_${snap.id}.json`, `مشاركة لقطة أمان - ${settings.name || 'مدير الصيانة'}`)}
                        disabled={isSharingBackup}
                        type="button"
                        title="مشاركة ملف النسخة الاحتياطية (جوال / iPad / كمبيوتر)"
                        className="p-2 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-xl transition-all cursor-pointer disabled:opacity-60"
                      >
                        <Share2 size={15} />
                      </button>

                      <button
                        onClick={() => {
                          const jsonStr = JSON.stringify(snap.data, null, 2);
                          triggerJsonDownload(`snapshot_${snap.id}.json`, jsonStr);
                        }}
                        type="button"
                        title="تحميل كملف JSON"
                        className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition-all cursor-pointer"
                      >
                        <Download size={15} />
                      </button>

                      <button
                        onClick={async () => {
                          await deleteSnapshot(snap.id);
                          await fetchSnapshots();
                          showToast('تم حذف اللقطة بنجاح.', 'info');
                        }}
                        type="button"
                        title="حذف اللقطة"
                        className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB: DATABASE INTEGRITY & HEALTH AUDITOR */}
      {/* ========================================================= */}
      {activeTab === 'INTEGRITY' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100 dark:border-slate-700/80">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <ShieldAlert size={24} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                    مدقق سلامة واتساق قواعد البيانات
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                    فحص ذكي يكشف السجلات المتضاربة، التذاكر بدون عملاء مسجلين، أرقام الهواتف المكررة، والأخطاء الحسابية ومعالجتها آلياً.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={runIntegrityAudit}
                  disabled={isAuditing}
                  type="button"
                  className="px-5 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-75"
                >
                  <RotateCw size={15} className={isAuditing ? 'animate-spin' : ''} />
                  <span>{isAuditing ? 'جاري الفحص الشامل...' : 'فحص وتدقيق البيانات الآن'}</span>
                </button>
              </div>
            </div>

            {/* Audit Statistics Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 bg-gray-50 dark:bg-slate-900 rounded-2xl border border-gray-150 dark:border-slate-700/80 text-right">
                <span className="text-xs text-gray-400 block font-bold mb-1">تذاكر الصيانة المفحوصة</span>
                <span className="text-xl font-black text-gray-900 dark:text-white font-mono">
                  {tickets.length}
                </span>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-slate-900 rounded-2xl border border-gray-150 dark:border-slate-700/80 text-right">
                <span className="text-xs text-gray-400 block font-bold mb-1">سجلات العملاء المفحوصة</span>
                <span className="text-xl font-black text-gray-900 dark:text-white font-mono">
                  {customers.length}
                </span>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-slate-900 rounded-2xl border border-gray-150 dark:border-slate-700/80 text-right">
                <span className="text-xs text-gray-400 block font-bold mb-1">الملاحظات والأخطاء</span>
                <span className={`text-xl font-black font-mono ${integrityIssues.length === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {integrityIssues.length}
                </span>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-slate-900 rounded-2xl border border-gray-150 dark:border-slate-700/80 text-right">
                <span className="text-xs text-gray-400 block font-bold mb-1">معدل سلامة النظام</span>
                <span className={`text-xl font-black font-mono ${integrityIssues.length === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {integrityIssues.length === 0 ? '100%' : `${Math.max(60, 100 - integrityIssues.length * 5)}%`}
                </span>
              </div>
            </div>

            {/* Status and Action Banner */}
            {hasAudited && integrityIssues.length > 0 && (
              <div className="p-5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h4 className="font-black text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                    <AlertTriangle size={16} />
                    <span>تم رصد {integrityIssues.length} ملاحظة تحتاج لمعالجة</span>
                  </h4>
                  <p className="text-xs text-amber-700 dark:text-amber-400 leading-relaxed">
                    يمكن للنظام تصحيح القيم المالية السالبة وربط التذاكر المنفصلة بملفات العملاء الصحيحة آلياً مع أخذ نقطة تراجع أمان فورية.
                  </p>
                </div>
                <button
                  onClick={handleAutoRepairIntegrity}
                  disabled={isAutoRepairing}
                  type="button"
                  className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20 transition-all shrink-0 cursor-pointer disabled:opacity-75"
                >
                  <Sparkles size={15} className={isAutoRepairing ? 'animate-spin' : ''} />
                  <span>{isAutoRepairing ? 'جاري الإصلاح والنسخ...' : 'إصلاح المشكلات تلقائياً الآن'}</span>
                </button>
              </div>
            )}

            {hasAudited && integrityIssues.length === 0 && (
              <div className="p-6 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-2xl flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h4 className="font-black text-sm text-emerald-900 dark:text-emerald-200">
                    قواعد البيانات سليمة ومطابقة للمعايير بنسبة 100%!
                  </h4>
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">
                    كافة التذاكر مرتبطة بشكل سليم، الحسابات المالية دقيقة، ولا توجد هواتف عملاء مكررة أو حقول معطوبة.
                  </p>
                </div>
              </div>
            )}

            {/* List of Detected Issues */}
            {integrityIssues.length > 0 && (
              <div className="space-y-3">
                <h4 className="font-bold text-xs text-gray-500 dark:text-gray-400">
                  تفاصيل الملاحظات المرصودة:
                </h4>
                <div className="divide-y divide-gray-100 dark:divide-slate-700/60 border border-gray-150 dark:border-slate-700/80 rounded-2xl overflow-hidden">
                  {integrityIssues.map((issue) => (
                    <div
                      key={issue.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-800 hover:bg-gray-50/50 dark:hover:bg-slate-750/50"
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 mt-0.5 ${
                            issue.severity === 'ERROR'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300'
                          }`}
                        >
                          {issue.severity === 'ERROR' ? 'خطأ' : 'تنبيه'}
                        </span>
                        <div>
                          <p className="text-xs font-bold text-gray-800 dark:text-white leading-relaxed">
                            {issue.description}
                          </p>
                          <span className="text-[10px] font-mono text-gray-400 mt-0.5 block" dir="ltr">
                            ID: {issue.affectedId}
                          </span>
                        </div>
                      </div>

                      {issue.fixable && (
                        <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-1 rounded-lg shrink-0 self-start sm:self-center">
                          قابل للإصلاح الآلي ✓
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: GOOGLE DRIVE CLOUD (Bound to Primary Login Account) */}
      {/* ========================================================= */}
      {activeTab === 'DRIVE' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100 dark:border-slate-700/80">
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Cloud size={24} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                    النسخ الاحتياطي السحابي عبر Google Drive
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 leading-relaxed">
                    مرتبط تلقائياً بحساب الدخول الرئيسي في Google؛ تُحفظ نسخك داخل مجلد{' '}
                    <strong className="text-gray-700 dark:text-gray-300 font-mono">Smart Repair Pro Backups</strong>{' '}
                    في نفس الحساب بدون الحاجة لربط حساب مستقل.
                  </p>
                </div>
              </div>

              {/* Primary Account Badge (No separate link/switch/disconnect) */}
              <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold border border-emerald-200/70 dark:border-emerald-900/60">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      hasActiveDriveSession ? 'bg-emerald-500 animate-pulse' : 'bg-sky-500'
                    }`}
                  ></span>
                  <span>مرتبط بحساب الدخول الرئيسي</span>
                </span>
                {primaryAccountEmail && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 px-1" dir="ltr">
                    {primaryAccountEmail}
                  </span>
                )}
              </div>
            </div>

            {/* Actions & Files List for Primary Account */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 font-medium">
                  <FolderCheck size={16} className="text-yellow-500" />
                  <span>
                    المجلد السحابي: <strong className="font-mono">Smart Repair Pro Backups</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleUploadCurrentToDrive}
                    disabled={isDriveBackingUp || isDriveLoading}
                    type="button"
                    className="px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer disabled:opacity-75"
                  >
                    <UploadCloud size={14} className={isDriveBackingUp ? 'animate-spin' : ''} />
                    <span>{isDriveBackingUp ? 'جاري الرفع...' : 'رفع نسخة جديدة الآن'}</span>
                  </button>
                  <button
                    onClick={async () => {
                      if (!hasActiveDriveSession) {
                        await ensurePrimaryDriveToken();
                      } else {
                        await refreshDriveFiles();
                      }
                    }}
                    disabled={isDriveLoading}
                    type="button"
                    className="p-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition-all cursor-pointer"
                    title="تحديث قائمة الملفات"
                  >
                    <RefreshCw size={15} className={isDriveLoading ? 'animate-spin' : ''} />
                  </button>
                </div>
              </div>

              {/* Session Activation Banner or Backups List */}
              {!hasActiveDriveSession ? (
                <div className="p-6 bg-sky-50/60 dark:bg-sky-950/20 border border-dashed border-sky-200 dark:border-sky-800/60 rounded-2xl flex flex-col items-center text-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <ShieldCheck size={22} />
                  </div>
                  <div className="space-y-1 max-w-md">
                    <h4 className="font-black text-sm text-gray-900 dark:text-white">
                      تفعيل جلسة الوصول إلى Google Drive لحسابك الرئيسي
                    </h4>
                    <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                      النسخ الاحتياطي مرتبط بحسابك الرئيسي{' '}
                      {primaryAccountEmail ? (
                        <strong className="font-mono text-gray-800 dark:text-gray-200" dir="ltr">
                          ({primaryAccountEmail})
                        </strong>
                      ) : null}
                      . اضغط الزر أدناه لتجديد صلاحية الوصول المؤقتة وعرض ملفاتك المحفوظة في Google Drive.
                    </p>
                  </div>
                  <button
                    onClick={() => ensurePrimaryDriveToken()}
                    disabled={isDriveLoading}
                    type="button"
                    className="px-5 py-2.5 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold shadow-md shadow-sky-500/20 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-75"
                  >
                    <RefreshCw size={14} className={isDriveLoading ? 'animate-spin' : ''} />
                    <span>{isDriveLoading ? 'جاري التفعيل...' : 'تفعيل الوصول وعرض النسخ'}</span>
                  </button>
                </div>
              ) : isDriveLoading && googleDriveBackups.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs flex flex-col items-center justify-center gap-2">
                  <RefreshCw size={20} className="animate-spin text-sky-500" />
                  <span>جاري جلب ملفات النسخ الاحتياطي من Google Drive...</span>
                </div>
              ) : googleDriveBackups.length === 0 ? (
                <div className="py-12 text-center text-gray-400 text-xs border border-dashed border-gray-200 dark:border-slate-700 rounded-2xl">
                  لا توجد أي ملفات نسخ احتياطي محفوظة في Google Drive حتى الآن. اضغط "رفع نسخة جديدة الآن".
                </div>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-slate-700/60 border border-gray-100 dark:border-slate-700/60 rounded-2xl overflow-hidden">
                  {googleDriveBackups.map((file) => (
                    <div
                      key={file.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/60 dark:hover:bg-slate-750/50 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-xs sm:text-sm text-gray-900 dark:text-white font-mono truncate" dir="ltr">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-gray-400 flex items-center gap-2 mt-1">
                          <span>{file.createdTime ? new Date(file.createdTime).toLocaleString('ar-SA') : ''}</span>
                          <span>•</span>
                          <span>{file.size ? `${(parseInt(file.size) / 1024).toFixed(1)} KB` : 'حجم غير محدد'}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <button
                          onClick={() => handleInspectDriveFile(file)}
                          disabled={isDriveRestoring}
                          type="button"
                          className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-75"
                        >
                          <Download size={13} />
                          <span>معاينة واستعادة</span>
                        </button>

                        <button
                          onClick={() => handleShareDriveFile(file)}
                          disabled={isSharingBackup || isDriveRestoring}
                          type="button"
                          title="مشاركة ملف النسخة الاحتياطية"
                          className="p-2 text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded-xl transition-all cursor-pointer disabled:opacity-60"
                        >
                          <Share2 size={15} />
                        </button>

                        <button
                          onClick={() => handleDeleteDriveFile(file.id)}
                          type="button"
                          title="حذف من Drive"
                          className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-all cursor-pointer"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: AUTOMATED SCHEDULES */}
      {/* ========================================================= */}
      {activeTab === 'SCHEDULE' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs space-y-6">
            <div>
              <h3 className="font-black text-base sm:text-lg text-gray-900 dark:text-white flex items-center gap-2">
                <Clock size={18} className="text-primary-600" />
                إعدادات الجدولة والحفظ التلقائي
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">
                حدد مواعيد الحفظ التلقائي في الكمبيوتر أو السحابة ليقوم النظام بحماية بياناتك بدون تدخل يدوي يومياً.
              </p>
            </div>

            {/* Feature 1: Local Daily Timer */}
            <div className="p-5 bg-gray-50/80 dark:bg-slate-900/50 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-sm text-gray-900 dark:text-white">
                    التنبيه والحفظ اليومي المجدول (Daily Auto-Backup)
                  </h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    حفظ نسخة احتياطية محلية تلقائية يومياً في وقت انتهاء العمل أو وردية الورشة.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    className="sr-only peer"
                    checked={settings.backupSettings?.localBackupEnabled || false}
                    onChange={(e) => {
                      const updated = {
                        ...settings,
                        backupSettings: {
                          ...settings.backupSettings,
                          localBackupEnabled: e.target.checked,
                        },
                      };
                      setSettings(updated);
                      localStorage.setItem('store_settings', JSON.stringify(updated));
                    }}
                  />
                  <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary-600"></div>
                </label>
              </div>

              {settings.backupSettings?.localBackupEnabled && (
                <div className="pt-3 border-t border-gray-200 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-full sm:w-48">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 mb-1 block">
                      وقت الحفظ اليومي المفضل
                    </label>
                    <input
                      type="time"
                      value={settings.backupSettings?.localBackupTime || '17:00'}
                      onChange={(e) => {
                        const updated = {
                          ...settings,
                          backupSettings: {
                            ...settings.backupSettings,
                            localBackupTime: e.target.value,
                          },
                        };
                        setSettings(updated);
                        localStorage.setItem('store_settings', JSON.stringify(updated));
                      }}
                      className="w-full px-3 py-2 border border-gray-200 dark:border-slate-700 rounded-xl text-sm font-bold bg-white dark:bg-slate-800 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>

                  {settings.backupSettings?.lastLocalBackupDate && (
                    <div className="text-xs text-gray-500 dark:text-gray-400 sm:self-end pb-2">
                      آخر حفظ محلي مجدول: {new Date(settings.backupSettings.lastLocalBackupDate).toLocaleString('ar-SA')}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Feature 2: Direct Local Folder Linking (Silent File System Access API) */}
            <div className="p-5 bg-gray-50/80 dark:bg-slate-900/50 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FolderCheck size={16} className="text-primary-600" />
                    <h4 className="font-bold text-sm text-gray-900 dark:text-white">
                      مجلد الحفظ المباشر الصامت في جهاز الكمبيوتر (File System Access)
                    </h4>
                  </div>
                  <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                    اختر مجلداً في القرص الصلب بجهازك (مثل المستندات أو مجلد على قرص D) ليقوم النظام بحفظ ملفات النسخ الاحتياطي فيه مباشرة دون الحاجة لضغط زر التحميل أو إزعاجك بنوافذ المتصفح.
                  </p>
                </div>
              </div>

              {selectedFolderName ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-white dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-white">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span>المجلد المحدد:</span>
                    <span className="font-mono text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950 px-2 py-0.5 rounded">
                      {selectedFolderName}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {!folderPermissionGranted ? (
                      <button
                        onClick={handleAuthorizeFolder}
                        type="button"
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Key size={12} />
                        <span>تنشيط إذن الوصول</span>
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 rounded-lg text-xs font-bold border border-emerald-200 dark:border-emerald-900">
                        ✓ الإذن نشط ومصرح
                      </span>
                    )}
                    <button
                      onClick={handleRemoveFolder}
                      type="button"
                      className="px-3 py-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      إلغاء المجلد
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  {isIframe ? (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/20 text-amber-800 dark:text-amber-400 text-xs rounded-xl border border-amber-200 dark:border-amber-900">
                      ميزة اختيار مجلد القرص الصلب تتطلب فتح التطبيق في تبويب مستقل خارج الإطار التجريبي.
                    </div>
                  ) : (
                    <button
                      onClick={handleSelectSaveDirectory}
                      type="button"
                      className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-sm"
                    >
                      <FolderUp size={15} />
                      <span>اختيار مجلد من الكمبيوتر</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Feature 3: Auto-backup to Google Drive Toggle */}
            <div className="p-5 bg-gray-50/80 dark:bg-slate-900/50 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm text-gray-900 dark:text-white">
                  المزامنة التلقائية مع Google Drive
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  رفع نسخة تلقائياً لحسابك بـ Google Drive في كل مرة تتم فيها دورة النسخ الاحتياطي التلقائي.
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={settings.backupSettings?.googleDriveBackupEnabled || false}
                  onChange={(e) => {
                    const updated = {
                      ...settings,
                      backupSettings: {
                        ...settings.backupSettings,
                        googleDriveBackupEnabled: e.target.checked,
                      },
                    };
                    setSettings(updated);
                    localStorage.setItem('store_settings', JSON.stringify(updated));
                  }}
                />
                <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-primary-600"></div>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 5: SELECTIVE EXPORT & DANGER ZONE */}
      {/* ========================================================= */}
      {activeTab === 'EXPORT_RESET' && (
        <div className="space-y-6">
          {/* Custom Selective Export */}
          <div className="bg-white dark:bg-slate-800 p-6 sm:p-8 rounded-3xl border border-gray-150 dark:border-slate-700/80 shadow-xs space-y-6">
            <div>
              <h3 className="font-black text-base sm:text-lg text-gray-900 dark:text-white flex items-center gap-2">
                <Layers size={18} className="text-primary-600" />
                تصدير البيانات المخصص ومتعدد الصيغ
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                اختر الأقسام التي ترغب بتضمينها في ملف النسخ، أو قم بتصدير التذاكر والعملاء كملفات جداول Excel / CSV.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-gray-50 dark:bg-slate-900/60 rounded-2xl border border-gray-200/80 dark:border-slate-700/80">
              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSelection.settings}
                  onChange={(e) => setExportSelection({ ...exportSelection, settings: e.target.checked })}
                  className="rounded text-primary-600 focus:ring-primary-500"
                />
                <span>إعدادات النظام والطباعة</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSelection.tickets}
                  onChange={(e) => setExportSelection({ ...exportSelection, tickets: e.target.checked })}
                  className="rounded text-primary-600 focus:ring-primary-500"
                />
                <span>التذاكر ({tickets.length})</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSelection.customers}
                  onChange={(e) => setExportSelection({ ...exportSelection, customers: e.target.checked })}
                  className="rounded text-primary-600 focus:ring-primary-500"
                />
                <span>العملاء ({customers.length})</span>
              </label>

              <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exportSelection.users}
                  onChange={(e) => setExportSelection({ ...exportSelection, users: e.target.checked })}
                  className="rounded text-primary-600 focus:ring-primary-500"
                />
                <span>المستخدمين ({users.length})</span>
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                onClick={handleSelectiveExport}
                type="button"
                className="px-5 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <FileJson size={16} />
                <span>تحميل النسخة المخصصة (JSON)</span>
              </button>

              <button
                onClick={handleShareSelectiveBackup}
                disabled={isSharingBackup}
                type="button"
                className="px-5 py-3 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer disabled:opacity-70"
              >
                <Share2 size={16} />
                <span>مشاركة النسخة المخصصة</span>
              </button>

              <button
                onClick={() => {
                  exportTicketsToCSV(tickets);
                  showToast('تم تصدير سجل التذاكر إلى ملف CSV / Excel بنجاح!', 'success');
                }}
                type="button"
                className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <FileSpreadsheet size={16} />
                <span>تصدير التذاكر إلى Excel / CSV</span>
              </button>

              <button
                onClick={() => {
                  exportCustomersToCSV(customers);
                  showToast('تم تصدير سجل العملاء إلى ملف CSV / Excel بنجاح!', 'success');
                }}
                type="button"
                className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <FileSpreadsheet size={16} />
                <span>تصدير العملاء إلى Excel / CSV</span>
              </button>
            </div>
          </div>

          {/* Protected Danger Zone */}
          <div className="bg-rose-50/30 dark:bg-rose-950/10 p-6 sm:p-8 rounded-3xl border border-rose-200 dark:border-rose-900/60 shadow-xs space-y-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
                <AlertTriangle size={20} />
              </div>
              <div>
                <h3 className="font-black text-base text-rose-900 dark:text-rose-200">
                  منطقة العمليات الحساسة (تصفير البيانات)
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-400 mt-1 leading-relaxed">
                  احذر! هذه العمليات تحذف البيانات المحددة بشكل نهائي. يقوم النظام تلقائياً بأخذ لقطة أمان سريعة قبل أي عملية تصفير لضمان إمكانية التراجع.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-950/60 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">تصفير تذاكر الصيانة</h4>
                  <p className="text-[11px] text-gray-500 mt-1">حذف جميع التذاكر مع الإبقاء على العملاء والمستخدمين.</p>
                </div>
                <button
                  onClick={() => {
                    setResetModalType('TICKETS');
                    setResetConfirmInput('');
                  }}
                  type="button"
                  className="mt-4 w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/30 dark:hover:bg-rose-900/40 dark:text-rose-400 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  تصفير التذاكر فقط
                </button>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-950/60 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">تصفير سجل العملاء</h4>
                  <p className="text-[11px] text-gray-500 mt-1">حذف قائمة العملاء مع الإبقاء على التذاكر الحالية.</p>
                </div>
                <button
                  onClick={() => {
                    setResetModalType('CUSTOMERS');
                    setResetConfirmInput('');
                  }}
                  type="button"
                  className="mt-4 w-full py-2 bg-rose-50 hover:bg-rose-100 text-rose-600 dark:bg-rose-950/30 dark:hover:bg-rose-900/40 dark:text-rose-400 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  تصفير العملاء فقط
                </button>
              </div>

              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-rose-200 dark:border-rose-950/60 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-xs sm:text-sm text-rose-600 dark:text-rose-400">إعادة ضبط المصنع الكامل</h4>
                  <p className="text-[11px] text-gray-500 mt-1">مسح كامل البيانات والعودة للتهيئة الأولى للنظام.</p>
                </div>
                <button
                  onClick={() => {
                    setResetModalType('ALL');
                    setResetConfirmInput('');
                  }}
                  type="button"
                  className="mt-4 w-full py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all cursor-pointer"
                >
                  تصفير كامل النظام
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* SMART PRE-RESTORE INSPECTOR MODAL */}
      {/* ========================================================= */}
      {inspectedBackup && (
        <div className="fixed inset-0 z-[200] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in text-right">
          <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-xl shadow-2xl border border-gray-150 dark:border-slate-700 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-6 bg-gradient-to-r from-primary-600 to-indigo-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/15 rounded-xl backdrop-blur-md">
                  <Database size={22} />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg">معاينة وتحليل النسخة قبل الاستعادة</h3>
                  <p className="text-xs text-white/80 mt-0.5">
                    فحص محتويات النسخة واختيار طريقة المعالجة المناسبة بأمان
                  </p>
                </div>
              </div>
              <button
                onClick={() => setInspectedBackup(null)}
                type="button"
                className="p-1.5 text-white/70 hover:text-white hover:bg-white/10 rounded-lg transition-all"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-6 overflow-y-auto custom-scrollbar space-y-5">
              {/* Analysis Summary Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-150 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-gray-400 block font-bold mb-1">التذاكر بالنسخة</span>
                  <span className="text-base font-black text-primary-600 font-mono">
                    {Array.isArray(inspectedBackup.data.tickets) ? inspectedBackup.data.tickets.length : 0}
                  </span>
                </div>

                <div className="p-3 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-150 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-gray-400 block font-bold mb-1">العملاء بالنسخة</span>
                  <span className="text-base font-black text-emerald-600 font-mono">
                    {Array.isArray(inspectedBackup.data.customers) ? inspectedBackup.data.customers.length : 0}
                  </span>
                </div>

                <div className="p-3 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-150 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-gray-400 block font-bold mb-1">المستخدمين</span>
                  <span className="text-base font-black text-purple-600 font-mono">
                    {Array.isArray(inspectedBackup.data.users) ? inspectedBackup.data.users.length : 0}
                  </span>
                </div>

                <div className="p-3 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-150 dark:border-slate-700 text-center">
                  <span className="text-[10px] text-gray-400 block font-bold mb-1">حجم النسخة</span>
                  <span className="text-xs font-black text-slate-700 dark:text-slate-300 font-mono">
                    {inspectedBackup.fileSizeStr || 'معياري'}
                  </span>
                </div>
              </div>

              {/* Source & Date Info */}
              <div className="p-3.5 bg-gray-50 dark:bg-slate-900/60 rounded-xl border border-gray-200 dark:border-slate-700 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">اسم الملف / المصدر:</span>
                  <span className="font-bold font-mono text-gray-800 dark:text-gray-200 truncate max-w-[250px]" dir="ltr">
                    {inspectedBackup.filename || 'نسخة احتياطية'}
                  </span>
                </div>
                {inspectedBackup.data.timestamp && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">تاريخ إنشاء النسخة:</span>
                    <span className="font-bold text-gray-800 dark:text-gray-200">
                      {new Date(inspectedBackup.data.timestamp).toLocaleString('ar-SA')}
                    </span>
                  </div>
                )}
                {inspectedBackup.data.settings?.name && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500">اسم المتجر المسجل بالنسخة:</span>
                    <span className="font-bold text-primary-600">
                      {inspectedBackup.data.settings.name}
                    </span>
                  </div>
                )}
              </div>

              {/* Mode Selection */}
              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-2">
                  طريقة تطبيق الاستعادة على النظام:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRestoreMode('OVERWRITE')}
                    className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                      restoreMode === 'OVERWRITE'
                        ? 'border-primary-600 bg-primary-50 dark:bg-primary-950/40 text-primary-900 dark:text-primary-100 ring-2 ring-primary-500/20'
                        : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    <div className="font-black text-xs flex items-center gap-1.5">
                      <RefreshCw size={14} className="text-primary-600" />
                      <span>استبدال كامل وشامل</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      يستبدل السجلات الحالية بالنسخة. (يتم أخذ لقطة أمان تلقائياً).
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRestoreMode('MERGE')}
                    className={`p-3 rounded-2xl border text-right transition-all cursor-pointer ${
                      restoreMode === 'MERGE'
                        ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-100 ring-2 ring-emerald-500/20'
                        : 'border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    <div className="font-black text-xs flex items-center gap-1.5">
                      <FolderSync size={14} className="text-emerald-600" />
                      <span>دمج ذكي بدون تكرار</span>
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      يضيف البيانات الجديدة ويحدث الموجود مع الحفاظ على ما أنشئ حديثاً.
                    </p>
                  </button>
                </div>
              </div>

              {/* Entity Checkboxes */}
              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-2">
                  تحديد الأقسام المراد استعادتها:
                </label>
                <div className="grid grid-cols-2 gap-2 p-3 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-200 dark:border-slate-700 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={restoreSelection.settings}
                      onChange={(e) => setRestoreSelection({ ...restoreSelection, settings: e.target.checked })}
                      disabled={!inspectedBackup.data.settings}
                      className="rounded text-primary-600 focus:ring-primary-500"
                    />
                    <span>إعدادات النظام والطباعة</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={restoreSelection.tickets}
                      onChange={(e) => setRestoreSelection({ ...restoreSelection, tickets: e.target.checked })}
                      disabled={!inspectedBackup.data.tickets}
                      className="rounded text-primary-600 focus:ring-primary-500"
                    />
                    <span>التذاكر ({inspectedBackup.data.tickets?.length || 0})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={restoreSelection.customers}
                      onChange={(e) => setRestoreSelection({ ...restoreSelection, customers: e.target.checked })}
                      disabled={!inspectedBackup.data.customers}
                      className="rounded text-primary-600 focus:ring-primary-500"
                    />
                    <span>العملاء ({inspectedBackup.data.customers?.length || 0})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-bold text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={restoreSelection.users}
                      onChange={(e) => setRestoreSelection({ ...restoreSelection, users: e.target.checked })}
                      disabled={!inspectedBackup.data.users}
                      className="rounded text-primary-600 focus:ring-primary-500"
                    />
                    <span>المستخدمين ({inspectedBackup.data.users?.length || 0})</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="p-5 border-t border-gray-100 dark:border-slate-700 bg-gray-50/50 dark:bg-slate-800/80 flex items-center justify-between gap-3">
              <span className="text-[11px] text-gray-400 flex items-center gap-1 font-bold">
                <ShieldCheck size={14} className="text-emerald-500" />
                سيتم أخذ لقطة أمان تلقائية قبل التنفيذ
              </span>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => setInspectedBackup(null)}
                  type="button"
                  className="px-4 py-2.5 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  onClick={handleExecuteRestore}
                  disabled={isRestoring}
                  type="button"
                  className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-xl text-xs font-black shadow-lg shadow-emerald-600/25 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-75"
                >
                  <Check size={16} />
                  <span>{isRestoring ? 'جاري الاستعادة بأمان...' : 'تأكيد واستعادة الآن'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* RESTORE SUCCESS CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {restoreSuccessReport && (
        <div className="fixed inset-0 z-[250] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in text-right">
          <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md shadow-2xl border border-gray-150 dark:border-slate-700 overflow-hidden text-center p-6 space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 mx-auto flex items-center justify-center shadow-lg">
              <CheckCircle2 size={32} />
            </div>

            <h3 className="font-black text-lg text-gray-900 dark:text-white">
              اكتملت عملية الاستعادة بنجاح! 🎉
            </h3>

            <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
              تم تحديث قاعدة بيانات النظام وتطبيق النسخة الاحتياطية بنمط (
              <strong>{restoreSuccessReport.mode === 'OVERWRITE' ? 'استبدال كامل' : 'دمج ذكي'}</strong>) بأمان تام.
            </p>

            <div className="p-3.5 bg-gray-50 dark:bg-slate-900 rounded-2xl border border-gray-150 dark:border-slate-700 text-xs space-y-1.5 text-right font-medium">
              <div className="flex justify-between">
                <span>إجمالي التذاكر النشطة:</span>
                <strong className="text-primary-600 font-mono">{restoreSuccessReport.ticketsCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>إجمالي سجلات العملاء:</span>
                <strong className="text-emerald-600 font-mono">{restoreSuccessReport.customersCount}</strong>
              </div>
              <div className="flex justify-between">
                <span>المستخدمين المصرحين:</span>
                <strong className="text-purple-600 font-mono">{restoreSuccessReport.usersCount}</strong>
              </div>
            </div>

            <button
              onClick={() => setRestoreSuccessReport(null)}
              type="button"
              className="w-full py-3 bg-primary-600 hover:bg-primary-700 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer"
            >
              موافق وإغلاق
            </button>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* RESET CONFIRMATION MODAL */}
      {/* ========================================================= */}
      {resetModalType && (
        <div className="fixed inset-0 z-[300] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in text-right">
          <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md shadow-2xl border border-rose-200 dark:border-rose-900 overflow-hidden p-6 space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-400 mx-auto flex items-center justify-center shadow-lg">
              <AlertTriangle size={28} />
            </div>

            <div className="text-center space-y-1">
              <h3 className="font-black text-lg text-rose-700 dark:text-rose-400">
                تأكيد عملية التصفير والحذف
              </h3>
              <p className="text-xs text-gray-500 leading-relaxed">
                {resetModalType === 'TICKETS' && 'أنت على وشك مسح جميع تذاكر الصيانة.'}
                {resetModalType === 'CUSTOMERS' && 'أنت على وشك مسح جميع سجلات العملاء.'}
                {resetModalType === 'ALL' && 'أنت على وشك إعادة ضبط المصنع ومسح كامل بيانات المتجر.'}
              </p>
            </div>

            <div className="p-3 bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-900 text-[11px] text-rose-800 dark:text-rose-300 font-bold leading-relaxed">
              لحماية بياناتك، سيتم أخذ لقطة أمان سريعة في الذاكرة قبل التصفير بحيث يمكنك التراجع لاحقاً.
            </div>

            <div>
              <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                اكتب كلمة <strong className="text-rose-600">"تأكيد"</strong> في الحقل أدناه للمتابعة:
              </label>
              <input
                type="text"
                placeholder="تأكيد"
                value={resetConfirmInput}
                onChange={(e) => setResetConfirmInput(e.target.value)}
                className="w-full px-4 py-2.5 border-2 border-rose-300 dark:border-rose-800 rounded-xl text-center font-black text-sm outline-none focus:ring-2 focus:ring-rose-500 bg-white dark:bg-slate-900"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => {
                  setResetModalType(null);
                  setResetConfirmInput('');
                }}
                type="button"
                className="flex-1 py-2.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
              >
                إلغاء التراجع
              </button>

              <button
                onClick={handleExecuteReset}
                disabled={resetConfirmInput !== 'تأكيد'}
                type="button"
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                تأكيد التصفير النهائي
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cross-Device Backup File Share Modal (Mobile / iPad / Computer) */}
      {shareModalPayload && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShareModalPayload(null)}
        >
          <div
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-lg shadow-2xl border border-gray-200 dark:border-slate-700 overflow-hidden flex flex-col modal-max-h animate-scale-up text-right"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="p-5 sm:p-6 bg-gradient-to-l from-sky-600 via-blue-600 to-indigo-600 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
                  <Share2 size={22} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-black truncate">مشاركة ملف النسخة الاحتياطية</h3>
                  <div className="flex items-center gap-2 text-[11px] text-white/85 mt-0.5">
                    <span className="inline-flex items-center gap-1"><Smartphone size={11} /> جوال</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1"><Tablet size={11} /> iPad</span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1"><Laptop size={11} /> كمبيوتر</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShareModalPayload(null)}
                className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition-colors cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4 overflow-y-auto custom-scrollbar">
              {/* File Info Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/50 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                    <FileJson size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate text-left" dir="ltr">
                      {shareModalPayload.filename}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {shareModalPayload.ticketsCount} تذكرة • {shareModalPayload.customersCount} عميل • الحجم {shareModalPayload.sizeKb} KB
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-1 gap-2.5">
                {/* Native System Share (AirDrop / Share Sheet) */}
                {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await tryNativeShareFile(
                        shareModalPayload.filename,
                        shareModalPayload.jsonStr,
                        shareModalPayload.title,
                        shareModalPayload.summaryText
                      );
                      if (res === 'SHARED') {
                        setShareModalPayload(null);
                        showToast('تمت مشاركة ملف النسخة الاحتياطية بنجاح!', 'success');
                      } else if (res === 'UNSUPPORTED') {
                        triggerJsonDownload(shareModalPayload.filename, shareModalPayload.jsonStr);
                        showToast('المتصفح الحالي لا يدعم إرفاق ملفات JSON مباشرة؛ تم تنزيل الملف لتتمكن من إرساله فوراً.', 'info');
                      }
                    }}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    <Share2 size={16} />
                    <span>مشاركة عبر قائمة الجهاز (AirDrop / تطبيقات المشاركة)</span>
                  </button>
                )}

                {/* Direct Download File */}
                <button
                  type="button"
                  onClick={() => {
                    triggerJsonDownload(shareModalPayload.filename, shareModalPayload.jsonStr);
                    showToast(`تم حفظ الملف (${shareModalPayload.filename}) وجاهز للإرسال والمشاركة!`, 'success');
                  }}
                  className="w-full py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
                >
                  <Download size={16} />
                  <span>حفظ ملف النسخة الاحتياطية (.json) على الجهاز</span>
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* WhatsApp Share (downloads file + opens WhatsApp with summary) */}
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareModalPayload.summaryText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => {
                      triggerJsonDownload(shareModalPayload.filename, shareModalPayload.jsonStr);
                      showToast('تم تنزيل ملف النسخة؛ قم بإرفاقه داخل محادثة واتساب.', 'info');
                    }}
                    className="py-3 px-4 rounded-2xl bg-[#25D366]/10 hover:bg-[#25D366]/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <MessageCircle size={15} />
                    <span>مشاركة عبر واتساب</span>
                  </a>

                  {/* Email Share (downloads file + opens default mail client) */}
                  <a
                    href={`mailto:?subject=${encodeURIComponent(shareModalPayload.title)}&body=${encodeURIComponent(shareModalPayload.summaryText + '\n\n(يرجى إرفاق ملف النسخة الاحتياطية المحمّل على جهازك)')}`}
                    onClick={() => {
                      triggerJsonDownload(shareModalPayload.filename, shareModalPayload.jsonStr);
                      showToast('تم تنزيل ملف النسخة؛ قم بإرفاقه في رسالة البريد الإلكتروني.', 'info');
                    }}
                    className="py-3 px-4 rounded-2xl bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-900/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <Mail size={15} />
                    <span>إرسال عبر البريد الإلكتروني</span>
                  </a>
                </div>

                {/* Copy JSON Data to Clipboard */}
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(shareModalPayload.jsonStr);
                      setCopiedShareJson(true);
                      showToast('تم نسخ محتوى النسخة الاحتياطية إلى الحافظة بنجاح!', 'success');
                      setTimeout(() => setCopiedShareJson(false), 3000);
                    } catch {
                      showToast('تعذر النسخ التلقائي؛ يمكنك حفظ الملف مباشرة.', 'error');
                    }
                  }}
                  className="w-full py-2.5 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/70 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  {copiedShareJson ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
                  <span>{copiedShareJson ? 'تم نسخ بيانات النسخة الاحتياطية ✓' : 'نسخ بيانات النسخة الاحتياطية (JSON)'}</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-center pt-1">
                يمكنك استعادة هذا الملف في أي وقت على الجوال أو الـ iPad أو الكمبيوتر عبر زر «استعادة من ملف (.json)».
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification Popup */}
      {notification && (
        <div
          className={`fixed bottom-6 right-6 z-[9999] max-w-md p-4 rounded-2xl shadow-2xl flex items-center justify-between gap-3 text-xs font-bold transition-all animate-bounce-subtle ${
            notification.type === 'success'
              ? 'bg-emerald-600 text-white shadow-emerald-600/30'
              : notification.type === 'error'
              ? 'bg-rose-600 text-white shadow-rose-600/30'
              : 'bg-slate-900 text-white shadow-slate-900/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {notification.type === 'success' && <CheckCircle2 size={16} />}
            {notification.type === 'error' && <AlertTriangle size={16} />}
            {notification.type === 'info' && <Info size={16} />}
            <span className="leading-relaxed whitespace-pre-line">{notification.message}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            type="button"
            className="p-1 hover:bg-white/20 rounded-lg shrink-0 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
};

export default BackupManagement;
