
import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Customer, Ticket, StoreSettings } from '../types';
import { 
  Search, Plus, Edit2, Trash2, Phone, MapPin, Mail, User, 
  History, X, Save, Printer, MessageCircle, LayoutGrid, List, 
  Check, UserCheck, Users, Wallet, ChevronRight, Star,
  Smartphone,
  ExternalLink,
  UploadCloud,
  Download,
  Loader2,
  AlertTriangle,
  CheckCircle2,
  Info,
  Sparkles,
  LogOut,
  ArrowLeftRight,
  RefreshCw,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { COLOR_PALETTES, cleanStatusText, resolveLogoUrl } from '../constants';
import { auth } from '../lib/firebase';
import { getCachedToken, setCachedToken, reauthorizePrimaryGoogleDrive } from '../lib/googleDriveBackup';
import {
  syncCustomerToGoogleContacts,
  fetchAllGoogleContacts,
  isGoogleAutoSyncEnabled,
  setGoogleAutoSyncEnabled,
  getStoredGoogleEmail
} from '../lib/googlePeopleSync';
import { AICustomerLoyaltyModal } from './AICustomerLoyaltyModal';
import { GoogleDuplicatesModal } from './GoogleDuplicatesModal';


interface CustomersProps {
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  tickets: Ticket[];
  storeSettings: StoreSettings;
}

const CUSTOMERS_PER_PAGE = 24;

const Customers: React.FC<CustomersProps> = ({ customers, setCustomers, tickets, storeSettings }) => {
  const [search, setSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [formData, setFormData] = useState<Partial<Customer>>({
    name: '',
    phone: '',
    email: '',
    address: '',
    notes: ''
  });

  // Google Contacts Integration states
  const [googleToken, setGoogleToken] = useState<string | null>(getCachedToken());
  const [googleEmail, setGoogleEmail] = useState<string | null>(() => getStoredGoogleEmail());
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState<boolean>(() => isGoogleAutoSyncEnabled());
  const [isDuplicatesModalOpen, setIsDuplicatesModalOpen] = useState(false);
  const [googleContacts, setGoogleContacts] = useState<any[]>([]);
  const [isGoogleContactsLoading, setIsGoogleContactsLoading] = useState(false);
  const [isGoogleImportModalOpen, setIsGoogleImportModalOpen] = useState(false);
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);
  const [contactSearch, setContactSearch] = useState('');
  const [exportingCustomerId, setExportingCustomerId] = useState<string | null>(null);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [isBulkExporting, setIsBulkExporting] = useState(false);
  const [bulkExportProgress, setBulkExportProgress] = useState(0);

  // Sync Google auth state with global changes (e.g. from Settings or other tabs)
  useEffect(() => {
    const handleAuthChange = (e: any) => {
      if (e?.detail) {
        setGoogleToken(e.detail.token || null);
        setGoogleEmail(e.detail.email || null);
      } else {
        setGoogleToken(getCachedToken());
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

  // AI Loyalty & Retention states
  const [aiLoyaltyCustomer, setAiLoyaltyCustomer] = useState<Customer | null>(null);
  const [isAiLoyaltyModalOpen, setIsAiLoyaltyModalOpen] = useState(false);

  const handleOpenAiLoyalty = (customer: Customer) => {
    setAiLoyaltyCustomer(customer);
    setIsAiLoyaltyModalOpen(true);
  };


  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => prev?.message === message ? null : prev);
    }, 5500);
  };

  const primaryAccountEmail = auth?.currentUser?.email || googleEmail || null;

  const ensureGoogleToken = async (forceRefresh = false): Promise<string | null> => {
    const activeToken = forceRefresh ? null : (googleToken || getCachedToken());
    if (activeToken) return activeToken;

    try {
      const { token, email } = await reauthorizePrimaryGoogleDrive();
      setGoogleToken(token);
      if (email) setGoogleEmail(email);
      return token;
    } catch (err: any) {
      if (err?.code !== 'auth/popup-closed-by-user' && err?.code !== 'auth/cancelled-popup-request') {
        showToast(err?.message || 'فشل تفعيل صلاحية المزامنة لحساب Google الرئيسي', 'error');
      }
      return null;
    }
  };

  const sanitizeSaudiPhone = (phoneStr: string): string => {
    if (!phoneStr) return "";
    // Remove all non-digits
    let cleaned = phoneStr.replace(/[^\d]/g, '');
    
    // Handles Saudi Arabia codes e.g. 9665xxxxxxxx
    if (cleaned.startsWith('9665') && cleaned.length === 12) {
      cleaned = '05' + cleaned.substring(4);
    } else if (cleaned.startsWith('009665') && cleaned.length === 14) {
      cleaned = '05' + cleaned.substring(6);
    }
    
    // If it is 9 digits and starts with 5, prepend 0
    if (cleaned.startsWith('5') && cleaned.length === 9) {
      cleaned = '0' + cleaned;
    }
    
    return cleaned;
  };

  const processConnections = (connections: any[]) => {
    const formatted: any[] = connections.flatMap((conn: any, idx: number) => {
      const displayName = conn.names?.[0]?.displayName || 'بلا اسم';
      const email = conn.emailAddresses?.[0]?.value || '';
      
      const phones = conn.phoneNumbers || [];
      if (phones.length === 0) return []; // skip contacts without any phone number
      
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
    setSelectedContactIds([]);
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
        processConnections(data.connections || []);
      } else if (!res.ok) {
        throw new Error('فشل جلب جهات الاتصال من Google People API');
      } else {
        const data = await res.json();
        processConnections(data.connections || []);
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
      showToast("يرجى اختيار جهة اتصال واحدة على الأقل للاستيراد.", "error");
      return;
    }

    const toImport = googleContacts.filter(c => selectedContactIds.includes(c.uniqueId));
    
    const validToImport = toImport.filter(c => c.phone && c.phone.length === 10);
    const invalidToImport = toImport.filter(c => !c.phone || c.phone.length !== 10);

    if (validToImport.length === 0) {
      showToast("خطأ: يرجى التأكد من أن جهات الاتصال المختارة تحتوي على أرقام هواتف صالحة ومصاغة بشكل صحيح (10 أرقام تبدأ بـ 05).", "error");
      return;
    }

    const newCustomersList: Customer[] = validToImport.map(contact => ({
      id: 'cust-' + Date.now() + Math.floor(Math.random() * 10000),
      createdAt: new Date().toISOString(),
      name: contact.name,
      phone: contact.phone,
      email: contact.email || undefined,
      address: '',
      notes: 'مستورد تلقائياً من جهات اتصال Google'
    }));

    const existingPhones = new Set(customers.map(c => c.phone));
    const finalCustomersToAdd = newCustomersList.filter(nc => !existingPhones.has(nc.phone));
    
    const duplicatesCount = newCustomersList.length - finalCustomersToAdd.length;

    if (finalCustomersToAdd.length > 0) {
      setCustomers(prev => [...finalCustomersToAdd, ...prev]);
      
      let successMsg = `تم استيراد ${finalCustomersToAdd.length} عميل بنجاح!`;
      if (duplicatesCount > 0) {
        successMsg += `\n- تم تخطي ${duplicatesCount} أرقام مكررة مسبقاً.`;
      }
      if (invalidToImport.length > 0) {
        successMsg += `\n- تم تخطي ${invalidToImport.length} جهات اتصال لعدم صلاحية أرقام الهواتف.`;
      }
      showToast(successMsg, "success");
    } else {
      let failMsg = `جميع جهات الاتصال المحددة (${newCustomersList.length}) مسجلة بالفعل بنفس الهواتف.`;
      if (invalidToImport.length > 0) {
        failMsg += `\n- تم تخطي ${invalidToImport.length} جهات اتصال لعدم صلاحية أرقام الهواتف.`;
      }
      showToast(failMsg, "info");
    }

    setIsGoogleImportModalOpen(false);
  };

  const handleToggleAutoSync = () => {
    const nextVal = !isAutoSyncEnabled;
    setIsAutoSyncEnabled(nextVal);
    setGoogleAutoSyncEnabled(nextVal);
    showToast(
      nextVal
        ? "تم تفعيل المزامنة التلقائية مع جهات اتصال Google بنجاح!\nسيتم تحديث جهات الاتصال فورياً ومنع تكرار الأرقام."
        : "تم تعطيل المزامنة التلقائية مع Google.",
      "info"
    );
  };

  const handleExportToGoogle = async (customer: Customer) => {
    const confirmed = window.confirm(
      `هل أنت متأكد من مزامنة العميل "${customer.name}" (الهاتف: ${customer.phone}) مع جهات اتصال Google؟\nسيتم التحقق من وجود الرقم وتحديثه، ومنع تكرار نفس الرقم وحذف أي نسخ مكررة.`
    );
    if (!confirmed) return;

    setExportingCustomerId(customer.id);
    try {
      const token = await ensureGoogleToken();
      if (!token) {
        setExportingCustomerId(null);
        return;
      }

      const res = await syncCustomerToGoogleContacts(customer, false);
      if (!res.success) {
        throw new Error(res.message || 'فشلت المزامنة مع Google');
      }

      let msg = "";
      if (res.action === 'updated') {
        msg = `تم العثور على جهة الاتصال في Google وتحديثها بنجاح دون أي تكرار!`;
      } else {
        msg = `تمت مزامنة وإنشاء جهة الاتصال "${customer.name}" في Google Contacts بنجاح!`;
      }
      if (res.deletedCount > 0) {
        msg += `\n(💡 تم مسح ${res.deletedCount} نسخة مكررة لنفس الرقم لمنع التكرار)`;
      }
      showToast(msg, "success");
    } catch (err: any) {
      console.error(err);
      showToast('فشل في مزامنة جهة الاتصال مع Google: ' + err.message, "error");
    } finally {
      setExportingCustomerId(null);
    }
  };

  const handleExportAllToGoogle = async () => {
    if (customers.length === 0) {
      showToast("لا يوجد عملاء لمزامنتهم.", "info");
      return;
    }

    const confirmed = window.confirm(
      `هل أنت متأكد من مزامنة جميع العملاء (${customers.length}) مع جهات اتصال Google الخاصة بك؟\nسيقوم النظام بفحص كل رقم وتحديث جهات الاتصال الموجودة ومنع تكرار نفس الرقم وحذف أي نسخ مكررة.`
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

      // Fetch all existing contacts once to speed up and detect duplicates accurately
      let existingContactsCache: any[] = [];
      try {
        existingContactsCache = await fetchAllGoogleContacts(token);
      } catch (cacheErr) {
        console.warn("Could not pre-fetch contacts, continuing with individual requests:", cacheErr);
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
        // Slight delay to prevent Google rate limits
        await new Promise(resolve => setTimeout(resolve, 80));
      }

      let completionMsg = `اكتملت مزامنة العملاء مع Google بنجاح:\n` +
        `• تم إنشاء: ${createdCount} جهة اتصال جديدة\n` +
        `• تم تحديث وتفادي تكرار: ${updatedCount} جهة اتصال\n`;
      if (failCount > 0) {
        completionMsg += `• فشل: ${failCount} عميل\n`;
      }
      if (totalDeletedDuplicates > 0) {
        completionMsg += `\n💡 تم مسح وحذف ${totalDeletedDuplicates} جهة اتصال مكررة لنفس الأرقام لحفظ الحساب نظيفاً وموحداً.`;
      }
      showToast(completionMsg, "success");
    } catch (err: any) {
      console.error(err);
      showToast('حدث خطأ أثناء مزامنة العملاء مع Google: ' + err.message, "error");
    } finally {
      setIsBulkExporting(false);
      setBulkExportProgress(0);
    }
  };

  const filteredGoogleContacts = useMemo(() => {
    return googleContacts.filter(c => 
      c.name.toLowerCase().includes(contactSearch.toLowerCase()) || 
      c.phone.includes(contactSearch) ||
      c.rawPhone.includes(contactSearch)
    );
  }, [googleContacts, contactSearch]);

  const isAllSelected = filteredGoogleContacts.length > 0 && filteredGoogleContacts.every(c => selectedContactIds.includes(c.uniqueId));
  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedContactIds(prev => prev.filter(id => !filteredGoogleContacts.some(c => c.uniqueId === id)));
    } else {
      const filteredIds = filteredGoogleContacts.map(c => c.uniqueId);
      setSelectedContactIds(prev => Array.from(new Set([...prev, ...filteredIds])));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedContactIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const filteredCustomers = useMemo(() => {
    return customers.filter(c => 
      c.name.toLowerCase().includes(search.toLowerCase()) || 
      c.phone.includes(search)
    );
  }, [customers, search]);

  const totalCustomerPages = Math.ceil(filteredCustomers.length / CUSTOMERS_PER_PAGE) || 1;

  const paginatedCustomers = useMemo(() => {
    const start = (currentPage - 1) * CUSTOMERS_PER_PAGE;
    return filteredCustomers.slice(start, start + CUSTOMERS_PER_PAGE);
  }, [filteredCustomers, currentPage]);

  const stats = useMemo(() => {
    const totalSpent = tickets.reduce((acc, t) => acc + (t.paidAmount || 0), 0);
    return {
      total: customers.length,
      activeThisMonth: customers.filter(c => {
        const date = new Date(c.createdAt);
        const now = new Date();
        return date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
      }).length,
      totalTickets: tickets.length,
      avgSpent: customers.length ? Math.round(totalSpent / customers.length) : 0
    };
  }, [customers, tickets]);

  const getStatusLabel = (key: string) => {
      const status = storeSettings.ticketStatuses.find(s => s.key === key);
      return cleanStatusText(status ? status.label : key);
  };

  const handleOpenModal = (customer?: Customer) => {
    if (customer) {
      setEditingCustomer(customer);
      setFormData(customer);
    } else {
      setEditingCustomer(null);
      setFormData({ name: '', phone: '', email: '', address: '', notes: '' });
    }
    setIsModalOpen(true);
  };

  const handleSave = () => {
    const trimmedName = (formData.name || '').trim();
    if (!trimmedName || !formData.phone) return;

    if (formData.phone && formData.phone.length !== 10) {
        showToast("خطأ: رقم الهاتف يجب أن يتكون من 10 أرقام بالضبط (مثال: 0500000000)", "error");
        return;
    }

    if (editingCustomer) {
      const updatedCustomer: Customer = {
        ...editingCustomer,
        ...formData,
        name: trimmedName,
        phone: formData.phone!
      } as Customer;
      setCustomers(prev => prev.map(c => c.id === editingCustomer.id ? updatedCustomer : c));

      // Auto-sync updated customer with Google Contacts
      if (isAutoSyncEnabled && getCachedToken()) {
        syncCustomerToGoogleContacts(updatedCustomer, true).then(res => {
          if (res.success) {
            if (res.deletedCount > 0) {
              showToast(`تم تحديث العميل ومزامنته مع Google Contacts!\n(تم مسح ${res.deletedCount} جهة اتصال مكررة)`, "success");
            } else {
              showToast(`تم تحديث بيانات العميل ومزامنته مع Google Contacts بنجاح!`, "success");
            }
          }
        }).catch(err => {
          console.error("Auto sync update failed:", err);
        });
      }
    } else {
      const newCustomer: Customer = {
        id: 'cust-' + Date.now(),
        createdAt: new Date().toISOString(),
        name: trimmedName,
        phone: formData.phone!,
        email: formData.email,
        address: formData.address,
        notes: formData.notes
      };
      setCustomers(prev => [newCustomer, ...prev]);

      // Auto-sync new customer with Google Contacts
      if (isAutoSyncEnabled && getCachedToken()) {
        syncCustomerToGoogleContacts(newCustomer, true).then(res => {
          if (res.success) {
            if (res.deletedCount > 0) {
              showToast(`تمت إضافة العميل ومزامنته تلقائياً مع Google Contacts!\n(تم منع التكرار وحذف ${res.deletedCount} مكرر)`, "success");
            } else {
              showToast(`تمت إضافة العميل ومزامنته تلقائياً مع جهات اتصال Google بنجاح!`, "success");
            }
          }
        }).catch(err => {
          console.error("Auto sync with Google contacts failed silently:", err);
        });
      }
    }
    setIsModalOpen(false);
  };

  const handleDelete = (id: string) => {
    if (confirm('هل أنت متأكد من حذف هذا العميل؟')) {
      setCustomers(prev => prev.filter(c => c.id !== id));
    }
  };

  const formatWhatsAppMessageForCustomer = (template: string, customer: Customer) => {
    if (!template) return "";
    
    // Find latest ticket for this customer
    const customerTickets = [...tickets]
      .filter(t => t.customerId === customer.id)
      .sort((a, b) => new Date(b.createdAt || '').getTime() - new Date(a.createdAt || '').getTime());
    
    const latestTicket = customerTickets[0];
    
    const getStatusLabelText = (status: string) => {
      const customDef = storeSettings.ticketStatuses?.find(s => s.key === status);
      if (customDef?.label) {
        return cleanStatusText(customDef.label);
      }
      switch (status) {
        case "NEW": return "جديد (بانتظار الفحص) 🆕";
        case "PENDING": return "تم استلام الجهاز 📥";
        case "IN_PROGRESS": return "قيد الصيانة والعمل 🛠️";
        case "COMPLETED": return "جاهز للاستلام ✨";
        case "DELIVERED": return "تم التسليم للعميل ✅";
        case "CANCELLED": return "ملغية ❌";
        case "WAITING_APPROVAL": return "بانتظار اعتماد التكلفة ⏳";
        case "COMPANY_INSPECTION": return "كشف وإصلاح من الشركة 🔍";
        case "COMPANY_CANCELLED_RECEIVING": return "تم إلغاء الإصلاح من الشركة وجاري الاستلام ⚠️";
        default: return cleanStatusText(status || "غير محدد");
      }
    };

    const getStatusOnlyText = (status: string) => {
      const customDef = storeSettings.ticketStatuses?.find(s => s.key === status);
      if (customDef?.label) {
        return cleanStatusText(customDef.label);
      }
      switch (status) {
        case "NEW": return "جديد";
        case "PENDING": return "تم استلام الجهاز";
        case "IN_PROGRESS": return "قيد العمل";
        case "COMPLETED": return "جاهز";
        case "DELIVERED": return "مسلّم";
        case "CANCELLED": return "ملغي";
        case "WAITING_APPROVAL": return "بانتظار الموافقة";
        case "COMPANY_INSPECTION": return "كشف وإصلاح من الشركة";
        case "COMPANY_CANCELLED_RECEIVING": return "تم إلغاء الإصلاح من الشركة وجاري الاستلام";
        default: return cleanStatusText(status || "غير محدد");
      }
    };

    const cost = latestTicket?.costEstimate || 0;
    const discount = latestTicket?.discount || 0;
    const paid = latestTicket?.paidAmount || 0;
    const remaining = latestTicket ? Math.max(0, cost - discount - paid) : 0;
    
    const ticketDate = latestTicket?.createdAt ? new Date(latestTicket.createdAt).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }) : new Date(customer.createdAt).toLocaleDateString("ar-EG");
    
    const approvalLink = latestTicket ? `${window.location.origin}/#/ap/${latestTicket.id}` : "";

    let formatted = template;

    formatted = formatted
      .replace(/{customerName}/g, customer.name || "")
      .replace(/{customerPhone}/g, customer.phone || "")
      .replace(/{ticketId}/g, latestTicket?.id || "بلا تذكرة نشطة")
      .replace(/{deviceModel}/g, latestTicket?.deviceModel || "جهاز غير محدد")
      .replace(/{deviceBrand}/g, latestTicket?.deviceBrand || "غير محدد")
      .replace(/{deviceType}/g, latestTicket?.deviceType || "غير محدد")
      .replace(/{issueDescription}/g, latestTicket?.issueDescription || "لا يوجد وصف")
      .replace(/{status}/g, getStatusLabelText(latestTicket?.status || ""))
      .replace(/{statusSimple}/g, getStatusOnlyText(latestTicket?.status || ""))
      .replace(/{cost}/g, cost.toString())
      .replace(/{totalCost}/g, cost.toString())
      .replace(/{paid}/g, paid.toString())
      .replace(/{discount}/g, discount.toString())
      .replace(/{remaining}/g, remaining.toFixed(2))
      .replace(/{storeName}/g, storeSettings?.name || "")
      .replace(/{storeAddress}/g, storeSettings?.address || "")
      .replace(/{date}/g, ticketDate)
      .replace(/{approvalLink}/g, approvalLink);

    return formatted;
  };

  const formatPhoneForWhatsApp = (rawPhone: string): string => {
    if (!rawPhone) return "";
    let phone = rawPhone.replace(/[^\d]/g, "");
    if (phone.startsWith("05") && phone.length === 10) {
      phone = "966" + phone.substring(1);
    } else if (phone.startsWith("5") && phone.length === 9) {
      phone = "966" + phone;
    } else if (phone.startsWith("00966")) {
      phone = phone.substring(2);
    } else if (phone.startsWith("+966")) {
      phone = phone.substring(1);
    } else if (phone.startsWith("966") && phone.length === 12) {
      // Already correct Saudi format
    } else if (phone.length === 9 && !phone.startsWith("966") && !phone.startsWith("0")) {
      phone = "966" + phone;
    }
    return phone;
  };

  const handleWhatsApp = (customer: Customer) => {
    const formattedPhone = formatPhoneForWhatsApp(customer.phone);
    const template = storeSettings.whatsappTemplates?.customerContactMessage || `مرحباً {customerName}،\nمعك {storeName}.`;
    const message = formatWhatsAppMessageForCustomer(template, customer);
    window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const getCustomerStats = (customerId: string) => {
    const customerTickets = tickets.filter(t => t.customerId === customerId);
    const totalSpent = customerTickets.reduce((acc, t) => acc + (t.paidAmount || 0), 0);
    return { count: customerTickets.length, totalSpent };
  };

  const handlePrintAllCustomers = () => {
    const width = 1100;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
    if (!printWindow) return;

    const primaryColorHex = COLOR_PALETTES[storeSettings.primaryColor]?.[600] || '#2563eb';
    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height:55px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    // Calculate aggregate totals
    const totalCustomers = filteredCustomers.length;
    const totalTicketsAcrossAll = filteredCustomers.reduce((acc, c) => acc + getCustomerStats(c.id).count, 0);
    const totalPaymentsAcrossAll = filteredCustomers.reduce((acc, c) => acc + getCustomerStats(c.id).totalSpent, 0);

    const rows = filteredCustomers.map(c => {
      const stats = getCustomerStats(c.id);
      return `
        <tr>
          <td style="font-weight: 800; color: #0f172a;">${c.name}</td>
          <td class="customer-phone" dir="ltr">${c.phone}</td>
          <td>${c.email || '<span style="color:#94a3b8">-</span>'}</td>
          <td>${c.address || '<span style="color:#94a3b8">-</span>'}</td>
          <td><span class="ticket-badge">${stats.count} تذكرة</span></td>
          <td class="price-val">${stats.totalSpent.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
          <td style="white-space:nowrap; font-weight: 500;">${new Date(c.createdAt).toLocaleDateString('ar-EG')}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>سجل العملاء والمشتركين - ${storeSettings.name}</title>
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
          
          .container { max-width: 1100px; margin: 0 auto; }
          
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

          .stats-grid {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 15px;
            margin-bottom: 250px; /* offset slightly */
            margin-bottom: 25px;
          }
          .stat-card {
            background: #fafafc; 
            border: 1px solid #e4e4e7; 
            padding: 14px 18px; 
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

          table { 
            width: 100%; 
            border-collapse: collapse; 
            font-size: 11.5px; 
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
            padding: 11px 8px; 
            border-bottom: 1px solid #e2e8f0; 
            border-left: 1px solid #e2e8f0;
            text-align: center; 
            vertical-align: middle; 
            color: #475569; 
          }
          td:last-child { border-left: none; }
          tr:nth-child(even) { background: #fafbfc; }
          tr:hover { background-color: #f1f5f9; }
          
          .customer-phone { font-family: monospace; font-weight: bold; }
          
          .ticket-badge {
            display: inline-block;
            padding: 4px 10px;
            border-radius: 50px;
            background: #f0fdf4;
            color: #16a34a;
            font-weight: 800;
            font-size: 10px;
          }
          
          .price-val { font-weight: 800; color: #4f46e5; }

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
            background: ${primaryColorHex};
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
            filter: brightness(0.9);
            transform: translateY(-3px);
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
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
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
              <h1>سجل العملاء والمشتركين التفصيلي</h1>
              <p>تاريخ اصدار السجل المعاصر: ${new Date().toLocaleDateString('ar-EG')} | إجمالي العملاء: ${totalCustomers} عميل</p>
            </div>
          </div>

          <div class="stats-grid">
            <div class="stat-card">
              <span class="stat-label">إجمالي العملاء المسجلين</span>
              <div class="stat-val" style="color: #0f172a;">${totalCustomers} عميل</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">مجموع تذاكر الصيانة للعملاء</span>
              <div class="stat-val" style="color: #4f46e5;">${totalTicketsAcrossAll} تذكرة صيانة</div>
            </div>
            <div class="stat-card">
              <span class="stat-label">صافي إجمالي مدفوعات العملاء</span>
              <div class="stat-val" style="color: #10b981;">${totalPaymentsAcrossAll.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</div>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>اسم العميل الكرام</th>
                <th>رقم الهاتف والجوال</th>
                <th>البريد الإلكتروني</th>
                <th>عنوان السكن والإقامة</th>
                <th>تذاكر الصيانة</th>
                <th>المدفوعات المتراكمة</th>
                <th>تاريخ تسجيل الملف</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length > 0 ? rows : '<tr><td colspan="7" style="text-align:center; padding: 25px; color:#94a3b8;">لا توجد بيانات متاحة حالياً حالياً</td></tr>'}
            </tbody>
          </table>
          
          <div class="footer-info">
            <div>رقم هاتف المركز: ${storeSettings.phone} ${storeSettings.website ? ` | الموقع الإلكتروني: ${storeSettings.website}` : ''}</div>
          </div>
        </div>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handlePrintCustomer = (customer: Customer) => {
    const width = 950;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open('', '_blank', `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
    if (!printWindow) return;

    const customerTickets = tickets.filter(t => t.customerId === customer.id);
    const customerStats = getCustomerStats(customer.id);
    const primaryColorHex = COLOR_PALETTES[storeSettings.primaryColor]?.[600] || '#2563eb';
    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height:55px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    const tableRows = customerTickets.map(t => {
      const statusClass = `status-${t.status}`;
      return `
        <tr>
          <td style="font-weight: 800; color: #0f172a;">#${t.id}</td>
          <td style="white-space:nowrap">${new Date(t.createdAt).toLocaleDateString('ar-EG')}</td>
          <td style="font-weight: 600; color: #0f172a;">${t.deviceModel}</td>
          <td><span class="status-tag ${statusClass}">${getStatusLabel(t.status)}</span></td>
          <td class="price-val">${(t.paidAmount || 0).toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
        </tr>
      `;
    }).join('');

    const html = `
      <!DOCTYPE html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="UTF-8">
        <title>ملف العميل الموحد - ${customer.name}</title>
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
          
          .container { max-width: 850px; margin: 0 auto; }
          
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

          .section-title {
            font-size: 13.5px;
            font-weight: 900;
            color: #0f172a;
            margin: 25px 0 12px 0;
            padding-bottom: 6px;
            border-bottom: 2px solid #f1f5f9;
          }

          .info-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 15px;
            margin-bottom: 20px;
          }
          .info-card {
            background: #fafafc; 
            border: 1px solid #e4e4e7;
            padding: 16px;
            border-radius: 12px;
          }
          .info-line {
            display: flex;
            justify-content: space-between;
            margin-bottom: 8px;
            font-size: 12px;
          }
          .info-line:last-child { margin-bottom: 0; }
          .info-line .label { font-weight: bold; color: #64748b; }
          .info-line .value { font-weight: 800; color: #0f172a; }

          table { 
            width: 100%; 
            border-collapse: collapse; 
            font-size: 11.5px; 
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
            padding: 11px 8px; 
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
          
          .price-val { font-weight: 800; color: #10b981; }

          @page { size: portrait; margin: 15mm; }
          
          .print-button-container {
            position: fixed;
            bottom: 24px;
            left: 24px;
            z-index: 9999;
            display: flex;
            gap: 12px;
          }
          .modern-print-btn {
            background: ${primaryColorHex};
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
            filter: brightness(0.9);
            transform: translateY(-3px);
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
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            تأكيد طباعة ملف العميل
          </button>
          <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق المعاينة
          </button>
        </div>
        
        <div class="container">
          <div class="header-banner">
            <div>${logoHtml}</div>
            <div class="title-meta" style="text-align: left;">
              <h1>ملف العميل الموحد والتاريخي</h1>
              <p>تاريخ استخراج الملف: ${new Date().toLocaleDateString('ar-EG')} | رقم العميل: #${customer.id.substring(0, 8)}</p>
            </div>
          </div>

          <div class="section-title">👤 البيانات والموالف الأساسية للعميل</div>
          
          <div class="info-grid">
            <div class="info-card">
              <div class="info-line">
                <span class="label">اسم العميل:</span>
                <span class="value">${customer.name}</span>
              </div>
              <div class="info-line">
                <span class="label">رقم الجوال:</span>
                <span class="value" dir="ltr">${customer.phone}</span>
              </div>
              <div class="info-line">
                <span class="label">البريد الإلكتروني:</span>
                <span class="value">${customer.email || '<span style="color:#94a3b8;font-weight:normal;">غير متوفر</span>'}</span>
              </div>
              <div class="info-line">
                <span class="label">العنوان الوطني:</span>
                <span class="value">${customer.address || '<span style="color:#94a3b8;font-weight:normal;">غير متوفر</span>'}</span>
              </div>
            </div>
            <div class="info-card">
              <div class="info-line">
                <span class="label">تاريخ التسجيل:</span>
                <span class="value">${new Date(customer.createdAt).toLocaleDateString('ar-EG')}</span>
              </div>
              <div class="info-line">
                <span class="label">عدد تذاكر الصيانة:</span>
                <span class="value">${customerStats.count} تذاكر فعلية</span>
              </div>
              <div class="info-line">
                <span class="label">إجمالي المدفوعات كاش:</span>
                <span class="value" style="color: #10b981;">${customerStats.totalSpent.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</span>
              </div>
              <div class="info-line">
                <span class="label">ملاحظات إضافية:</span>
                <span class="value" style="font-weight: normal; font-size: 11px;">${customer.notes || '-'}</span>
              </div>
            </div>
          </div>

          <div class="section-title">📋 سجل طلبات تذاكر صيانة الأجهزة المرفقة للعميل</div>
          
          <table>
            <thead>
              <tr>
                <th>رقم التذكرة</th>
                <th>تاريخ التسجيل</th>
                <th>الجهاز / الموديل</th>
                <th>حالة المعاينة والعمل</th>
                <th>المجموع المدفوع فعلياً</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows.length > 0 ? tableRows : '<tr><td colspan="5" style="text-align:center; padding: 20px; color:#94a3b8;">لا توجد تذاكر صيانة مسجلة لهذا العميل حتى الآن</td></tr>'}
            </tbody>
          </table>
          
          <div class="footer-info">
            <div>تاريخ طباعة الملف: ${new Date().toLocaleString('ar-EG')} | رقم الهاتف: ${storeSettings.phone} ${storeSettings.website ? ` | الموقع الإلكتروني: ${storeSettings.website}` : ''}</div>
          </div>
        </div>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div className="space-y-8 animate-fade-in pb-10">
      
      {/* 1. Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-black text-gray-800 dark:text-white flex items-center gap-3">
            <div className="p-2 bg-primary-500 rounded-2xl text-white shadow-lg shadow-primary-500/20">
              <Users size={28} />
            </div>
            إدارة العملاء
          </h2>
          <p className="text-gray-500 dark:text-gray-400 mt-2 font-medium">إدارة بيانات العملاء، سجلات التواصل، والولاء</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
           <div className="relative group flex-1 min-w-[280px]">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-primary-500 transition-colors" size={20} />
              <input 
                type="text" 
                placeholder="ابحث بالاسم، رقم الهاتف..." 
                value={search} 
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }} 
                className="w-full pl-4 pr-12 py-3.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-2xl focus:outline-none focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 text-sm text-gray-900 dark:text-white shadow-sm transition-all" 
              />
           </div>
           
           <div className="flex bg-gray-100 dark:bg-slate-800 p-1 rounded-xl border border-gray-200 dark:border-slate-700 shadow-sm">
             <button onClick={() => setViewMode('grid')} className={`p-2.5 rounded-lg transition-all ${viewMode === 'grid' ? 'bg-white dark:bg-slate-700 text-primary-600 dark:text-white shadow-md' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}>
               <LayoutGrid size={20} />
             </button>
             <button onClick={() => setViewMode('list')} className={`p-2.5 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white dark:bg-slate-700 text-primary-600 dark:text-white shadow-md' : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'}`}>
               <List size={20} />
             </button>
           </div>

           <button 
            onClick={handlePrintAllCustomers} 
            className="flex items-center gap-2 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 px-5 py-3.5 rounded-2xl border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-700 transition-all text-sm font-bold shadow-sm"
           >
             <Printer size={20} className="text-purple-500" />
             طباعة السجل
           </button>



           <button 
            onClick={() => handleOpenModal()} 
            className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-6 py-3.5 rounded-2xl transition-all text-sm font-bold shadow-xl shadow-primary-500/25 active:scale-95"
           >
             <Plus size={20} />
             إضافة عميل جديد
           </button>
        </div>
      </div>

      {/* Google Contacts Smart Sync Banner */}
      <div className="bg-gradient-to-r from-blue-500/10 via-emerald-500/10 to-transparent p-5 rounded-3xl border border-blue-100/80 dark:border-blue-900/40 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 shadow-md border border-gray-100 dark:border-slate-700 flex items-center justify-center shrink-0">
            <svg className="w-6 h-6" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
            </svg>
          </div>
          <div>
            <h3 className="font-black text-base text-gray-900 dark:text-white">
              مزامنة جهات اتصال Google (Google Sync)
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              مرتبطة تلقائياً بحساب الدخول الرئيسي في Google لمزامنة العملاء فورياً، منع تكرار الأرقام، وتحديث جهات الاتصال تلقائياً.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
          {/* Auto Sync Toggle */}
          <button
            onClick={handleToggleAutoSync}
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
              isAutoSyncEnabled
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-gray-100 dark:bg-slate-800 text-gray-500 border-gray-200 dark:border-slate-700'
            }`}
            title="المزامنة التلقائية عند إضافة أو تعديل عميل"
          >
            <div className={`w-2.5 h-2.5 rounded-full ${isAutoSyncEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
            المزامنة التلقائية: {isAutoSyncEnabled ? 'مفعلة' : 'معطلة'}
          </button>

          {/* Duplicate Cleaner button */}
          <button
            onClick={() => setIsDuplicatesModalOpen(true)}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-red-50 dark:hover:bg-red-950/40 text-red-600 dark:text-red-400 px-3.5 py-2 rounded-xl text-xs font-bold border border-red-200/80 dark:border-red-900/50 shadow-sm transition-all hover:scale-105 active:scale-95"
            title="فحص جهات الاتصال في حساب Google ومسح أي تكرار لنفس الرقم"
          >
            <Trash2 size={14} />
            فحص ومسح المكرر في Google
          </button>

          {/* Sync All button */}
          <button
            onClick={handleExportAllToGoogle}
            disabled={isBulkExporting || customers.length === 0}
            className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
            title="مزامنة وتحديث كافة العملاء مع Google Contacts ومنع التكرار"
          >
            {isBulkExporting ? (
              <>
                <RefreshCw size={14} className="animate-spin" />
                جاري المزامنة ({bulkExportProgress}/{customers.length})
              </>
            ) : (
              <>
                <UploadCloud size={14} />
                مزامنة كافة العملاء ({customers.length})
              </>
            )}
          </button>

          {/* Import button */}
          <button
            onClick={handleLoadGoogleContacts}
            disabled={isGoogleContactsLoading}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 hover:bg-gray-50 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 px-3 py-2 rounded-xl text-xs font-bold border border-gray-200 dark:border-slate-700 shadow-sm transition-all"
          >
            {isGoogleContactsLoading ? (
              <RefreshCw size={14} className="animate-spin text-primary-500" />
            ) : (
              <Download size={14} />
            )}
            استيراد من Google
          </button>
        </div>
      </div>

      {/* 2. Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 flex items-center justify-center shrink-0">
                  <Users size={24} />
              </div>
              <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">إجمالي العملاء</p>
                  <h4 className="text-2xl font-black text-gray-800 dark:text-white mt-0.5">{stats.total}</h4>
              </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 flex items-center justify-center shrink-0">
                  <UserCheck size={24} />
              </div>
              <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">عملاء جدد (الشهر)</p>
                  <h4 className="text-2xl font-black text-gray-800 dark:text-white mt-0.5">{stats.activeThisMonth}</h4>
              </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-purple-50 dark:bg-purple-900/20 text-purple-600 flex items-center justify-center shrink-0">
                  <History size={24} />
              </div>
              <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">إجمالي التذاكر</p>
                  <h4 className="text-2xl font-black text-gray-800 dark:text-white mt-0.5">{stats.totalTickets}</h4>
              </div>
          </div>

          <div className="bg-white dark:bg-slate-800 p-6 rounded-3xl border border-gray-100 dark:border-slate-700 shadow-sm flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl bg-orange-50 dark:bg-orange-900/20 text-orange-600 flex items-center justify-center shrink-0">
                  <Wallet size={24} />
              </div>
              <div>
                  <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">متوسط الفاتورة</p>
                  <h4 className="text-2xl font-black text-gray-800 dark:text-white mt-0.5">{stats.avgSpent} <span className="text-xs font-normal">ر.س</span></h4>
              </div>
          </div>
      </div>

      {/* 3. Main Content View */}
      {filteredCustomers.length > 0 ? (
        <>
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6">
              {paginatedCustomers.map((customer, index) => { 
              const cStats = getCustomerStats(customer.id); 
              // Alternating profile colors for variety
              const profileColors = ['bg-blue-500', 'bg-purple-500', 'bg-indigo-500', 'bg-emerald-500', 'bg-rose-500', 'bg-amber-500'];
              const profileColor = profileColors[index % profileColors.length];

              return ( 
                <div key={customer.id} className="bg-white dark:bg-slate-800 rounded-[2.5rem] p-6 shadow-sm border border-gray-100 dark:border-slate-700 hover:shadow-xl hover:-translate-y-1 transition-all duration-300 group overflow-hidden relative">
                  
                  {/* Accent Line */}
                  <div className={`absolute top-0 right-0 left-0 h-1.5 ${profileColor} opacity-20`}></div>

                  <div className="flex justify-between items-start mb-6">
                    <div className="flex items-center gap-4">
                      <div className={`w-16 h-16 ${profileColor} rounded-[1.5rem] flex items-center justify-center text-white font-black text-2xl shadow-lg transform group-hover:scale-105 transition-transform duration-300`}>
                        {customer.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-lg text-gray-900 dark:text-white truncate" title={customer.name}>{customer.name}</h3>
                        <div className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mt-1 font-mono" dir="ltr">
                          <span className="bg-gray-50 dark:bg-slate-700 px-2 py-0.5 rounded-lg border border-gray-100 dark:border-slate-600">{customer.phone}</span>
                          <Phone size={14} className="text-primary-500" />
                        </div>
                      </div>
                    </div>
                    
                    {/* Action Float Menu */}
                    <div className="flex flex-col gap-2">
                        <button
                          onClick={() => handleOpenAiLoyalty(customer)}
                          className="w-9 h-9 flex items-center justify-center bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-300 rounded-xl hover:bg-purple-600 hover:text-white transition-all shadow-sm"
                          title="تحليل ولاء العميل وعرض خاص بالذكاء الاصطناعي"
                        >
                          <Sparkles size={17} className="text-amber-500" />
                        </button>
                        <button onClick={() => handleWhatsApp(customer)} className="w-9 h-9 flex items-center justify-center bg-green-50 dark:bg-green-900/20 text-green-600 rounded-xl hover:bg-green-600 hover:text-white transition-all shadow-sm" title="مراسلة واتساب">
                          <MessageCircle size={18} />
                        </button>
                        <button onClick={() => handlePrintCustomer(customer)} className="w-9 h-9 flex items-center justify-center bg-slate-50 dark:bg-slate-700 text-slate-500 dark:text-slate-400 rounded-xl hover:bg-slate-600 hover:text-white transition-all shadow-sm" title="طباعة الملف">
                          <Printer size={18} />
                        </button>
                    </div>
                  </div>

                  <div className="space-y-3 mb-6">
                    {customer.email && (
                      <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-slate-700/50 p-3 rounded-2xl border border-gray-100 dark:border-slate-600">
                        <Mail size={16} className="text-primary-500" />
                        <span className="truncate">{customer.email}</span>
                      </div>
                    )}
                    {customer.address && (
                      <div className="flex items-center gap-3 text-sm text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-slate-700/50 p-3 rounded-2xl border border-gray-100 dark:border-slate-600">
                        <MapPin size={16} className="text-rose-500" />
                        <span className="truncate">{customer.address}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-5 border-t border-gray-100 dark:border-slate-700 flex justify-between items-center">
                    <div className="flex items-center gap-4">
                       <div className="flex flex-col">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">التذاكر</span>
                          <span className="text-lg font-bold text-gray-800 dark:text-white flex items-center gap-1.5">
                            <Smartphone size={16} className="text-blue-500" />
                            {cStats.count}
                          </span>
                       </div>
                       <div className="w-px h-8 bg-gray-100 dark:bg-slate-700 mx-1"></div>
                       <div className="flex flex-col">
                          <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">إجمالي المدفوع</span>
                          <span className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{cStats.totalSpent.toLocaleString()} <span className="text-xs font-normal">ر.س</span></span>
                       </div>
                    </div>
                    
                    <div className="flex gap-2">
                        <button 
                          onClick={() => handleExportToGoogle(customer)} 
                          disabled={exportingCustomerId === customer.id}
                          className="p-2.5 bg-green-50 dark:bg-green-900/20 text-green-600 rounded-xl hover:bg-green-600 hover:text-white transition-all disabled:opacity-50"
                          title="تصدير لجهات اتصال Google"
                        >
                          {exportingCustomerId === customer.id ? (
                            <Loader2 size={18} className="animate-spin" />
                          ) : (
                            <UploadCloud size={18} />
                          )}
                        </button>
                        <button onClick={() => handleOpenModal(customer)} className="p-2.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-xl hover:bg-blue-600 hover:text-white transition-all">
                          <Edit2 size={18} />
                        </button>
                        <button onClick={() => handleDelete(customer.id)} className="p-2.5 bg-red-50 dark:bg-red-900/20 text-red-500 rounded-xl hover:bg-red-600 hover:text-white transition-all">
                          <Trash2 size={18} />
                        </button>
                    </div>
                  </div>

                  {/* Date Badge */}
                  <div className="mt-4 flex justify-end">
                      <span className="text-[10px] text-gray-400 font-medium">مسجل منذ: {new Date(customer.createdAt).toLocaleDateString('ar-EG')}</span>
                  </div>
                </div> 
              ); 
            })}
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-800 rounded-[2rem] shadow-sm border border-gray-100 dark:border-slate-700 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse min-w-[720px]">
                <thead>
                  <tr className="bg-gray-50/80 dark:bg-slate-700/50 text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-widest">
                    <th className="px-8 py-5">العميل</th>
                    <th className="px-8 py-5">معلومات التواصل</th>
                    <th className="px-8 py-5 text-center">النشاط</th>
                    <th className="px-8 py-5 text-center">المالية</th>
                    <th className="px-8 py-5 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                  {paginatedCustomers.map(customer => { 
                    const cStats = getCustomerStats(customer.id); 
                    return ( 
                      <tr key={customer.id} className="group hover:bg-gray-50/50 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="px-8 py-5">
                          <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-primary-50 dark:bg-primary-900/20 text-primary-600 rounded-2xl flex items-center justify-center font-bold text-xl">
                              {customer.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                                <div className="font-bold text-gray-900 dark:text-white text-base truncate">{customer.name}</div>
                                <div className="text-[10px] text-gray-400 mt-0.5">منذ {new Date(customer.createdAt).toLocaleDateString('ar-EG')}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex flex-col gap-1.5">
                            <div className="text-sm font-mono font-bold text-gray-700 dark:text-gray-200" dir="ltr">{customer.phone}</div>
                            {customer.email && <div className="text-xs text-gray-400 flex items-center gap-1"><Mail size={12}/>{customer.email}</div>}
                          </div>
                        </td>
                        <td className="px-8 py-5 text-center">
                          <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-full text-xs font-black">
                            <Smartphone size={14} />
                            {cStats.count} تذاكر
                          </span>
                        </td>
                        <td className="px-8 py-5 text-center">
                          <div className="font-black text-emerald-600 dark:text-emerald-400 text-base">{cStats.totalSpent.toLocaleString()} <span className="text-[10px] font-normal opacity-70">ر.س</span></div>
                        </td>
                        <td className="px-8 py-5">
                          <div className="flex items-center justify-center gap-2 opacity-60 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => handleOpenAiLoyalty(customer)}
                              className="p-2.5 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/20 rounded-xl transition-all"
                              title="تحليل ولاء العميل وعرض ذكي"
                            >
                              <Sparkles size={18} className="text-amber-500" />
                            </button>
                            <button onClick={() => handleWhatsApp(customer)} className="p-2.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-xl transition-all" title="واتساب"><MessageCircle size={18} /></button>
                            <button 
                              onClick={() => handleExportToGoogle(customer)} 
                              disabled={exportingCustomerId === customer.id}
                              className="p-2.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 rounded-xl transition-all disabled:opacity-50" 
                              title="تصدير لجهات اتصال Google"
                            >
                              {exportingCustomerId === customer.id ? (
                                <Loader2 size={18} className="animate-spin" />
                              ) : (
                                <UploadCloud size={18} />
                              )}
                            </button>
                            <button onClick={() => handlePrintCustomer(customer)} className="p-2.5 text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-all" title="طباعة"><Printer size={18} /></button>
                            <button onClick={() => handleOpenModal(customer)} className="p-2.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/10 rounded-xl transition-all" title="تعديل"><Edit2 size={18} /></button>
                            <button onClick={() => handleDelete(customer.id)} className="p-2.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-xl transition-all" title="حذف"><Trash2 size={18} /></button>
                          </div>
                        </td>
                      </tr> 
                    ); 
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

          {/* Pagination Controls */}
          {totalCustomerPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-sm mt-6">
              <div className="text-sm font-bold text-gray-500 dark:text-gray-400">
                عرض {((currentPage - 1) * CUSTOMERS_PER_PAGE) + 1} - {Math.min(currentPage * CUSTOMERS_PER_PAGE, filteredCustomers.length)} من أصل {filteredCustomers.length} عميل
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                >
                  السابق
                </button>
                <div className="flex items-center gap-1 px-2 text-sm font-black text-gray-700 dark:text-gray-200">
                  <span>الصفحة {currentPage}</span>
                  <span className="text-gray-400">/</span>
                  <span>{totalCustomerPages}</span>
                </div>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalCustomerPages, p + 1))}
                  disabled={currentPage === totalCustomerPages}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-slate-700 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors"
                >
                  التالي
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center py-24 bg-white dark:bg-slate-800 rounded-[3rem] border-2 border-dashed border-gray-100 dark:border-slate-700 text-center">
            <div className="w-24 h-24 bg-gray-50 dark:bg-slate-900 rounded-full flex items-center justify-center mb-6">
                <Users size={48} className="text-gray-300 dark:text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">لا يوجد عملاء</h3>
            <p className="text-gray-500 dark:text-gray-400 max-w-xs mx-auto mb-8 leading-relaxed">
              {search ? `لا توجد نتائج مطابقة لبحثك عن "${search}"` : 'ابدأ بإضافة أول عميل إلى قاعدة بياناتك لإدارة عمليات الصيانة بشكل احترافي'}
            </p>
            <button 
                onClick={() => handleOpenModal()} 
                className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-8 py-3 rounded-2xl font-bold transition-all shadow-xl shadow-primary-500/20"
            >
                <Plus size={20} />
                أضف عميلك الأول الآن
            </button>
        </div>
      )}

      {/* 4. Modal Design */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-xl shadow-2xl overflow-hidden border border-gray-100 dark:border-slate-700">
            <div className="p-8 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between bg-gray-50/50 dark:bg-slate-800">
              <div>
                <h3 className="text-2xl font-black text-gray-800 dark:text-white flex items-center gap-3">
                  <div className="p-2 bg-primary-500 rounded-xl text-white shadow-lg">
                    {editingCustomer ? <Edit2 size={20} /> : <Plus size={20} />}
                  </div>
                  {editingCustomer ? 'تحديث بيانات العميل' : 'تسجيل عميل جديد'}
                </h3>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 rounded-full bg-gray-200 dark:bg-slate-700 flex items-center justify-center text-gray-500 hover:bg-red-100 hover:text-red-500 transition-colors">
                <X size={20} />
              </button>
            </div>
            
            <div className="p-8 space-y-6 max-h-[70vh] overflow-y-auto custom-scrollbar">
               <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 mr-1">الاسم الكامل *</label>
                    <div className="relative">
                      <User className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input 
                        type="text" 
                        placeholder="اسم العميل الثلاثي"
                        className="w-full pr-12 pl-4 py-4 border border-gray-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 outline-none text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-900 transition-all font-bold" 
                        value={formData.name} 
                        onChange={(e) => setFormData(prev => ({...prev, name: e.target.value}))} 
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 mr-1">رقم الهاتف (10 أرقام) *</label>
                    <div className="relative">
                      <Phone className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input 
                        type="tel" 
                        maxLength={10}
                        placeholder="05xxxxxxxx"
                        className={`w-full pr-12 pl-4 py-4 border rounded-2xl focus:ring-4 focus:ring-primary-500/10 outline-none text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-900 transition-all font-mono font-bold ${formData.phone && formData.phone.length !== 10 ? 'border-amber-400' : 'border-gray-200 dark:border-slate-700 focus:border-primary-500'}`} 
                        value={formData.phone} 
                        onChange={(e) => setFormData(prev => ({...prev, phone: e.target.value.replace(/[^\d]/g, '')}))} 
                        dir="ltr" 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 mr-1">البريد الإلكتروني</label>
                      <div className="relative">
                        <Mail className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input 
                          type="email" 
                          placeholder="name@example.com"
                          className="w-full pr-12 pl-4 py-4 border border-gray-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 outline-none text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-900 transition-all text-sm" 
                          value={formData.email} 
                          onChange={(e) => setFormData(prev => ({...prev, email: e.target.value}))} 
                          dir="ltr" 
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 mr-1">العنوان</label>
                      <div className="relative">
                        <MapPin className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                        <input 
                          type="text" 
                          placeholder="المدينة، الحي"
                          className="w-full pr-12 pl-4 py-4 border border-gray-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 outline-none text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-900 transition-all text-sm" 
                          value={formData.address} 
                          onChange={(e) => setFormData(prev => ({...prev, address: e.target.value}))} 
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 mr-1">ملاحظات خاصة بالعميل</label>
                    <textarea 
                      placeholder="أضف أي ملاحظات تظهر للفريق عند التعامل مع هذا العميل..."
                      className="w-full px-5 py-4 border border-gray-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-primary-500/10 focus:border-primary-500 outline-none text-gray-900 dark:text-white bg-gray-50 dark:bg-slate-900 transition-all text-sm resize-none" 
                      value={formData.notes} 
                      onChange={(e) => setFormData(prev => ({...prev, notes: e.target.value}))} 
                      rows={3} 
                    />
                  </div>
               </div>
            </div>

            <div className="p-8 border-t border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 flex justify-end gap-3">
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="px-8 py-3.5 text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-700 border border-transparent hover:border-gray-200 dark:hover:border-slate-600 rounded-2xl font-bold transition-all"
              >
                إلغاء
              </button>
              <button 
                onClick={handleSave} 
                className="px-10 py-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-2xl font-bold shadow-xl shadow-primary-500/30 transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2"
              >
                <Save size={20} />
                حفظ العميل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. Google Contacts Import Modal */}
      {isGoogleImportModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in text-right" dir="rtl">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-2xl shadow-2xl overflow-hidden border border-gray-100 dark:border-slate-700 flex flex-col max-h-[85vh]">
            <div className="p-8 border-b border-gray-100 dark:border-slate-700 flex items-center justify-between bg-gray-50/50 dark:bg-slate-800">
              <div>
                <h3 className="text-2xl font-black text-gray-800 dark:text-white flex items-center gap-3">
                  <div className="p-2 bg-green-500 rounded-xl text-white shadow-lg">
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
                  className="w-full pr-10 pl-4 py-2.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 focus:outline-none dark:text-white font-medium"
                />
              </div>

              <div className="flex gap-4 items-center shrink-0">
                <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-gray-600 dark:text-gray-300">
                  <input 
                    type="checkbox" 
                    checked={isAllSelected}
                    onChange={handleToggleSelectAll}
                    className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                  />
                  تحديد الكل ({filteredGoogleContacts.length})
                </label>

                <div className="text-xs bg-primary-500/10 text-primary-600 dark:text-primary-400 px-3 py-1.5 rounded-full font-bold">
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

              {filteredGoogleContacts.length === 0 ? (
                <div className="py-12 text-center text-gray-400">
                  {contactSearch ? 'لم يتم العثور على نتائج للبحث الحالي.' : 'لا توجد جهات اتصال صالحة للاستيراد (تأكد من وجود أرقام هواتف لجهات اتصالك).'}
                </div>
              ) : (
                <div className="divide-y divide-gray-100 dark:divide-slate-700">
                  {filteredGoogleContacts.map((contact) => {
                    const isSelected = selectedContactIds.includes(contact.uniqueId);
                    const isPhoneInvalid = !contact.phone || contact.phone.length !== 10;
                    return (
                      <div 
                        key={contact.uniqueId} 
                        className={`py-4 flex items-center justify-between gap-4 transition-colors ${isSelected ? 'bg-primary-500/5' : ''}`}
                      >
                        <div className="flex items-center gap-4 flex-1">
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={() => handleToggleSelectOne(contact.uniqueId)}
                            className="w-5 h-5 text-primary-600 border-gray-300 rounded focus:ring-primary-500 cursor-pointer"
                          />
                          <div className="min-w-0 flex-1">
                            <h4 className="font-bold text-gray-800 dark:text-white truncate">{contact.name}</h4>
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
                              className={`w-full pr-9 pl-3 py-1.5 border rounded-xl text-xs font-mono font-bold dark:bg-slate-900 dark:text-white ${isPhoneInvalid ? 'border-amber-400 focus:ring-amber-500' : 'border-gray-200 dark:border-slate-700 focus:ring-primary-500'}`}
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
                className="px-10 py-3.5 bg-green-600 hover:bg-green-700 text-white rounded-2xl font-bold shadow-xl shadow-green-500/30 transition-all transform hover:scale-105 active:scale-95 flex items-center gap-2 disabled:opacity-50 disabled:hover:scale-100"
              >
                <Check size={20} />
                استيراد جهات الاتصال ({selectedContactIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Google Contacts Duplicates Cleaner Modal */}
      <GoogleDuplicatesModal
        isOpen={isDuplicatesModalOpen}
        onClose={() => setIsDuplicatesModalOpen(false)}
        token={googleToken}
        googleEmail={primaryAccountEmail}
        onEnsureToken={ensureGoogleToken}
        onDuplicatesCleaned={(deletedCount) => {
          showToast(`تم تنظيف وحذف ${deletedCount} جهة اتصال مكررة من حساب Google بنجاح!`, "success");
        }}
      />

      {/* AI Customer Loyalty & Retention Modal */}
      <AICustomerLoyaltyModal
        isOpen={isAiLoyaltyModalOpen}
        onClose={() => {
          setIsAiLoyaltyModalOpen(false);
          setAiLoyaltyCustomer(null);
        }}
        customer={aiLoyaltyCustomer}
        customerTickets={aiLoyaltyCustomer ? tickets.filter(t => t.customerId === aiLoyaltyCustomer.id) : []}
        storeSettings={storeSettings}
      />

      {/* Modern Custom Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.9 }}
            className="fixed top-6 right-6 z-[9999] max-w-sm w-full bg-white dark:bg-slate-900 border border-gray-150 dark:border-slate-800 shadow-2xl p-4 rounded-2xl flex items-center justify-between gap-3 text-right"
            dir="rtl"
          >
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                toast.type === 'success' 
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-500 border border-emerald-100/30' 
                  : toast.type === 'error'
                    ? 'bg-red-50 dark:bg-red-950/30 text-red-500 border border-red-100/30'
                    : 'bg-blue-50 dark:bg-blue-950/30 text-blue-500 border border-blue-100/30'
              }`}>
                {toast.type === 'success' && <CheckCircle2 className="w-5 h-5" />}
                {toast.type === 'error' && <AlertTriangle className="w-5 h-5" />}
                {toast.type === 'info' && <Info className="w-5 h-5" />}
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-black text-gray-800 dark:text-gray-100">
                  {toast.type === 'success' ? 'عملية ناجحة' : toast.type === 'error' ? 'خطأ أو تنبيه' : 'إشعار'}
                </p>
                <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 whitespace-pre-line leading-relaxed">
                  {toast.message}
                </p>
              </div>
            </div>
            <button
              onClick={() => setToast(null)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors cursor-pointer p-1 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Customers;
