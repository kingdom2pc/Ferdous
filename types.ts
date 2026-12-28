
export enum DeviceType {
  SMARTPHONE = 'SMARTPHONE',
  LAPTOP = 'LAPTOP',
  TABLET = 'TABLET',
  CONSOLE = 'CONSOLE',
  OTHER = 'OTHER'
}

export type UserRole = 'ADMIN' | 'TECHNICIAN' | 'RECEPTION';

export interface User {
  id: string;
  name: string;
  username: string;
  email?: string;
  photoURL?: string;
  password?: string;
  role: UserRole;
  isActive: boolean;
}

export interface Customer {
  id: string;
  ownerId?: string;
  name: string;
  phone: string;
  additionalPhones?: string[];
  email?: string;
  address?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UsedPart {
  name: string;
  price: number;
  quantity: number;
  total: number;
  cost?: number;
}

export interface Ticket {
  id: string;
  customerId: string;
  customerName: string; 
  customerPhone: string;
  additionalPhones?: string[];
  deviceType: string;
  deviceBrand: string;
  deviceModel: string;
  serialNumber?: string;
  accessories: string[]; 
  issueDescription: string;
  technicianNotes: string;
  partsUsed: UsedPart[]; // تم التغيير من string[] إلى UsedPart[]
  status: string; 
  costEstimate: number;
  paidAmount: number;
  discount: number;
  createdAt: string;
  updatedAt: string;
  deliveredAt?: string; // تاريخ التسليم الفعلي للعميل
  wasRepaired?: boolean;
  wasCancelled?: boolean;
  cancellationReason?: string;
  notes?: string;
  technicianName?: string;
  customerApprovalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED'; 
  customerApprovalDate?: string;
  customerApprovalNotes?: string;
  customerSignature?: string;
  customerGender?: 'MALE' | 'FEMALE';
  reportedBy?: string;
  assignedTo?: string;
  history?: any[];
  [key: string]: any;
}

export interface TicketStatusDefinition {
    key: string;
    label: string;
    color: string; 
    type: 'ACTIVE' | 'COMPLETED' | 'CANCELLED'; 
    isSystem?: boolean; 
}

export interface DashboardStats {
  totalTickets: number;
  pendingTickets: number;
  completedTickets: number;
  revenue: number;
}

export interface PrintSettings {
  paperSize: 'THERMAL' | 'A4';
  receiptTitle: string; 
  showQrCode: boolean; 
  showLogo: boolean;
  showStoreName: boolean; 
  logoWidth: number; 
  showTerms: boolean;
  headerText: string;
  footerText: string;
  showCustomerInfo: boolean;
  showDeviceInfo: boolean;
  showDeviceBrand: boolean;
  showAccessories: boolean; 
  showProblemDescription: boolean;
  showFinancials: boolean;
  showNotes?: boolean;
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
  customQrLink?: string;
  qrTitle?: string;
  directPrint?: boolean; // الطباعة الفورية المباشرة بدون نوافذ منبثقة أو تأخير
  thermalPaperWidth?: '80mm' | '58mm';
}

export interface WhatsAppTemplates {
  generalMessage: string;
  receiptMessage: string;
  customerContactMessage: string;
  statusCompletedMessage: string;
  statusDeliveredMessage: string;
  waitingApprovalMessage: string;
  statusCancelledMessage?: string;
  statusDeliveredUnpaidMessage?: string;
  companyInspectionMessage?: string;
  companyCancelledReceivingMessage?: string;
  [key: string]: any;
}

export interface TaxSettings {
  enabled: boolean;
  taxNumber: string;
  taxRate: number;
}

export interface BackupSettings {
  enabled: boolean;
  autoBackupInterval: 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
  lastBackupDate: string | null;
  localBackupEnabled?: boolean;
  localBackupTime?: string; // 24h format e.g. "15:30"
  lastLocalBackupDate?: string | null;
  googleDriveBackupEnabled?: boolean;
  lastDriveBackupDate?: string | null;
  designatedBackupEmail?: string | null; // Unified Master Account e.g. "Kingdom2pc@gmail.com"
  unifiedAccountEnabled?: boolean;
  lastUnifiedBackupDate?: string | null;
}

export interface CustomerApprovalSettings {
  enabled: boolean;
  autoUpdateStatusOnApprove: boolean;
  onApproveStatus: string; 
  autoUpdateStatusOnReject: boolean;
  onRejectStatus: string; 
  requireSignature: boolean;
  requireRejectReason: boolean;
  termsAndConditions: string;
  templateStyle?: 'modern' | 'classic' | 'professional';
}

export interface ApiKeySettings {
  geminiApiKey?: string;
  enableGeminiAi?: boolean;
  whatsappGatewayApiKey?: string;
  whatsappApiUrl?: string;
  customWebhookUrl?: string;
  customApiKey?: string;
}

export interface AIDiagnosisResult {
  probableCauses: string[];
  recommendedSteps: string[];
  estimatedRepairTime: string;
  suggestedParts: string[];
  estimatedCostRange?: { min: number; max: number };
  technicalWarnings: string[];
  summary: string;
}

export interface AIImageInspectionResult {
  identifiedDevice?: string;
  visibleDamages: string[];
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  affectedComponents: string[];
  inspectionSummary: string;
  recommendations: string[];
}

export interface AICoPilotMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  context?: string;
}


export interface GoogleSyncSettings {
  autoSyncCustomers?: boolean;
  lastSyncDate?: string | null;
  preventDuplicates?: boolean;
}

export interface StoreSettings {
  name: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  logo: string | null;
  termsAndConditions: string;
  deviceCategories: string[];
  deviceBrands: string[]; 
  deviceModels: string[];
  deviceAccessories: string[]; 
  commonIssues: string[];
  spareParts: string[];
  technicians: string[];
  cancellationReasons?: string[];
  ticketStatuses: TicketStatusDefinition[]; 
  printSettings: PrintSettings;
  whatsappTemplates: WhatsAppTemplates;
  taxSettings: TaxSettings;
  backupSettings: BackupSettings;
  themeMode: 'light' | 'dark' | 'system';
  primaryColor: string;
  themePreset?: string;
  themeAmbiance?: 'clean' | 'grid' | 'glow' | 'glass';
  uiDensity?: 'standard' | 'compact' | 'spacious';
  fontScale?: 'sm' | 'normal' | 'medium' | 'large' | 'xlarge' | 'huge';
  customerApprovalSettings?: CustomerApprovalSettings;
  apiKeys?: ApiKeySettings;
  googleSyncSettings?: GoogleSyncSettings;
  dashboardLockEnabled?: boolean;
  dashboardPin?: string;
  updatedAt?: string;
}
