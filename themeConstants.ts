export interface AppThemePreset {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  mode: 'light' | 'dark';
  primaryColor: string;
  tag: string;
  accentHex: string;
  secondaryHex: string;
  bgPreviewHex: string;
  cardPreviewHex: string;
  badgePreviewHex: string;
  borderPreviewHex: string;
  sidebarDark?: boolean;
  ambiance: 'clean' | 'grid' | 'glow' | 'glass';
  isGlass?: boolean;
}

export const APP_THEMES: AppThemePreset[] = [
  {
    id: 'glass-frost-light',
    name: 'الزجاج البلوري الشفاف (Glassmorphism)',
    nameEn: 'Crystal Frost Glass Light',
    description: 'ثيم زجاجي بلوري متكامل لكامل التطبيق: أسطح شفافة مع تأثيرات ضبابية ناعمة وحدود متألقة وانعكاسات ضوئية فاخرة',
    mode: 'light',
    primaryColor: 'cyan',
    tag: 'ثيم زجاجي كامل ✨',
    accentHex: '#0284c7',
    secondaryHex: '#38bdf8',
    bgPreviewHex: '#e0f2fe',
    cardPreviewHex: 'rgba(255, 255, 255, 0.75)',
    badgePreviewHex: 'rgba(186, 230, 253, 0.7)',
    borderPreviewHex: 'rgba(255, 255, 255, 0.8)',
    ambiance: 'glass',
    isGlass: true,
  },
  {
    id: 'glass-cyber-dark',
    name: 'الزجاج الليلي السيبراني (Dark Glass)',
    nameEn: 'Cyber Neon Glass Dark',
    description: 'ثيم زجاجي ليلي شفاف لكامل التطبيق: أسطح داكنة شبه شفافة مع توهج نيون أزرق وبنفسجي وضبابية زجاجية عميقة',
    mode: 'dark',
    primaryColor: 'blue',
    tag: 'زجاجي داكن 🌌',
    accentHex: '#38bdf8',
    secondaryHex: '#818cf8',
    bgPreviewHex: '#090d16',
    cardPreviewHex: 'rgba(30, 41, 59, 0.7)',
    badgePreviewHex: 'rgba(56, 189, 248, 0.25)',
    borderPreviewHex: 'rgba(255, 255, 255, 0.2)',
    sidebarDark: true,
    ambiance: 'glass',
    isGlass: true,
  },
  {
    id: 'classic-blue',
    name: 'الأزرق الكلاسيكي',
    nameEn: 'Classic Royal Blue',
    description: 'المظهر القياسي الموثوق لمراكز الصيانة، هادئ ورصين',
    mode: 'light',
    primaryColor: 'blue',
    tag: 'الافتراضي',
    accentHex: '#2563eb',
    secondaryHex: '#3b82f6',
    bgPreviewHex: '#f3f4f6',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#dbeafe',
    borderPreviewHex: '#e5e7eb',
    ambiance: 'clean',
  },
  {
    id: 'midnight-oled',
    name: 'سواد الليل الفاخر (OLED)',
    nameEn: 'Midnight OLED Dark',
    description: 'أسود عميق فائق التباين مريح للعين وموفر للطاقة في الشاشات الحديثة',
    mode: 'dark',
    primaryColor: 'blue',
    tag: 'داكن فاخر',
    accentHex: '#38bdf8',
    secondaryHex: '#0284c7',
    bgPreviewHex: '#030712',
    cardPreviewHex: '#0f172a',
    badgePreviewHex: '#1e293b',
    borderPreviewHex: '#1e293b',
    sidebarDark: true,
    ambiance: 'glow',
  },
  {
    id: 'emerald-oasis',
    name: 'الواحة الزمردية',
    nameEn: 'Emerald Oasis',
    description: 'طابع منعش وحيوي مستوحى من الطبيعة يعكس دقة الإتقان والجودة',
    mode: 'light',
    primaryColor: 'emerald',
    tag: 'طبيعي ونضر',
    accentHex: '#059669',
    secondaryHex: '#10b981',
    bgPreviewHex: '#f0fdf4',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#d1fae5',
    borderPreviewHex: '#bbf7d0',
    ambiance: 'clean',
  },
  {
    id: 'emerald-night',
    name: 'الزمرد الليلي السيبراني',
    nameEn: 'Cyber Matrix Emerald',
    description: 'خلفية ليلية أنيقة مع لمسات خضراء متوهجة تشبه شاشات الهندسة التقنية',
    mode: 'dark',
    primaryColor: 'emerald',
    tag: 'داكن تقني',
    accentHex: '#34d399',
    secondaryHex: '#059669',
    bgPreviewHex: '#022c22',
    cardPreviewHex: '#064e3b',
    badgePreviewHex: '#065f46',
    borderPreviewHex: '#047857',
    sidebarDark: true,
    ambiance: 'grid',
  },
  {
    id: 'royal-violet',
    name: 'الأرجواني الملكي',
    nameEn: 'Royal Cyber Violet',
    description: 'مظهر عصري ومميز يمزج الفخامة والابتكار التقني الرفيع',
    mode: 'light',
    primaryColor: 'purple',
    tag: 'عصري وفاخر',
    accentHex: '#9333ea',
    secondaryHex: '#a855f7',
    bgPreviewHex: '#faf5ff',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#f3e8ff',
    borderPreviewHex: '#e9d5ff',
    ambiance: 'glow',
  },
  {
    id: 'violet-nebula',
    name: 'سديم الفضاء الليلي',
    nameEn: 'Deep Space Nebula',
    description: 'مظهر فضائي جذاب بتدرجات البنفسجي والنيلي في سماء ليلية مظلمة',
    mode: 'dark',
    primaryColor: 'purple',
    tag: 'فضاء عميق',
    accentHex: '#c084fc',
    secondaryHex: '#9333ea',
    bgPreviewHex: '#0b0614',
    cardPreviewHex: '#1e1136',
    badgePreviewHex: '#2e1065',
    borderPreviewHex: '#3b0764',
    sidebarDark: true,
    ambiance: 'glow',
  },
  {
    id: 'warm-amber',
    name: 'شفق الغروب العنبري',
    nameEn: 'Sunset Amber Warm',
    description: 'ألوان دافئة مريحة للعين تخفف الإجهاد البصري أثناء ساعات العمل الطويلة',
    mode: 'light',
    primaryColor: 'amber',
    tag: 'مريح للعين',
    accentHex: '#d97706',
    secondaryHex: '#f59e0b',
    bgPreviewHex: '#fffbeb',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#fef3c7',
    borderPreviewHex: '#fde68a',
    ambiance: 'clean',
  },
  {
    id: 'cyber-indigo',
    name: 'النيلي السيبراني',
    nameEn: 'Futuristic Indigo',
    description: 'أسلوب مهندسي البرمجيات والصيانة المتقدمة بأزرق نيلي متوهج',
    mode: 'light',
    primaryColor: 'indigo',
    tag: 'مستقبلي',
    accentHex: '#4f46e5',
    secondaryHex: '#6366f1',
    bgPreviewHex: '#eef2ff',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#e0e7ff',
    borderPreviewHex: '#c7d2fe',
    ambiance: 'grid',
  },
  {
    id: 'indigo-obsidian',
    name: 'حجر السج النيلي الداكن',
    nameEn: 'Indigo Obsidian Dark',
    description: 'درجات الأزرق النيلي العميق مع خلفية من حجر السج الداكن المركز',
    mode: 'dark',
    primaryColor: 'indigo',
    tag: 'أزرق داكن',
    accentHex: '#818cf8',
    secondaryHex: '#4f46e5',
    bgPreviewHex: '#0f172a',
    cardPreviewHex: '#1e293b',
    badgePreviewHex: '#312e81',
    borderPreviewHex: '#334155',
    sidebarDark: true,
    ambiance: 'grid',
  },
  {
    id: 'crimson-rose',
    name: 'الوردي التوتي الأنيق',
    nameEn: 'Crimson Rose Modern',
    description: 'لمسات عصرية مبهجة ومميزة تعطي رونقاً جذاباً وواضحاً لبيانات المركز',
    mode: 'light',
    primaryColor: 'rose',
    tag: 'حيوي وأنيق',
    accentHex: '#e11d48',
    secondaryHex: '#f43f5e',
    bgPreviewHex: '#fff1f2',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#ffe4e6',
    borderPreviewHex: '#fecdd3',
    ambiance: 'clean',
  },
  {
    id: 'ocean-teal',
    name: 'أعماق المحيط الفيروزي',
    nameEn: 'Deep Ocean Teal',
    description: 'ألوان البحر المنعشة توحي بالانتعاش والوضوح والهدوء الذهني',
    mode: 'light',
    primaryColor: 'teal',
    tag: 'منعش وهادئ',
    accentHex: '#0d9488',
    secondaryHex: '#14b8a6',
    bgPreviewHex: '#f0fdfa',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#ccfbf1',
    borderPreviewHex: '#99f6e4',
    ambiance: 'clean',
  },
  {
    id: 'titanium-slate',
    name: 'تيتانيوم رمادي صناعي',
    nameEn: 'Titanium Slate Minimal',
    description: 'مظهر عملي خالص يركز 100% على سرعة القراءة والإنتاجية بدون ألوان مشتتة',
    mode: 'light',
    primaryColor: 'slate',
    tag: 'عملي محايد',
    accentHex: '#475569',
    secondaryHex: '#64748b',
    bgPreviewHex: '#f8fafc',
    cardPreviewHex: '#ffffff',
    badgePreviewHex: '#e2e8f0',
    borderPreviewHex: '#cbd5e1',
    ambiance: 'clean',
  },
];

export const PALETTE_OPTIONS = [
  { key: 'blue', label: 'أزرق ملكي', hex: '#2563eb' },
  { key: 'emerald', label: 'زمردي نضر', hex: '#059669' },
  { key: 'purple', label: 'أرجواني ملكي', hex: '#9333ea' },
  { key: 'amber', label: 'عنبري دافئ', hex: '#d97706' },
  { key: 'rose', label: 'وردي قرمزي', hex: '#e11d48' },
  { key: 'indigo', label: 'نيلي تقني', hex: '#4f46e5' },
  { key: 'teal', label: 'فيروزي بحري', hex: '#0d9488' },
  { key: 'cyan', label: 'سماوي ناصع', hex: '#0284c7' },
  { key: 'orange', label: 'برتقالي مشرق', hex: '#ea580c' },
  { key: 'slate', label: 'تيتانيوم محايد', hex: '#475569' },
];

export const DENSITY_OPTIONS = [
  {
    key: 'standard' as const,
    label: 'قياسي ومتوازن',
    description: 'الحجم الافتراضي المريح والمتناسق لجميع الشاشات والأجهزة',
  },
  {
    key: 'compact' as const,
    label: 'مدمج وعملي',
    description: 'يقلل الهوامش والمسافات لعرض تذاكر وبيانات أكثر في شاشة واحدة',
  },
  {
    key: 'spacious' as const,
    label: 'رحب وكبير',
    description: 'أزرار ومسافات أكبر مناسبة للشاشات اللمسية والكبيرة',
  },
];

export const AMBIANCE_OPTIONS = [
  {
    key: 'glass' as const,
    label: 'زجاج بلوري شفاف (Glassmorphism)',
    description: 'تأثير زجاجي سائل وضبابي متكامل يمنح كامل النوافذ والبطاقات شفافية ولمعاناً زجاجياً فائق الأناقة',
  },
  {
    key: 'clean' as const,
    label: 'كلاسيكي ناعم',
    description: 'خلفية مسطحة ونظيفة بدون أي مؤثرات زخرفية',
  },
  {
    key: 'grid' as const,
    label: 'شبكة تقنية',
    description: 'نقشة هندسية نقطية دقيقة تمنح طابع لوحات التحكم المتطورة',
  },
  {
    key: 'glow' as const,
    label: 'توهج أملس',
    description: 'تدرجات لونية خافتة تضفي حيوية وأناقة على خلفية التطبيق',
  },
];

export type FontScaleKey = 'sm' | 'normal' | 'medium' | 'large' | 'xlarge' | 'huge';

export interface FontScaleOption {
  key: FontScaleKey;
  label: string;
  badge: string;
  multiplier: number;
  description: string;
  sampleText: string;
}

export const FONT_SCALE_OPTIONS: FontScaleOption[] = [
  {
    key: 'sm',
    label: 'مدمج دقيق',
    badge: '90%',
    multiplier: 0.9,
    description: 'يقلل حجم النصوص لزيادة كثافة البيانات المعروضة في الشاشات الصغيرة',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
  {
    key: 'normal',
    label: 'قياسي متوازن (افتراضي)',
    badge: '100%',
    multiplier: 1.0,
    description: 'المقاس القياسي المريح المعتمد لجميع الشاشات والأجهزة',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
  {
    key: 'medium',
    label: 'متوسط مريح',
    badge: '110%',
    multiplier: 1.1,
    description: 'تكبير ناعم يعزز راحة العين وسرعة القراءة مع المحافظة على تناسق الشاشة',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
  {
    key: 'large',
    label: 'كبير وواضح',
    badge: '120%',
    multiplier: 1.2,
    description: 'نصوص واضحة وبارزة لتسهيل متابعة التذاكر والأرقام من مسافة مريحة',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
  {
    key: 'xlarge',
    label: 'كبير جداً',
    badge: '130%',
    multiplier: 1.3,
    description: 'وضوح فائق مضاعف للشاشات المكتبية والعمل اليومي المكثف',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
  {
    key: 'huge',
    label: 'أقصى تكبير فائق',
    badge: '140%',
    multiplier: 1.4,
    description: 'أكبر مقاس متاح لرؤية استثنائية تناسب كبار السن وضعاف البصر والمسافات البعيدة',
    sampleText: 'صيانة فورية • تذكرة #1024',
  },
];

export function applyThemeToDOM(
  themeMode: 'light' | 'dark' | 'system',
  primaryColor: string,
  palettes: Record<string, any>,
  ambiance: 'clean' | 'grid' | 'glow' | 'glass' = 'clean',
  density: 'standard' | 'compact' | 'spacious' = 'standard',
  preset?: string,
  fontScale: FontScaleKey = 'normal'
) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  // 1. Resolve Mode
  let isDark = false;
  if (themeMode === 'dark') {
    isDark = true;
  } else if (themeMode === 'light') {
    isDark = false;
  } else {
    // System auto
    isDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  if (isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // 2. Apply Palette CSS Variables
  const palette = palettes[primaryColor] || palettes['blue'];
  if (palette) {
    root.style.setProperty('--color-primary-50', palette[50]);
    root.style.setProperty('--color-primary-100', palette[100]);
    root.style.setProperty('--color-primary-500', palette[500]);
    root.style.setProperty('--color-primary-600', palette[600]);
    root.style.setProperty('--color-primary-700', palette[700]);
  }

  // 3. Set data attributes for ambiance and density
  root.setAttribute('data-ambiance', ambiance);
  root.setAttribute('data-density', density);
  root.setAttribute('data-theme-color', primaryColor);

  // 4. Set Glassmorphism flag on root
  const isGlass = ambiance === 'glass' || (preset && preset.includes('glass'));
  if (isGlass) {
    root.setAttribute('data-glass', 'true');
  } else {
    root.removeAttribute('data-glass');
  }

  if (preset) {
    root.setAttribute('data-theme-preset', preset);
  }

  // 5. Apply Responsive Font Scaling
  const scaleMap: Record<FontScaleKey, number> = {
    sm: 0.9,
    normal: 1.0,
    medium: 1.1,
    large: 1.2,
    xlarge: 1.3,
    huge: 1.4,
  };
  const multiplier = scaleMap[fontScale] || 1.0;
  root.setAttribute('data-font-scale', fontScale);
  root.style.setProperty('--app-font-scale', String(multiplier));

  // 6. Update Meta theme-color for mobile status bar
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', isDark ? '#0f172a' : (palette?.[600] || '#0284c7'));
  }
}

