import React, { useState, useMemo } from 'react';
import { X, Search, Command, Keyboard, Check, Sparkles } from 'lucide-react';

interface ShortcutItem {
  id: string;
  category: 'nav' | 'tickets' | 'system';
  title: string;
  description: string;
  keys: string[];
  alternativeKeys?: string[];
  badge?: string;
}

const SHORTCUTS_DATA: ShortcutItem[] = [
  // 1. Navigation
  {
    id: 'nav-dashboard',
    category: 'nav',
    title: 'لوحة التحكم',
    description: 'الانتقال المباشر إلى لوحة المؤشرات والإحصائيات العامة',
    keys: ['1'],
    alternativeKeys: ['Alt', '1'],
    badge: 'تنقل سريع',
  },
  {
    id: 'nav-tickets',
    category: 'nav',
    title: 'إدارة التذاكر',
    description: 'فتح جدول تذاكر الصيانة النشطة مع البحث والتصفية',
    keys: ['2'],
    alternativeKeys: ['Alt', '2'],
    badge: 'تنقل سريع',
  },
  {
    id: 'nav-delivered-unpaid',
    category: 'nav',
    title: 'الأجهزة المسلمة غير المحصلة',
    description: 'الانتقال إلى الأجهزة المسلمة التي عليها متبقي مالي للتحصيل',
    keys: ['F4'],
    alternativeKeys: ['Alt', '3'],
    badge: 'تنقل مباشر',
  },
  {
    id: 'nav-customers',
    category: 'nav',
    title: 'سجل العملاء',
    description: 'استعراض سجل العملاء وأرقام الهواتف وتاريخ الإصلاحات',
    keys: ['4'],
    alternativeKeys: ['Alt', '4'],
    badge: 'تنقل سريع',
  },
  {
    id: 'nav-reports',
    category: 'nav',
    title: 'التقارير والمحاسبة',
    description: 'تقارير الإيرادات، الأرباح، وفواتير الصيانة',
    keys: ['5'],
    alternativeKeys: ['Alt', '5'],
    badge: 'تنقل سريع',
  },
  {
    id: 'nav-settings',
    category: 'nav',
    title: 'إعدادات النظام',
    description: 'تخصيص الفواتير، الطباعة، قوالب واتساب، والمستخدمين',
    keys: ['6'],
    alternativeKeys: ['Alt', '6'],
    badge: 'تنقل سريع',
  },
  {
    id: 'nav-backup',
    category: 'nav',
    title: 'النسخ الاحتياطي والأمان',
    description: 'إجراء وحفظ وتنزيل النسخ الاحتياطية وحفظ البيانات',
    keys: ['7'],
    alternativeKeys: ['Alt', '7'],
    badge: 'تنقل سريع',
  },

  // 2. Tickets & Actions
  {
    id: 'act-new-ticket',
    category: 'tickets',
    title: 'إنشاء تذكرة جديدة فوراً',
    description: 'فتح نموذج استلام جهاز جديد بضغطة زر واحدة من أي مكان في النظام',
    keys: ['F2'],
    alternativeKeys: ['Alt', 'N'],
    badge: 'الأهم والأسرع ★',
  },
  {
    id: 'act-save-ticket',
    category: 'tickets',
    title: 'حفظ واعتماد التذكرة',
    description: 'حفظ التذكرة أو البيانات فوراً أثناء فتح نافذة الإضافة أو التعديل',
    keys: ['Ctrl', 'Enter'],
    alternativeKeys: ['Cmd', 'Enter'],
    badge: 'حفظ سريع',
  },
  {
    id: 'act-page-reload',
    category: 'system',
    title: 'إعادة تحميل وتحديث الصفحة بالكامل',
    description: 'تحديث الصفحة بالكامل من الخادم وتجاوز الذاكرة المؤقتة لضمان أحدث نسخة من التطبيق',
    keys: ['F5'],
    alternativeKeys: ['Ctrl', 'F5'],
    badge: 'تحديث شامل',
  },
  {
    id: 'act-fast-sync',
    category: 'tickets',
    title: 'تحديث ومزامنة البيانات الفورية',
    description: 'تحديث بيانات التذاكر والعملاء فورياً في أجزاء من الثانية من السحابة دون إعادة تحميل الصفحة',
    keys: ['Alt', 'R'],
    badge: 'سرعة البرق ⚡',
  },
  {
    id: 'act-search-tickets',
    category: 'tickets',
    title: 'البحث الفوري الذكي',
    description: 'التركيز التلقائي على حقل البحث بالاسم أو الرقم أو الهاتف',
    keys: ['F3'],
    alternativeKeys: ['Ctrl', 'K'],
    badge: 'بحث فوري',
  },
  {
    id: 'act-print-ticket',
    category: 'tickets',
    title: 'طباعة الإيصال فوراً',
    description: 'طباعة الإيصال الحراري أو A4 فور فتح تفاصيل التذكرة',
    keys: ['Ctrl', 'P'],
    alternativeKeys: ['Cmd', 'P'],
  },
  {
    id: 'act-toggle-view',
    category: 'tickets',
    title: 'تبديل نمط عرض التذاكر',
    description: 'التبديل بين نمط الجدول (القائمة) ونمط البطاقات (الشبكة)',
    keys: ['V'],
    alternativeKeys: ['Alt', 'V'],
  },

  // 3. System & UI
  {
    id: 'sys-help',
    category: 'system',
    title: 'دليل اختصارات لوحة المفاتيح',
    description: 'عرض هذه النافذة الإرشادية لجميع اختصارات النظام',
    keys: ['F1'],
    alternativeKeys: ['Shift', '?'],
    badge: 'مساعدة',
  },
  {
    id: 'sys-close',
    category: 'system',
    title: 'إغلاق أي نافذة منبثقة',
    description: 'إغلاق النوافذ المنبثقة، البحث، أو إلغاء التركيز والعودة للعمل',
    keys: ['Esc'],
    badge: 'إلغاء سريع',
  },
  {
    id: 'sys-sidebar',
    category: 'system',
    title: 'طي / توسيع القائمة الجانبية',
    description: 'تكبير مساحة العمل على الشاشة أو إظهار القائمة كاملة',
    keys: ['Ctrl', 'B'],
    alternativeKeys: ['Alt', 'B'],
  },
  {
    id: 'sys-theme',
    category: 'system',
    title: 'تخصيص مظهر وسمات التطبيق',
    description: 'فتح معرض المظاهر والسمات لاختيار المظهر المناسب والتخصيص الفوري',
    keys: ['Alt', 'T'],
    badge: 'مظهر وسمات',
  },
  {
    id: 'sys-lock-dashboard',
    category: 'system',
    title: 'قفل لوحة التحكم الإحصائية',
    description: 'قفل وحجب الأرقام والبيانات الإحصائية فورياً برمز الأمان',
    keys: ['Alt', 'L'],
    badge: 'أمان وتشفير',
  },
  {
    id: 'sys-fullscreen',
    category: 'system',
    title: 'ملء الشاشة بالكامل',
    description: 'تفعيل وضع ملء الشاشة المريح لمنصات الاستقبال والصيانة',
    keys: ['F11'],
    alternativeKeys: ['Alt', 'F'],
  },
];

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate?: (view: string) => void;
  onOpenNewTicket?: () => void;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenNewTicket,
}) => {
  const [activeCategory, setActiveCategory] = useState<'all' | 'nav' | 'tickets' | 'system'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredShortcuts = useMemo(() => {
    return SHORTCUTS_DATA.filter((item) => {
      const matchesCategory = activeCategory === 'all' || item.category === activeCategory;
      if (!matchesCategory) return false;

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = item.title.toLowerCase().includes(q);
      const matchDesc = item.description.toLowerCase().includes(q);
      const matchKeys = item.keys.some((k) => k.toLowerCase().includes(q));
      const matchAltKeys = item.alternativeKeys?.some((k) => k.toLowerCase().includes(q));
      return matchTitle || matchDesc || matchKeys || matchAltKeys;
    });
  }, [activeCategory, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl shadow-2xl border border-gray-200 dark:border-slate-800 overflow-hidden flex flex-col modal-max-h-90 transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center shadow-xs">
              <Keyboard size={20} />
            </div>
            <div>
              <h2 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                <span>اختصارات لوحة المفاتيح</span>
                <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  عربي / English
                </span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                تسريع إنجاز المهام والتنقل المباشر وتوفير وقت الفنيين والاستقبال
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-xl hover:bg-gray-100 dark:hover:bg-slate-800 transition-colors"
            title="إغلاق (Esc)"
          >
            <X size={20} />
          </button>
        </div>

        {/* Search Bar & Categories Filter */}
        <div className="p-4 border-b border-gray-100 dark:border-slate-800 space-y-3 bg-white dark:bg-slate-900">
          <div className="relative">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="ابحث عن أي اختصار (مثال: تذكرة، بحث، حفظ، 1، Alt...)"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              autoFocus
              className="w-full pl-9 pr-10 py-2.5 bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/30 text-xs sm:text-sm font-medium text-gray-900 dark:text-white transition-all shadow-2xs"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-xs p-1"
              >
                مسح
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-bold scrollbar-none">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'nav', label: 'التنقل بين الصفحات (1 - 7)' },
              { id: 'tickets', label: 'إدارة التذاكر والطباعة' },
              { id: 'system', label: 'البحث والواجهة' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveCategory(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer ${
                  activeCategory === tab.id
                    ? 'bg-primary-600 text-white shadow-xs'
                    : 'bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Shortcuts List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5 max-h-[55vh]">
          {filteredShortcuts.length === 0 ? (
            <div className="py-12 text-center text-gray-400 dark:text-slate-500 text-sm">
              لا توجد اختصارات تطابق بحثك
            </div>
          ) : (
            filteredShortcuts.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between p-3 sm:p-3.5 bg-gray-50/80 hover:bg-gray-100/90 dark:bg-slate-800/40 dark:hover:bg-slate-800/70 border border-gray-200/60 dark:border-slate-700/60 rounded-2xl transition-all group"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs sm:text-sm text-gray-900 dark:text-white">
                      {item.title}
                    </span>
                    {item.badge && (
                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                    {item.description}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0" dir="ltr">
                  <div className="flex items-center gap-1">
                    {item.keys.map((k, i) => (
                      <React.Fragment key={i}>
                        <kbd className="min-w-6 px-2 py-1 text-center text-[11px] sm:text-xs font-mono font-black text-gray-700 dark:text-gray-200 bg-white dark:bg-slate-700 border border-gray-300 dark:border-slate-600 rounded-lg shadow-2xs group-hover:border-primary-400 transition-colors">
                          {k}
                        </kbd>
                        {i < item.keys.length - 1 && (
                          <span className="text-gray-400 font-bold text-xs">+</span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>

                  {item.alternativeKeys && item.alternativeKeys.length > 0 && (
                    <>
                      <span className="text-[10px] text-gray-400 mx-1">أو</span>
                      <div className="flex items-center gap-1">
                        {item.alternativeKeys.map((k, i) => (
                          <React.Fragment key={i}>
                            <kbd className="min-w-6 px-1.5 py-1 text-center text-[11px] sm:text-xs font-mono font-bold text-gray-500 dark:text-gray-300 bg-white dark:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-lg shadow-2xs">
                              {k}
                            </kbd>
                            {i < item.alternativeKeys!.length - 1 && (
                              <span className="text-gray-400 text-xs">+</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Modal Footer (Smart Arabic Layout Tip) */}
        <div className="px-6 py-3 border-t border-gray-100 dark:border-slate-800 bg-gray-50/80 dark:bg-slate-800/40 flex items-center justify-between text-xs text-gray-600 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <span className="text-emerald-500 font-black">✓</span>
            <span>
              تعمل الاختصارات بمرونة تامة سواء كانت لغة الإدخال <strong>عربية أو إنجليزية</strong> تلقائياً.
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-gray-200 dark:bg-slate-700 text-gray-700 dark:text-gray-200 font-bold text-xs hover:bg-gray-300 dark:hover:bg-slate-600 transition-colors"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
