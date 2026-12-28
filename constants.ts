
import { DeviceType, Ticket, StoreSettings, Customer, User, TicketStatusDefinition } from './types';

// Default Statuses Definitions
export const DEFAULT_TICKET_STATUSES: TicketStatusDefinition[] = [
  { key: 'PENDING', label: 'تم استلام الجهاز', color: 'yellow', type: 'ACTIVE', isSystem: true },
  { key: 'IN_PROGRESS', label: 'جاري العمل', color: 'blue', type: 'ACTIVE', isSystem: true },
  { key: 'WAITING_PARTS', label: 'بانتظار قطع', color: 'orange', type: 'ACTIVE', isSystem: true },
  { key: 'WAITING_APPROVAL', label: 'بانتظار موافقة العميل', color: 'purple', type: 'ACTIVE', isSystem: true },
  { key: 'COMPANY_INSPECTION', label: 'كشف وإصلاح من الشركة', color: 'indigo', type: 'ACTIVE', isSystem: true },
  { key: 'COMPANY_CANCELLED_RECEIVING', label: 'تم الغاء الاصلاح من الشركة وجاري الاستلام', color: 'red', type: 'ACTIVE', isSystem: true },
  { key: 'COMPLETED', label: 'تم الإصلاح', color: 'green', type: 'ACTIVE', isSystem: true },
  { key: 'DELIVERED', label: 'تم التسليم', color: 'gray', type: 'COMPLETED', isSystem: true },
  { key: 'DELIVERED_UNPAID', label: 'تم التسليم غير مدفوع', color: 'orange', type: 'COMPLETED', isSystem: true },
  { key: 'CANCELLED', label: 'ملغي', color: 'red', type: 'CANCELLED', isSystem: true },
];

export const STATUS_COLOR_CLASSES: Record<string, string> = {
    yellow: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-400 dark:ring-amber-400/30',
    blue: 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-700/10 dark:bg-blue-400/10 dark:text-blue-400 dark:ring-blue-400/30',
    orange: 'bg-orange-50 text-orange-700 ring-1 ring-inset ring-orange-600/20 dark:bg-orange-400/10 dark:text-orange-400 dark:ring-orange-400/30',
    green: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-400 dark:ring-emerald-400/30',
    gray: 'bg-gray-50 text-gray-600 ring-1 ring-inset ring-gray-500/10 dark:bg-gray-400/10 dark:text-gray-400 dark:ring-gray-400/20',
    red: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-400 dark:ring-rose-400/30',
    purple: 'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-700/10 dark:bg-purple-400/10 dark:text-purple-400 dark:ring-purple-400/30',
    pink: 'bg-pink-50 text-pink-700 ring-1 ring-inset ring-pink-700/10 dark:bg-pink-400/10 dark:text-pink-400 dark:ring-pink-400/30',
    indigo: 'bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-700/10 dark:bg-indigo-400/10 dark:text-indigo-400 dark:ring-indigo-400/30',
    teal: 'bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-700/10 dark:bg-teal-400/10 dark:text-teal-400 dark:ring-teal-400/30',
    amber: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-400 dark:ring-amber-400/30',
    emerald: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-400 dark:ring-emerald-400/30',
    slate: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/10 dark:bg-slate-400/10 dark:text-slate-400 dark:ring-slate-400/20',
    rose: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-400 dark:ring-rose-400/30',
};

/**
 * Removes leading/trailing underscores and replaces all internal underscores with spaces.
 * Example: "_تم_الاصلاح_من_الشركة_وجاري_الاستلام" -> "تم الاصلاح من الشركة وجاري الاستلام"
 */
export const cleanStatusText = (text?: string): string => {
  if (!text) return "";
  return text
    .replace(/^_+|_+$/g, "")
    .replace(/_+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

export const DEFAULT_CANCELLATION_REASONS: string[] = [
  'ارتفاع تكلفة الإصلاح',
  'عدم توفر قطعة الغيار',
  'تلف اللوحة الأم / غير قابل للإصلاح',
  'رفض العميل للإصلاح',
  'تم إلغاء الإصلاح من الشركة',
  'تأخر مدة الإصلاح',
  'العميل طلب استرجاع الجهاز بدون إصلاح',
];

export const isCancellationStatus = (status?: string): boolean => {
  if (!status) return false;
  const cleaned = cleanStatusText(status);
  return (
    status === 'CANCELLED' ||
    status === 'COMPANY_CANCELLED_RECEIVING' ||
    cleaned === 'ملغي' ||
    cleaned === 'ملغية' ||
    cleaned === 'تم الغاء الاصلاح من الشركة وجاري الاستلام' ||
    cleaned === 'تم إلغاء الإصلاح من الشركة وجاري الاستلام'
  );
};

export const getStatusColorClassesByColor = (colorName: string = "blue") => {
  const c = (colorName || "blue").toLowerCase().trim();
  switch (c) {
    case "yellow":
    case "amber":
      return {
        colorClass: "text-amber-500 dark:text-amber-400",
        badgeClass: "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50",
        ringClass: "ring-amber-600/20 dark:ring-amber-400/30",
        dotClass: "bg-amber-500",
      };
    case "blue":
    case "sky":
      return {
        colorClass: "text-blue-500 dark:text-blue-400",
        badgeClass: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50",
        ringClass: "ring-blue-700/10 dark:ring-blue-400/30",
        dotClass: "bg-blue-500",
      };
    case "orange":
      return {
        colorClass: "text-orange-500 dark:text-orange-400",
        badgeClass: "bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800/50",
        ringClass: "ring-orange-600/20 dark:ring-orange-400/30",
        dotClass: "bg-orange-500",
      };
    case "green":
    case "emerald":
      return {
        colorClass: "text-emerald-500 dark:text-emerald-400",
        badgeClass: "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50",
        ringClass: "ring-emerald-600/20 dark:ring-emerald-400/30",
        dotClass: "bg-emerald-500",
      };
    case "gray":
    case "slate":
      return {
        colorClass: "text-slate-500 dark:text-slate-400",
        badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700",
        ringClass: "ring-gray-500/10 dark:ring-gray-400/20",
        dotClass: "bg-gray-500",
      };
    case "red":
    case "rose":
      return {
        colorClass: "text-rose-500 dark:text-rose-400",
        badgeClass: "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/50",
        ringClass: "ring-rose-600/20 dark:ring-rose-400/30",
        dotClass: "bg-rose-500",
      };
    case "purple":
    case "violet":
      return {
        colorClass: "text-purple-500 dark:text-purple-400",
        badgeClass: "bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/50",
        ringClass: "ring-purple-700/10 dark:ring-purple-400/30",
        dotClass: "bg-purple-500",
      };
    case "pink":
      return {
        colorClass: "text-pink-500 dark:text-pink-400",
        badgeClass: "bg-pink-50 dark:bg-pink-950/40 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-800/50",
        ringClass: "ring-pink-700/10 dark:ring-pink-400/30",
        dotClass: "bg-pink-500",
      };
    case "indigo":
      return {
        colorClass: "text-indigo-500 dark:text-indigo-400",
        badgeClass: "bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/50",
        ringClass: "ring-indigo-700/10 dark:ring-indigo-400/30",
        dotClass: "bg-indigo-500",
      };
    case "teal":
      return {
        colorClass: "text-teal-500 dark:text-teal-400",
        badgeClass: "bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/50",
        ringClass: "ring-teal-700/10 dark:ring-teal-400/30",
        dotClass: "bg-teal-500",
      };
    default:
      return {
        colorClass: "text-blue-500 dark:text-blue-400",
        badgeClass: "bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/50",
        ringClass: "ring-blue-700/10 dark:ring-blue-400/30",
        dotClass: "bg-blue-500",
      };
  }
};

export const DEVICE_LABELS: Record<DeviceType, string> = {
  [DeviceType.SMARTPHONE]: 'هاتف ذكي',
  [DeviceType.LAPTOP]: 'لابتوب',
  [DeviceType.TABLET]: 'تابلت',
  [DeviceType.CONSOLE]: 'جهاز ألعاب',
  [DeviceType.OTHER]: 'أخرى',
};

export const DEFAULT_USERS: User[] = [
  { id: '1', name: 'المدير العام', username: 'admin', password: '123', role: 'ADMIN', isActive: true },
  { id: '2', name: 'فني صيانة', username: 'tech', password: '123', role: 'TECHNICIAN', isActive: true }
];

export const APP_LOGO_URL = './assets/aistudio/Gemini_Generated_Image_f3f4858e3ad0205a_973c523f.png';

export const resolveLogoUrl = (logo?: string | null): string => {
  const raw = (logo || APP_LOGO_URL).trim();
  if (!raw || /^(https?:|data:|blob:)/i.test(raw)) {
    return raw || APP_LOGO_URL;
  }
  const relativePath = raw.startsWith('/') ? `.${raw}` : raw;
  if (typeof window !== 'undefined') {
    try {
      return new URL(relativePath, window.location.href).href;
    } catch {
      return relativePath;
    }
  }
  return relativePath;
};

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  name: 'مركز الصيانة الذكي',
  address: 'الرياض - شارع العليا العام',
  phone: '0500000000',
  email: 'support@repairpro.com',
  website: 'www.repairpro.com',
  logo: APP_LOGO_URL,
  termsAndConditions: `• استلمت الجهاز الموضح أعلاه للصيانة.
• المركز غير مسؤول عن فقدان البيانات أو الشواحن والملحقات غير المسجلة.
• يعتبر الجهاز تالفاً إذا لم يتم استلامه خلال 60 يوماً.
• الضمان يشمل القطع المستبدلة فقط لمدة 30 يوماً.`,
  deviceCategories: ['هاتف ذكي', 'لابتوب', 'تابلت', 'جهاز ألعاب', 'ساعة ذكية', 'طابعة', 'أخرى'],
  deviceBrands: ['Apple', 'Samsung', 'Huawei', 'Dell', 'HP', 'Sony', 'Lenovo', 'Xiaomi', 'Other'],
  deviceModels: ['iPhone 13 Pro', 'iPhone 14 Pro Max', 'Samsung S23 Ultra', 'PlayStation 5', 'MacBook Pro M1'],
  deviceAccessories: ['شاحن', 'شنطة', 'كرتون', 'كيبل', 'غلاف حماية', 'بدون ملحقات'],
  commonIssues: ['شاشة مكسورة', 'بطارية ضعيفة', 'لا يشحن', 'لا يعمل نهائياً', 'يسخن بسرعة', 'بطء في النظام', 'مشكلة في الصوت', 'تعرض لسوائل'],
  spareParts: ['شاشة', 'بطارية', 'مدخل شحن', 'كاميرا خلفية', 'كاميرا أمامية', 'سماعة', 'مايك', 'زر باور', 'زر صوت', 'ذاكرة', 'هارد ديسك', 'لوحة أم', 'لوحة مفاتيح', 'معجون حراري'],
  technicians: [],
  cancellationReasons: DEFAULT_CANCELLATION_REASONS,
  ticketStatuses: DEFAULT_TICKET_STATUSES,
  printSettings: {
    paperSize: 'THERMAL',
    receiptTitle: 'إيصال صيانة',
    showQrCode: true,
    showLogo: true,
    showStoreName: true,
    logoWidth: 120, 
    showTerms: true,
    headerText: '',
    footerText: 'شكراً لثقتكم بنا',
    showCustomerInfo: true,
    showDeviceInfo: true,
    showDeviceBrand: true,
    showAccessories: true,
    showProblemDescription: true,
    showFinancials: true,
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    customQrLink: '',
    qrTitle: '',
    directPrint: true,
    thermalPaperWidth: '80mm',
  },
  whatsappTemplates: {
    generalMessage: `*📢 إشعار تحديث حالة التذكرة | {storeName}*

مرحباً {customerName} 👋
بخصوص جهازك *{deviceBrand} {deviceModel}* المسجّل بالتذكرة رقم *#{ticketId}*:

⚙️ *الحالة الحالية لجهازك:* {status}
🔧 *عطل الجهاز المتوقع:* {issueDescription}

💰 *الملخص المالي:*
- التكلفة الإجمالية: {cost} ر.س
- المبلغ المدفوع: {paid} ر.س
- قيمة الخصم: {discount} ر.س
- *المبلغ المتبقي للتحصيل:* *{remaining}* ر.س

📍 {storeAddress}
شكراً لثقتكم بنا، ويسعدنا دائماً خدمتكم 🌹`,
    receiptMessage: `*🧾 كرت دخول جهاز الصيانة | {storeName}*

أهلاً بك عميلنا العزيز {customerName} 👋
تم استلام جهازك بنجاح وتسجيله في النظام كالتالي:

📅 *التاريخ والوقت:* {date}
🎫 *رقم التذكرة:* *#{ticketId}*
------------------------------
👤 *تفاصيل العميل:*
- الاسم: {customerName}

📱 *تفاصيل الجهاز:*
- نوع الجهاز: {deviceType}
- الماركة: {deviceBrand}
- موديل الجهاز: {deviceModel}
- العطل الموصوف: {issueDescription}
------------------------------
💰 *الحساب الأوّلي:*
- دفعة مقدمة (العربون): {paid} ر.س
- الخصم الممنوح: {discount} ر.س
- *المتبقي التقديري عند الاستلام:* *{remaining}* ر.س

📍 {storeAddress}
📲 يسعدنا خدمتكم والتواصل معكم عبر هذا الرقم للمستجدات!`,
    customerContactMessage: `*💬 إشعار وتواصل من {storeName}*

أهلاً بك عميلنا العزيز {customerName} 👋
معك {storeName} بخصوص جهازك ({deviceBrand} {deviceModel}) المسجل لدينا تحت التذكرة رقم *#{ticketId}*.

حالة تذكرتك الحالية: {status}
تاريخ التسجيل: {date}

👇 تفضل بكتابة استفسارك أو طلبك وسنقوم بالرد المباشر عليك الآن!
سعداء جداً بخدمتك 🌹`,
    statusCompletedMessage: `*🎉 بشرى سارة! جهازك جاهز للاستلام | {storeName}*

مرحباً {customerName} 👋
يسعدنا جداً إبلاغك بأن عملية صيانة جهازك *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*) قد انتهت بنجاح وتجاوز الفحص الفني! ✨

⚙️ *الحالة الحالية:* {status}
🔧 *العمل المنجز:* تم حل مشكلة ({issueDescription}) بنجاح

💰 *المستحقات المتبقية للتسليم:*
- الخصم الممنوح: {discount} ر.س
- *المبلغ المتبقي للدفع:* *{remaining}* ر.س

📌 *موقع المركز:* {storeAddress}
⏰ نفخر بخدمتكم وتواجدنا يومياً بالمركز لتشريفكم بالاستلام.
شكراً لاختياركم لنا 🌹`,
    statusDeliveredMessage: `*🙏 شكراً لزيارتكم وثقتكم بنا | {storeName}*

العزيز {customerName} 👋
تم تسليم جهازك *{deviceBrand} {deviceModel}* (رقم التذكرة *#{ticketId}*) إليك بنجاح وهو بحالة ممتازة الآن! ✅

🌸 نتمنى أن تكون تجربة الصيانة لدينا قد حققت تطلعاتك ونالت كامل رضاك.
🛡️ تذكر أن ضمان صيانة القطع المستبدلة سارٍ ومسجل بالنظام.

📍 نتشرف دائماً بخدمتك وزيارتك في {storeAddress}
دمتم بخير 🌹`,
    waitingApprovalMessage: `*⏳ بانتظار موافقتك واعتماد التكلفة | {storeName}*

أهلاً بك عميلنا العزيز {customerName} 👋
قام الفريق الفني بفحص جهازك *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*)، والوقوف على العطل الموصوف وهو:
🛠️ ({issueDescription})

📋 *تكلفة وخيارات العملية للبدء:*
- الأسعار التقديرية تشمل الفحص والقطع: *{totalCost}* ر.س
- الخصم المقدر: {discount} ر.س
- مقدم المدفوع: {paid} ر.س
- *المتبقي التقديري المطلوب:* *{remaining}* ر.س

🔗 *رابط الاعتماد والتوقيع الإلكتروني المباشر:*
{approvalLink}

⚠️ يرجى الدخول على الرابط وتأكيد الموافقة لنبدأ فوراً بالعمل على صيانة جهازك.
شكراً لتعاونكم وثقتكم 🌹`,
    statusCancelledMessage: `*❌ إشعار إلغاء الصيانة / استرجاع الجهاز | {storeName}*

مرحباً {customerName} 👋
بخصوص جهازك *{deviceBrand} {deviceModel}* المسجّل بالتذكرة رقم *#{ticketId}*:

⚙️ تم تحديث حالة التذكرة إلى: *ملغي (مسترجع)*
🔧 عطل الجهاز: {issueDescription}

📍 تفضل بزيارتنا لاستلام جهازك في {storeAddress}
شكراً لثقتكم بنا، ويسعدنا دائماً خدمتكم 🌹`,
    companyInspectionMessage: `*🔍 طلب اعتماد كشف وإصلاح بالشركة | {storeName}*

أهلاً بك عميلنا العزيز {customerName} 👋
يسعدنا إبلاغك بأن فريقنا الفني قد انتهى من عملية الفحص والتشخيص الدقيق لجهازك *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*).

📋 *تفاصيل الفحص والتشخيص الفني:*
⚙️ *حالة الجهاز:* كشف وإصلاح من الشركة
🔧 *المشكلة المحددة:* {issueDescription}

💡 *خطة الصيانة المقترحة:*
للحفاظ على جودة الأداء الفائقة وطول عمر الجهاز، نقترح إجراء عملية الفك والترميم الفني الشاملة في مختبرات الشركة المعتمدة وتحت إشراف مهندسينا المختصين.

💰 *تفاصيل التكلفة التقديرية:*
- التكلفة التقديرية الشاملة: *{cost}* ر.س
- الدفعة المقدمة: *{paid}* ر.س
- *المبلغ المتبقي المستحق عند الاستلام:* *{remaining}* ر.س

🙏 *طلب الإذن والموافقة الكريمة:*
نود التكرم بالحصول على موافقتك واعتمادك للبدء الفوري في عملية الإصلاح بالتنسيق مع الشركة لنتمكن من تسليمك جهازك بأفضل حال وفي أسرع وقت.

👈 *فضلاً، هل تأذن لنا وتوافق على بدء عملية الصيانة الفورية المذكورة أعلاه؟*
(يرجى الرد على هذه الرسالة بالموافقة أو كتابة استفسارك وسنقوم بخدمتك فوراً)

📌 {storeAddress}
شغفنا هو إعادة جهازك بأعلى كفاءة، شكراً لتعاونكم وثقتكم الغالية بنا 🌹`,
    companyCancelledReceivingMessage: `*⚠️ إشعار إلغاء الإصلاح من الشركة وجاري الاستلام | {storeName}*

أهلاً بك عميلنا العزيز {customerName} 👋
نود إحاطتكم علماً بأنه تم إلغاء الإصلاح من الشركة لجهازكم *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*).

⚙️ *الحالة الحالية:* تم إلغاء الإصلاح من الشركة وجاري الاستلام
🔧 *وصف العطل:* {issueDescription}

📍 جهازكم الآن في مرحلة النقل وإعادته إلى مركزنا، وسنقوم بإبلاغكم فور وصوله للتسليم.
شكراً لتفهمكم وثقتكم بنا دائماً 🌹`
  },
  taxSettings: { enabled: false, taxNumber: '', taxRate: 15 },
  backupSettings: {
    enabled: false,
    autoBackupInterval: 'DAILY',
    lastBackupDate: null,
    localBackupEnabled: false,
    localBackupTime: '17:00',
    lastLocalBackupDate: null,
    googleDriveBackupEnabled: false,
    lastDriveBackupDate: null,
    designatedBackupEmail: 'Kingdom2pc@gmail.com',
    unifiedAccountEnabled: true,
    lastUnifiedBackupDate: null,
  },
  themeMode: 'light',
  primaryColor: 'blue',
  themePreset: 'classic-blue',
  themeAmbiance: 'clean',
  uiDensity: 'standard',
  fontScale: 'normal',
  customerApprovalSettings: {
    enabled: true,
    autoUpdateStatusOnApprove: true,
    onApproveStatus: 'IN_PROGRESS',
    autoUpdateStatusOnReject: true,
    onRejectStatus: 'CANCELLED',
    requireSignature: true,
    requireRejectReason: false,
    termsAndConditions: '• بموجب هذه الموافقة، فإنك تأذن لمركز الصيانة بالبدء الفوري في عملية الإصلاح واستخدام قطع الغيار المحددة.\n• الأسعار المعروضة هي أسعار تقديرية تشمل الفحص والقطع وفقاً للمعطيات الحالية.\n• عند اكتمال الإصلاح، يلتزم العميل باستلام الجهاز خلال المدة المحددة مسبقاً.',
    templateStyle: 'modern'
  },
  apiKeys: {
    geminiApiKey: '',
    enableGeminiAi: true,
    whatsappGatewayApiKey: '',
    whatsappApiUrl: '',
    customWebhookUrl: '',
    customApiKey: ''
  },
  googleSyncSettings: {
    autoSyncCustomers: true,
    lastSyncDate: null,
    preventDuplicates: true
  },
  dashboardLockEnabled: false,
  dashboardPin: ''
};

export const MOCK_CUSTOMERS: Customer[] = [
  { id: 'c1', name: 'أحمد محمد', phone: '0501234567', email: 'ahmed@example.com', address: 'الرياض - حي الملز', createdAt: new Date(Date.now() - 86400000 * 30).toISOString() },
  { id: 'c2', name: 'سارة علي', phone: '0559876543', email: 'sara@example.com', address: 'جدة - حي الروضة', createdAt: new Date(Date.now() - 86400000 * 20).toISOString() },
];

export const MOCK_TICKETS: Ticket[] = [
  {
    id: '1001',
    customerId: 'c1',
    customerName: 'أحمد محمد',
    customerPhone: '0501234567',
    deviceType: 'هاتف ذكي',
    deviceBrand: 'Apple',
    deviceModel: 'iPhone 13 Pro',
    issueDescription: 'الشاشة مكسورة واللمس لا يعمل',
    technicianNotes: 'يحتاج تغيير شاشة كاملة',
    partsUsed: [{ name: 'شاشة', price: 400, quantity: 1, total: 400 }],
    accessories: ['بدون ملحقات'],
    status: 'PENDING',
    costEstimate: 450,
    paidAmount: 0,
    discount: 0,
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: '1002',
    customerId: 'c1',
    customerName: 'أحمد محمد',
    customerPhone: '0501234567',
    deviceType: 'هاتف ذكي',
    deviceBrand: 'Samsung',
    deviceModel: 'Samsung S23 Ultra',
    issueDescription: 'تغيير مدخل الشحن مع تنظيف السماعات',
    technicianNotes: 'تم استبدال فلكس الشحن بنجاح وفحص الشحن السريع',
    partsUsed: [{ name: 'مدخل شحن أصلي', price: 180, quantity: 1, total: 180 }],
    accessories: ['شاحن', 'غلاف حماية'],
    status: 'DELIVERED',
    wasRepaired: true,
    wasCancelled: false,
    costEstimate: 250,
    paidAmount: 250,
    discount: 0,
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 1).toISOString(),
    deliveredAt: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
  {
    id: '1003',
    customerId: 'c2',
    customerName: 'سارة علي',
    customerPhone: '0559876543',
    deviceType: 'جهاز ألعاب',
    deviceBrand: 'Sony',
    deviceModel: 'PlayStation 5',
    issueDescription: 'توقف المعالج عن العمل بعد سقوط الجهاز وتلف في اللوحة الأم',
    technicianNotes: 'تعذر الإصلاح بسبب كسر عميق في المعالج الرئيسي واللوحة الأم',
    partsUsed: [],
    accessories: ['يد تحكم', 'كيبل باور'],
    status: 'DELIVERED',
    wasRepaired: false,
    wasCancelled: true,
    costEstimate: 0,
    paidAmount: 0,
    discount: 0,
    createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    deliveredAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  }
];

export const COLOR_PALETTES: Record<string, any> = {
  blue: { 50: '#eff6ff', 100: '#dbeafe', 500: '#3b82f6', 600: '#2563eb', 700: '#1d4ed8' },
  purple: { 50: '#faf5ff', 100: '#f3e8ff', 500: '#a855f7', 600: '#9333ea', 700: '#7e22ce' },
  emerald: { 50: '#ecfdf5', 100: '#d1fae5', 500: '#10b981', 600: '#059669', 700: '#047857' },
  amber: { 50: '#fffbeb', 100: '#fef3c7', 500: '#f59e0b', 600: '#d97706', 700: '#b45309' },
  rose: { 50: '#fff1f2', 100: '#ffe4e6', 500: '#f43f5e', 600: '#e11d48', 700: '#be123c' },
  indigo: { 50: '#eef2ff', 100: '#e0e7ff', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca' },
  teal: { 50: '#f0fdfa', 100: '#ccfbf1', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e' },
  cyan: { 50: '#ecfeff', 100: '#cffafe', 500: '#06b6d4', 600: '#0891b2', 700: '#0e7490' },
  orange: { 50: '#fff7ed', 100: '#ffedd5', 500: '#f97316', 600: '#ea580c', 700: '#c2410c' },
  violet: { 50: '#f5f3ff', 100: '#ede9fe', 500: '#8b5cf6', 600: '#7c3aed', 700: '#6d28d9' },
  slate: { 50: '#f8fafc', 100: '#f1f5f9', 500: '#64748b', 600: '#475569', 700: '#334155' }
};
