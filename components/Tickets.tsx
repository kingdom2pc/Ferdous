import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import { createPortal } from "react-dom";
import { useSmartDropdown, isTouchDevice } from "../utils/dropdownPosition";
import { useDeviceProfile } from "../utils/deviceProfile";
import {
  Ticket,
  StoreSettings,
  Customer,
  TicketStatusDefinition,
  UsedPart,
} from "../types";
import {
  COLOR_PALETTES,
  STATUS_COLOR_CLASSES,
  cleanStatusText,
  getStatusColorClassesByColor,
  DEFAULT_TICKET_STATUSES,
  DEFAULT_STORE_SETTINGS,
  DEFAULT_CANCELLATION_REASONS,
  isCancellationStatus,
  resolveLogoUrl,
} from "../constants";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Loader2,
  Save,
  X,
  XCircle,
  Building2,
  Printer,
  FileDown,
  MessageCircle,
  DollarSign,
  AlertTriangle,
  Wrench,
  Share2,
  User,
  Smartphone,
  FileText,
  Calendar,
  CreditCard,
  Cpu,
  ScanLine,
  UserPlus,
  Check,
  ChevronDown,
  Activity,
  Plug,
  Tag,
  PenTool,
  Archive,
  Info,
  CheckCircle2,
  RotateCcw,
  ArchiveRestore,
  LayoutGrid,
  List,
  Wallet,
  Circle,
  Clock as ClockIcon,
  Filter,
  Calculator,
  Percent,
  CheckCheck,
  Coins,
  Sparkles,
  StickyNote,
  ClipboardList,
  Hash,
  ShoppingCart,
  PackageCheck,
  History,
  AlertCircle,
  HelpCircle,
  QrCode,
  MoveUp,
  MoveRight,
  MoveLeft,
  MoveDown,
  Maximize,
  Type,
  Link2,
  Copy,
  Keyboard,
  MessageSquareWarning,
} from "lucide-react";

import { getCachedToken } from "../lib/googleDriveBackup";
import { syncCustomerToGoogleContacts, isGoogleAutoSyncEnabled } from "../lib/googlePeopleSync";
import { TicketDetailsModal } from "./TicketDetailsModal";
import { TicketFormModal } from "./TicketFormModal";
import { MaintenanceNotesModal } from "./MaintenanceNotesModal";
import {
  CancellationReasonDropdown,
  CancellationReasonPicker,
  ManageCancellationReasonsModal,
} from "./CancellationReasonSelector";
import QRCode from "qrcode";

// --- FAST LOCAL QR CODE GENERATOR (0MS DELAY - NO EXTERNAL API) ---
const generateFastQrSvg = (data: string, size: number = 100): string => {
  try {
    const qr = QRCode.create(data, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const margin = 1;
    const totalCount = count + margin * 2;
    const cellSize = size / totalCount;
    let path = "";
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          const x = (c + margin) * cellSize;
          const y = (r + margin) * cellSize;
          path += `M${x.toFixed(2)},${y.toFixed(2)}h${cellSize.toFixed(2)}v${cellSize.toFixed(2)}h-${cellSize.toFixed(2)}z `;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" style="display:block;margin:auto;"><rect width="${size}" height="${size}" fill="#ffffff"/><path d="${path.trim()}" fill="#000000"/></svg>`;
  } catch (e) {
    return `<img src="https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(data)}" alt="QR" width="${size}" height="${size}" style="display:block;margin:auto;" />`;
  }
};

const formatPhoneForWhatsApp = (phoneNumber: string): string => {
  let cleaned = phoneNumber.replace(/[^\d]/g, "");
  if (cleaned.startsWith("00")) {
    cleaned = cleaned.substring(2);
  }
  if (cleaned.startsWith("05") && cleaned.length === 10) {
    cleaned = "966" + cleaned.substring(1);
  } else if (cleaned.startsWith("5") && cleaned.length === 9) {
    cleaned = "966" + cleaned;
  }
  return cleaned;
};

// --- OPEN DIRECT WHATSAPP CHAT ---
export const openWhatsAppChat = (phoneNumber?: string, e?: React.MouseEvent, message?: string) => {
  if (e) {
    e.stopPropagation();
  }
  if (!phoneNumber) return;
  const formatted = formatPhoneForWhatsApp(phoneNumber);
  if (!formatted) return;
  const url = message
    ? `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${formatted}`;
  window.open(url, "_blank");
};

// --- STATUS CONFIG & MODERN PULSING ICON HELPER ---
export const getStatusConfig = (
  statusKey: string,
  statusOptions?: TicketStatusDefinition[],
  ticket?: Ticket
) => {
  const rawKey = statusKey || "";
  const cleanedText = cleanStatusText(rawKey);

  // 1. Try finding in provided statusOptions
  let foundDef: TicketStatusDefinition | undefined = statusOptions?.find(
    (s) =>
      s.key === rawKey ||
      s.key.toUpperCase() === rawKey.toUpperCase() ||
      cleanStatusText(s.key) === cleanedText ||
      s.label === rawKey ||
      cleanStatusText(s.label) === cleanedText
  );

  // 2. Try DEFAULT_TICKET_STATUSES
  if (!foundDef) {
    foundDef = DEFAULT_TICKET_STATUSES.find(
      (s) =>
        s.key === rawKey ||
        s.key.toUpperCase() === rawKey.toUpperCase() ||
        cleanStatusText(s.key) === cleanedText ||
        s.label === rawKey ||
        cleanStatusText(s.label) === cleanedText
    );
  }

  // 3. Try localStorage if available in browser
  if (!foundDef && typeof window !== "undefined") {
    try {
      const stored = localStorage.getItem("store_settings");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed?.ticketStatuses)) {
          foundDef = parsed.ticketStatuses.find(
            (s: TicketStatusDefinition) =>
              s.key === rawKey ||
              s.key.toUpperCase() === rawKey.toUpperCase() ||
              cleanStatusText(s.key) === cleanedText ||
              s.label === rawKey ||
              cleanStatusText(s.label) === cleanedText
          );
        }
      }
    } catch {
      // ignore
    }
  }

  const upperKey = rawKey.toUpperCase().replace(/\s+/g, "_");

  // Determine standard Arabic label without underscores
  let label = foundDef?.label ? cleanStatusText(foundDef.label) : "";
  if (!label) {
    if (upperKey === "PENDING") label = "تم استلام الجهاز";
    else if (upperKey === "IN_PROGRESS") label = "جاري العمل (قيد الصيانة)";
    else if (upperKey === "WAITING_PARTS") label = "بانتظار قطع الغيار";
    else if (upperKey === "WAITING_APPROVAL") label = "بانتظار موافقة العميل";
    else if (
      upperKey === "COMPANY_CANCELLED_RECEIVING" ||
      (upperKey.includes("COMPANY") && (upperKey.includes("CANCEL") || upperKey.includes("RECEIV"))) ||
      (rawKey.includes("الشركة") && (rawKey.includes("الغاء") || rawKey.includes("إلغاء")))
    ) label = "تم الغاء الاصلاح من الشركة وجاري الاستلام";
    else if (upperKey === "COMPANY_INSPECTION") label = "كشف وإصلاح من الشركة";
    else if (upperKey === "COMPLETED") label = "تم الإصلاح بنجاح";
    else if (upperKey === "DELIVERED") {
      if (ticket?.wasCancelled) {
        label = "تم التسليم (ملغي)";
      } else if (ticket?.wasRepaired) {
        label = "تم التسليم (تم الإصلاح)";
      } else {
        label = "تم التسليم للعميل";
      }
    }
    else if (upperKey === "DELIVERED_UNPAID") label = "تم التسليم غير مدفوع";
    else if (upperKey === "CANCELLED") label = "ملغي";
    else label = cleanedText || rawKey;
  } else if (upperKey === "DELIVERED" && ticket) {
    if (ticket.wasCancelled) {
      label = "تم التسليم (ملغي)";
    } else if (ticket.wasRepaired) {
      label = "تم التسليم (تم الإصلاح)";
    }
  }

  // Determine color: strictly use status's own configured color!
  let color = foundDef?.color;
  if (upperKey === "DELIVERED" && ticket) {
    if (ticket.wasCancelled) {
      color = "rose";
    } else if (ticket.wasRepaired) {
      color = "emerald";
    }
  }
  if (!color) {
    if (upperKey === "PENDING") color = "yellow";
    else if (upperKey === "IN_PROGRESS") color = "blue";
    else if (upperKey === "WAITING_PARTS") color = "orange";
    else if (upperKey === "WAITING_APPROVAL") color = "purple";
    else if (
      upperKey === "COMPANY_CANCELLED_RECEIVING" ||
      (upperKey.includes("COMPANY") && (upperKey.includes("CANCEL") || upperKey.includes("RECEIV"))) ||
      (rawKey.includes("الشركة") && (rawKey.includes("الغاء") || rawKey.includes("إلغاء")))
    ) color = "red";
    else if (upperKey === "COMPANY_INSPECTION" || rawKey.includes("الشركة")) color = "indigo";
    else if (upperKey === "COMPLETED" || rawKey.includes("الاصلاح") || rawKey.includes("الإصلاح")) color = "green";
    else if (upperKey === "DELIVERED") color = ticket?.wasCancelled ? "rose" : ticket?.wasRepaired ? "emerald" : "gray";
    else if (upperKey === "DELIVERED_UNPAID") color = "orange";
    else if (upperKey === "CANCELLED" || rawKey.includes("الغاء") || rawKey.includes("إلغاء")) color = "red";
    else color = "blue";
  }

  const { colorClass, badgeClass, ringClass, dotClass } = getStatusColorClassesByColor(color);

  // Determine appropriate icon
  let icon = Activity;
  if (
    upperKey === "COMPANY_CANCELLED_RECEIVING" ||
    (upperKey.includes("COMPANY") && (upperKey.includes("CANCEL") || upperKey.includes("RECEIV"))) ||
    (label.includes("الشركة") && (label.includes("الغاء") || label.includes("إلغاء")))
  ) {
    icon = RotateCcw;
  } else if (upperKey === "PENDING" || label.includes("استلام") || label.includes("انتظار")) {
    icon = ClockIcon;
  } else if (upperKey === "IN_PROGRESS" || label.includes("صيانة") || label.includes("قيد العمل") || label.includes("جاري")) {
    icon = Wrench;
  } else if (upperKey === "WAITING_PARTS" || label.includes("قطع")) {
    icon = Cpu;
  } else if (upperKey === "WAITING_APPROVAL" || label.includes("موافقة")) {
    icon = HelpCircle;
  } else if (upperKey === "COMPANY_INSPECTION" || label.includes("الشركة")) {
    icon = Building2;
  } else if (upperKey === "COMPLETED" || label.includes("اصلاح") || label.includes("إصلاح") || label.includes("نجاح")) {
    icon = CheckCircle2;
  } else if (upperKey === "DELIVERED" || label.includes("تسليم")) {
    if (ticket?.wasCancelled) {
      icon = XCircle;
    } else if (ticket?.wasRepaired) {
      icon = CheckCircle2;
    } else {
      icon = PackageCheck;
    }
  } else if (upperKey === "DELIVERED_UNPAID" || label.includes("غير مدفوع")) {
    icon = AlertCircle;
  } else if (upperKey === "CANCELLED" || label.includes("ملغي") || label.includes("إلغاء") || label.includes("الغاء")) {
    icon = XCircle;
  }

  const tag = label;

  return {
    label,
    tag,
    icon,
    color,
    colorClass,
    badgeClass,
    ringClass,
    dotClass,
  };
};

export const StatusPulsingBadge: React.FC<{
  statusKey: string;
  statusOptions?: TicketStatusDefinition[];
  ticket?: Ticket;
  size?: number;
  className?: string;
  showTitle?: boolean;
  showPingDot?: boolean;
}> = React.memo(({
  statusKey,
  statusOptions,
  ticket,
  size = 12,
  className = "",
  showTitle = true,
  showPingDot = false,
}) => {
  const config = getStatusConfig(statusKey, statusOptions, ticket);
  const Icon = config.icon;

  return (
    <span
      className={`relative inline-flex items-center justify-center p-1 rounded-lg border shadow-xs transition-all ${config.badgeClass} ${className}`}
      title={showTitle ? config.label : undefined}
    >
      {showPingDot && (
        <span className="absolute -top-0.5 -right-0.5 flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-current opacity-60"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-current opacity-90"></span>
        </span>
      )}
      <Icon
        size={size}
        strokeWidth={2.4}
        className={`${config.colorClass} shrink-0 animate-pulse drop-shadow-xs`}
      />
    </span>
  );
});

// --- MODERN DELIVERED OUTCOME BADGE (تمييز تذاكر تم التسليم بعلامة عصرية عند الإصلاح أو الإلغاء) ---
export const DeliveredOutcomeBadge: React.FC<{
  ticket: Ticket;
  size?: "xs" | "sm" | "md";
  showFullLabel?: boolean;
  interactive?: boolean;
  onToggle?: () => void;
  className?: string;
}> = React.memo(({
  ticket,
  size = "sm",
  showFullLabel = true,
  interactive = false,
  onToggle,
  className = "",
}) => {
  const isCancelled = ticket.wasCancelled === true;
  const isRepaired = ticket.wasRepaired === true || (!isCancelled && (ticket.status === "DELIVERED" || ticket.status === "DELIVERED_UNPAID"));

  if (isCancelled) {
    return (
      <span
        onClick={interactive && onToggle ? (e) => { e.stopPropagation(); onToggle(); } : undefined}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-bold transition-all border shadow-xs select-none ${
          interactive ? "cursor-pointer hover:scale-105 active:scale-95 hover:border-rose-400 group/badge" : ""
        } bg-rose-50/95 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 ring-1 ring-rose-500/15 ${className}`}
        title={interactive ? "تذكرة ملغية (انقر للتبديل السريع إذا تم الإصلاح)" : "تذكرة مسلّمة - ملغية (بدون إصلاح)"}
      >
        <span className="relative flex items-center justify-center p-1 rounded-lg bg-rose-500 text-white shadow-xs shrink-0">
          <XCircle size={size === "xs" ? 10 : size === "md" ? 14 : 12} strokeWidth={2.8} className="animate-pulse" />
        </span>
        <span className="flex items-center gap-1">
          <span className="text-[10px] sm:text-xs font-black tracking-tight whitespace-nowrap">
            {showFullLabel ? "ملغي (بدون إصلاح)" : "ملغي"}
          </span>
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping opacity-75"></span>
        </span>
      </span>
    );
  }

  // Repaired
  return (
    <span
      onClick={interactive && onToggle ? (e) => { e.stopPropagation(); onToggle(); } : undefined}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl font-bold transition-all border shadow-xs select-none ${
        interactive ? "cursor-pointer hover:scale-105 active:scale-95 hover:border-emerald-400 group/badge" : ""
      } bg-emerald-50/95 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 ring-1 ring-emerald-500/15 ${className}`}
      title={interactive ? "تذكرة تم إصلاحها (انقر للتبديل السريع إذا كانت ملغية)" : "تذكرة مسلّمة - تم الإصلاح بنجاح"}
    >
      <span className="relative flex items-center justify-center p-1 rounded-lg bg-emerald-500 text-white shadow-xs shrink-0">
        <CheckCircle2 size={size === "xs" ? 10 : size === "md" ? 14 : 12} strokeWidth={2.8} />
      </span>
      <span className="flex items-center gap-1">
        <span className="text-[10px] sm:text-xs font-black tracking-tight whitespace-nowrap">
          {showFullLabel ? "تم الإصلاح بنجاح" : "تم الإصلاح"}
        </span>
        <Sparkles size={11} className="text-amber-500 animate-pulse shrink-0" />
      </span>
    </span>
  );
});

// --- CUSTOM STATUS SELECT COMPONENT ---
export interface StatusSelectProps {
  currentStatus: string;
  statusOptions: TicketStatusDefinition[];
  onStatusChange: (newStatus: string) => void;
  className?: string;
}

export const StatusSelect: React.FC<StatusSelectProps> = React.memo(({
  currentStatus,
  statusOptions,
  onStatusChange,
  className,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const closeDropdown = useCallback(() => setIsOpen(false), []);

  const { position } = useSmartDropdown({
    isOpen,
    onClose: closeDropdown,
    triggerRef: buttonRef,
    dropdownRef,
    options: {
      preferredWidth: 196,
      minWidth: 180,
      preferredMaxHeight: 280,
      align: "right",
      gap: 6,
    },
  });

  const toggleDropdown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOpen((prev) => !prev);
  };

  const handleSelect = (key: string) => {
    if (key !== currentStatus) {
      onStatusChange(key);
    }
    setIsOpen(false);
  };

  const currentConfig = getStatusConfig(currentStatus, statusOptions);
  const CurrentIcon = currentConfig.icon;
  const currentStatusDef = statusOptions.find(
    (s) => s.key === currentStatus,
  ) || {
    key: currentStatus,
    label: currentConfig.label,
    color: currentConfig.color,
    type: "ACTIVE",
  };
  const currentLabel = cleanStatusText(currentStatusDef.label || currentConfig.label);
  const badgeClass =
    STATUS_COLOR_CLASSES[currentConfig.color] ||
    STATUS_COLOR_CLASSES[currentStatusDef.color] ||
    STATUS_COLOR_CLASSES["gray"];

  return (
    <div className="flex justify-center">
      <button
        ref={buttonRef}
        onClick={toggleDropdown}
        className={`relative flex items-center justify-between gap-2 px-3 py-1.5 rounded-full text-xs font-bold transition-all border border-transparent hover:shadow-sm active:scale-95 whitespace-nowrap touch-manipulation ${badgeClass} ${className}`}
        type="button"
      >
        <div className="flex items-center gap-1.5">
          <span className="relative flex items-center justify-center shrink-0">
            <CurrentIcon
              size={13}
              strokeWidth={2.4}
              className="text-current animate-pulse shrink-0 drop-shadow-xs"
            />
          </span>
          <span>{currentLabel}</span>
        </div>
        <ChevronDown
          size={14}
          className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""} opacity-70`}
        />
      </button>

      {isOpen && position &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            className={`fixed z-[9999] flex flex-col shadow-2xl rounded-xl border border-gray-100 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${position.openUpwards ? "origin-bottom" : "origin-top"}`}
            style={{
              top: position.openUpwards ? undefined : position.top,
              bottom: position.openUpwards ? position.bottom : undefined,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 20px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="overflow-y-auto py-1.5 custom-scrollbar overscroll-contain"
              style={{ maxHeight: position.maxHeight }}
            >
              {statusOptions.map((status) => {
                const isSelected = currentStatus === status.key;
                const config = getStatusConfig(status.key, statusOptions);
                const StatusIcon = config.icon;
                const cleanedLabel = cleanStatusText(status.label);
                return (
                  <button
                    key={status.key}
                    type="button"
                    onClick={() => handleSelect(status.key)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 text-xs sm:text-sm transition-colors w-full text-right touch-manipulation ${isSelected ? "bg-gray-50 dark:bg-slate-700/50 font-bold" : "hover:bg-gray-50 dark:hover:bg-slate-700/50 font-medium"} ${config.colorClass}`}
                  >
                    <span
                      className={`inline-flex items-center justify-center p-1 rounded-lg border ${config.badgeClass} shrink-0 shadow-2xs`}
                    >
                      <StatusIcon
                        size={13}
                        strokeWidth={2.4}
                        className={`${config.colorClass} ${isSelected ? "animate-pulse" : ""}`}
                      />
                    </span>
                    <span className="flex-1 text-right truncate">{cleanedLabel}</span>
                    {isSelected && (
                      <Check size={14} className="mr-auto opacity-70 text-emerald-500 font-bold shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
});

// --- CUSTOM TECHNICIAN SELECT COMPONENT ---
interface TechnicianSelectProps {
  currentTechnician: string;
  technicians: string[];
  onTechnicianChange: (newTechnician: string) => void;
  className?: string;
}

const getAvatarColors = (name: string) => {
  if (!name) return { bg: "bg-slate-100 dark:bg-slate-800", text: "text-slate-500", border: "border-slate-200 dark:border-slate-700" };
  const colors = [
    { bg: "bg-indigo-50 dark:bg-indigo-950/40", text: "text-indigo-600 dark:text-indigo-400", border: "border-indigo-100 dark:border-indigo-900/30" },
    { bg: "bg-emerald-50 dark:bg-emerald-950/40", text: "text-emerald-600 dark:text-emerald-400", border: "border-emerald-100 dark:border-emerald-900/30" },
    { bg: "bg-amber-50 dark:bg-amber-950/40", text: "text-amber-600 dark:text-amber-400", border: "border-amber-100 dark:border-amber-900/30" },
    { bg: "bg-sky-50 dark:bg-sky-950/40", text: "text-sky-600 dark:text-sky-400", border: "border-sky-100 dark:border-sky-900/30" },
    { bg: "bg-rose-50 dark:bg-rose-950/40", text: "text-rose-600 dark:text-rose-400", border: "border-rose-100 dark:border-rose-900/30" },
    { bg: "bg-purple-50 dark:bg-purple-950/40", text: "text-purple-600 dark:text-purple-400", border: "border-purple-100 dark:border-purple-900/30" },
  ];
  let sum = 0;
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i);
  }
  return colors[sum % colors.length];
};

const getInitials = (name: string) => {
  if (!name) return "?";
  const trimmed = name.trim();
  const words = trimmed.split(/\s+/);
  if (words.length > 1) {
    const first = words[0][0];
    const second = words[1][0];
    return (first + second).substring(0, 2);
  }
  return trimmed.substring(0, 2);
};

const TechnicianSelect: React.FC<TechnicianSelectProps> = ({
  currentTechnician,
  technicians,
  onTechnicianChange,
  className,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const closeDropdown = useCallback(() => setIsOpen(false), []);

  const filteredTechnicians = useMemo(() => {
    if (!searchTerm.trim()) return technicians;
    const term = searchTerm.toLowerCase();
    return technicians.filter((tech) => tech.toLowerCase().includes(term));
  }, [technicians, searchTerm]);

  const { position } = useSmartDropdown({
    isOpen,
    onClose: closeDropdown,
    triggerRef: buttonRef,
    dropdownRef,
    options: {
      preferredWidth: 210,
      minWidth: 185,
      preferredMaxHeight: 270,
      align: "right",
      gap: 6,
    },
  });

  const toggleDropdown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOpen((prev) => {
      if (!prev) setSearchTerm("");
      return !prev;
    });
  };

  const handleSelect = (val: string) => {
    if (val !== currentTechnician) {
      onTechnicianChange(val);
    }
    setIsOpen(false);
  };

  const hasSearch = technicians.length > 4;

  return (
    <div className="flex justify-center">
      <button
        ref={buttonRef}
        onClick={toggleDropdown}
        className={`relative flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs font-black transition-all duration-200 border hover:shadow-md active:scale-95 whitespace-nowrap min-w-[125px] touch-manipulation ${
          currentTechnician
            ? "bg-white dark:bg-slate-800 border-gray-200/80 dark:border-slate-700/80 text-gray-800 dark:text-gray-200 hover:border-blue-400 dark:hover:border-blue-500"
            : "bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/40 dark:hover:bg-slate-800/80 text-gray-400 dark:text-slate-500 border-dashed border-gray-200 dark:border-slate-700"
        } ${className}`}
        type="button"
      >
        <div className="flex items-center gap-2">
          <User size={13} className={currentTechnician ? "text-blue-500" : "text-gray-420 dark:text-slate-500"} />
          <span className="truncate max-w-[95px]">{currentTechnician || "غير معين"}</span>
        </div>
        <ChevronDown
          size={11}
          className={`transition-transform duration-200 ${isOpen ? "rotate-180 text-blue-500" : "text-gray-400 dark:text-slate-500"} shrink-0`}
        />
      </button>

      {isOpen && position &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            className={`fixed z-[9999] flex flex-col shadow-2xl rounded-2xl border border-gray-150/90 dark:border-slate-700/80 bg-white/95 dark:bg-slate-800/95 backdrop-blur-md overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${position.openUpwards ? "origin-bottom" : "origin-top"}`}
            style={{
              top: position.openUpwards ? undefined : position.top,
              bottom: position.openUpwards ? position.bottom : undefined,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 20px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search Input for Technicians */}
            {hasSearch && (
              <div className="p-2 border-b border-gray-100 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-800/95 backdrop-blur-sm z-10 shrink-0">
                <div className="relative">
                  <Search
                    size={12}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  />
                  <input
                    autoFocus={!isTouchDevice()}
                    type="text"
                    placeholder="بحث عن فني..."
                    className="w-full pl-2 pr-7 py-2 bg-gray-50/80 dark:bg-slate-700/60 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500 text-gray-900 dark:text-white border border-gray-100 dark:border-slate-700"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
            )}

            <div
              className="overflow-y-auto py-1.5 custom-scrollbar overscroll-contain"
              style={{ maxHeight: Math.max(110, position.maxHeight - (hasSearch ? 52 : 0)) }}
            >
              <button
                type="button"
                onClick={() => handleSelect("")}
                className="flex items-center gap-2 px-3 py-2.5 text-xs transition-all w-full text-right hover:bg-red-50 dark:hover:bg-red-950/20 font-bold text-red-500 border-b border-gray-50 dark:border-slate-700/60 touch-manipulation"
              >
                <div className="w-5.5 h-5.5 rounded-lg bg-red-50 dark:bg-red-950/30 flex items-center justify-center text-red-500 shrink-0">
                  <X size={10} />
                </div>
                <span>إلغاء التعيين</span>
              </button>
              
              {filteredTechnicians.length > 0 ? (
                filteredTechnicians.map((name) => {
                  const isSelected = currentTechnician === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelect(name)}
                      className={`flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs transition-colors w-full text-right touch-manipulation ${
                        isSelected
                          ? "bg-blue-50/80 dark:bg-slate-700 font-extrabold text-blue-700 dark:text-blue-400"
                          : "hover:bg-gray-50 dark:hover:bg-slate-700/50 font-semibold text-gray-750 dark:text-gray-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <User size={12} className={isSelected ? "text-blue-500 shrink-0" : "text-gray-400 dark:text-slate-500 shrink-0"} />
                        <span className="truncate">{name}</span>
                      </div>
                      {isSelected && (
                        <Check size={12} className="mr-auto text-blue-600 dark:text-blue-450 shrink-0 animate-scale-in" />
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="py-4 px-3 text-center text-[11px] text-gray-400 font-medium">
                  لا يوجد فنيين متطابقين
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};


export interface ModernDropdownProps {
  options: string[];
  value?: string;
  onChange: (val: string) => void;
  placeholder: string;
  icon?: React.ReactNode;
  className?: string;
  searchable?: boolean;
  showInitials?: boolean;
}

export const ModernDropdown: React.FC<ModernDropdownProps> = React.memo(({
  options,
  value,
  onChange,
  placeholder,
  icon,
  className,
  searchable = false,
  showInitials = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const closeDropdown = useCallback(() => setIsOpen(false), []);

  const filteredOptions = useMemo(() => {
    if (!searchTerm) return options;
    return options.filter((opt) =>
      opt.toLowerCase().includes(searchTerm.toLowerCase()),
    );
  }, [options, searchTerm]);

  const { position } = useSmartDropdown({
    isOpen,
    onClose: closeDropdown,
    triggerRef: buttonRef,
    dropdownRef,
    options: {
      matchTriggerWidth: true,
      minWidth: 180,
      preferredMaxHeight: 300,
      align: "right",
      gap: 6,
    },
  });

  const toggleDropdown = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsOpen((prev) => {
      if (!prev) setSearchTerm("");
      return !prev;
    });
  };

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  const hasSearch = searchable || options.length > 8;

  return (
    <>
      <button
        ref={buttonRef}
        onClick={toggleDropdown}
        className={`relative w-full pl-9 ${icon || (showInitials && value) ? "pr-10" : "pr-4"} py-3 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-primary-500 focus:bg-white dark:focus:bg-slate-700 outline-none text-right transition-all flex items-center gap-2.5 group touch-manipulation ${className} ${isOpen ? "ring-2 ring-primary-500 bg-white dark:bg-slate-700" : ""}`}
        type="button"
      >
        {showInitials && value ? (
          <div
            className={`absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black border ${getAvatarColors(value).bg} ${getAvatarColors(value).text} ${getAvatarColors(value).border} shadow-sm shrink-0 uppercase pointer-events-none`}
          >
            {getInitials(value)}
          </div>
        ) : icon ? (
          <span className="text-gray-400 group-hover:text-primary-500 transition-colors absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none">
            {icon}
          </span>
        ) : null}
        <span
          className={`block truncate ${!value ? "text-gray-400" : "text-gray-900 dark:text-white font-bold"}`}
        >
          {value || placeholder}
        </span>
        <ChevronDown
          size={16}
          className={`text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 transition-transform duration-200 pointer-events-none ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && position &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            className={`fixed z-[9999] flex flex-col shadow-2xl rounded-xl border border-gray-100 dark:border-slate-600 bg-white dark:bg-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${position.openUpwards ? "origin-bottom" : "origin-top"}`}
            style={{
              top: position.openUpwards ? undefined : position.top,
              bottom: position.openUpwards ? position.bottom : undefined,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 20px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {hasSearch && (
              <div className="p-2 border-b border-gray-100 dark:border-slate-700 sticky top-0 bg-white dark:bg-slate-800 z-10 shrink-0">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                  />
                  <input
                    autoFocus={!isTouchDevice()}
                    type="text"
                    placeholder="بحث..."
                    className="w-full pl-2 pr-8 py-2 bg-gray-50 dark:bg-slate-700 rounded-lg text-sm outline-none focus:ring-1 focus:ring-primary-500 text-gray-900 dark:text-white"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
            )}
            <div
              className="overflow-y-auto custom-scrollbar p-1 overscroll-contain"
              style={{ maxHeight: Math.max(110, position.maxHeight - (hasSearch ? 56 : 0)) }}
            >
              {filteredOptions.length > 0 ? (
                filteredOptions.map((opt, idx) => {
                  const isSelected = value === opt;
                  const itemAvatar = getAvatarColors(opt);
                  const itemInitials = getInitials(opt);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelect(opt)}
                      className={`w-full text-right px-3 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center justify-between group touch-manipulation ${isSelected ? "bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300" : "text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-slate-700"}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {showInitials && (
                          <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black border ${itemAvatar.bg} ${itemAvatar.text} ${itemAvatar.border} shadow-sm shrink-0 uppercase`}>
                            {itemInitials}
                          </div>
                        )}
                        <span className="truncate">{opt}</span>
                      </div>
                      {isSelected && (
                        <Check
                          size={14}
                          className="text-primary-600 dark:text-primary-400 shrink-0"
                        />
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="p-3 text-center text-xs text-gray-400">
                  لا توجد نتائج
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
});

interface FilterSelectProps {
  currentFilter: string;
  statusOptions: TicketStatusDefinition[];
  onFilterChange: (filter: string) => void;
  viewType: "active" | "delivered" | "delivered_unpaid" | "cancelled";
}

const FilterSelect: React.FC<FilterSelectProps> = ({
  currentFilter,
  statusOptions = [],
  onFilterChange,
  viewType,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const closeDropdown = useCallback(() => setIsOpen(false), []);

  const { position } = useSmartDropdown({
    isOpen,
    onClose: closeDropdown,
    triggerRef: buttonRef,
    dropdownRef,
    options: {
      preferredWidth: 264,
      minWidth: 220,
      preferredMaxHeight: 360,
      align: "right",
      gap: 6,
    },
  });

  let availableStatuses = statusOptions || [];
  if (viewType === "active") {
    availableStatuses = (statusOptions || []).filter((s) => s.type === "ACTIVE");
  } else if (viewType === "delivered") {
    availableStatuses = (statusOptions || []).filter((s) => s.type === "COMPLETED");
  } else if (viewType === "delivered_unpaid") {
    availableStatuses = (statusOptions || []).filter((s) => s.key === "DELIVERED_UNPAID" || (s.type as any) === "DELIVERED_UNPAID");
  } else if (viewType === "cancelled") {
    availableStatuses = (statusOptions || []).filter(
      (s) => s.type === "CANCELLED" || s.key === "COMPANY_CANCELLED_RECEIVING",
    );
  }
  const currentStatusObj = (statusOptions || []).find((s) => s.key === currentFilter);
  const currentLabel =
    currentFilter === "ALL"
      ? (viewType === "delivered" ? "جميع تذاكر التسليم" : "جميع الحالات")
      : currentFilter === "DELIVERED_REPAIRED"
      ? "تم الإصلاح بنجاح"
      : currentFilter === "DELIVERED_CANCELLED"
      ? "ملغي (بدون إصلاح)"
      : cleanStatusText(currentStatusObj?.label || currentFilter);
  const dotColorMap: Record<string, string> = {
    yellow: "bg-amber-500",
    amber: "bg-amber-500",
    blue: "bg-blue-500",
    sky: "bg-sky-500",
    orange: "bg-orange-500",
    green: "bg-emerald-500",
    emerald: "bg-emerald-500",
    red: "bg-rose-500",
    rose: "bg-rose-500",
    gray: "bg-gray-500",
    slate: "bg-slate-500",
    purple: "bg-purple-500",
    pink: "bg-pink-500",
    indigo: "bg-indigo-500",
    teal: "bg-teal-500",
  };

  return (
    <div className="relative w-full sm:w-auto">
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        className="w-full sm:w-auto flex items-center justify-between gap-3 pl-9 pr-10 py-2.5 bg-gray-50 dark:bg-slate-700/50 hover:bg-white dark:hover:bg-slate-700 border border-gray-200 dark:border-slate-600 rounded-xl text-sm font-bold text-gray-700 dark:text-gray-200 focus:ring-2 focus:ring-primary-500/20 transition-all shadow-sm sm:min-w-[170px] relative group touch-manipulation"
      >
        <Filter
          size={16}
          className="text-gray-400 group-hover:text-primary-500 transition-colors absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
        />
        <div className="flex items-center gap-2 min-w-0">
          {currentFilter === "DELIVERED_REPAIRED" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-sm animate-pulse shrink-0"></span>
          ) : currentFilter === "DELIVERED_CANCELLED" ? (
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-sm animate-pulse shrink-0"></span>
          ) : currentFilter !== "ALL" && currentStatusObj ? (
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${dotColorMap[currentStatusObj.color] || "bg-gray-400"}`}
            ></span>
          ) : null}
          <span className="truncate">{currentLabel}</span>
        </div>
        <ChevronDown
          size={16}
          className={`text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 transition-transform duration-200 pointer-events-none ${isOpen ? "rotate-180" : ""}`}
        />
      </button>

      {isOpen && position &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            className={`fixed z-[9999] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-gray-100 dark:border-slate-700 overflow-hidden animate-in fade-in zoom-in-95 duration-150 ${position.openUpwards ? "origin-bottom" : "origin-top"}`}
            style={{
              top: position.openUpwards ? undefined : position.top,
              bottom: position.openUpwards ? position.bottom : undefined,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 20px)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="p-1.5 space-y-1 overflow-y-auto custom-scrollbar overscroll-contain"
              style={{ maxHeight: position.maxHeight }}
            >
              <button
                type="button"
                onClick={() => {
                  onFilterChange("ALL");
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors touch-manipulation ${currentFilter === "ALL" ? "bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300 font-bold" : "text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700"}`}
              >
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${currentFilter === "ALL" ? "bg-primary-100 dark:bg-primary-900/40 text-primary-600" : "bg-gray-100 dark:bg-slate-700 text-gray-400"}`}
                >
                  <List size={16} />
                </div>
                <span className="truncate">{viewType === "delivered" ? "جميع تذاكر التسليم" : "جميع الحالات"}</span>
                {currentFilter === "ALL" && (
                  <Check size={16} className="mr-auto text-primary-600 font-bold shrink-0" />
                )}
              </button>

              {viewType === "delivered" && (
                <>
                  <div className="h-px bg-gray-100 dark:bg-slate-700 my-1 mx-2"></div>
                  <div className="px-2 py-1 text-[10px] font-black text-gray-400 dark:text-gray-500 uppercase tracking-wider">
                    تصنيف نتيجة الإصلاح:
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onFilterChange("DELIVERED_REPAIRED");
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors touch-manipulation ${
                      currentFilter === "DELIVERED_REPAIRED"
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                        : "text-gray-700 dark:text-gray-300 hover:bg-emerald-50/50 dark:hover:bg-slate-700"
                    }`}
                  >
                    <span className="p-1 rounded-lg bg-emerald-500 text-white shrink-0">
                      <CheckCircle2 size={13} strokeWidth={2.8} />
                    </span>
                    <span className="flex-1 text-right truncate">تم الإصلاح بنجاح</span>
                    {currentFilter === "DELIVERED_REPAIRED" && (
                      <Check size={14} className="mr-auto text-emerald-600 font-bold shrink-0" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onFilterChange("DELIVERED_CANCELLED");
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-bold transition-colors touch-manipulation ${
                      currentFilter === "DELIVERED_CANCELLED"
                        ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                        : "text-gray-700 dark:text-gray-300 hover:bg-rose-50/50 dark:hover:bg-slate-700"
                    }`}
                  >
                    <span className="p-1 rounded-lg bg-rose-500 text-white shrink-0">
                      <XCircle size={13} strokeWidth={2.8} />
                    </span>
                    <span className="flex-1 text-right truncate">ملغي (بدون إصلاح)</span>
                    {currentFilter === "DELIVERED_CANCELLED" && (
                      <Check size={14} className="mr-auto text-rose-600 font-bold shrink-0" />
                    )}
                  </button>
                </>
              )}

              <div className="h-px bg-gray-100 dark:bg-slate-700 my-1 mx-2"></div>
              <div className="space-y-1">
                {availableStatuses.map((status) => (
                  <button
                    key={status.key}
                    type="button"
                    onClick={() => {
                      onFilterChange(status.key);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors touch-manipulation ${currentFilter === status.key ? "bg-gray-50 dark:bg-slate-700 text-gray-900 dark:text-white font-bold" : "text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-slate-700 hover:text-gray-900 dark:hover:text-white"}`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColorMap[status.color] || "bg-gray-400"} shadow-sm`}
                    ></span>
                    <span className="truncate">{cleanStatusText(status.label)}</span>
                    {currentFilter === status.key && (
                      <Check size={14} className="mr-auto opacity-60 shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

interface TicketsProps {
  tickets: Ticket[];
  allTickets?: Ticket[];
  setTickets: React.Dispatch<React.SetStateAction<Ticket[]>>;
  storeSettings: StoreSettings;
  setStoreSettings: React.Dispatch<React.SetStateAction<StoreSettings>>;
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  viewType?: "active" | "delivered" | "delivered_unpaid" | "cancelled";
  autoOpenNewTicket?: boolean;
  onNewTicketOpened?: () => void;
  onOpenShortcutsModal?: () => void;
  focusSearchTrigger?: number;
}

const Tickets: React.FC<TicketsProps> = ({
  tickets,
  allTickets,
  setTickets,
  storeSettings,
  setStoreSettings,
  customers,
  setCustomers,
  viewType = "active",
  autoOpenNewTicket,
  onNewTicketOpened,
  onOpenShortcutsModal,
  focusSearchTrigger,
}) => {
  const deviceProfile = useDeviceProfile();
  const shouldUseCardView =
    deviceProfile.isMobile ||
    (deviceProfile.isIpad && deviceProfile.orientation === "portrait");
  const hasManuallyToggledViewRef = useRef(false);

  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "grid">(() =>
    shouldUseCardView ? "grid" : "list"
  );

  useEffect(() => {
    if (hasManuallyToggledViewRef.current) return;
    setViewMode(shouldUseCardView ? "grid" : "list");
  }, [shouldUseCardView]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [financialEditingTicket, setFinancialEditingTicket] =
    useState<Ticket | null>(null);
  const [financialForm, setFinancialForm] = useState({
    cost: 0,
    discount: 0,
    paid: 0,
  });
  const [quickAddType, setQuickAddType] = useState<
    | "CATEGORY"
    | "BRAND"
    | "MODEL"
    | "ACCESSORY"
    | "PART"
    | "ISSUE"
    | "TECHNICIAN"
    | null
  >(null);
  const [quickAddValue, setQuickAddValue] = useState("");
  const [ticketToDelete, setTicketToDelete] = useState<string | null>(null);
  const [deliveryConfirmId, setDeliveryConfirmId] = useState<string | null>(
    null,
  );
  const [deliveryPaymentInput, setDeliveryPaymentInput] = useState<number>(0);
  const [deliveryOutcome, setDeliveryOutcome] = useState<"REPAIRED" | "CANCELLED">("REPAIRED");
  const [deliveryCancellationReason, setDeliveryCancellationReason] = useState<string>("");
  const [restoreConfirmId, setRestoreConfirmId] = useState<string | null>(null);
  const [costSummaryTicket, setCostSummaryTicket] = useState<Ticket | null>(null);
  const [approvalConfirmTicket, setApprovalConfirmTicket] = useState<Ticket | null>(null);
  const [isApprovalModalOpen, setIsApprovalModalOpen] = useState(false);
  const [companyInspectionConfirmTicket, setCompanyInspectionConfirmTicket] = useState<Ticket | null>(null);
  const [isCompanyInspectionModalOpen, setIsCompanyInspectionModalOpen] = useState(false);
  const [companyCancelledConfirmTicket, setCompanyCancelledConfirmTicket] = useState<Ticket | null>(null);
  const [isCompanyCancelledModalOpen, setIsCompanyCancelledModalOpen] = useState(false);
  const [completedConfirmTicket, setCompletedConfirmTicket] = useState<Ticket | null>(null);
  const [isCompletedModalOpen, setIsCompletedModalOpen] = useState(false);
  const [cancelledConfirmTicket, setCancelledConfirmTicket] = useState<Ticket | null>(null);
  const [isCancelledModalOpen, setIsCancelledModalOpen] = useState(false);
  const [isManageReasonsModalOpen, setIsManageReasonsModalOpen] = useState(false);
  const [deliveredUnpaidConfirmTicket, setDeliveredUnpaidConfirmTicket] = useState<Ticket | null>(null);
  const [isDeliveredUnpaidModalOpen, setIsDeliveredUnpaidModalOpen] = useState(false);
  const [newTicketCreated, setNewTicketCreated] = useState<Ticket | null>(null);
  const [showShortcutsLegend, setShowShortcutsLegend] = useState(false);
  const [viewingTicket, setViewingTicket] = useState<Ticket | null>(null);
  const [notesModalTicket, setNotesModalTicket] = useState<Ticket | null>(null);
  const [receiptPreviewHtml, setReceiptPreviewHtml] = useState<string | null>(null);

  const cancellationReasons = useMemo(
    () =>
      Array.isArray(storeSettings?.cancellationReasons)
        ? storeSettings.cancellationReasons
        : DEFAULT_CANCELLATION_REASONS,
    [storeSettings?.cancellationReasons],
  );

  const cancellationReasonUsageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const source = allTickets || tickets;
    source.forEach((t) => {
      const r = t.cancellationReason?.trim();
      if (r && (isCancellationStatus(t.status) || t.wasCancelled)) {
        counts[r] = (counts[r] || 0) + 1;
      }
    });
    return counts;
  }, [allTickets, tickets]);

  const handleAddCancellationReason = useCallback(
    (newReason: string) => {
      const trimmed = newReason.trim();
      if (!trimmed) return;
      setStoreSettings((prev) => {
        const existing = Array.isArray(prev.cancellationReasons)
          ? prev.cancellationReasons
          : DEFAULT_CANCELLATION_REASONS;
        if (existing.includes(trimmed)) return prev;
        return {
          ...prev,
          cancellationReasons: [...existing, trimmed],
        };
      });
      showToast(`تمت إضافة سبب الإلغاء "${trimmed}" إلى القائمة`, "success");
    },
    [setStoreSettings],
  );

  const handleDeleteCancellationReason = useCallback(
    (reasonToDelete: string) => {
      setStoreSettings((prev) => {
        const existing = Array.isArray(prev.cancellationReasons)
          ? prev.cancellationReasons
          : DEFAULT_CANCELLATION_REASONS;
        return {
          ...prev,
          cancellationReasons: existing.filter((r) => r !== reasonToDelete),
        };
      });
    },
    [setStoreSettings],
  );

  const handleCancellationReasonChange = useCallback(
    (ticketId: string, newReason: string) => {
      const trimmed = newReason.trim();
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? {
                ...t,
                cancellationReason: trimmed,
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
      if (trimmed) {
        showToast("تم حفظ سبب الإلغاء بنجاح", "success");
      } else {
        showToast("تم مسح سبب الإلغاء", "info");
      }
    },
    [setTickets],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data === 'close-receipt-preview') {
        setReceiptPreviewHtml(null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(prev => prev?.message === message ? null : prev);
    }, 5500);
  };

  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mainSearchInputRef = useRef<HTMLInputElement>(null);
  const customerNameInputRef = useRef<HTMLInputElement>(null);
  const quickAddInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<Partial<Ticket>>({
    customerName: "",
    customerPhone: "",
    additionalPhones: [],
    customerId: "",
    technicianName: "",
    deviceType: "هاتف ذكي",
    deviceBrand: "",
    deviceModel: "",
    accessories: [],
    issueDescription: "",
    technicianNotes: "",
    notes: "",
    partsUsed: [],
    status: "PENDING",
    costEstimate: 0,
    paidAmount: 0,
    discount: 0,
  });

  useEffect(() => {
    if (showCustomerDropdown && searchInputRef.current) {
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [showCustomerDropdown]);

  useEffect(() => {
    if (quickAddType && quickAddInputRef.current) {
      setTimeout(() => quickAddInputRef.current?.focus(), 100);
    }
  }, [quickAddType]);

  const getStatusInfo = (key: string) => {
    const status = (storeSettings?.ticketStatuses || []).find((s) => s.key === key);
    return status || { label: key, color: "gray", type: "ACTIVE" };
  };

  const getStatusColorHex = (colorName: string) => {
    const colors: Record<string, string> = {
      yellow: "#f59e0b",
      blue: "#3b82f6",
      orange: "#f97316",
      green: "#10b981",
      gray: "#6b7280",
      red: "#ef4444",
      purple: "#a855f7",
      pink: "#ec4899",
      indigo: "#6366f1",
    };
    return colors[colorName] || "#6b7280";
  };

  const filteredTickets = useMemo(
    () => {
      const seen = new Set();
      const filtered = tickets.filter((t) => {
        const matchesFilter =
          filter === "ALL" ||
          (filter === "DELIVERED_REPAIRED"
            ? (t.wasRepaired || (!t.wasCancelled && (t.status === "DELIVERED" || t.status === "DELIVERED_UNPAID")))
            : filter === "DELIVERED_CANCELLED"
            ? (t.wasCancelled === true)
            : t.status === filter);
        const cleanSearch = search.trim().toLowerCase().replace(/^#/, "");
        const matchesSearch =
          !cleanSearch ||
          t.customerName.toLowerCase().includes(cleanSearch) ||
          t.customerPhone.includes(cleanSearch) ||
          t.deviceModel.toLowerCase().includes(cleanSearch) ||
          t.id.includes(cleanSearch) ||
          (t.cancellationReason || "").toLowerCase().includes(cleanSearch);
        if (matchesFilter && matchesSearch) {
          if (seen.has(t.id)) return false;
          seen.add(t.id);
          return true;
        }
        return false;
      });

      // Sort tickets descending by date/time (newest on top, oldest at bottom)
      return filtered.sort((a, b) => {
        const dateA = viewType === "delivered" && a.deliveredAt 
          ? new Date(a.deliveredAt).getTime() 
          : (viewType === "cancelled" && a.updatedAt ? new Date(a.updatedAt).getTime() : new Date(a.createdAt).getTime());
        const dateB = viewType === "delivered" && b.deliveredAt 
          ? new Date(b.deliveredAt).getTime() 
          : (viewType === "cancelled" && b.updatedAt ? new Date(b.updatedAt).getTime() : new Date(b.createdAt).getTime());
        
        const timeA = isNaN(dateA) ? 0 : dateA;
        const timeB = isNaN(dateB) ? 0 : dateB;
        
        return timeB - timeA;
      });
    },
    [tickets, filter, search, viewType],
  );

  // --- PAGINATION STATE & LOGIC ---
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);

  useEffect(() => {
    setCurrentPage(1);
  }, [filter, search, viewType]);

  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredTickets.length / pageSize) || 1;

  // --- DYNAMIC STATUS STATS CALCULATION ---
  const dynamicStats = useMemo(() => {
    const allStatuses = storeSettings?.ticketStatuses || [];
    return allStatuses
      .filter((status) => status.key !== "DELIVERED" && status.key !== "CANCELLED" && status.type !== "COMPLETED" && status.type !== "CANCELLED")
      .map((status) => ({
        ...status,
        count: tickets.filter((t) => t.status === status.key).length,
      }))
      .filter((status) => status.count > 0);
  }, [tickets, storeSettings?.ticketStatuses]);

  const ticketStats = useMemo(() => {
    const total = tickets.length;
    const deliveredRepaired = tickets.filter(
      (t) => t.wasRepaired || (!t.wasCancelled && (t.status === "DELIVERED" || t.status === "DELIVERED_UNPAID"))
    ).length;
    const deliveredCancelled = tickets.filter((t) => t.wasCancelled === true).length;
    return {
      total,
      deliveredRepaired,
      deliveredCancelled,
    };
  }, [tickets]);

  const filteredCustomers = useMemo(() => {
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
        c.phone.includes(customerSearch),
    );
  }, [customers, customerSearch]);

  const calculateRemaining = (
    cost: any = 0,
    discount: any = 0,
    paid: any = 0,
  ) => {
    const c = Number(cost) || 0;
    const d = Number(discount) || 0;
    const p = Number(paid) || 0;
    return Math.max(0, c - d - p);
  };

  // Financial totals calculation for the ticket list (derived from filteredTickets)
  const financialStats = useMemo(() => {
    let totalAmount = 0;
    let totalPaid = 0;
    let totalRemaining = 0;

    filteredTickets.forEach((t) => {
      const c = Number(t.costEstimate) || 0;
      const d = Number(t.discount) || 0;
      const net = Math.max(0, c - d);
      const p = Number(t.paidAmount) || 0;
      const remaining = calculateRemaining(t.costEstimate, t.discount, t.paidAmount);

      totalAmount += net;
      totalPaid += p;
      totalRemaining += remaining;
    });

    const collectionRate =
      totalAmount > 0 ? Math.round((totalPaid / totalAmount) * 100) : 0;

    return {
      totalAmount,
      totalPaid,
      totalRemaining,
      collectionRate,
    };
  }, [filteredTickets]);

  const formatWhatsAppMessage = (
    template: string, 
    ticket: Ticket, 
  ) => {
    if (!template) return "";
    
    const approvalLink = `${window.location.origin}/#/ap/${ticket.id}`;
    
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
        default: return cleanStatusText(status);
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
        default: return cleanStatusText(status);
      }
    };

    const cost = ticket.costEstimate || 0;
    const discount = ticket.discount || 0;
    const paid = ticket.paidAmount || 0;
    const remaining = calculateRemaining(cost, discount, paid);
    
    const ticketDate = ticket.createdAt ? new Date(ticket.createdAt).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "numeric",
      day: "numeric"
    }) : "";
    
    let formatted = template;

    formatted = formatted
      .replace(/{customerName}/g, ticket.customerName || "")
      .replace(/{ticketId}/g, ticket.id || "")
      .replace(/{deviceModel}/g, ticket.deviceModel || "")
      .replace(/{deviceBrand}/g, ticket.deviceBrand || "")
      .replace(/{deviceType}/g, ticket.deviceType || "")
      .replace(/{issueDescription}/g, ticket.issueDescription || "لا يوجد وصف")
      .replace(/{status}/g, getStatusLabelText(ticket.status))
      .replace(/{statusSimple}/g, getStatusOnlyText(ticket.status))
      .replace(/{cost}/g, cost.toString())
      .replace(/{totalCost}/g, cost.toString())
      .replace(/{paid}/g, paid.toString())
      .replace(/{discount}/g, discount.toString())
      .replace(/{remaining}/g, remaining.toFixed(2))
      .replace(/{storeName}/g, storeSettings?.name || "")
      .replace(/{storeAddress}/g, storeSettings?.address || "")
      .replace(/{date}/g, ticketDate)
      .replace(/{approvalLink}/g, approvalLink)
      .replace(/{cancellationReason}/g, ticket.cancellationReason?.trim() || "غير محدد");

    return formatted;
  };

  // --- PRINT ALL FUNCTION ---
  const handlePrintAllTickets = () => {
    const width = 1100;
    const height = 800;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open("", "_blank", `width=${width},height=${height},left=${left},top=${top}`);
    if (!printWindow) return;

    const logoHtml = `<img src="${resolveLogoUrl(storeSettings.logo)}" alt="Logo" style="height: 55px; border-radius: 8px; object-fit: contain; background: #fff;" />`;

    const totals = filteredTickets.reduce(
      (acc, t) => {
        const netTotal = Math.max(0, (t.costEstimate || 0) - (t.discount || 0));
        const paid = t.paidAmount || 0;
        const remaining = calculateRemaining(t.costEstimate, t.discount, t.paidAmount);
        return {
          totalInvoice: acc.totalInvoice + netTotal,
          totalPaid: acc.totalPaid + paid,
          totalRemaining: acc.totalRemaining + remaining,
        };
      },
      { totalInvoice: 0, totalPaid: 0, totalRemaining: 0 }
    );

    const tableRows = filteredTickets
      .map((t) => {
        const netTotal = (t.costEstimate || 0) - (t.discount || 0);
        const remaining = calculateRemaining(
          t.costEstimate,
          t.discount,
          t.paidAmount,
        );
        const status = getStatusInfo(t.status);
        const statusClass = `status-${t.status}`;
        return `
            <tr>
                <td style="font-weight: 900; color: #1e293b;">#${t.id}</td>
                <td style="white-space:nowrap">${new Date(t.createdAt).toLocaleDateString("ar-EG")}</td>
                <td class="customer-info">
                    <div class="customer-name">${t.customerName}</div>
                    <div class="customer-phone" dir="ltr">${t.customerPhone}</div>
                </td>
                <td class="device-info">
                    <div class="device-model">${t.deviceModel}</div>
                    <div class="device-details">${t.deviceType} | ${t.deviceBrand || "-"}</div>
                </td>
                <td>
                    <span class="status-tag ${statusClass}">
                        ${status.label}
                    </span>
                </td>
                <td class="price-val">${netTotal.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                <td class="price-paid">${(t.paidAmount || 0).toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
                <td class="${remaining > 0 ? 'price-due' : 'price-paid'}">${remaining.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س</td>
            </tr>
        `;
      })
      .join("");

    const html = `
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <title>كشف سجل التذاكر - ${storeSettings.name}</title>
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
                
                header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    border-bottom: 2px solid #e2e8f0;
                    padding-bottom: 20px;
                    margin-bottom: 25px;
                }
                
                .report-title-meta { text-align: left; }
                .report-title-meta h2 {
                    font-size: 20px;
                    font-weight: 900;
                    color: #0f172a;
                    margin: 0;
                }
                .report-title-meta p {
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
                @media print {
                    .print-button-container { display: none !important; }
                }
                
                .footer { 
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
                <header>
                    <div>${logoHtml}</div>
                    <div style="text-align: left;">
                        <div style="font-weight: 800; color: #0f172a; font-size: 14px;">${storeSettings.address}</div>
                        <div dir="ltr" style="font-size: 12px; color: #64748b; font-family: monospace; font-weight: bold; margin-top: 4px;">${storeSettings.phone}</div>
                    </div>
                </header>
                
                <div class="report-title-meta">
                    <h2>كشف سجل التذاكر (${viewType === "active" ? "الحالية" : "المؤرشفة"})</h2>
                    <p>تاريخ التقرير: ${new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" })} | عدد التذاكر: ${filteredTickets.length}</p>
                </div>
                
                <table>
                    <thead>
                        <tr>
                            <th>رقم التذكرة</th>
                            <th>تاريخ التسجيل</th>
                            <th>العميل / صاحب الطلب</th>
                            <th>الجهاز</th>
                            <th>حالة الصيانة</th>
                            <th>إجمالي الفاتورة</th>
                            <th>المدفوع سلفاً</th>
                            <th>المتبقي المطلوب</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows.length > 0 ? tableRows : '<tr><td colspan="8">لا توجد بيانات متاحة حالياً</td></tr>'}
                    </tbody>
                    ${
                      filteredTickets.length > 0
                        ? `
                    <tfoot>
                        <tr style="background: #f8fafc; font-weight: 800; border-top: 2px solid #0f172a; font-size: 11.5px;">
                            <td colspan="5" style="text-align: right; padding: 12px 10px; font-weight: 900; color: #0f172a;">
                                المجموع الكلي (${filteredTickets.length} تذكرة):
                            </td>
                            <td style="padding: 12px 10px; font-weight: 900; color: #0f172a; background: #e2e8f0; text-align: center;">
                                ${totals.totalInvoice.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س
                            </td>
                            <td style="padding: 12px 10px; font-weight: 900; color: #059669; background: #dcfce7; text-align: center;">
                                ${totals.totalPaid.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س
                            </td>
                            <td style="padding: 12px 10px; font-weight: 900; color: ${totals.totalRemaining > 0 ? '#dc2626' : '#059669'}; background: ${totals.totalRemaining > 0 ? '#fee2e2' : '#dcfce7'}; text-align: center;">
                                ${totals.totalRemaining.toLocaleString('ar-EG', {minimumFractionDigits: 2, maximumFractionDigits: 2})} ر.س
                            </td>
                        </tr>
                    </tfoot>
                    `
                        : ""
                    }
                </table>
            </div>
        </body>
        </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const handleOpenModal = (ticket?: Ticket) => {
    try {
      if (ticket) {
        // Sanitize partsUsed to guarantee array of UsedPart with correct types
        let sanitizedParts: UsedPart[] = [];
        if (Array.isArray(ticket.partsUsed)) {
          sanitizedParts = ticket.partsUsed.map((p: any) => {
            if (typeof p === 'string') {
              return { name: p, price: 0, quantity: 1, total: 0 };
            }
            const price = typeof p?.price === 'number' ? p.price : parseFloat(p?.price) || 0;
            const quantity = typeof p?.quantity === 'number' ? p.quantity : parseInt(p?.quantity) || 1;
            const total = typeof p?.total === 'number' ? p.total : (price * quantity);
            const cost = typeof p?.cost === 'number' ? p.cost : parseFloat(p?.cost) || 0;
            return {
              name: p?.name || 'قطعة غيار غير معروفة',
              price,
              quantity,
              total,
              cost,
            };
          });
        } else if (typeof ticket.partsUsed === 'string' && ticket.partsUsed) {
          sanitizedParts = [{ name: ticket.partsUsed, price: 0, quantity: 1, total: 0 }];
        }

        // Sanitize accessories to guarantee string[]
        let sanitizedAccessories: string[] = [];
        if (Array.isArray(ticket.accessories)) {
          sanitizedAccessories = ticket.accessories.map((a: any) => String(a));
        } else if (typeof ticket.accessories === 'string' && ticket.accessories) {
          sanitizedAccessories = (ticket.accessories as string)
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean);
        }

        const sanitizedTicket: Ticket = {
          ...ticket,
          partsUsed: sanitizedParts,
          accessories: sanitizedAccessories,
          notes: ticket.notes || "",
          technicianNotes: ticket.technicianNotes || "",
          costEstimate: typeof ticket.costEstimate === 'number' ? ticket.costEstimate : parseFloat(ticket.costEstimate as any) || 0,
          paidAmount: typeof ticket.paidAmount === 'number' ? ticket.paidAmount : parseFloat(ticket.paidAmount as any) || 0,
          discount: typeof ticket.discount === 'number' ? ticket.discount : parseFloat(ticket.discount as any) || 0,
          additionalPhones: Array.isArray(ticket.additionalPhones) ? [...ticket.additionalPhones] : [],
        };

        setEditingTicket(sanitizedTicket);
        setFormData(sanitizedTicket);
      } else {
        setEditingTicket(null);
        setFormData({
          customerName: "",
          customerPhone: "",
          additionalPhones: [],
          customerId: "",
          technicianName: "",
          deviceType: storeSettings.deviceCategories[0] || "هاتف ذكي",
          deviceBrand: "",
          deviceModel: "",
          accessories: [],
          issueDescription: "",
          technicianNotes: "",
          notes: "",
          partsUsed: [],
          status: "PENDING",
          cancellationReason: "",
          costEstimate: 0,
          paidAmount: 0,
          discount: 0,
        });
      }
      setCustomerSearch("");
      setShowCustomerDropdown(false);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error opening ticket modal:", error);
      alert("حدث خطأ أثناء تحميل بيانات التذكرة: " + (error instanceof Error ? error.message : String(error)));
    }
  };

  /**
   * Sync formData with background updates to tickets (e.g. customer approval/rejection)
   */
  useEffect(() => {
    if (isModalOpen && editingTicket) {
      const liveTicket = tickets.find(t => t.id === editingTicket.id);
      if (liveTicket) {
        // Sync critical live data to the form
        if (liveTicket.customerApprovalStatus !== formData.customerApprovalStatus ||
            liveTicket.customerApprovalNotes !== formData.customerApprovalNotes ||
            liveTicket.status !== formData.status) {
          
          setFormData(prev => ({
            ...prev,
            customerApprovalStatus: liveTicket.customerApprovalStatus,
            customerApprovalDate: liveTicket.customerApprovalDate,
            customerApprovalNotes: liveTicket.customerApprovalNotes,
            status: liveTicket.status,
            updatedAt: liveTicket.updatedAt
          }));
        }
      }
    }
  }, [tickets, isModalOpen, editingTicket, formData.customerApprovalStatus, formData.customerApprovalNotes, formData.status]);

  // Handle external keyboard shortcut trigger for new ticket modal
  useEffect(() => {
    if (autoOpenNewTicket && viewType === "active") {
      handleOpenModal();
      onNewTicketOpened?.();
    }
  }, [autoOpenNewTicket, viewType, onNewTicketOpened]);

  // Handle external keyboard shortcut trigger for search focus
  useEffect(() => {
    if (focusSearchTrigger && focusSearchTrigger > 0) {
      setTimeout(() => {
        mainSearchInputRef.current?.focus();
        mainSearchInputRef.current?.select();
      }, 50);
    }
  }, [focusSearchTrigger]);

  const handleSelectCustomer = (customer: Customer) => {
    setFormData((prev) => ({
      ...prev,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
    }));
    setShowCustomerDropdown(false);
    setCustomerSearch("");
  };

  const handleUseSearchAsName = () => {
    if (customerSearch.trim()) {
      setFormData((prev) => ({
        ...prev,
        customerName: customerSearch,
        customerId: "",
        customerPhone: "",
      }));
      setShowCustomerDropdown(false);
      setCustomerSearch("");
    }
  };

  const handleAddNewCustomerMode = () => {
    setFormData((prev) => ({
      ...prev,
      customerName: "",
      customerPhone: "",
      customerId: "",
    }));
    setShowCustomerDropdown(false);
    setTimeout(() => customerNameInputRef.current?.focus(), 100);
  };

  const handleStatusChange = (ticketId: string, newStatus: string) => {
    const ticket = tickets.find((t) => t.id === ticketId);
    
    if (newStatus === "DELIVERED") {
      if (ticket) {
        const remaining = calculateRemaining(
          ticket.costEstimate,
          ticket.discount,
          ticket.paidAmount,
        );
        setDeliveryPaymentInput(remaining > 0 ? remaining : 0);
        setDeliveryCancellationReason(ticket.cancellationReason || "");
        if (ticket.status === "CANCELLED" || ticket.wasCancelled) {
          setDeliveryOutcome("CANCELLED");
        } else {
          setDeliveryOutcome("REPAIRED");
        }
      }
      setDeliveryConfirmId(ticketId);
      return;
    }

    if (newStatus === "WAITING_APPROVAL" && ticket) {
      setApprovalConfirmTicket({
        ...ticket,
        status: newStatus,
        customerApprovalStatus: 'PENDING'
      });
      setIsApprovalModalOpen(true);
      return;
    }

    if (newStatus === "COMPANY_INSPECTION" && ticket) {
      setCompanyInspectionConfirmTicket({
        ...ticket,
        status: newStatus,
      });
      setIsCompanyInspectionModalOpen(true);
      return;
    }

    if (
      (newStatus === "COMPANY_CANCELLED_RECEIVING" ||
       cleanStatusText(newStatus) === "تم الغاء الاصلاح من الشركة وجاري الاستلام" ||
       cleanStatusText(newStatus) === "تم إلغاء الإصلاح من الشركة وجاري الاستلام") &&
      ticket
    ) {
      setCompanyCancelledConfirmTicket({
        ...ticket,
        status: "COMPANY_CANCELLED_RECEIVING",
      });
      setIsCompanyCancelledModalOpen(true);
      return;
    }

    if (
      (newStatus === "COMPLETED" ||
        cleanStatusText(newStatus) === "تم الإصلاح" ||
        cleanStatusText(newStatus) === "تم الإصلاح بنجاح") &&
      ticket
    ) {
      setCompletedConfirmTicket({
        ...ticket,
        status: "COMPLETED",
      });
      setIsCompletedModalOpen(true);
      return;
    }

    if (newStatus === "CANCELLED" && ticket) {
      setCancelledConfirmTicket({
        ...ticket,
        status: newStatus,
      });
      setIsCancelledModalOpen(true);
      return;
    }

    if (newStatus === "DELIVERED_UNPAID" && ticket) {
      setDeliveredUnpaidConfirmTicket({
        ...ticket,
        status: newStatus,
      });
      setIsDeliveredUnpaidModalOpen(true);
      return;
    }

    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { 
              ...t, 
              status: newStatus, 
              wasRepaired: newStatus === "COMPLETED" ? true : newStatus === "DELIVERED" ? t.wasRepaired : false,
              wasCancelled: newStatus === "CANCELLED" ? true : newStatus === "DELIVERED" ? t.wasCancelled : false,
              updatedAt: new Date().toISOString() 
            }
          : t,
      ),
    );
  };

  const handleTechnicianChange = (ticketId: string, newTechnician: string) => {
    setTickets((prev) =>
      prev.map((t) =>
        t.id === ticketId
          ? { ...t, technicianName: newTechnician, updatedAt: new Date().toISOString() }
          : t,
      ),
    );
  };

  const confirmApprovalRequest = (sendWhatsApp: boolean) => {
    if (approvalConfirmTicket) {
      const ticketId = approvalConfirmTicket.id;
      
      setTickets((prev) =>
        prev.map((t) =>
          t.id === ticketId
            ? { 
                ...t, 
                status: "WAITING_APPROVAL", 
                customerApprovalStatus: 'PENDING',
                updatedAt: new Date().toISOString() 
              }
            : t,
        ),
      );

      if (sendWhatsApp) {
        const template = storeSettings.whatsappTemplates.waitingApprovalMessage;
        
        let message = formatWhatsAppMessage(template, { ...approvalConfirmTicket, status: "WAITING_APPROVAL" });
        
        const phone = formatPhoneForWhatsApp(approvalConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      setIsApprovalModalOpen(false);
      setApprovalConfirmTicket(null);
    }
  };

  const confirmCompletedRequest = (sendWhatsApp: boolean) => {
    if (completedConfirmTicket) {
      const ticketId = completedConfirmTicket.id;
      
      setTickets((prev) => {
        const index = prev.findIndex((t) => t.id === ticketId);
        if (index > -1) {
          return prev.map((t) =>
            t.id === ticketId
              ? { 
                  ...t, 
                  ...completedConfirmTicket,
                  status: "COMPLETED", 
                  wasRepaired: true,
                  updatedAt: new Date().toISOString() 
                }
              : t
          );
        } else {
          return [completedConfirmTicket, ...prev];
        }
      });

      if (sendWhatsApp) {
        let template = storeSettings.whatsappTemplates?.statusCompletedMessage || 
          `شكراً لثقتكم بنا عميلنا العزيز {customerName} 🙏\n\nتم إصلاح جهازكم ({deviceBrand} {deviceModel}) بنجاح وهو جاهز للاستلام الآن. ✨\nرقم التذكرة: #{ticketId}`;
        
        let message = formatWhatsAppMessage(template, completedConfirmTicket);
        const phone = formatPhoneForWhatsApp(completedConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      setIsCompletedModalOpen(false);
      setCompletedConfirmTicket(null);
    }
  };

  const confirmCancelledRequest = (sendWhatsApp: boolean) => {
    if (cancelledConfirmTicket) {
      const ticketId = cancelledConfirmTicket.id;
      const cleanedReason = (cancelledConfirmTicket.cancellationReason || "").trim();
      
      setTickets((prev) => {
        const index = prev.findIndex((t) => t.id === ticketId);
        if (index > -1) {
          return prev.map((t) =>
            t.id === ticketId
              ? { 
                  ...t, 
                  ...cancelledConfirmTicket,
                  status: "CANCELLED", 
                  wasCancelled: true,
                  cancellationReason: cleanedReason,
                  updatedAt: new Date().toISOString() 
                }
              : t
          );
        } else {
          return [{ ...cancelledConfirmTicket, status: "CANCELLED", wasCancelled: true, cancellationReason: cleanedReason }, ...prev];
        }
      });

      if (sendWhatsApp) {
        let template = storeSettings.whatsappTemplates?.statusCancelledMessage || 
          `العوض على الله عميلنا العزيز {customerName} 🙏\n\nنود إبلاغك بأنه تم إلغاء الصيانة لجهازك ({deviceBrand} {deviceModel}) وهو جاهز للاستلام الآن.\nرقم التذكرة: #{ticketId}`;
        
        let message = formatWhatsAppMessage(template, { ...cancelledConfirmTicket, status: "CANCELLED", cancellationReason: cleanedReason });
        if (cleanedReason && !template.includes("{cancellationReason}")) {
          message += `\n📌 *سبب الإلغاء:* ${cleanedReason}`;
        }
        const phone = formatPhoneForWhatsApp(cancelledConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      setIsCancelledModalOpen(false);
      setCancelledConfirmTicket(null);
    }
  };

  const confirmDeliveredUnpaidRequest = (sendWhatsApp: boolean) => {
    if (deliveredUnpaidConfirmTicket) {
      const ticketId = deliveredUnpaidConfirmTicket.id;
      
      setTickets((prev) => {
        const index = prev.findIndex((t) => t.id === ticketId);
        if (index > -1) {
          return prev.map((t) =>
            t.id === ticketId
              ? { 
                  ...t, 
                  status: "DELIVERED_UNPAID", 
                  wasRepaired: t.status === "COMPLETED" || t.wasRepaired,
                  wasCancelled: t.status === "CANCELLED" || t.wasCancelled,
                  updatedAt: new Date().toISOString(),
                  deliveredAt: t.deliveredAt || new Date().toISOString(),
                }
              : t
          );
        } else {
          return [deliveredUnpaidConfirmTicket, ...prev];
        }
      });

      if (sendWhatsApp) {
        let template = storeSettings.whatsappTemplates?.statusDeliveredUnpaidMessage || 
          `*⚠️ إشعار تسليم جهاز - متبقي غير مدفوع | {storeName}*\n\nأهلاً بك عميلنا العزيز {customerName} 👋\nنود إبلاغك بأنه تم تسليم جهازك ({deviceBrand} {deviceModel}) المسجل برقم تذكرة *#{ticketId}*.\n\n💰 *تفاصيل المبلغ:* \n- الإجمالي: {cost} ر.س\n- المدفوع: {paid} ر.س\n- *المبلغ المتبقي المطلوب سداده:* *{remaining}* ر.س\n\nيرجى التكرم بسداد المبلغ المتبقي في أقرب وقت ممكن. شاكرين لكم حسن تعاملكم معنا 🌹`;
        
        let message = formatWhatsAppMessage(template, { ...deliveredUnpaidConfirmTicket, status: "DELIVERED_UNPAID" });
        const phone = formatPhoneForWhatsApp(deliveredUnpaidConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      showToast("تم تحديث الحالة ونقل الجهاز إلى قسم (تسليم غير مدفوع) بنجاح", "success");
      setIsDeliveredUnpaidModalOpen(false);
      setDeliveredUnpaidConfirmTicket(null);
    }
  };

  const confirmCompanyInspectionRequest = (sendWhatsApp: boolean) => {
    if (companyInspectionConfirmTicket) {
      const ticketId = companyInspectionConfirmTicket.id;
      
      setTickets((prev) => {
        const index = prev.findIndex((t) => t.id === ticketId);
        if (index > -1) {
          return prev.map((t) =>
            t.id === ticketId
              ? { 
                  ...t, 
                  ...companyInspectionConfirmTicket,
                  status: "COMPANY_INSPECTION", 
                  updatedAt: new Date().toISOString() 
                }
              : t
          );
        } else {
          return [companyInspectionConfirmTicket, ...prev];
        }
      });

      if (sendWhatsApp) {
        let template = storeSettings.whatsappTemplates?.companyInspectionMessage || 
          `*🔍 طلب اعتماد كشف وإصلاح بالشركة | {storeName}*\n\nأهلاً بك عميلنا العزيز {customerName} 👋\nيسعدنا إبلاغك بأن فريقنا الفني قد انتهى من عملية الفحص والتشخيص الدقيق لجهازك *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*).\nحالة الجهاز المحددة: كشف وإصلاح من الشركة.\nالمشكلة: {issueDescription}. يرجى التكرم بتقديم الموافقة والاعتماد للبدء الفوري بالإصلاح بالتنسيق مع الشركة.`;
        
        let message = formatWhatsAppMessage(template, companyInspectionConfirmTicket);
        const phone = formatPhoneForWhatsApp(companyInspectionConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      setIsCompanyInspectionModalOpen(false);
      setCompanyInspectionConfirmTicket(null);
    }
  };

  const confirmCompanyCancelledRequest = (sendWhatsApp: boolean) => {
    if (companyCancelledConfirmTicket) {
      const ticketId = companyCancelledConfirmTicket.id;
      const cleanedReason = (companyCancelledConfirmTicket.cancellationReason || "").trim();
      
      setTickets((prev) => {
        const index = prev.findIndex((t) => t.id === ticketId);
        if (index > -1) {
          return prev.map((t) =>
            t.id === ticketId
              ? { 
                  ...t, 
                  ...companyCancelledConfirmTicket,
                  status: "COMPANY_CANCELLED_RECEIVING", 
                  cancellationReason: cleanedReason,
                  updatedAt: new Date().toISOString() 
                }
              : t
          );
        } else {
          return [{ ...companyCancelledConfirmTicket, status: "COMPANY_CANCELLED_RECEIVING", cancellationReason: cleanedReason }, ...prev];
        }
      });

      if (sendWhatsApp) {
        let template = storeSettings.whatsappTemplates?.companyCancelledReceivingMessage || 
          DEFAULT_STORE_SETTINGS.whatsappTemplates?.companyCancelledReceivingMessage ||
          `*⚠️ إشعار إلغاء الإصلاح من الشركة وجاري الاستلام | {storeName}*\n\nأهلاً بك عميلنا العزيز {customerName} 👋\nنود إحاطتكم علماً بأنه تم إلغاء الإصلاح من الشركة لجهازكم *{deviceBrand} {deviceModel}* (تذكرة رقم *#{ticketId}*).\nحالة الجهاز الحالية: تم إلغاء الإصلاح من الشركة وجاري الاستلام.\nالمشكلة: {issueDescription}.\nجهازكم الآن في مرحلة الإعادة والاستلام للمركز وسنوافيكم فور وصوله.`;
        
        let message = formatWhatsAppMessage(template, { ...companyCancelledConfirmTicket, cancellationReason: cleanedReason });
        if (cleanedReason && !template.includes("{cancellationReason}")) {
          message += `\n📌 *سبب الإلغاء:* ${cleanedReason}`;
        }
        const phone = formatPhoneForWhatsApp(companyCancelledConfirmTicket.customerPhone);
        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank');
      }

      showToast("تم تحديث حالة التذكرة بنجاح وتبقى في شاشة التذاكر", "info");
      setIsCompanyCancelledModalOpen(false);
      setCompanyCancelledConfirmTicket(null);
    }
  };

  const confirmDelivery = () => {
    if (deliveryConfirmId) {
      setTickets((prev) =>
        prev.map((t) => {
          if (t.id === deliveryConfirmId) {
            return {
              ...t,
              paidAmount: (t.paidAmount || 0) + deliveryPaymentInput,
              status: "DELIVERED",
              wasRepaired: deliveryOutcome === "REPAIRED",
              wasCancelled: deliveryOutcome === "CANCELLED",
              cancellationReason:
                deliveryOutcome === "CANCELLED"
                  ? deliveryCancellationReason.trim()
                  : t.cancellationReason,
              updatedAt: new Date().toISOString(),
              deliveredAt: new Date().toISOString(),
            };
          }
          return t;
        }),
      );
      setDeliveryConfirmId(null);
      setDeliveryPaymentInput(0);
      setDeliveryCancellationReason("");
    }
  };

  const handleToggleDeliveredOutcome = (ticketId: string) => {
    setTickets((prev) =>
      prev.map((t) => {
        if (t.id === ticketId) {
          const isCurrentlyCancelled = t.wasCancelled === true;
          return {
            ...t,
            wasCancelled: !isCurrentlyCancelled,
            wasRepaired: isCurrentlyCancelled,
            updatedAt: new Date().toISOString(),
          };
        }
        return t;
      }),
    );
  };

  const confirmRestore = () => {
    if (restoreConfirmId) {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === restoreConfirmId
            ? { 
                ...t, 
                status: t.wasCancelled ? "CANCELLED" : "COMPLETED", 
                updatedAt: new Date().toISOString() 
              }
            : t,
        ),
      );
      setRestoreConfirmId(null);
    }
  };

  const openFinancialModal = (ticket: Ticket) => {
    setFinancialEditingTicket(ticket);
    setFinancialForm({
      cost: ticket.costEstimate || 0,
      discount: ticket.discount || 0,
      paid: ticket.paidAmount || 0,
    });
  };

  const saveFinancials = () => {
    if (financialEditingTicket) {
      setTickets((prev) =>
        prev.map((t) =>
          t.id === financialEditingTicket.id
            ? {
                ...t,
                costEstimate: financialForm.cost,
                discount: financialForm.discount,
                paidAmount: financialForm.paid,
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
      setFinancialEditingTicket(null);
    }
  };

  const calculatePartsTotal = (parts: UsedPart[] = []) => {
    return parts.reduce((sum, p) => sum + (Number(p.total) || ((Number(p.price) || 0) * (Number(p.quantity) || 1))), 0);
  };

  const handleSave = (savedData?: Partial<Ticket>) => {
    const dataToUse = savedData || formData;
    const trimmedCustomerName = (dataToUse.customerName || "").trim();
    if (!trimmedCustomerName || !dataToUse.issueDescription) {
      showToast("الرجاء تعبئة الحقول الأساسية (اسم العميل ووصف المشكلة)", "error");
      return;
    }

    if (dataToUse.customerPhone && dataToUse.customerPhone.length !== 10) {
      showToast(
        "خطأ: رقم الهاتف يجب أن يتكون من 10 أرقام بالضبط (مثال: 0500000000)",
        "error"
      );
      return;
    }

    const cleanedAdditionalPhones = (dataToUse.additionalPhones || [])
      .map((p) => p.replace(/[^\d]/g, "").trim())
      .filter((p) => p.length > 0);

    for (const phone of cleanedAdditionalPhones) {
      if (phone.length !== 10) {
        showToast(
          `خطأ: رقم الهاتف الإضافي (${phone}) يجب أن يتكون من 10 أرقام بالضبط (مثال: 0500000000)`,
          "error"
        );
        return;
      }
    }

    let finalCustomerId = dataToUse.customerId;
    if (!finalCustomerId && trimmedCustomerName) {
      const newCustomer: Customer = {
        id: "cust-" + Date.now(),
        name: trimmedCustomerName,
        phone: dataToUse.customerPhone || "",
        additionalPhones: cleanedAdditionalPhones,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        address: "",
        email: "",
      };
      setCustomers((prev) => [newCustomer, ...prev]);
      finalCustomerId = newCustomer.id;

      // Auto-sync new customer with Google Contacts
      if (isGoogleAutoSyncEnabled() && getCachedToken()) {
        syncCustomerToGoogleContacts(newCustomer, true).then(res => {
          if (res.success) {
            if (res.deletedCount > 0) {
              showToast(`تمت إضافة العميل ومزامنته تلقائياً مع جهات اتصال Google!\n(تم حذف ${res.deletedCount} جهة اتصال مكررة لتجنب التكرار)`, "success");
            } else {
              showToast(`تمت إضافة العميل ومزامنته تلقائياً مع جهات اتصال Google بنجاح!`, "success");
            }
          }
        }).catch(err => {
          console.error("Auto sync with Google contacts failed silently:", err);
        });
      }
    } else if (finalCustomerId) {
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === finalCustomerId
            ? {
                ...c,
                phone: dataToUse.customerPhone || c.phone,
                additionalPhones: cleanedAdditionalPhones,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );

      // Auto-sync updated customer with Google Contacts using Unified Account
      if (isGoogleAutoSyncEnabled() && getCachedToken()) {
        const custToSync = {
          name: trimmedCustomerName,
          phone: dataToUse.customerPhone || "",
        };
        syncCustomerToGoogleContacts(custToSync, true).catch(() => {});
      }
    }

    if (editingTicket) {
      const isDataCompleted =
        dataToUse.status === "COMPLETED" ||
        cleanStatusText(dataToUse.status) === "تم الإصلاح" ||
        cleanStatusText(dataToUse.status) === "تم الإصلاح بنجاح";
      const statusChangedToCompleted = isDataCompleted && editingTicket.status !== "COMPLETED";
      const statusChangedToCancelled = dataToUse.status === "CANCELLED" && editingTicket.status !== "CANCELLED";
      const statusChangedToCompanyInspection = dataToUse.status === "COMPANY_INSPECTION" && editingTicket.status !== "COMPANY_INSPECTION";
      const statusChangedToCompanyCancelled = (
        dataToUse.status === "COMPANY_CANCELLED_RECEIVING" ||
        cleanStatusText(dataToUse.status) === "تم الغاء الاصلاح من الشركة وجاري الاستلام" ||
        cleanStatusText(dataToUse.status) === "تم إلغاء الإصلاح من الشركة وجاري الاستلام"
      ) && editingTicket.status !== "COMPANY_CANCELLED_RECEIVING";
      const statusChangedToDeliveredUnpaid = dataToUse.status === "DELIVERED_UNPAID" && editingTicket.status !== "DELIVERED_UNPAID";
      const updatedTicket = {
        ...editingTicket,
        ...dataToUse,
        customerName: trimmedCustomerName,
        additionalPhones: cleanedAdditionalPhones,
        wasRepaired: dataToUse.status === "COMPLETED" ? true : (dataToUse.status === "DELIVERED" || dataToUse.status === "DELIVERED_UNPAID") ? (dataToUse.wasRepaired ?? (editingTicket.wasRepaired || editingTicket.status === "COMPLETED")) : false,
        wasCancelled: dataToUse.status === "CANCELLED" ? true : (dataToUse.status === "DELIVERED" || dataToUse.status === "DELIVERED_UNPAID") ? (dataToUse.wasCancelled ?? (editingTicket.wasCancelled || editingTicket.status === "CANCELLED")) : false,
        cancellationReason: (dataToUse.cancellationReason ?? editingTicket.cancellationReason ?? "").trim(),
        customerId: finalCustomerId || editingTicket.customerId,
        updatedAt: new Date().toISOString(),
      } as Ticket;

      if (statusChangedToCompleted) {
        setCompletedConfirmTicket(updatedTicket);
        setIsCompletedModalOpen(true);
      } else if (statusChangedToCancelled) {
        setCancelledConfirmTicket(updatedTicket);
        setIsCancelledModalOpen(true);
      } else if (statusChangedToCompanyInspection) {
        setCompanyInspectionConfirmTicket(updatedTicket);
        setIsCompanyInspectionModalOpen(true);
      } else if (statusChangedToCompanyCancelled) {
        setCompanyCancelledConfirmTicket(updatedTicket);
        setIsCompanyCancelledModalOpen(true);
      } else if (statusChangedToDeliveredUnpaid) {
        setDeliveredUnpaidConfirmTicket(updatedTicket);
        setIsDeliveredUnpaidModalOpen(true);
      } else {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === editingTicket.id ? updatedTicket : t
          ),
        );
      }
    } else {
      const generateTicketId = () => {
        const listToUse = allTickets || tickets;
        if (listToUse.length === 0) return "1001";
        const maxId = Math.max(
          1000,
          ...listToUse.map((t) => {
            const numId = parseInt(t.id, 10);
            return isNaN(numId) ? 1000 : numId;
          })
        );
        return (maxId + 1).toString();
      };
      
      const newTicket: Ticket = {
        ...dataToUse,
        customerName: trimmedCustomerName,
        additionalPhones: cleanedAdditionalPhones,
        notes: dataToUse.notes || "",
        technicianNotes: dataToUse.technicianNotes || "",
        customerId: finalCustomerId || "walk-in-" + Date.now(),
        id: generateTicketId(),
        wasRepaired: dataToUse.status === "COMPLETED",
        wasCancelled: dataToUse.status === "CANCELLED",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as Ticket;
      setTickets((prev) => [newTicket, ...prev]);
      setNewTicketCreated(newTicket);
    }
    setIsModalOpen(false);
  };

  // Listen for instant app-wide refresh broadcast
  useEffect(() => {
    const onFastRefresh = () => {
      showToast("تم تحديث ومزامنة بيانات التذاكر بنجاح ⚡", "success");
    };
    window.addEventListener("app-fast-refresh", onFastRefresh);
    return () => window.removeEventListener("app-fast-refresh", onFastRefresh);
  }, []);

  // --- KEYBOARD SHORTCUTS FOR PROFESSIONAL TECHNICIANS ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping =
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;

      // 1. Escape: Close any open modal / popup
      if (e.key === "Escape" || e.code === "Escape") {
        if (receiptPreviewHtml) {
          setReceiptPreviewHtml(null);
          return;
        }
        setIsModalOpen(false);
        setEditingTicket(null);
        setTicketToDelete(null);
        setDeliveryConfirmId(null);
        setRestoreConfirmId(null);
        setApprovalConfirmTicket(null);
        setIsApprovalModalOpen(false);
        setCompanyInspectionConfirmTicket(null);
        setIsCompanyInspectionModalOpen(false);
        setCompletedConfirmTicket(null);
        setIsCompletedModalOpen(false);
        setCancelledConfirmTicket(null);
        setIsCancelledModalOpen(false);
        setNewTicketCreated(null);
        setQuickAddType(null);
        setShowShortcutsLegend(false);
        return;
      }

      // 2. Ctrl + Enter / Cmd + Enter inside modal: Save / Submit Ticket
      if (
        isModalOpen &&
        (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter") &&
        (e.ctrlKey || e.metaKey)
      ) {
        e.preventDefault();
        handleSave();
        return;
      }

      // If user is actively typing in inputs or textareas, skip navigation shortcuts
      if (isTyping) return;

      // 3. New Ticket: F2, 'n' or 'N' or Alt + N (supports English KeyN & Arabic 'ى' / 'ن')
      const isKeyN =
        e.key === "F2" ||
        e.code === "F2" ||
        e.code === "KeyN" ||
        e.key.toLowerCase() === "n" ||
        e.key === "ى" ||
        e.key === "ن";
      if (isKeyN && (e.key === "F2" || e.code === "F2" || e.altKey || (!e.ctrlKey && !e.metaKey))) {
        e.preventDefault();
        handleOpenModal();
        return;
      }

      // 4. Search Focus: F3, Ctrl + K, '/' key, Alt + S, or Ctrl + F (supports Arabic layouts)
      const isSearchShortcut =
        e.key === "F3" ||
        e.code === "F3" ||
        e.key === "/" ||
        e.code === "Slash" ||
        ((e.ctrlKey || e.metaKey) && (e.code === "KeyK" || e.key.toLowerCase() === "k" || e.key === "ن")) ||
        (e.altKey && (e.code === "KeyS" || e.key.toLowerCase() === "s" || e.key === "س")) ||
        ((e.ctrlKey || e.metaKey) && (e.code === "KeyF" || e.key.toLowerCase() === "f" || e.key === "ب"));
      if (isSearchShortcut) {
        e.preventDefault();
        mainSearchInputRef.current?.focus();
        mainSearchInputRef.current?.select();
        return;
      }

      // 5. Fast Refresh & Sync: F5 or Alt + R (runs instant sync without browser reload)
      const isRefreshShortcut =
        (e.key === "F5" && !e.ctrlKey && !e.shiftKey) ||
        (e.altKey && (e.code === "KeyR" || e.key.toLowerCase() === "r" || e.key === "ق"));
      if (isRefreshShortcut) {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('app-fast-refresh'));
        return;
      }

      // 6. Toggle viewMode ('v' or Alt + V or KeyV or 'ر')
      const isKeyV =
        e.code === "KeyV" ||
        e.key.toLowerCase() === "v" ||
        e.key === "ر";
      if (isKeyV && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        hasManuallyToggledViewRef.current = true;
        setViewMode((current) => (current === "list" ? "grid" : "list"));
        return;
      }

      // 7. Help shortcuts ('?' or '؟' or F1 or Shift + / or Alt + H): Open Shortcuts Guide
      const isHelpShortcut =
        e.key === "?" ||
        e.key === "؟" ||
        e.key === "F1" ||
        e.code === "F1" ||
        (e.code === "KeyH" && e.altKey) ||
        (e.key.toLowerCase() === "h" && e.altKey);
      if (isHelpShortcut) {
        e.preventDefault();
        if (onOpenShortcutsModal) {
          onOpenShortcutsModal();
        } else {
          setShowShortcutsLegend((curr) => !curr);
        }
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    isModalOpen,
    setIsModalOpen,
    setEditingTicket,
    setTicketToDelete,
    setDeliveryConfirmId,
    setRestoreConfirmId,
    setApprovalConfirmTicket,
    setIsApprovalModalOpen,
    setCompanyInspectionConfirmTicket,
    setIsCompanyInspectionModalOpen,
    setCompletedConfirmTicket,
    setIsCompletedModalOpen,
    setCancelledConfirmTicket,
    setIsCancelledModalOpen,
    setNewTicketCreated,
    setQuickAddType,
    setShowShortcutsLegend,
    formData,
    receiptPreviewHtml,
    onOpenShortcutsModal,
  ]);

  const initiateDelete = (id: string) => setTicketToDelete(id);
  const confirmDelete = () => {
    if (ticketToDelete) {
      setTickets((prev) => prev.filter((t) => t.id !== ticketToDelete));
      setTicketToDelete(null);
    }
  };
  const cancelDelete = () => setTicketToDelete(null);

  const handleAddPart = (partName: string) => {
    const cleanName = (partName || "").trim();
    if (!cleanName) return;

    const existingParts = (formData.partsUsed || []).map((p: any) =>
      typeof p === "string" ? { name: p, price: 0, quantity: 1, total: 0, cost: 0 } : p
    );
    const existingIndex = existingParts.findIndex(
      (p) => (p.name || "").trim().toLowerCase() === cleanName.toLowerCase()
    );

    let updatedParts: UsedPart[];
    if (existingIndex > -1) {
      updatedParts = existingParts.map((p, idx) => {
        if (idx === existingIndex) {
          const newQty = (p.quantity || 1) + 1;
          const pr = p.price || 0;
          return {
            ...p,
            quantity: newQty,
            total: pr * newQty,
          };
        }
        return p;
      });
    } else {
      const newPart: UsedPart = {
        name: cleanName,
        price: 0,
        quantity: 1,
        total: 0,
        cost: 0,
      };
      updatedParts = [...existingParts, newPart];
    }

    const newPartsTotal = calculatePartsTotal(updatedParts);
    setFormData((prev) => ({
      ...prev,
      partsUsed: updatedParts,
      costEstimate: (prev.costEstimate || 0) > 0 ? prev.costEstimate : newPartsTotal,
    }));
  };

  const handleUpdatePart = (
    index: number,
    field: keyof UsedPart,
    value: any,
  ) => {
    const updatedParts = [...(formData.partsUsed || [])];
    const current = updatedParts[index];
    if (!current) return;
    const part = { ...current, [field]: value };
    if (field === "price" || field === "quantity") {
      const p = field === "price" ? (parseFloat(value) || 0) : (current.price || 0);
      const q = field === "quantity" ? Math.max(1, parseInt(value) || 1) : (current.quantity || 1);
      part.price = p;
      part.quantity = q;
      part.total = p * q;
    }
    updatedParts[index] = part;
    setFormData((prev) => ({
      ...prev,
      partsUsed: updatedParts,
    }));
  };

  const handleRemovePart = (index: number) => {
    const updatedParts =
      formData.partsUsed?.filter((_, i) => i !== index) || [];
    setFormData((prev) => ({
      ...prev,
      partsUsed: updatedParts,
    }));
  };

  const handleToggleAccessory = (acc: string) => {
    setFormData((prev) => {
      const current = prev.accessories || [];
      const updated = current.includes(acc)
        ? current.filter((a) => a !== acc)
        : [...current, acc];
      return {
        ...prev,
        accessories: updated,
      };
    });
  };
  const handleSelectCommonIssue = (issue: string) => {
    if (!issue) return;
    setFormData((prev) => ({
      ...prev,
      issueDescription: prev.issueDescription
        ? prev.issueDescription + "\n- " + issue
        : "- " + issue,
    }));
  };

  const handleQuickAddSave = () => {
    const value = quickAddValue.trim();
    if (!value) return;
    if (quickAddType === "CATEGORY") {
      if (!storeSettings.deviceCategories.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          deviceCategories: [...prev.deviceCategories, value],
        }));
      }
      setFormData((prev) => ({ ...prev, deviceType: value }));
    } else if (quickAddType === "BRAND") {
      const currentBrands = storeSettings.deviceBrands || [];
      if (!currentBrands.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          deviceBrands: [...currentBrands, value],
        }));
      }
      setFormData((prev) => ({ ...prev, deviceBrand: value }));
    } else if (quickAddType === "MODEL") {
      const currentModels = storeSettings.deviceModels || [];
      if (!currentModels.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          deviceModels: [...currentModels, value],
        }));
      }
      setFormData((prev) => ({ ...prev, deviceModel: value }));
    } else if (quickAddType === "ACCESSORY") {
      const currentAccs = storeSettings.deviceAccessories || [];
      if (!currentAccs.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          deviceAccessories: [...(prev.deviceAccessories || []), value],
        }));
      }
      setFormData((prev) => ({
        ...prev,
        accessories: [...(prev.accessories || []), value],
      }));
    } else if (quickAddType === "PART") {
      const currentParts = storeSettings.spareParts || [];
      if (!currentParts.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          spareParts: [...currentParts, value],
        }));
      }
      handleAddPart(value);
    } else if (quickAddType === "ISSUE") {
      const currentIssues = storeSettings.commonIssues || [];
      if (!currentIssues.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          commonIssues: [...currentIssues, value],
        }));
      }
      handleSelectCommonIssue(value);
    } else if (quickAddType === "TECHNICIAN") {
      const currentTechs = storeSettings.technicians || [];
      if (!currentTechs.includes(value)) {
        setStoreSettings((prev) => ({
          ...prev,
          technicians: [...currentTechs, value],
        }));
      }
      setFormData((prev) => ({ ...prev, technicianName: value }));
    }
    setQuickAddType(null);
    setQuickAddValue("");
  };

  const handleWhatsApp = (ticket: Ticket) => {
    const phone = formatPhoneForWhatsApp(ticket.customerPhone);
    let template = storeSettings.whatsappTemplates?.generalMessage || "";
    if (ticket.status === "DELIVERED") {
      template =
        storeSettings.whatsappTemplates?.statusDeliveredMessage || template;
    } else if (ticket.status === "COMPLETED") {
      template =
        storeSettings.whatsappTemplates?.statusCompletedMessage || template;
    } else if (ticket.status === "WAITING_APPROVAL") {
      template =
        storeSettings.whatsappTemplates?.waitingApprovalMessage || template;
    } else if (ticket.status === "COMPANY_INSPECTION") {
      template =
        storeSettings.whatsappTemplates?.companyInspectionMessage || template;
    } else if (
      ticket.status === "COMPANY_CANCELLED_RECEIVING" ||
      cleanStatusText(ticket.status) === "تم الغاء الاصلاح من الشركة وجاري الاستلام" ||
      cleanStatusText(ticket.status) === "تم إلغاء الإصلاح من الشركة وجاري الاستلام"
    ) {
      template =
        storeSettings.whatsappTemplates?.companyCancelledReceivingMessage ||
        DEFAULT_STORE_SETTINGS.whatsappTemplates?.companyCancelledReceivingMessage ||
        template;
    } else if (ticket.status === "CANCELLED" || (ticket.status === "DELIVERED" && ticket.wasCancelled)) {
      template =
        storeSettings.whatsappTemplates?.statusCancelledMessage || template;
    } else if (ticket.status === "PENDING") {
      template =
        storeSettings.whatsappTemplates?.receiptMessage || template;
    }
    if (!template) {
      template = `مرحباً {customerName}،\nبخصوص تذكرة الصيانة رقم #{ticketId} لجهاز {deviceModel}.\nحالة التذكرة: {status}\nالمبلغ المتبقي: {remaining} ر.س`;
    }
    let message = formatWhatsAppMessage(template, ticket);
    window.open(
      `https://wa.me/${phone}?text=${encodeURIComponent(message)}`,
      "_blank",
    );
  };

  // --- ACTIVATE TICKET COMPREHENSIVE A4 PDF GENERATION / SHARING ---
  const handlePrintReceiptA4 = (ticket: Ticket) => {
    const width = 950;
    const height = 900;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    const printWindow = window.open("", "_blank", `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
    if (!printWindow) return;

    const currentSettings = storeSettings;
    const total = Number(ticket.costEstimate) || 0;
    const discount = Number(ticket.discount) || 0;
    const netTotal = Math.max(0, total - discount);
    const paid = Number(ticket.paidAmount) || 0;
    const remaining = calculateRemaining(total, discount, paid);

    const cleanCustomerPhone = formatPhoneForWhatsApp(ticket.customerPhone || "");
    const waTemplate = currentSettings.whatsappTemplates?.receiptMessage ||
      `*📋 إيصال صيانة جهاز | {storeName}*\n\nأهلاً بك عميلنا العزيز {customerName} 👋\nنرفق لك تفاصيل إيصال الصيانة الخاص بجهازك:\n- رقم التذكرة: *#{ticketId}*\n- الجهاز: *{deviceBrand} {deviceModel}*\n- العطل: {issueDescription}\n- الإجمالي: {cost} ر.س\n- المدفوع: {paid} ر.س\n- *المتبقي:* *{remaining}* ر.س\n\nشكراً لاختياركم {storeName} 🌹`;
    const defaultWhatsAppMessage = formatWhatsAppMessage(waTemplate, ticket);

    const taxEnabled = currentSettings.taxSettings?.enabled;
    const taxRate = currentSettings.taxSettings?.taxRate || 15;
    let taxAmount = 0;
    let baseAmount = netTotal;
    if (taxEnabled) {
      taxAmount = netTotal - netTotal / (1 + taxRate / 100);
      baseAmount = netTotal - taxAmount;
    }

    const printSettings = currentSettings.printSettings;
    const logoWidth = printSettings.logoWidth || 120;

    const termsLines = currentSettings.termsAndConditions
      .split("\n")
      .filter(line => line.trim().length > 0)
      .map((term) => `<div class="term-line"><span>•</span> <span>${term}</span></div>`)
      .join("");

    const logoImgHtml = printSettings.showLogo
      ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
      : "";
    const storeNameHtml = printSettings.showStoreName
      ? `<h1 class="store-name">${currentSettings.name}</h1>`
      : "";

    const customerCardHtml = printSettings.showCustomerInfo
      ? `
        <div class="card">
            <div class="card-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="icon-accent" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                   <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path>
                   <circle cx="12" cy="7" r="4"></circle>
                </svg>
                <span>بيانات العميل</span>
            </div>
            <div class="card-body">
                <div class="info-row"><span class="label">اسم العميل:</span><span class="value semibold">${ticket.customerName}</span></div>
                <div class="info-row"><span class="label">الهاتف المحمول:</span><span class="value phone-value" dir="ltr">${ticket.customerPhone}</span></div>
                ${ticket.additionalPhones && ticket.additionalPhones.length > 0 ? `<div class="info-row"><span class="label">هواتف إضافية:</span><span class="value phone-value" dir="ltr">${ticket.additionalPhones.join(' ، ')}</span></div>` : ''}
            </div>
        </div>`
      : "";

    const deviceCardHtml = printSettings.showDeviceInfo
      ? `
        <div class="card">
            <div class="card-header">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" class="icon-accent" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                   <rect x="5" y="2" width="14" height="20" rx="2" ry="2"></rect>
                   <path d="M12 18h.01"></path>
                </svg>
                <span>بيانات الجهاز والتشخيص</span>
            </div>
            <div class="card-body">
                <div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType}</span></div>
                ${printSettings.showDeviceBrand && ticket.deviceBrand ? `<div class="info-row"><span class="label">ماركة الهاتف:</span><span class="value">${ticket.deviceBrand}</span></div>` : ""}
                <div class="info-row"><span class="label">الموديل / اللون:</span><span class="value semibold">${ticket.deviceModel}</span></div>
                ${printSettings.showAccessories && ticket.accessories && (Array.isArray(ticket.accessories) ? ticket.accessories.length > 0 : String(ticket.accessories).trim().length > 0) ? `<div class="info-row"><span class="label">الملحقات المستلمة:</span><span class="value highlight-text">${(Array.isArray(ticket.accessories) ? ticket.accessories : typeof ticket.accessories === 'string' ? [ticket.accessories] : []).join("، ")}</span></div>` : ""}
            </div>
        </div>`
      : "";

    const problemHtml = printSettings.showProblemDescription
      ? `
        <div class="problem-box">
            <div class="problem-title">
               <svg width="16" height="16" viewBox="0 0 24 24" fill="none" class="icon-warn" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path>
                  <line x1="12" y1="9" x2="12" y2="13"></line>
                  <line x1="12" y1="17" x2="12.01" y2="17"></line>
               </svg>
               <span>العطل والمشكلة المبلغ عنها:</span>
            </div>
            <div class="problem-desc">${ticket.issueDescription}</div>
        </div>`
      : "";

    const partsTableHtml =
      ticket.partsUsed && (Array.isArray(ticket.partsUsed) ? ticket.partsUsed.length > 0 : String(ticket.partsUsed).trim().length > 0)
        ? `
        <div class="table-container">
            <div class="table-title">قائمة قطع الغيار والخدمات البرمجية واليدوية</div>
            <table>
                <thead>
                    <tr>
                        <th style="text-align: right;">الخدمة / وصف المادة</th>
                        <th style="text-align: center; width: 80px;">الكمية</th>
                        <th style="text-align: left; width: 120px;">القيمة الإجمالية</th>
                    </tr>
                </thead>
                <tbody>
                    ${(Array.isArray(ticket.partsUsed) 
                        ? ticket.partsUsed 
                        : typeof ticket.partsUsed === 'string' 
                        ? [{ name: ticket.partsUsed, price: 0, quantity: 1, total: 0 }] 
                        : []
                      )
                      .map(
                        (p: any) => {
                          const pName = typeof p === 'string' ? p : p?.name || 'قطعة غيار أو خدمة';
                          const pQty = typeof p === 'string' ? 1 : (p?.quantity || 1);
                          const pTotal = typeof p === 'string' ? 0 : (p?.total ?? ((p?.price || 0) * (p?.quantity || 1)));
                          return `
                          <tr>
                              <td style="text-align: right; font-weight: 500;">${pName}</td>
                              <td style="text-align: center; color: #475569; font-weight: bold;">${pQty}</td>
                              <td style="text-align: left; font-weight: bold; font-family: monospace;">${Number(pTotal).toFixed(2)} ر.س</td>
                          </tr>
                          `;
                        }
                      )
                      .join("")}
                </tbody>
            </table>
        </div>`
        : "";

    const financialSectionHtml = printSettings.showFinancials
      ? `
        <div class="financial-section">
            <div class="financial-box">
                ${
                  discount > 0
                    ? `
                    <div class="fin-row"><span>الإجمالي قبل الخصم</span><span>${total.toFixed(2)} ر.س</span></div>
                    <div class="fin-row discount"><span>الخصم</span><span class="discount-number"><bdi>-${discount.toFixed(2)}</bdi> ر.س</span></div>
                `
                    : ""
                }
                ${
                  taxEnabled
                    ? `
                    <div class="fin-row"><span>القيمة الخاضعة للضريبة</span><span>${baseAmount.toFixed(2)} ر.س</span></div>
                    <div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%)</span><span>${taxAmount.toFixed(2)} ر.س</span></div>
                `
                    : ""
                }
                <div class="fin-row total">
                   <span>${discount > 0 ? "الصافي الإجمالي المطلوب" : "المبلغ الإجمالي المطلـوب"}</span>
                   <span class="total-number">${netTotal.toFixed(2)} ر.س</span>
                </div>
                <div class="fin-divider"></div>
                <div class="fin-row paid"><span>المبلغ المدفوع مقدماً</span><span>${paid.toFixed(2)} ر.س</span></div>
                <div class="fin-row due">
                   <span>المتبقي عند الاستلام</span>
                   <span class="due-number ${remaining > 0 ? 'red-debt' : 'green-paid'}">${remaining.toFixed(2)} ر.س</span>
                </div>
            </div>
        </div>`
      : "";

    let qrData = printSettings.customQrLink ? printSettings.customQrLink.trim() : "";
    if (qrData) {
      qrData = qrData
        .replace(/{ticketId}/gi, ticket.id)
        .replace(/{id}/gi, ticket.id)
        .replace(/{customerPhone}/gi, ticket.customerPhone || "")
        .replace(/{customerName}/gi, encodeURIComponent(ticket.customerName || ""));
    } else {
      qrData = `Ticket-${ticket.id}`;
    }
    const qrCodeHtml = printSettings.showQrCode
      ? `
        <div class="qr-col">
            ${printSettings.qrTitle ? `<div class="qr-label">${printSettings.qrTitle}</div>` : ""}
            <div class="qr-wrapper">
                ${generateFastQrSvg(qrData, 130)}
            </div>
            ${taxEnabled ? '<div class="vat-badge">فاتورة ضريبية مبسطة</div>' : ""}
        </div>`
      : "";

    const receiptDisplayTitle = taxEnabled
      ? "فاتورة ضريبية مبسطة"
      : printSettings.receiptTitle || "إيصال استلام تذكرة صيانة";

    const ticketStatusLabel = 
      ticket.status === "PENDING" ? "تحت الفحص والانتظار" :
      ticket.status === "WAITING_APPROVAL" ? "في انتظار الموافقة" :
      ticket.status === "REPAIRING" ? "قيد الإصلاح الفني" :
      ticket.status === "COMPLETED" ? "جاهز للاستلام" :
      ticket.status === "DELIVERED" ? "تم التسليم للعميل" :
      ticket.status === "COMPANY_INSPECTION" ? "كشف وإصلاح من الشركة" :
      (ticket.status === "COMPANY_CANCELLED_RECEIVING" || cleanStatusText(ticket.status) === "تم الغاء الاصلاح من الشركة وجاري الاستلام" || cleanStatusText(ticket.status) === "تم إلغاء الإصلاح من الشركة وجاري الاستلام") ? "تم إلغاء الإصلاح من الشركة وجاري الاستلام" :
      ticket.status === "CANCELLED" ? "ملغية" : "مفتوحة";

    const html = `
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <title>إيصال تذكرة #${ticket.id}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
            <script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js" defer></script>
            <style>
                *, *::before, *::after {
                    box-sizing: border-box;
                }
                body { 
                    font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, Roboto, sans-serif; 
                    margin: 0; 
                    padding: 0; 
                    color: #0f172a; 
                    background: #f1f5f9; 
                    display: flex;
                    flex-direction: column;
                    justify-content: flex-start;
                    align-items: center;
                    min-height: 100vh;
                    -webkit-print-color-adjust: exact !important;
                    print-color-adjust: exact !important;
                }
                
                /* TOP FLOATING ACTION BAR */
                .print-button-container {
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    background: rgba(255, 255, 255, 0.95);
                    backdrop-filter: blur(8px);
                    border-bottom: 1px solid #e2e8f0;
                    padding: 14px 20px;
                    z-index: 9999;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    gap: 16px;
                    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05);
                }
                .modern-print-btn {
                    box-sizing: border-box;
                    height: 44px;
                    background: #4f46e5;
                    color: white;
                    border: none;
                    padding: 0 22px;
                    border-radius: 12px;
                    font-family: 'Tajawal', sans-serif;
                    font-weight: 700;
                    font-size: 14px;
                    line-height: 1;
                    cursor: pointer;
                    box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);
                    transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    text-decoration: none;
                    white-space: nowrap;
                }
                .modern-print-btn svg {
                    width: 18px;
                    height: 18px;
                    flex-shrink: 0;
                }
                .modern-print-btn:hover {
                    background: #4338ca;
                    transform: translateY(-2px);
                    box-shadow: 0 6px 16px rgba(79, 70, 229, 0.4);
                }
                .modern-print-btn.pdf-btn {
                    background: #0f172a;
                    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.3);
                }
                .modern-print-btn.pdf-btn:hover {
                    background: #1e293b;
                    transform: translateY(-2px);
                    box-shadow: 0 6px 16px rgba(15, 23, 42, 0.4);
                }
                .modern-print-btn.whatsapp-btn {
                    background: #25D366;
                    color: white;
                    box-shadow: 0 4px 14px rgba(37, 211, 102, 0.4);
                }
                .modern-print-btn.whatsapp-btn:hover {
                    background: #1ebe5d;
                    transform: translateY(-2px);
                    box-shadow: 0 6px 18px rgba(37, 211, 102, 0.5);
                }

                /* WHATSAPP SHARING MODAL */
                .wa-modal-backdrop {
                    position: fixed;
                    inset: 0;
                    background: rgba(15, 23, 42, 0.7);
                    backdrop-filter: blur(6px);
                    z-index: 10001;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 16px;
                    animation: waFadeIn 0.2s ease-out;
                }
                .wa-modal-box {
                    background: #ffffff;
                    width: 100%;
                    max-width: 520px;
                    border-radius: 20px;
                    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.35);
                    overflow: hidden;
                    border: 1px solid #e2e8f0;
                    font-family: 'Tajawal', sans-serif;
                    animation: waSlideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1);
                    text-align: right;
                }
                .wa-modal-header {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    padding: 16px 20px;
                    border-bottom: 1px solid #f1f5f9;
                    background: #fafafa;
                }
                .wa-modal-title-row {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                }
                .wa-icon-circle {
                    width: 42px;
                    height: 42px;
                    border-radius: 12px;
                    background: #25D366;
                    color: white;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    box-shadow: 0 4px 10px rgba(37, 211, 102, 0.3);
                    flex-shrink: 0;
                }
                .wa-close-x {
                    background: transparent;
                    border: none;
                    font-size: 26px;
                    color: #94a3b8;
                    cursor: pointer;
                    padding: 0;
                    line-height: 1;
                    width: 32px;
                    height: 32px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 8px;
                    transition: all 0.2s;
                }
                .wa-close-x:hover {
                    color: #0f172a;
                    background: #f1f5f9;
                }
                .wa-modal-body {
                    padding: 20px;
                }
                .wa-info-card {
                    background: #f8fafc;
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    padding: 12px 16px;
                    margin-bottom: 14px;
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .wa-info-row {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    font-size: 13px;
                }
                .wa-info-label {
                    color: #64748b;
                    font-weight: 700;
                }
                .wa-info-value {
                    color: #0f172a;
                    font-weight: 800;
                }
                .wa-status-box {
                    display: flex;
                    align-items: center;
                    gap: 10px;
                    padding: 12px 14px;
                    border-radius: 12px;
                    font-size: 13px;
                    font-weight: 700;
                    margin-bottom: 14px;
                    transition: all 0.2s;
                }
                .wa-status-box.status-loading {
                    background: #eff6ff;
                    color: #1e40af;
                    border: 1px solid #bfdbfe;
                }
                .wa-status-box.status-success {
                    background: #ecfdf5;
                    color: #065f46;
                    border: 1px solid #a7f3d0;
                }
                .wa-status-box.status-error {
                    background: #fef2f2;
                    color: #991b1b;
                    border: 1px solid #fecaca;
                }
                .wa-spinner {
                    width: 18px;
                    height: 18px;
                    border: 2.5px solid #93c5fd;
                    border-top-color: #1d4ed8;
                    border-radius: 50%;
                    animation: waSpin 0.8s linear infinite;
                    flex-shrink: 0;
                }
                .wa-steps-box {
                    background: #f0fdf4;
                    border: 1px solid #bbf7d0;
                    border-radius: 14px;
                    padding: 12px 16px;
                    margin-bottom: 18px;
                }
                .wa-steps-title {
                    font-weight: 800;
                    font-size: 13px;
                    color: #166534;
                    margin-bottom: 6px;
                }
                .wa-steps-list {
                    margin: 0;
                    padding-right: 20px;
                    font-size: 12px;
                    color: #15803d;
                    line-height: 1.6;
                    font-weight: 600;
                }
                .wa-actions-wrapper {
                    display: flex;
                    flex-direction: column;
                    gap: 10px;
                }
                .wa-btn-primary {
                    width: 100%;
                    background: #25D366;
                    color: white;
                    border: none;
                    padding: 14px 20px;
                    border-radius: 14px;
                    font-size: 15px;
                    font-weight: 800;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 10px;
                    box-shadow: 0 4px 14px rgba(37, 211, 102, 0.4);
                    transition: all 0.2s;
                    text-decoration: none;
                    font-family: 'Tajawal', sans-serif;
                }
                .wa-btn-primary:hover {
                    background: #1ebe5d;
                    transform: translateY(-1px);
                    box-shadow: 0 6px 18px rgba(37, 211, 102, 0.5);
                }
                .wa-btn-secondary {
                    width: 100%;
                    background: #0f172a;
                    color: white;
                    border: none;
                    padding: 12px 20px;
                    border-radius: 14px;
                    font-size: 14px;
                    font-weight: 700;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 8px;
                    transition: all 0.2s;
                    font-family: 'Tajawal', sans-serif;
                }
                .wa-btn-secondary:hover {
                    background: #1e293b;
                }
                .wa-aux-buttons {
                    display: flex;
                    gap: 10px;
                    margin-top: 4px;
                }
                .wa-btn-ghost {
                    flex: 1;
                    background: #f1f5f9;
                    color: #475569;
                    border: 1px solid #e2e8f0;
                    padding: 10px 12px;
                    border-radius: 12px;
                    font-size: 12px;
                    font-weight: 700;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    transition: all 0.2s;
                    font-family: 'Tajawal', sans-serif;
                }
                .wa-btn-ghost:hover {
                    background: #e2e8f0;
                    color: #1e293b;
                }
                @keyframes waFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes waSlideUp {
                    from { transform: translateY(16px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
                @keyframes waSpin {
                    to { transform: rotate(360deg); }
                }
                @media (max-width: 720px) {
                    .print-button-container {
                        flex-wrap: wrap;
                        padding: 10px 14px;
                        gap: 8px;
                    }
                    .modern-print-btn {
                        padding: 8px 14px;
                        font-size: 12px;
                    }
                }
                .modern-print-btn.close-btn {
                    background: #f8fafc;
                    color: #475569;
                    border: 1px solid #cbd5e1;
                    box-shadow: none;
                }
                .modern-print-btn.close-btn:hover {
                    background: #edf2f7;
                    color: #1e293b;
                }
                
                /* MAIN RECEIPT CONTROLLER */
                .receipt-container { 
                    max-width: 820px; 
                    width: 102%;
                    margin: 90px auto 30px auto; 
                    background: #ffffff;
                    border-radius: 20px;
                    border: 1px solid #e2e8f0;
                    padding: 30px 35px; 
                    box-shadow: 0 15px 35px rgba(15, 23, 42, 0.08); 
                    position: relative;
                }
                
                /* PREMIUM DECORATIVE ELEMENT */
                .receipt-container::before {
                    content: '';
                    position: absolute;
                    top: 0;
                    left: 0;
                    right: 0;
                    height: 6px;
                    background: linear-gradient(90deg, #4f46e5, #0ea5e9, #6366f1);
                    border-top-left-radius: 20px;
                    border-top-right-radius: 20px;
                }
                
                /* HIGH-Tech HEADER */
                .premium-hdr {
                    display: flex;
                    justify-content: space-between;
                    align-items: flex-start;
                    border-bottom: 2px solid #f1f5f9;
                    padding-bottom: 24px;
                    margin-bottom: 24px;
                    gap: 20px;
                }
                
                .header-right {
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    gap: 6px;
                }
                
                .header-text-custom { 
                    font-size: 13px; 
                    font-weight: 800; 
                    color: #4f46e5; 
                    letter-spacing: 0.5px;
                    text-transform: uppercase;
                    margin-bottom: 4px;
                }
                .logo-container {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    margin-bottom: 6px;
                }
                .logo-img { 
                    max-width: ${logoWidth}px; 
                    max-height: 80px; 
                    object-fit: contain;
                }
                .store-name { 
                    font-size: 26px; 
                    font-weight: 900; 
                    color: #0f172a; 
                    margin: 0;
                    letter-spacing: -0.5px;
                }
                .store-meta-details {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                    font-size: 13px;
                    color: #475569;
                    font-weight: 500;
                }
                .store-meta-item {
                    display: flex;
                    align-items: center;
                    gap: 6px;
                }
                .store-meta-item svg {
                    color: #64748b;
                }
                .store-vat-no {
                    font-weight: 700;
                    color: #0f172a;
                    background: #f1f5f9;
                    padding: 2px 8px;
                    border-radius: 6px;
                    font-size: 11.5px;
                    display: inline-block;
                    margin-top: 3px;
                    width: fit-content;
                }

                .header-left {
                    text-align: left;
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    justify-content: space-between;
                    min-height: 120px;
                }
                
                .doc-type-badge {
                    background: #e0e7ff;
                    color: #4f46e5;
                    font-weight: 800;
                    font-size: 14px;
                    padding: 8px 16px;
                    border-radius: 10px;
                    margin-bottom: 12px;
                    display: inline-flex;
                    align-items: center;
                    gap: 6px;
                    border: 1px solid #c7d2fe;
                }
                
                .ticket-tracker {
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                }
                .ticket-id { 
                    font-family: monospace; 
                    font-size: 26px; 
                    font-weight: 950; 
                    color: #0f172a; 
                    margin: 0;
                    letter-spacing: 1px;
                }
                .ticket-date {
                    font-size: 12px;
                    color: #64748b;
                    font-weight: 600;
                    margin-top: 2px;
                }

                /* GRID CARDS LAYOUT */
                .info-grid { 
                    display: grid; 
                    grid-template-columns: 1fr 1fr; 
                    gap: 20px; 
                    margin-bottom: 24px;
                }
                .card {
                    background: #ffffff;
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    overflow: hidden;
                    box-shadow: 0 1px 3px rgba(0,0,0,0.02);
                }
                .card-header {
                    background: #f8fafc;
                    border-bottom: 1px solid #e2e8f0;
                    padding: 10px 16px;
                    font-size: 13.5px;
                    font-weight: 800;
                    color: #334155;
                    display: flex;
                    align-items: center;
                    gap: 8px;
                }
                .icon-accent {
                    color: #4f46e5;
                }
                .card-body {
                    padding: 12px 16px;
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                }
                .info-row { 
                    display: flex; 
                    justify-content: space-between; 
                    align-items: center;
                    font-size: 13px; 
                    padding-bottom: 4px;
                    border-bottom: 1px dashed #f1f5f9;
                }
                .info-row:last-child {
                    border-bottom: none;
                    padding-bottom: 0;
                }
                .label { 
                    color: #64748b; 
                    font-weight: 700;
                }
                .value { 
                    color: #1e293b; 
                    font-weight: bold;
                    text-align: left;
                }
                .value.semibold {
                    font-weight: 800;
                    color: #0284c7;
                }
                .value.highlight-text {
                    background: #f0fdf4;
                    color: #15803d;
                    padding: 2px 8px;
                    border-radius: 6px;
                    font-size: 11px;
                }
                .phone-value {
                    font-weight: 700;
                    color: #0f172a;
                    font-family: monospace;
                    letter-spacing: 0.5px;
                }

                /* ISSUE DISPLAY BOX */
                .problem-box {
                    background: #fffbfa;
                    border: 1px dashed #fecdd3;
                    border-radius: 12px;
                    padding: 12px 16px;
                    margin-bottom: 24px;
                }
                .problem-title {
                    font-size: 13px;
                    font-weight: 800;
                    color: #9f1239;
                    margin-bottom: 6px;
                    display: flex;
                    align-items: center;
                    gap: 6px;
                }
                .icon-warn {
                    color: #be123c;
                }
                .problem-desc {
                    font-size: 12.5px;
                    color: #4c1d95;
                    line-height: 1.6;
                    font-weight: 600;
                }

                /* MODERN DATA TABLE */
                .table-container {
                    margin-bottom: 24px;
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    overflow: hidden;
                }
                .table-title {
                    background: #f8fafc;
                    border-bottom: 1px solid #e2e8f0;
                    padding: 10px 16px;
                    font-size: 13px;
                    font-weight: 800;
                    color: #334155;
                }
                table { 
                    width: 100%; 
                    border-collapse: collapse; 
                    font-size: 12.5px;
                }
                th { 
                    background: #ffffff; 
                    color: #475569; 
                    font-weight: 800; 
                    padding: 10px 16px;
                    border-bottom: 2px solid #e2e8f0;
                }
                td { 
                    padding: 10px 16px; 
                    border-bottom: 1px solid #f1f5f9;
                    color: #1e293b;
                }
                tr:last-child td {
                    border-bottom: none;
                }
                tr:nth-child(even) {
                    background: #f8fafc;
                }

                /* BOTTOM COMPACT SECTION */
                .footer-grid {
                    display: grid;
                    grid-template-columns: 1.25fr 1fr;
                    gap: 24px;
                    align-items: stretch;
                }

                /* TERMS BOX */
                .terms-panel {
                    border: 1px solid #e2e8f0;
                    border-radius: 14px;
                    background: #fafafa;
                    padding: 14px 18px;
                    display: flex;
                    flex-direction: column;
                }
                .terms-title {
                    font-size: 13px;
                    font-weight: 800;
                    color: #1e293b;
                    border-bottom: 1px solid #e2e8f0;
                    padding-bottom: 6px;
                    margin-bottom: 8px;
                }
                .terms-body {
                    font-size: 10.5px;
                    color: #475569;
                    line-height: 1.5;
                    font-weight: 500;
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .term-line {
                    display: flex;
                    gap: 6px;
                    align-items: flex-start;
                }
                .term-line span:first-child {
                    color: #4f46e5;
                    font-weight: 900;
                }

                /* FINANCIAL & QR CODE BOX */
                .rhs-panel {
                    display: flex;
                    flex-direction: column;
                    gap: 12px;
                    justify-content: space-between;
                }
                
                .financial-box { 
                    background: #f8fafc; 
                    border: 1px solid #cbd5e1; 
                    border-radius: 12px; 
                    padding: 14px 16px; 
                }
                .fin-row { 
                    display: flex; 
                    justify-content: space-between; 
                    font-size: 11.5px; 
                    margin-bottom: 6px; 
                    color: #475569;
                    font-weight: 600;
                }
                .fin-row.discount {
                    color: #047857;
                    font-weight: 700;
                }
                .discount-number {
                    color: #047857;
                    background: #ecfdf5;
                    padding: 1px 7px;
                    border-radius: 6px;
                    font-weight: 800;
                }
                .fin-row.total { 
                    color: #0f172a;
                    font-size: 13px;
                    font-weight: 800;
                }
                .total-number {
                    color: #4f46e5;
                    font-size: 14px;
                }
                .fin-divider { 
                    border-top: 1px solid #cbd5e1; 
                    margin: 8px 0; 
                }
                .fin-row.due { 
                    font-size: 13px;
                    font-weight: 800;
                    margin-bottom: 0;
                }
                .due-number {
                    font-size: 15px;
                    padding: 2px 8px;
                    border-radius: 6px;
                }
                .due-number.red-debt {
                    color: #ef4444;
                    background: #fef2f2;
                }
                .due-number.green-paid {
                    color: #22c55e;
                    background: #f0fdf4;
                }

                /* QR WRAPPER CONSOLE */
                .compact-footer-bottom {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    border: 1px solid #e2e8f0;
                    background: #ffffff;
                    border-radius: 12px;
                    padding: 8px 16px;
                }
                
                .qr-col {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    flex: 1;
                }
                .qr-wrapper {
                    padding: 2px;
                    border: 1.5px solid #0f172a;
                    border-radius: 8px;
                    background: #fff;
                    display: inline-flex;
                    align-items: center;
                    justify-content: center;
                }
                .qr-wrapper img {
                    display: block;
                }
                .qr-meta {
                    display: flex;
                    flex-direction: column;
                    gap: 4px;
                }
                .qr-label { 
                    font-size: 11px; 
                    font-weight: 800; 
                    color: #0f172a; 
                }
                .vat-badge { 
                    font-size: 9.5px; 
                    font-weight: 700; 
                    color: #4f46e5; 
                    background: #e0e7ff; 
                    padding: 2px 6px; 
                    border-radius: 4px;
                    width: fit-content;
                }

                .signature-box {
                    font-size: 11.5px;
                    color: #64748b;
                    font-weight: 700;
                    text-align: left;
                    border-right: 1px solid #e2e8f0;
                    padding-right: 16px;
                    display: flex;
                    flex-direction: column;
                    gap: 16px;
                }
                .sign-line {
                    height: 1px;
                    width: 100px;
                    border-bottom: 1.5px dashed #cbd5e1;
                    margin-top: 14px;
                }

                .footer-disclaimer { 
                    text-align: center; 
                    margin-top: 25px; 
                    font-size: 15px; 
                    font-weight: 800; 
                    color: #1e293b; 
                    border-top: 1.5px solid #e2e8f0;
                    padding-top: 16px;
                }

                /* PRINT ENHANCEMENT SUITE (STRICT SINGLE PAGE FLOW) */
                @media print {
                    body { 
                        padding: 10mm 15mm !important; 
                        margin: 0 !important; 
                        background: #ffffff !important; 
                    }
                    .receipt-container { 
                        border: none !important; 
                        box-shadow: none !important; 
                        padding: 0px 10px !important; 
                        max-width: 100% !important; 
                        width: 100% !important; 
                        margin: 0 !important; 
                        box-sizing: border-box !important;
                        page-break-inside: avoid !important;
                    }
                    .receipt-container::before {
                        display: none;
                    }
                    .print-button-container, #receiptToast, #whatsappShareModal { 
                        display: none !important; 
                    }
                    .premium-hdr {
                        padding-bottom: 12px !important;
                        margin-bottom: 16px !important;
                    }
                    .logo-img {
                        max-height: 60px !important;
                    }
                    .store-name {
                        font-size: 21px !important;
                    }
                    .ticket-id {
                        font-size: 20px !important;
                    }
                    .doc-type-badge {
                        padding: 4px 10px !important;
                        font-size: 11px !important;
                    }
                    .header-left {
                        min-height: auto !important;
                    }
                    .info-grid { 
                        gap: 12px !important; 
                        margin-bottom: 16px !important;
                    }
                    .card-header {
                        padding: 6px 12px !important;
                        font-size: 12px !important;
                    }
                    .card-body {
                        padding: 8px 12px !important;
                        gap: 4px !important;
                    }
                    .info-row {
                        font-size: 11.5px !important;
                    }
                    .problem-box {
                        padding: 8px 12px !important;
                        margin-bottom: 16px !important;
                    }
                    .problem-title {
                        font-size: 11.5px !important;
                        margin-bottom: 4px !important;
                    }
                    .problem-desc {
                        font-size: 11px !important;
                    }
                    .table-container {
                        margin-bottom: 16px !important;
                    }
                    .table-title {
                        padding: 6px 12px !important;
                        font-size: 11.5px !important;
                    }
                    th {
                        padding: 6px 12px !important;
                    }
                    td {
                        padding: 6px 12px !important;
                    }
                    .footer-grid {
                        gap: 16px !important;
                    }
                    .terms-panel {
                        padding: 10px 14px !important;
                    }
                    .terms-body {
                        font-size: 9.5px !important;
                    }
                    .term-line {
                        gap: 4px !important;
                    }
                    .financial-box {
                        padding: 8px 12px !important;
                    }
                    .fin-row {
                        font-size: 10.5px !important;
                        margin-bottom: 4px !important;
                    }
                    .fin-row.total {
                        font-size: 11.5px !important;
                    }
                    .total-number {
                        font-size: 12.5px !important;
                    }
                    .fin-row.due {
                        font-size: 12px !important;
                    }
                    .due-number {
                        font-size: 13.5px !important;
                    }
                    .compact-footer-bottom {
                        padding: 6px 12px !important;
                    }
                    .qr-wrapper {
                        padding: 1px !important;
                    }
                    .qr-wrapper img {
                        width: 115px !important;
                        height: 115px !important;
                    }
                    .signature-box {
                        padding-right: 12px !important;
                        gap: 10px !important;
                        font-size: 10.5px !important;
                    }
                    .sign-line {
                        width: 80px !important;
                        margin-top: 6px !important;
                    }
                    .footer-disclaimer {
                        margin-top: 15px !important;
                        padding-top: 10px !important;
                        font-size: 14px !important;
                        font-weight: 800 !important;
                        color: #000000 !important;
                    }
                    @page { 
                        margin: 0 !important; 
                        size: A4 portrait !important; 
                    }
                }
            </style>
        </head>
        <body>
            <div class="print-button-container">
                <button class="modern-print-btn" onclick="window.print()">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z"/></svg>
                    طباعة الإيصال
                </button>
                <button class="modern-print-btn pdf-btn" id="downloadPdfBtn" onclick="downloadReceiptPdf()">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                    <span id="downloadPdfText">تحميل إيصال PDF</span>
                </button>
                <button class="modern-print-btn whatsapp-btn" id="sendWhatsAppBtn" onclick="shareReceiptPdfWhatsApp()">
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                        <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c4.56 0 8.25 3.69 8.25 8.24 0 2.2-.86 4.28-2.42 5.84-1.56 1.56-3.64 2.42-5.84 2.42-1.46 0-2.88-.39-4.13-1.12l-.3-.18-3.08.81.82-3-.19-.31a8.217 8.217 0 0 1-1.25-4.45c0-4.55 3.69-8.25 8.14-8.25m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.24-.75-.67-1.25-1.49-1.4-1.74-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.02 2.6.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29z"/>
                    </svg>
                    <span id="sendWhatsAppText">إرسال ملف PDF واتساب</span>
                </button>
                <button class="modern-print-btn close-btn" onclick="window.close()">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    <span>إغلاق المعاينة</span>
                </button>
            </div>

            <div class="receipt-container">
                <!-- HIGH END HEADER -->
                <div class="premium-hdr">
                    <div class="header-right">
                        ${printSettings.headerText ? `<div class="header-text-custom">${printSettings.headerText}</div>` : ""}
                        <div class="logo-container">
                            ${logoImgHtml}
                            ${storeNameHtml}
                        </div>
                        <div class="store-meta-details">
                            <div class="store-meta-item">
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                                <span>${currentSettings.address}</span>
                            </div>
                            <div class="store-meta-item" dir="ltr" style="justify-content: flex-end;">
                                <span>${currentSettings.phone}</span>
                                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="margin-left: 2px;"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"></rect><path d="M12 18h.01"></path></svg>
                            </div>
                            ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<div class="store-vat-no">الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</div>` : ""}
                        </div>
                    </div>
                    
                    <div class="header-left">
                        <div class="doc-type-badge">
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                               <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z"></path>
                               <path d="m9 12 2 2 4-4"></path>
                            </svg>
                            <span>${receiptDisplayTitle}</span>
                        </div>
                        <div class="ticket-tracker">
                            <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase;">رقـم التـذكرة</div>
                            <h2 class="ticket-id">#${ticket.id}</h2>
                            <div class="ticket-date">${new Date(ticket.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}</div>
                            <div style="font-size: 10px; font-weight: 800; color: #4f46e5; background: #e0e7ff; margin-top: 6px; padding: 2px 8px; border-radius: 6px; width: fit-content; text-align: center;">الحالة: ${ticketStatusLabel}</div>
                        </div>
                    </div>
                </div>

                <!-- MAIN SECTIONS -->
                <div class="info-grid">
                    ${customerCardHtml}
                    ${deviceCardHtml}
                </div>

                ${problemHtml}
                ${partsTableHtml}

                <!-- LOWER LAYOUT -->
                <div class="footer-grid">
                    <div class="terms-panel">
                        <div class="terms-title">شروط وأحكام الخدمة والضمان للعميل</div>
                        <div class="terms-body">
                            ${termsLines || '<div class="term-line"><span>•</span> <span>الرجاء الاحتفاظ بهذا الإيصال للمطالبة بالجهاز بعد إتمام الإصلاح.</span></div>'}
                        </div>
                    </div>
                    
                    <div class="rhs-panel">
                        ${financialSectionHtml}
                        
                        ${printSettings.showQrCode ? `
                        <div class="compact-footer-bottom">
                            ${qrCodeHtml}
                        </div>
                        ` : ""}
                    </div>
                </div>

                <!-- SYSTEM SLOGAN -->
                <div class="footer-disclaimer">
                    <span>${printSettings.footerText || "نشكركم لثقتكم بنا واختياركم لمركزنا"}</span>
                </div>
            </div>

            <!-- WHATSAPP SHARE MODAL -->
            <div id="whatsappShareModal" class="wa-modal-backdrop" style="display: none;">
                <div class="wa-modal-box">
                    <div class="wa-modal-header">
                        <div class="wa-modal-title-row">
                            <div class="wa-icon-circle">
                                <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                                    <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c4.56 0 8.25 3.69 8.25 8.24 0 2.2-.86 4.28-2.42 5.84-1.56 1.56-3.64 2.42-5.84 2.42-1.46 0-2.88-.39-4.13-1.12l-.3-.18-3.08.81.82-3-.19-.31a8.217 8.217 0 0 1-1.25-4.45c0-4.55 3.69-8.25 8.14-8.25m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.24-.75-.67-1.25-1.49-1.4-1.74-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.02 2.6.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29z"/>
                                </svg>
                            </div>
                            <div>
                                <h3 style="margin: 0; font-size: 16px; font-weight: 800; color: #0f172a;">إرسال ملف إيصال الـ PDF عبر واتساب</h3>
                                <p style="margin: 2px 0 0 0; font-size: 12px; color: #64748b;">مشاركة رسمية وتلقائية لإيصال الصيانة مع العميل</p>
                            </div>
                        </div>
                        <button class="wa-close-x" onclick="closeWhatsAppModal()" title="إغلاق">&times;</button>
                    </div>

                    <div class="wa-modal-body">
                        <!-- Customer summary -->
                        <div class="wa-info-card">
                            <div class="wa-info-row">
                                <span class="wa-info-label">👤 اسم العميل:</span>
                                <span class="wa-info-value">${ticket.customerName}</span>
                            </div>
                            <div class="wa-info-row">
                                <span class="wa-info-label">📱 هاتف العميل:</span>
                                <span class="wa-info-value" dir="ltr">${cleanCustomerPhone || ticket.customerPhone || 'غير محدد'}</span>
                            </div>
                            <div class="wa-info-row">
                                <span class="wa-info-label">🎫 رقم التذكرة:</span>
                                <span class="wa-info-value">#${ticket.id} (${ticket.deviceBrand || ''} ${ticket.deviceModel || ''})</span>
                            </div>
                            <div class="wa-info-row">
                                <span class="wa-info-label">📄 ملف الإيصال:</span>
                                <span class="wa-info-value" id="waPdfFileName" style="color: #0369a1; font-weight: 700;">إيصال-صيانة-${ticket.id}.pdf</span>
                            </div>
                        </div>

                        <!-- Status Box -->
                        <div id="waStatusBox" class="wa-status-box status-loading">
                            <div class="wa-spinner" id="waSpinner"></div>
                            <span id="waStatusText">جاري إنشاء وتنزيل ملف إيصال الـ PDF على جهازك... ⏳</span>
                        </div>

                        <!-- Steps instructions -->
                        <div class="wa-steps-box">
                            <div class="wa-steps-title">📌 طريقة إرسال ملف الإيصال للعميل:</div>
                            <ol class="wa-steps-list">
                                <li>يتم حفظ وتحميل ملف الـ PDF تلقائياً في جهازك (مجلد التنزيلات Downloads).</li>
                                <li>اضغط على الزر الأخضر أدناه لفتح محادثة واتساب المباشرة مع العميل.</li>
                                <li>في واتساب، اضغط على أيقونة الإرفاق (📎) ثم اختر <strong>مستند (Document)</strong> وحدد ملف الإيصال وأرسله فوراً!</li>
                            </ol>
                        </div>

                        <!-- Actions -->
                        <div class="wa-actions-wrapper">
                            <button id="waOpenChatBtn" class="wa-btn-primary" onclick="proceedToWhatsAppChat()">
                                <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
                                    <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c4.56 0 8.25 3.69 8.25 8.24 0 2.2-.86 4.28-2.42 5.84-1.56 1.56-3.64 2.42-5.84 2.42-1.46 0-2.88-.39-4.13-1.12l-.3-.18-3.08.81.82-3-.19-.31a8.217 8.217 0 0 1-1.25-4.45c0-4.55 3.69-8.25 8.14-8.25m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.24-.75-.67-1.25-1.49-1.4-1.74-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.02 2.6.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29z"/>
                                </svg>
                                <span>فتح محادثة واتساب للعميل وإرفاق الملف 📎</span>
                            </button>

                            <button id="waMobileShareBtn" class="wa-btn-secondary" style="display: none;" onclick="triggerNativeSharePdf()">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                                    <circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle>
                                    <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
                                </svg>
                                <span>مشاركة ملف الـ PDF مباشرة (للهواتف والأجهزة اللوحية) 📱</span>
                            </button>

                            <div class="wa-aux-buttons">
                                <button class="wa-btn-ghost" onclick="copyReceiptTextMessage()">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"></rect><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"></path></svg>
                                    <span id="copyMsgBtnText">نسخ نص الإيصال</span>
                                </button>
                                <button class="wa-btn-ghost" onclick="reDownloadPdf()">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                                    <span>إعادة تنزيل الـ PDF</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- TOAST FEEDBACK NOTIFICATION -->
            <div id="receiptToast" style="display: none; position: fixed; top: 75px; z-index: 10000; background: #0f172a; color: #ffffff; padding: 12px 24px; border-radius: 14px; box-shadow: 0 10px 25px rgba(0,0,0,0.25); font-size: 13px; font-weight: 700; align-items: center; gap: 10px; border: 1px solid #334155; max-width: 90%; text-align: center;"></div>

            <script>
                const customerPhone = '${cleanCustomerPhone}';
                const ticketId = '${ticket.id}';
                const customerName = ${JSON.stringify(ticket.customerName || '')};
                const deviceModel = ${JSON.stringify(ticket.deviceModel || '')};
                const storeName = ${JSON.stringify(currentSettings.name || 'مركز الصيانة')};
                const waMessage = ${JSON.stringify(defaultWhatsAppMessage)};
                const pdfFileName = 'إيصال-صيانة-' + ticketId + '.pdf';

                let cachedPdfBlob = null;
                let cachedPdfFile = null;
                let toastTimer = null;

                function showToast(msg, isSuccess, duration = 8000) {
                    const toast = document.getElementById('receiptToast');
                    if (!toast) return;
                    toast.style.display = 'flex';
                    toast.style.background = isSuccess ? '#065f46' : '#1e293b';
                    toast.style.borderColor = isSuccess ? '#10b981' : '#475569';
                    toast.innerHTML = msg;
                    if (toastTimer) clearTimeout(toastTimer);
                    toastTimer = setTimeout(() => {
                        toast.style.display = 'none';
                    }, duration);
                }

                function triggerBlobDownload(blob, filename) {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    setTimeout(() => {
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                    }, 1500);
                }

                async function preparePdfFile(autoSave = true) {
                    if (cachedPdfFile && cachedPdfBlob) {
                        if (autoSave) {
                            triggerBlobDownload(cachedPdfBlob, pdfFileName);
                        }
                        return { blob: cachedPdfBlob, file: cachedPdfFile };
                    }

                    const element = document.querySelector('.receipt-container');
                    const opt = {
                        margin: [6, 6, 6, 6],
                        filename: pdfFileName,
                        image: { type: 'jpeg', quality: 0.98 },
                        html2canvas: { scale: 2, useCORS: true, logging: false },
                        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
                    };

                    let waitCount = 0;
                    while (typeof html2pdf === 'undefined' && waitCount < 30) {
                        await new Promise(r => setTimeout(r, 100));
                        waitCount++;
                    }
                    if (typeof html2pdf === 'undefined') {
                        throw new Error('مكتبة html2pdf غير متوفرة');
                    }

                    let blob = null;
                    try {
                        const worker = html2pdf().set(opt).from(element);
                        blob = await worker.output('blob');
                    } catch (e1) {
                        try {
                            blob = await html2pdf().from(element).set(opt).toPdf().get('pdf').then(p => p.output('blob'));
                        } catch(e2) {
                            console.warn('Fallback blob extraction failed', e2);
                        }
                    }

                    if (autoSave) {
                        try {
                            await html2pdf().set(opt).from(element).save();
                        } catch(e) {
                            if (blob) triggerBlobDownload(blob, pdfFileName);
                        }
                    }

                    if (blob) {
                        cachedPdfBlob = blob;
                        cachedPdfFile = new File([blob], pdfFileName, { type: 'application/pdf' });
                        return { blob, file: cachedPdfFile };
                    }

                    return { blob: null, file: null };
                }

                async function downloadReceiptPdf() {
                    const btn = document.getElementById('downloadPdfBtn');
                    const textSpan = document.getElementById('downloadPdfText');
                    const originalText = textSpan.innerText;

                    try {
                        textSpan.innerText = 'جاري التحميل... ⏳';
                        btn.style.opacity = '0.7';
                        btn.style.pointerEvents = 'none';

                        await preparePdfFile(true);
                        showToast('✅ تم تحميل ملف إيصال الـ PDF بنجاح على جهازك! <button onclick="shareReceiptPdfWhatsApp()" style="margin-right: 12px; background: #25D366; color: white; border: none; padding: 5px 14px; border-radius: 8px; font-weight: 800; cursor: pointer; font-size: 12px; font-family: inherit;">إرسال ملف الـ PDF واتساب 💬</button>', true, 12000);
                    } catch (err) {
                        console.error('PDF error:', err);
                        window.print();
                    } finally {
                        textSpan.innerText = originalText;
                        btn.style.opacity = '1';
                        btn.style.pointerEvents = 'auto';
                    }
                }

                async function shareReceiptPdfWhatsApp() {
                    if (!customerPhone) {
                        alert('تنبيه: لا يوجد رقم هاتف مسجل للعميل في هذه التذكرة. يمكنك تنزيل ملف الـ PDF كإيصال وإرساله يدوياً.');
                        return;
                    }

                    // Open the modal immediately so the user sees the guidance
                    const modal = document.getElementById('whatsappShareModal');
                    if (modal) modal.style.display = 'flex';

                    const statusBox = document.getElementById('waStatusBox');
                    const statusText = document.getElementById('waStatusText');
                    const spinner = document.getElementById('waSpinner');
                    const mobileShareBtn = document.getElementById('waMobileShareBtn');

                    if (statusBox) statusBox.className = 'wa-status-box status-loading';
                    if (spinner) spinner.style.display = 'block';
                    if (statusText) statusText.innerText = 'جاري إنشاء وتنزيل ملف إيصال الـ PDF على جهازك... ⏳';

                    try {
                        const { blob, file } = await preparePdfFile(true);

                        if (statusBox) statusBox.className = 'wa-status-box status-success';
                        if (spinner) spinner.style.display = 'none';
                        if (statusText) statusText.innerHTML = '✅ تم تنزيل وحفظ ملف الـ PDF بنجاح في جهازك (مجلد التنزيلات Downloads)!';

                        const canShareFiles = file && navigator.canShare && navigator.canShare({ files: [file] });
                        if (canShareFiles && mobileShareBtn) {
                            mobileShareBtn.style.display = 'flex';
                        } else if (mobileShareBtn) {
                            mobileShareBtn.style.display = 'none';
                        }
                    } catch (err) {
                        console.error('PDF prepare error:', err);
                        if (statusBox) statusBox.className = 'wa-status-box status-error';
                        if (spinner) spinner.style.display = 'none';
                        if (statusText) statusText.innerText = 'حدث تنبيه أثناء إعداد الملف، ولكن يمكنك متابعة محادثة واتساب وإرفاق الإيصال.';
                    }
                }

                async function triggerNativeSharePdf() {
                    if (cachedPdfFile && navigator.canShare && navigator.canShare({ files: [cachedPdfFile] })) {
                        try {
                            await navigator.share({
                                files: [cachedPdfFile],
                                title: 'إيصال صيانة #' + ticketId,
                                text: waMessage
                            });
                            showToast('✅ تم فتح مشاركة ملف الـ PDF عبر واتساب بنجاح', true);
                            closeWhatsAppModal();
                        } catch (err) {
                            if (err.name !== 'AbortError') {
                                proceedToWhatsAppChat();
                            }
                        }
                    } else {
                        proceedToWhatsAppChat();
                    }
                }

                function proceedToWhatsAppChat() {
                    const waUrl = 'https://wa.me/' + customerPhone + '?text=' + encodeURIComponent(waMessage);
                    window.open(waUrl, '_blank');
                    showToast('🚀 تم فتح محادثة واتساب مع العميل (' + customerName + ')! يرجى إرفاق ملف الـ PDF (📎) من مجلد التنزيلات.', true, 8000);
                }

                function copyReceiptTextMessage() {
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(waMessage).then(() => {
                            const btnText = document.getElementById('copyMsgBtnText');
                            if (btnText) {
                                const orig = btnText.innerText;
                                btnText.innerText = 'تم النسخ بنجاح! ✅';
                                setTimeout(() => { btnText.innerText = orig; }, 3000);
                            }
                        }).catch(() => {
                            showToast('لم يتمكن المتصفح من نسخ النص تلقائياً', false);
                        });
                    }
                }

                function reDownloadPdf() {
                    if (cachedPdfBlob) {
                        triggerBlobDownload(cachedPdfBlob, pdfFileName);
                        showToast('📥 تم بدء إعادة تنزيل ملف الـ PDF', true);
                    } else {
                        downloadReceiptPdf();
                    }
                }

                function closeWhatsAppModal() {
                    const modal = document.getElementById('whatsappShareModal');
                    if (modal) modal.style.display = 'none';
                }
            </script>
        </body>
        </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.title = `إيصال تذكرة #${ticket.id}`;
    printWindow.document.close();
  };

  // --- ACTIVATE TICKET RECEIPT PRINTING ---
  const handlePrintReceipt = (ticket: Ticket) => {
    const isThermal = storeSettings.printSettings?.paperSize === "THERMAL";
    const width = isThermal ? 450 : 900;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    let printWindow: Window | null = null;
    try {
      printWindow = window.open("", "_blank", `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
      if (!printWindow) {
        printWindow = window.open("", "_blank");
      }
    } catch {
      printWindow = null;
    }

    const currentSettings = storeSettings;
    const total = Number(ticket.costEstimate) || 0;
    const discount = Number(ticket.discount) || 0;
    const netTotal = Math.max(0, total - discount);
    const paid = Number(ticket.paidAmount) || 0;
    const remaining = calculateRemaining(total, discount, paid);

    const taxEnabled = currentSettings.taxSettings?.enabled;
    const taxRate = currentSettings.taxSettings?.taxRate || 15;
    let taxAmount = 0;
    let baseAmount = netTotal;
    if (taxEnabled) {
      taxAmount = netTotal - netTotal / (1 + taxRate / 100);
      baseAmount = netTotal - taxAmount;
    }

    const printSettings = currentSettings.printSettings || ({} as any);
    const primaryColorHex = "#000000";
    const primaryColorBg = "#ffffff";
    const isA4 = printSettings.paperSize === "A4";
    const logoWidth = printSettings.logoWidth || 120;

    const termsHtml = (currentSettings.termsAndConditions || "")
      .split("\n")
      .map((term) => `<div>${term}</div>`)
      .join("");
    const logoImgHtml = printSettings.showLogo
      ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
      : "";
    const storeNameHtml = printSettings.showStoreName
      ? `<div class="logo-text">${currentSettings.name || ""}</div>`
      : "";

    const customerSection = printSettings.showCustomerInfo
      ? `
        <div>
            <div class="section-title">بيانات العميل</div>
            <div class="info-row"><span class="label">العميل:</span><span class="value">${ticket.customerName}</span></div>
            <div class="info-row"><span class="label">رقم الهاتف:</span><span class="value" dir="ltr">${ticket.customerPhone}</span></div>
            ${ticket.additionalPhones && ticket.additionalPhones.length > 0 ? `<div class="info-row"><span class="label">هواتف إضافية:</span><span class="value" dir="ltr">${ticket.additionalPhones.join(' ، ')}</span></div>` : ''}
        </div>`
      : "";

    const deviceSection = printSettings.showDeviceInfo
      ? `
        <div>
            <div class="section-title" style="margin-top: ${isA4 && printSettings.showCustomerInfo ? "20px" : "0"}">بيانات الجهاز</div>
            <div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType}</span></div>
            ${printSettings.showDeviceBrand && ticket.deviceBrand ? `<div class="info-row"><span class="label">الماركة:</span><span class="value">${ticket.deviceBrand}</span></div>` : ""}
            <div class="info-row"><span class="label">الموديل:</span><span class="value">${ticket.deviceModel}</span></div>
            ${printSettings.showAccessories && ticket.accessories && (Array.isArray(ticket.accessories) ? ticket.accessories.length > 0 : String(ticket.accessories).trim().length > 0) ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${(Array.isArray(ticket.accessories) ? ticket.accessories : typeof ticket.accessories === 'string' ? [ticket.accessories] : []).join("، ")}</span></div>` : ""}
        </div>`
      : "";

    const problemSection = printSettings.showProblemDescription
      ? `
        <div style="margin-top: 12px;">
            <div class="label" style="margin-bottom: 4px;">وصف المشكلة:</div>
            <div style="font-size: 13px; color: #000; background: #fff; border: 1px solid #000; padding: ${isA4 ? "10px" : "5px"}; border-radius: 4px; min-height: 40px;">${ticket.issueDescription}</div>
        </div>`
      : "";

    const partsTable =
      ticket.partsUsed && (Array.isArray(ticket.partsUsed) ? ticket.partsUsed.length > 0 : String(ticket.partsUsed).trim().length > 0)
        ? `
        <div style="margin-top: 15px;">
            <div class="label" style="margin-bottom: 8px;">قطع الغيار والخدمات:</div>
            <table style="width:100%; border-collapse:collapse; font-size:11px;">
                <thead>
                    <tr style="background:#eee;">
                        <th style="border:1px solid #000; padding:5px; text-align:right;">البيان</th>
                        <th style="border:1px solid #000; padding:5px; text-align:center;">الكمية</th>
                        <th style="border:1px solid #000; padding:5px; text-align:left;">السعر</th>
                    </tr>
                </thead>
                <tbody>
                    ${(Array.isArray(ticket.partsUsed) 
                        ? ticket.partsUsed 
                        : typeof ticket.partsUsed === 'string' 
                        ? [{ name: ticket.partsUsed, price: 0, quantity: 1, total: 0 }] 
                        : []
                      )
                      .map(
                        (p: any) => {
                          const pName = typeof p === 'string' ? p : p?.name || 'قطعة غيار';
                          const pQty = typeof p === 'string' ? 1 : (p?.quantity || 1);
                          const pTotal = typeof p === 'string' ? 0 : (p?.total ?? ((p?.price || 0) * (p?.quantity || 1)));
                          return `
                          <tr>
                              <td style="border:1px solid #000; padding:5px; text-align:right;">${pName}</td>
                              <td style="border:1px solid #000; padding:5px; text-align:center;">${pQty}</td>
                              <td style="border:1px solid #000; padding:5px; text-align:left;">${Number(pTotal).toFixed(2)}</td>
                          </tr>
                          `;
                        }
                      )
                      .join("")}
                </tbody>
            </table>
        </div>`
        : "";

    const financialSection = printSettings.showFinancials
      ? `
        <div>
            <div class="section-title">التفاصيل المالية</div>
            <div class="financial-box">
                ${
                  discount > 0
                    ? `
                    <div class="fin-row"><span>الإجمالي قبل الخصم:</span><span>${total.toFixed(2)} ر.س</span></div>
                    <div class="fin-row" style="font-weight: 700;"><span>الخصم:</span><span><bdi>-${discount.toFixed(2)}</bdi> ر.س</span></div>
                `
                    : ""
                }
                ${
                  taxEnabled
                    ? `
                    <div class="fin-row"><span>المبلغ (قبل الضريبة):</span><span>${baseAmount.toFixed(2)}</span></div>
                    <div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%):</span><span>${taxAmount.toFixed(2)}</span></div>
                `
                    : ""
                }
                <div class="fin-row total"><span>${discount > 0 ? "الصافي بعد الخصم" : "الإجمالي"} ${taxEnabled ? "(شامل الضريبة)" : ""}:</span><span>${netTotal.toFixed(2)} ر.س</span></div>
                <div style="margin: 8px 0; border-top: 1px dashed #000;"></div>
                <div class="fin-row"><span>المدفوع:</span><span>${paid.toFixed(2)} ر.س</span></div>
                <div class="fin-row total" style="color: #000"><span>المتبقي:</span><span>${remaining.toFixed(2)} ر.س</span></div>
            </div>
        </div>`
      : "";

    const mainContent = isA4
      ? `<div class="main-content" style="${!printSettings.showFinancials ? "display: block;" : ""}">
             <div>${customerSection}${printSettings.showCustomerInfo && printSettings.showDeviceInfo ? '<div class="divider"></div>' : ""}${deviceSection}${problemSection}${partsTable}</div>
             ${financialSection}
           </div>`
      : `<div class="main-content">${customerSection}${deviceSection}${problemSection}${partsTable}${printSettings.showFinancials ? '<div class="divider"></div>' : ""}${financialSection}</div>`;

    let qrData = printSettings.customQrLink ? printSettings.customQrLink.trim() : "";
    if (qrData) {
      qrData = qrData
        .replace(/{ticketId}/gi, ticket.id)
        .replace(/{id}/gi, ticket.id)
        .replace(/{customerPhone}/gi, ticket.customerPhone || "")
        .replace(/{customerName}/gi, encodeURIComponent(ticket.customerName || ""));
    } else {
      qrData = `Ticket-${ticket.id}`;
    }
    const qrTitleHtml = printSettings.qrTitle
      ? `<div style="font-size: 11px; font-weight: bold; color: #000; margin-bottom: 5px;">${printSettings.qrTitle}</div>`
      : "";
    const qrCodeHtml = printSettings.showQrCode
      ? `
        <div style="text-align: center; margin-top: 20px;">
            ${qrTitleHtml}
            <div style="display: inline-block; padding: 5px; border: 1px solid #000;">
                ${generateFastQrSvg(qrData, 100)}
            </div>
            ${taxEnabled ? '<div style="font-size: 9px; color: #000; margin-top: 2px;">فاتورة ضريبية مبسطة</div>' : ""}
        </div>`
      : "";

    const receiptDisplayTitle = taxEnabled
      ? "فاتورة ضريبية مبسطة"
      : printSettings.receiptTitle || "إيصال صيانة";

    const html = `
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <title>طباعة إيصال #${ticket.id}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com">
            <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
            <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
            <style>
                body { 
                    font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, Roboto, sans-serif; 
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
                .receipt-title { font-size: 16px; font-weight: 800; margin-bottom: 10px; color: #000; text-transform: uppercase; letter-spacing: 1px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; }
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
                .modern-print-btn.whatsapp-btn {
                    background: #16a34a;
                    color: white;
                    border: none;
                    box-shadow: 0 10px 25px -5px rgba(22, 163, 74, 0.4);
                }
                .modern-print-btn.whatsapp-btn:hover {
                    background: #15803d;
                    transform: translateY(-2px);
                    box-shadow: 0 14px 28px -5px rgba(22, 163, 74, 0.5);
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
                <button class="modern-print-btn whatsapp-btn" onclick="openReceiptWhatsAppDirect()">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>
                    <span>إرسال الإيصال واتساب</span>
                </button>
                <button class="modern-print-btn close-btn" onclick="if (window.parent && window.parent !== window) { window.parent.postMessage('close-receipt-preview', '*'); } window.close();">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    <span>إغلاق المعاينة</span>
                </button>
            </div>
            <div class="receipt-container">
                <div class="header">
                    ${printSettings.headerText ? `<div class="header-text-custom">${printSettings.headerText}</div>` : ""}
                    ${logoImgHtml}
                    ${storeNameHtml}
                    <div class="receipt-title">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                            <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"></path>
                            <path d="M16 8H8"></path>
                            <path d="M16 12H8"></path>
                            <path d="M13 16H8"></path>
                        </svg>
                        <span>${receiptDisplayTitle}</span>
                    </div>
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
                    ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<span class="vat-number">الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</span>` : ""}
                    <div class="store-date" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 800; font-size: ${isA4 ? "15px" : "12px"}; margin-top: 8px; color: #000; width: 100%;">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        <span>${new Date(ticket.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    </div>
                </div>
                <div class="ticket-id">#${ticket.id}</div>
                ${mainContent}
                ${qrCodeHtml}
                <div class="terms"><strong>شروط الخدمة:</strong><br>${termsHtml}</div>
                ${printSettings.footerText ? `<div class="footer-text">${printSettings.footerText}</div>` : ""}
                <div style="margin-top: 30px; text-align: center; font-size: 10px; color: #000;">.....</div>
            </div>

            <script>
                function openReceiptWhatsAppDirect() {
                    const phone = '${formatPhoneForWhatsApp(ticket.customerPhone || "")}';
                    const msg = ${JSON.stringify(formatWhatsAppMessage(currentSettings.whatsappTemplates?.receiptMessage || `*📋 إيصال استلام جهاز | {storeName}*\n\nأهلاً بك عميلنا العزيز {customerName} 👋\nنرفق لك تفاصيل إيصال الصيانة الخاص بجهازك:\n- رقم التذكرة: *#{ticketId}*\n- الجهاز: *{deviceBrand} {deviceModel}*\n- العطل: {issueDescription}\n- الإجمالي: {cost} ر.س\n- المدفوع: {paid} ر.س\n- *المتبقي:* *{remaining}* ر.س\n\nشكراً لاختياركم {storeName} 🌹`, ticket))};
                    if (!phone) {
                        alert('تنبيه: لا يوجد رقم هاتف مسجل للعميل في هذه التذكرة');
                        return;
                    }
                    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg), '_blank');
                }
            </script>
        </body>
        </html>
    `;

    if (printWindow) {
      try {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        return;
      } catch {
        // Fallback to in-app preview below
      }
    }
    setReceiptPreviewHtml(html);
  };

  // --- ACTIVATE TICKET MINI RECEIPT PRINTING (DEVICE & ACCESSORIES ONLY) ---
  const handlePrintMiniReceipt = (ticket: Ticket) => {
    const isThermal = storeSettings.printSettings?.paperSize === "THERMAL";
    const width = isThermal ? 450 : 900;
    const height = 850;
    const left = (window.screen.width - width) / 2;
    const top = (window.screen.height - height) / 2;
    let printWindow: Window | null = null;
    try {
      printWindow = window.open("", "_blank", `width=${width},height=${height},left=${left},top=${top},scrollbars=yes`);
      if (!printWindow) {
        printWindow = window.open("", "_blank");
      }
    } catch {
      printWindow = null;
    }

    const currentSettings = storeSettings;
    const total = Number(ticket.costEstimate) || 0;
    const discount = Number(ticket.discount) || 0;
    const netTotal = Math.max(0, total - discount);
    const paid = Number(ticket.paidAmount) || 0;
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
    const primaryColorHex = "#000000";
    const primaryColorBg = "#ffffff";
    const isA4 = printSettings.paperSize === "A4";
    const logoWidth = printSettings.logoWidth || 120;

    const statusInfo = getStatusInfo(ticket.status);
    const ticketStatusLabel = statusInfo.label;
    const ticketStatusColor = getStatusColorHex(statusInfo.color);

    const logoImgHtml = printSettings.showLogo
      ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
      : "";
    const storeNameHtml = printSettings.showStoreName
      ? `<div class="logo-text">${currentSettings.name}</div>`
      : "";

    const customerSection = printSettings.showCustomerInfo
      ? `
        <div>
            <div class="section-title">بيانات العميل</div>
            <div class="info-row"><span class="label">العميل:</span><span class="value">${ticket.customerName}</span></div>
            <div class="info-row"><span class="label">رقم الهاتف:</span><span class="value" dir="ltr">${ticket.customerPhone}</span></div>
        </div>`
      : "";

    const deviceSection = printSettings.showDeviceInfo
      ? `
        <div>
            <div class="section-title" style="margin-top: ${isA4 && printSettings.showCustomerInfo ? "20px" : "0"}">بيانات الجهاز والملحقات</div>
            <div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType}</span></div>
            ${printSettings.showDeviceBrand && ticket.deviceBrand ? `<div class="info-row"><span class="label">الماركة:</span><span class="value">${ticket.deviceBrand}</span></div>` : ""}
            <div class="info-row"><span class="label">الموديل:</span><span class="value">${ticket.deviceModel}</span></div>
            ${printSettings.showAccessories && ticket.accessories && (Array.isArray(ticket.accessories) ? ticket.accessories.length > 0 : String(ticket.accessories).trim().length > 0) ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${(Array.isArray(ticket.accessories) ? ticket.accessories : typeof ticket.accessories === 'string' ? [ticket.accessories] : []).join("، ")}</span></div>` : ""}
            <div class="info-row"><span class="label">حالة الجهاز:</span><span class="value" style="font-weight: 800; color: #000000; background: #f1f5f9; border: 1px solid #cbd5e1; padding: 3px 8px; border-radius: 4px; display: inline-block;">${ticketStatusLabel}</span></div>
        </div>`
      : "";

    const problemSection = printSettings.showProblemDescription
      ? `
        <div style="margin-top: 12px;">
            <div class="label" style="margin-bottom: 4px;">وصف المشكلة:</div>
            <div style="font-size: 13px; color: #000; background: #fff; border: 1px solid #000; padding: ${isA4 ? "10px" : "5px"}; border-radius: 4px; min-height: 40px;">${ticket.issueDescription}</div>
        </div>`
      : "";

    const partsTable =
      ticket.partsUsed && (Array.isArray(ticket.partsUsed) ? ticket.partsUsed.length > 0 : String(ticket.partsUsed).trim().length > 0)
        ? `
        <div style="margin-top: 15px;">
            <div class="label" style="margin-bottom: 8px;">قطع الغيار والخدمات:</div>
            <table style="width:100%; border-collapse:collapse; font-size:11px;">
                <thead>
                    <tr style="background:#eee;">
                        <th style="border:1px solid #000; padding:5px; text-align:right;">البيان</th>
                        <th style="border:1px solid #000; padding:5px; text-align:center;">الكمية</th>
                        <th style="border:1px solid #000; padding:5px; text-align:left;">السعر</th>
                    </tr>
                </thead>
                <tbody>
                    ${(Array.isArray(ticket.partsUsed) 
                        ? ticket.partsUsed 
                        : typeof ticket.partsUsed === 'string' 
                        ? [{ name: ticket.partsUsed, price: 0, quantity: 1, total: 0 }] 
                        : []
                      )
                      .map(
                        (p: any) => {
                          const pName = typeof p === 'string' ? p : p?.name || 'قطعة غيار';
                          const pQty = typeof p === 'string' ? 1 : (p?.quantity || 1);
                          const pTotal = typeof p === 'string' ? 0 : (p?.total ?? ((p?.price || 0) * (p?.quantity || 1)));
                          return `
                          <tr>
                              <td style="border:1px solid #000; padding:5px; text-align:right;">${pName}</td>
                              <td style="border:1px solid #000; padding:5px; text-align:center;">${pQty}</td>
                              <td style="border:1px solid #000; padding:5px; text-align:left;">${Number(pTotal).toFixed(2)}</td>
                          </tr>
                          `;
                        }
                      )
                      .join("")}
                </tbody>
            </table>
        </div>`
        : "";

    const financialSection = printSettings.showFinancials
      ? `
        <div>
            <div class="section-title">التفاصيل المالية</div>
            <div class="financial-box">
                ${
                  discount > 0
                    ? `
                    <div class="fin-row"><span>الإجمالي قبل الخصم:</span><span>${total.toFixed(2)} ر.س</span></div>
                    <div class="fin-row" style="font-weight: 700;"><span>الخصم:</span><span><bdi>-${discount.toFixed(2)}</bdi> ر.س</span></div>
                `
                    : ""
                }
                ${
                  taxEnabled
                    ? `
                    <div class="fin-row"><span>المبلغ (قبل الضريبة):</span><span>${baseAmount.toFixed(2)}</span></div>
                    <div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%):</span><span>${taxAmount.toFixed(2)}</span></div>
                `
                    : ""
                }
                <div class="fin-row total"><span>${discount > 0 ? "الصافي بعد الخصم" : "الإجمالي"} ${taxEnabled ? "(شامل الضريبة)" : ""}:</span><span>${netTotal.toFixed(2)} ر.س</span></div>
                <div style="margin: 8px 0; border-top: 1px dashed #000;"></div>
                <div class="fin-row"><span>المدفوع:</span><span>${paid.toFixed(2)} ر.س</span></div>
                <div class="fin-row total" style="color: #000"><span>المتبقي:</span><span>${remaining.toFixed(2)} ر.س</span></div>
            </div>
        </div>`
      : "";

    const mainContent = isA4
      ? `<div class="main-content" style="${!printSettings.showFinancials ? "display: block;" : ""}">
             <div>${customerSection}${printSettings.showCustomerInfo && printSettings.showDeviceInfo ? '<div class="divider"></div>' : ""}${deviceSection}${problemSection}${partsTable}</div>
             ${financialSection}
           </div>`
      : `<div class="main-content">${customerSection}${deviceSection}${problemSection}${partsTable}${printSettings.showFinancials ? '<div class="divider"></div>' : ""}${financialSection}</div>`;

    const receiptDisplayTitle = printSettings.receiptTitle || "إيصال صيانة مختصر";

    const html = `
        <!DOCTYPE html>
        <html lang="ar" dir="rtl">
        <head>
            <meta charset="UTF-8">
            <title>طباعة إيصال مختصر #${ticket.id}</title>
            <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">
            <style>
                body { 
                    font-family: 'Tajawal', sans-serif; 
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
                .receipt-title { font-size: 16px; font-weight: 800; margin-bottom: 10px; color: #000; text-transform: uppercase; letter-spacing: 1px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; }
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
                <button class="modern-print-btn close-btn" onclick="if (window.parent && window.parent !== window) { window.parent.postMessage('close-receipt-preview', '*'); } window.close();">
                    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                    <span>إغلاق المعاينة</span>
                </button>
            </div>
            <div class="receipt-container">
                <div class="header">
                    ${printSettings.headerText ? `<div class="header-text-custom">${printSettings.headerText}</div>` : ""}
                    ${logoImgHtml}
                    ${storeNameHtml}
                    <div class="receipt-title">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                            <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"></path>
                            <path d="M16 8H8"></path>
                            <path d="M16 12H8"></path>
                            <path d="M13 16H8"></path>
                        </svg>
                        <span>${receiptDisplayTitle}</span>
                    </div>
                    <div class="store-info">
                    ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<span class="vat-number">الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</span>` : ""}
                    <div class="store-date" style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; font-weight: 800; font-size: ${isA4 ? "15px" : "12px"}; margin-top: 8px; color: #000; width: 100%;">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="color: #000; flex-shrink: 0;">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        <span>${new Date(ticket.createdAt).toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                    </div>
                    </div>
                </div>
                <div class="ticket-id">#${ticket.id}</div>
                ${mainContent}
                <div style="margin-top: 20px; text-align: center; font-size: 10px; color: #000;">.....</div>
            </div>
        </body>
        </html>
    `;

    if (printWindow) {
      try {
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        return;
      } catch {
        // Fallback to in-app preview below
      }
    }
    setReceiptPreviewHtml(html);
  };

  return (
    <div className="space-y-6">
      {/* 
        --- DYNAMIC STATS BAR ---
      */}
      <div className="overflow-x-auto custom-scrollbar pb-2 mb-1 w-full">
        <div className="flex gap-2.5 sm:gap-3.5 min-w-max pb-1">
          {viewType === "delivered" ? (
            <>
              {/* All Delivered Tickets */}
              <div 
                onClick={() => setFilter("ALL")}
                className={`p-3.5 sm:p-4 rounded-2xl shadow-xs border cursor-pointer transition-all flex items-center justify-between min-w-[170px] sm:min-w-[200px] xl:min-w-[220px] ${
                  filter === "ALL" 
                    ? "bg-purple-50/70 dark:bg-purple-950/30 border-purple-300 dark:border-purple-700 ring-2 ring-purple-500/20" 
                    : "bg-white dark:bg-slate-800 border-gray-100 dark:border-slate-700/80 hover:border-purple-300"
                }`}
                title="عرض جميع تذاكر التسليم"
              >
                <div>
                  <span className="text-gray-400 dark:text-gray-400 text-[10px] font-black uppercase tracking-widest block">
                    إجمالي التذاكر المسلّمة
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-gray-800 dark:text-white mt-0.5">
                    {ticketStats.total}
                  </h3>
                </div>
                <div className="p-2.5 sm:p-3 bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 rounded-xl shadow-xs">
                  <PackageCheck size={20} />
                </div>
              </div>

              {/* Repaired Delivered Tickets */}
              <div 
                onClick={() => setFilter(filter === "DELIVERED_REPAIRED" ? "ALL" : "DELIVERED_REPAIRED")}
                className={`p-3.5 sm:p-4 rounded-2xl shadow-xs border cursor-pointer transition-all flex items-center justify-between min-w-[185px] sm:min-w-[215px] xl:min-w-[235px] ${
                  filter === "DELIVERED_REPAIRED"
                    ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600 ring-2 ring-emerald-500/30 shadow-md"
                    : "bg-white dark:bg-slate-800 border-gray-100 dark:border-slate-700/80 hover:border-emerald-300"
                }`}
                title="تصفية حسب التذاكر التي تم إصلاحها بنجاح"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase tracking-widest block">
                      تم الإصلاح بنجاح (مسلّم)
                    </span>
                    <Sparkles size={11} className="text-amber-500 animate-pulse" />
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {ticketStats.deliveredRepaired}
                  </h3>
                </div>
                <div className="p-2.5 sm:p-3 bg-emerald-500 text-white rounded-xl shadow-md shadow-emerald-500/20">
                  <CheckCircle2 size={20} strokeWidth={2.8} />
                </div>
              </div>

              {/* Cancelled Delivered Tickets */}
              <div 
                onClick={() => setFilter(filter === "DELIVERED_CANCELLED" ? "ALL" : "DELIVERED_CANCELLED")}
                className={`p-3.5 sm:p-4 rounded-2xl shadow-xs border cursor-pointer transition-all flex items-center justify-between min-w-[185px] sm:min-w-[215px] xl:min-w-[235px] ${
                  filter === "DELIVERED_CANCELLED"
                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-600 ring-2 ring-rose-500/30 shadow-md"
                    : "bg-white dark:bg-slate-800 border-gray-100 dark:border-slate-700/80 hover:border-rose-300"
                }`}
                title="تصفية حسب التذاكر الملغية (المسلّمة بدون إصلاح)"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-rose-700 dark:text-rose-400 text-[10px] font-black uppercase tracking-widest block">
                      ملغي / بدون إصلاح (مسلّم)
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-rose-600 dark:text-rose-400 mt-0.5">
                    {ticketStats.deliveredCancelled}
                  </h3>
                </div>
                <div className="p-2.5 sm:p-3 bg-rose-500 text-white rounded-xl shadow-md shadow-rose-500/20">
                  <XCircle size={20} strokeWidth={2.8} />
                </div>
              </div>
            </>
          ) : (
            <>
              {/* "All" Summary Card */}
              <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 flex items-center justify-between min-w-[160px] sm:min-w-[190px] xl:min-w-[210px] group hover:border-primary-500/60 transition-colors">
                <div>
                  <span className="text-gray-400 dark:text-gray-500 text-[10px] font-black uppercase tracking-widest block">
                    إجمالي التذاكر
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-gray-800 dark:text-white mt-0.5">
                    {ticketStats.total}
                  </h3>
                </div>
                <div className="p-2.5 sm:p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 rounded-xl group-hover:scale-105 transition-transform">
                  <List size={20} />
                </div>
              </div>

              {/* Dynamic Status Cards from Settings */}
              {dynamicStats.map((status, idx) => {
                const statusConf = getStatusConfig(status.key, storeSettings.ticketStatuses);
                const Icon = statusConf.icon;
                const cleanedLabel = cleanStatusText(status.label);

                return (
                  <div
                    key={status.key}
                    className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 flex items-center justify-between min-w-[150px] sm:min-w-[170px] xl:min-w-[185px] group hover:border-primary-500/60 transition-colors"
                  >
                    <div>
                      <span
                        className="text-gray-400 dark:text-gray-500 text-[10px] font-black uppercase tracking-widest truncate block max-w-[110px]"
                        title={cleanedLabel}
                      >
                        {cleanedLabel}
                      </span>
                      <h3
                        className={`text-2xl sm:text-3xl font-black mt-0.5 ${statusConf.colorClass}`}
                      >
                        {status.count}
                      </h3>
                    </div>
                    <div
                      className={`p-2.5 rounded-xl border group-hover:scale-105 transition-transform shadow-2xs ${statusConf.badgeClass}`}
                    >
                      <Icon size={19} className={`${statusConf.colorClass} animate-pulse`} />
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      {/* 
        --- FINANCIAL SUMMARY CARDS (إجمالي المبالغ المالية، المدفوع، والمتبقي) - ملائم ومعدل لشاشات العرض ---
      */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 lg:gap-4">
        {/* Card 1: Total Financial Amount */}
        <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 flex flex-col justify-between hover:border-blue-400/60 transition-all duration-200 group">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-2 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-xl shrink-0 group-hover:scale-105 transition-transform">
                  <Wallet size={18} />
                </div>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-300 truncate">
                  إجمالي المبالغ المالية
                </span>
              </div>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-100 dark:border-blue-800/40 shrink-0">
                {filteredTickets.length} تذكرة
              </span>
            </div>
            
            <div className="my-1.5 flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl xl:text-3xl font-black font-mono tracking-tight text-blue-600 dark:text-blue-400" dir="ltr">
                {financialStats.totalAmount.toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">ر.س</span>
            </div>
          </div>

          <div className="mt-1 pt-1.5 border-t border-gray-100 dark:border-slate-700/60">
            <div className="w-full bg-gray-100 dark:bg-slate-700/70 h-1.5 rounded-full overflow-hidden mb-1">
              <div className="h-full bg-blue-500 rounded-full" style={{ width: '100%' }}></div>
            </div>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 font-medium truncate">
              {filteredTickets.length !== tickets.length
                ? `وفق التصفية (${filteredTickets.length} من أصل ${tickets.length} تذكرة)`
                : `إجمالي فواتير الصيانة (${tickets.length} تذكرة)`}
            </p>
          </div>
        </div>

        {/* Card 2: Total Paid */}
        <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 flex flex-col justify-between hover:border-emerald-400/60 transition-all duration-200 group">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="p-2 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-xl shrink-0 group-hover:scale-105 transition-transform">
                  <CheckCircle2 size={18} />
                </div>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-300 truncate">
                  المبالغ المدفوعة (المحصل)
                </span>
              </div>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-800/40 shrink-0">
                {financialStats.collectionRate}% محصّل
              </span>
            </div>
            
            <div className="my-1.5 flex items-baseline gap-1.5 flex-wrap">
              <h3 className="text-xl sm:text-2xl xl:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-400" dir="ltr">
                {financialStats.totalPaid.toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">ر.س</span>
            </div>
          </div>

          <div className="mt-1 pt-1.5 border-t border-gray-100 dark:border-slate-700/60">
            <div className="w-full bg-gray-100 dark:bg-slate-700/70 h-1.5 rounded-full overflow-hidden mb-1">
              <div
                className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, financialStats.collectionRate))}%` }}
              ></div>
            </div>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold truncate">
              تم تحصيل {financialStats.collectionRate}% من إجمالي المبالغ
            </p>
          </div>
        </div>

        {/* Card 3: Total Remaining */}
        <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 flex flex-col justify-between hover:border-rose-400/60 transition-all duration-200 group">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`p-2 rounded-xl shrink-0 group-hover:scale-105 transition-transform ${
                    financialStats.totalRemaining > 0
                      ? "bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
                      : "bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  <Coins size={18} />
                </div>
                <span className="text-xs font-bold text-gray-600 dark:text-gray-300 truncate">
                  المبالغ المتبقية (المستحق)
                </span>
              </div>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full border shrink-0 ${
                  financialStats.totalRemaining > 0
                    ? "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 border-rose-100 dark:border-rose-800/40"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800/40"
                }`}
              >
                {financialStats.totalRemaining > 0 ? "مستحق السداد" : "مسدد بالكامل"}
              </span>
            </div>
            
            <div className="my-1.5 flex items-baseline gap-1.5 flex-wrap">
              <h3
                className={`text-xl sm:text-2xl xl:text-3xl font-black font-mono tracking-tight ${
                  financialStats.totalRemaining > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
                dir="ltr"
              >
                {financialStats.totalRemaining.toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h3>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">ر.س</span>
            </div>
          </div>

          <div className="mt-1 pt-1.5 border-t border-gray-100 dark:border-slate-700/60">
            <div className="w-full bg-gray-100 dark:bg-slate-700/70 h-1.5 rounded-full overflow-hidden mb-1">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  financialStats.totalRemaining > 0 ? "bg-rose-500" : "bg-emerald-500"
                }`}
                style={{
                  width: `${
                    financialStats.totalAmount > 0
                      ? Math.min(
                          100,
                          Math.round((financialStats.totalRemaining / financialStats.totalAmount) * 100)
                        )
                      : 0
                  }%`,
                }}
              ></div>
            </div>
            <p
              className={`text-[11px] font-bold truncate ${
                financialStats.totalRemaining > 0
                  ? "text-rose-500 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {financialStats.totalRemaining > 0
                ? `المتبقي: ${
                    financialStats.totalAmount > 0
                      ? Math.round((financialStats.totalRemaining / financialStats.totalAmount) * 100)
                      : 0
                  }% بانتظار التحصيل`
                : "تم تحصيل كافة المستحقات بالكامل ✓"}
            </p>
          </div>
        </div>
      </div>

      {/* --- RESPONSIVE CONTROL BAR (إدارة التذاكر، البحث، التصفية والإجراءات ملائم مع الشاشة) --- */}
      <div className="bg-white dark:bg-slate-800 p-3.5 sm:p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 space-y-3 sm:space-y-3.5">
        {/* Row 1: View Title, Stats Badge & Main Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2.5 sm:p-3 rounded-xl shrink-0 ${
                viewType === "active"
                  ? "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"
                  : viewType === "cancelled"
                    ? "bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400"
                    : viewType === "delivered_unpaid"
                      ? "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400"
                      : "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
              }`}
            >
              {viewType === "active" ? (
                <Wrench size={20} className="sm:w-[22px] sm:h-[22px]" />
              ) : viewType === "cancelled" ? (
                <ArchiveRestore size={20} className="sm:w-[22px] sm:h-[22px]" />
              ) : viewType === "delivered_unpaid" ? (
                <Wallet size={20} className="sm:w-[22px] sm:h-[22px]" />
              ) : (
                <Archive size={20} className="sm:w-[22px] sm:h-[22px]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-gray-800 dark:text-white leading-tight">
                  {viewType === "active"
                    ? "إدارة التذاكر"
                    : viewType === "cancelled"
                      ? "أرشيف (أجهزة ملغية)"
                      : viewType === "delivered_unpaid"
                        ? "قسم تم التسليم غير مدفوع"
                        : "الأرشيف (تم التسليم)"}
                </h2>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 border border-blue-100 dark:border-blue-800/40 shrink-0">
                  {filteredTickets.length} تذكرة
                </span>
                {viewType === "delivered" && (
                  <div className="flex items-center gap-1.5 mr-1">
                    <button
                      type="button"
                      onClick={() => setFilter(filter === "DELIVERED_REPAIRED" ? "ALL" : "DELIVERED_REPAIRED")}
                      className={`inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-lg border transition-all cursor-pointer ${
                        filter === "DELIVERED_REPAIRED"
                          ? "bg-emerald-600 text-white border-emerald-700 shadow-xs ring-2 ring-emerald-500/30"
                          : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60 hover:bg-emerald-100"
                      }`}
                      title="تصفية التذاكر المصلحة"
                    >
                      <CheckCircle2 size={12} className={filter === "DELIVERED_REPAIRED" ? "text-white" : "text-emerald-500"} />
                      <span>{ticketStats.deliveredRepaired} تم الإصلاح</span>
                      <Sparkles size={10} className={filter === "DELIVERED_REPAIRED" ? "text-amber-300" : "text-amber-500"} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setFilter(filter === "DELIVERED_CANCELLED" ? "ALL" : "DELIVERED_CANCELLED")}
                      className={`inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-lg border transition-all cursor-pointer ${
                        filter === "DELIVERED_CANCELLED"
                          ? "bg-rose-600 text-white border-rose-700 shadow-xs ring-2 ring-rose-500/30"
                          : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60 hover:bg-rose-100"
                      }`}
                      title="تصفية التذاكر الملغية"
                    >
                      <XCircle size={12} className={filter === "DELIVERED_CANCELLED" ? "text-white" : "text-rose-500"} />
                      <span>{ticketStats.deliveredCancelled} ملغي</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping"></span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top Quick Actions (New Ticket, Print, Shortcuts, View switcher) */}
          <div className="flex items-center gap-2 flex-wrap justify-between sm:justify-end w-full sm:w-auto">
            {/* View Mode Toggle: List / Grid */}
            <div className="flex bg-gray-100 dark:bg-slate-700/60 p-1 rounded-xl border border-gray-200 dark:border-slate-600 shrink-0">
              <button
                onClick={() => {
                  hasManuallyToggledViewRef.current = true;
                  setViewMode("list");
                }}
                className={`min-h-[36px] min-w-[38px] flex items-center justify-center p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer ${viewMode === "list" ? "bg-white dark:bg-slate-600 text-primary-600 dark:text-white shadow-xs font-bold" : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"}`}
                title="عرض جدول / قائمة"
                aria-label="عرض جدول"
              >
                <List size={18} />
              </button>
              <button
                onClick={() => {
                  hasManuallyToggledViewRef.current = true;
                  setViewMode("grid");
                }}
                className={`min-h-[36px] min-w-[38px] flex items-center justify-center p-1.5 sm:p-2 rounded-lg transition-all cursor-pointer ${viewMode === "grid" ? "bg-white dark:bg-slate-600 text-primary-600 dark:text-white shadow-xs font-bold" : "text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"}`}
                title="عرض بطاقات / شبكة"
                aria-label="عرض بطاقات"
              >
                <LayoutGrid size={18} />
              </button>
            </div>

            {/* Shortcuts Help (desktop only, hidden on mobile & touch iPad) */}
            {!deviceProfile.isMobile && !(deviceProfile.isIpad && deviceProfile.isTouch) && (
              <button
                onClick={() => onOpenShortcutsModal ? onOpenShortcutsModal() : setShowShortcutsLegend(true)}
                className="hidden lg:flex items-center justify-center gap-1.5 p-2 sm:p-2.5 bg-gray-50 dark:bg-slate-700/60 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-600 rounded-xl transition-all shadow-xs shrink-0 cursor-pointer group"
                title="اختصارات لوحة المفاتيح (Shift + ? أو F1)"
              >
                <Keyboard size={17} className="text-amber-500 group-hover:scale-110 transition-transform" />
                <span className="hidden sm:inline text-xs font-bold text-gray-700 dark:text-gray-300">الاختصارات</span>
                <kbd className="hidden md:inline-block text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400 bg-white dark:bg-slate-800 px-1.5 py-0.5 rounded border border-gray-200 dark:border-slate-600 shadow-2xs">F1</kbd>
              </button>
            )}

            {/* Print All */}
            <button
              onClick={handlePrintAllTickets}
              className="min-h-[42px] flex items-center justify-center gap-1.5 bg-gray-50 dark:bg-slate-700/60 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-200 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-slate-600 transition-all text-xs sm:text-sm font-bold shadow-xs shrink-0 cursor-pointer"
              title="طباعة السجل الحالي"
              aria-label="طباعة السجل"
            >
              <Printer size={17} className="text-purple-600" />
              <span className="hidden sm:inline">طباعة السجل</span>
            </button>

            {/* Manage Cancellation Reasons Button (in Cancelled Tickets Page) */}
            {viewType === "cancelled" && (
              <button
                type="button"
                onClick={() => setIsManageReasonsModalOpen(true)}
                className="min-h-[42px] flex items-center justify-center gap-1.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-all text-xs sm:text-sm font-bold shadow-xs shrink-0 cursor-pointer"
                title="إضافة وإدارة أسباب الإلغاء"
              >
                <MessageSquareWarning size={17} className="text-rose-600 dark:text-rose-400" />
                <span>أسباب الإلغاء</span>
                <span className="font-mono tabular-nums text-xs opacity-75">
                  ({cancellationReasons.length})
                </span>
              </button>
            )}

            {/* New Ticket Button */}
            {viewType === "active" && (
              <button
                onClick={() => handleOpenModal()}
                className="min-h-[42px] flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 sm:px-4 sm:py-2.5 rounded-xl transition-all text-sm font-bold shadow-md shadow-primary-500/20 active:scale-95 shrink-0 cursor-pointer"
              >
                <Plus size={18} />
                <span>تذكرة جديدة</span>
                <kbd className="hidden lg:inline-block text-[10px] font-mono font-bold bg-white/20 px-1.5 py-0.5 rounded text-white" title="اضغط على F2 أو Alt+N">F2</kbd>
              </button>
            )}
          </div>
        </div>

        {/* Row 2: Fluid Search Bar & Filter Select */}
        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5 sm:gap-3 items-stretch sm:items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              ref={mainSearchInputRef}
              type="text"
              placeholder="البحث برقم التذكرة، اسم العميل، الهاتف، أو الموديل..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-10 py-2 sm:py-2.5 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/30 text-xs sm:text-sm font-medium text-gray-900 dark:text-white transition-all shadow-xs"
            />
            {!search && (
              <span className="absolute left-3 top-1/2 -translate-y-1/2 hidden lg:inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-bold text-gray-400 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600/80 rounded shadow-xs select-none pointer-events-none" title="اضغط على Ctrl+K أو F3 للبحث السريع">
                Ctrl+K أو F3
              </span>
            )}
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-gray-200 dark:hover:bg-slate-600"
                title="مسح البحث"
              >
                <X size={14} />
              </button>
            )}
          </div>
          {viewType === "delivered" && (
            <div className="flex items-center flex-wrap gap-1 p-1 bg-gray-100/90 dark:bg-slate-700/60 rounded-xl border border-gray-200 dark:border-slate-600 shrink-0">
              <button
                type="button"
                onClick={() => setFilter("ALL")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  filter === "ALL"
                    ? "bg-white dark:bg-slate-800 text-purple-700 dark:text-purple-300 shadow-xs ring-1 ring-black/5 dark:ring-white/10"
                    : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                }`}
              >
                <PackageCheck size={14} className="text-purple-500" />
                <span>الكل ({ticketStats.total})</span>
              </button>

              <button
                type="button"
                onClick={() => setFilter("DELIVERED_REPAIRED")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  filter === "DELIVERED_REPAIRED"
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/25 ring-2 ring-emerald-400/40"
                    : "text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-800"
                }`}
              >
                <CheckCircle2 size={14} strokeWidth={2.8} />
                <span>تم الإصلاح ({ticketStats.deliveredRepaired})</span>
                <Sparkles size={11} className={filter === "DELIVERED_REPAIRED" ? "text-amber-300 animate-pulse" : "text-amber-500"} />
              </button>

              <button
                type="button"
                onClick={() => setFilter("DELIVERED_CANCELLED")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                  filter === "DELIVERED_CANCELLED"
                    ? "bg-rose-600 text-white shadow-md shadow-rose-500/25 ring-2 ring-rose-400/40"
                    : "text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-slate-800"
                }`}
              >
                <XCircle size={14} strokeWidth={2.8} />
                <span>ملغي ({ticketStats.deliveredCancelled})</span>
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-ping"></span>
              </button>
            </div>
          )}
          <div className="shrink-0 w-full sm:w-auto">
            <FilterSelect
              currentFilter={filter}
              statusOptions={storeSettings.ticketStatuses}
              onFilterChange={setFilter}
              viewType={viewType}
            />
          </div>
        </div>
      </div>

      {viewMode === "list" ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-xs border border-gray-100 dark:border-slate-700/80 overflow-hidden w-full">
          <div className="overflow-x-auto custom-scrollbar min-h-[350px]">
             <table className="w-full text-center border-collapse">
              <thead>
                <tr className="bg-gray-50/90 dark:bg-slate-700/50 text-gray-500 dark:text-gray-400 text-xs border-b border-gray-200 dark:border-slate-600">
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap">#</th>
                  <th className="px-2 py-3 font-bold text-center whitespace-nowrap">اللقب</th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[130px]">
                    العميل / الهاتف
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[130px]">
                    الجهاز / المشكلة
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[120px]">
                    الفني
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[130px]">
                    {viewType === "delivered" ? "حالة التسليم والنتيجة" : "الحالة"}
                  </th>
                  {viewType === "cancelled" && (
                    <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[190px]">
                      سبب الإلغاء
                    </th>
                  )}
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[95px]">
                    المالية
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[85px]">
                    المتبقي
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[105px]">
                    {viewType === "delivered"
                      ? "التواريخ (استلام/تسليم)"
                      : "تاريخ الاستلام"}
                  </th>
                  <th className="px-2.5 sm:px-3 py-3 font-bold text-center whitespace-nowrap min-w-[200px]">
                    إجراءات
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-700 text-sm">
                {paginatedTickets.map((ticket) => {
                  const remaining = calculateRemaining(
                    ticket.costEstimate,
                    ticket.discount,
                    ticket.paidAmount,
                  );
                  return (
                    <tr
                      key={ticket.id}
                      className={`group transition-colors ${
                        viewType === "delivered"
                          ? ticket.wasCancelled
                            ? "border-r-4 border-r-rose-500 bg-rose-50/15 dark:bg-rose-950/10 hover:bg-rose-50/30 dark:hover:bg-rose-950/20"
                            : "border-r-4 border-r-emerald-500 bg-emerald-50/15 dark:bg-emerald-950/10 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20"
                          : "hover:bg-gray-50/80 dark:hover:bg-slate-700/30"
                      }`}
                    >
                      <td
                        className="px-2.5 sm:px-3 py-2.5 sm:py-3 font-mono text-gray-500 dark:text-gray-400 font-semibold text-xs whitespace-nowrap"
                        dir="ltr"
                      >
                        <div className="flex items-center gap-1.5 justify-center">
                          <span
                            onClick={() => setViewingTicket(ticket)}
                            className={`cursor-pointer font-bold transition-all ${
                              ticket.status === 'IN_PROGRESS'
                                ? 'text-blue-600 dark:text-blue-400 font-black hover:underline'
                                : 'text-primary-600 dark:text-primary-400 hover:text-primary-700 dark:hover:text-primary-300 hover:underline'
                            }`}
                            title="انقر لعرض جميع بيانات التذكرة (عرض فقط)"
                          >
                            #{ticket.id}
                          </span>
                          <StatusPulsingBadge statusKey={ticket.status} statusOptions={storeSettings.ticketStatuses} ticket={ticket} size={11} />
                        </div>
                      </td>
                      <td className="px-2 py-2.5 sm:py-3 text-center whitespace-nowrap">
                        {ticket.customerGender === 'MALE' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30 shrink-0">
                            <svg className="w-3 h-3 text-blue-500 dark:text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                              <circle cx="12" cy="7" r="4" />
                            </svg>
                            <span>السيد</span>
                          </span>
                        )}
                        {ticket.customerGender === 'FEMALE' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-lg bg-pink-50 dark:bg-pink-900/20 text-pink-600 dark:text-pink-400 border border-pink-100 dark:border-pink-900/30 shrink-0">
                            <svg className="w-3 h-3 text-pink-500 dark:text-pink-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M19 21v-2a4 4 0 0 0-3-3.87" />
                              <path d="M10 21v-2a4 4 0 0 0-3-3.87" />
                              <circle cx="12.5" cy="7" r="4" />
                            </svg>
                            <span>السيدة</span>
                          </span>
                        )}
                        {!ticket.customerGender && (
                          <span className="text-gray-400 text-xs">-</span>
                        )}
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 text-center">
                        <div
                          onClick={() => setViewingTicket(ticket)}
                          className={`font-bold text-xs sm:text-sm mb-0.5 truncate max-w-[140px] mx-auto cursor-pointer hover:underline hover:opacity-85 transition-all ${ticket.customerGender === 'FEMALE' ? 'text-pink-600 dark:text-pink-400' : ticket.customerGender === 'MALE' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-900 dark:text-white'}`}
                          title="انقر لعرض جميع بيانات التذكرة (عرض فقط)"
                        >
                          <span>{ticket.customerName}</span>
                        </div>
                        {ticket.customerPhone ? (
                          <button
                            type="button"
                            onClick={(e) => openWhatsAppChat(ticket.customerPhone, e)}
                            className="group inline-flex items-center gap-1.5 text-sm sm:text-base font-extrabold font-mono tracking-wide text-gray-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 px-2 py-0.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-all cursor-pointer mx-auto"
                            title={`محادثة واتساب مع ${ticket.customerPhone}`}
                            dir="ltr"
                          >
                            <span className="group-hover:underline">{ticket.customerPhone}</span>
                            <MessageCircle size={15} className="text-emerald-500 group-hover:scale-110 transition-transform shrink-0" />
                          </button>
                        ) : (
                          <span className="text-gray-400 text-xs">-</span>
                        )}
                        {ticket.additionalPhones && ticket.additionalPhones.length > 0 && (
                          <div className="flex flex-wrap items-center justify-center gap-1 mt-0.5">
                            {ticket.additionalPhones.map((phone, pIdx) => (
                              <button
                                key={pIdx}
                                type="button"
                                onClick={(e) => openWhatsAppChat(phone, e)}
                                className="group inline-flex items-center gap-1 text-xs font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-900/40 transition-colors cursor-pointer"
                                title={`رقم إضافي: ${phone} (محادثة واتساب)`}
                                dir="ltr"
                              >
                                <span className="group-hover:underline">{phone}</span>
                                <MessageCircle size={11} className="text-emerald-500 shrink-0" />
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 max-w-[180px]">
                        <div className="flex flex-col items-center gap-0.5 mb-0.5">
                          <span className="font-bold text-xs sm:text-sm text-gray-800 dark:text-gray-200 truncate max-w-[160px]" title={ticket.deviceModel}>
                            {ticket.deviceModel}
                          </span>
                          {ticket.deviceBrand && (
                            <span className="text-[9px] px-1.5 py-0.2 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 rounded border border-indigo-100 dark:border-indigo-800">
                              {ticket.deviceBrand}
                            </span>
                          )}
                        </div>
                        <div
                          className="text-[10px] text-gray-500 dark:text-gray-400 truncate max-w-[150px] mx-auto"
                          title={ticket.issueDescription}
                        >
                          {ticket.issueDescription}
                        </div>
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 whitespace-nowrap">
                        <TechnicianSelect
                          currentTechnician={ticket.technicianName || ""}
                          technicians={storeSettings.technicians || []}
                          onTechnicianChange={(newTech) =>
                            handleTechnicianChange(ticket.id, newTech)
                          }
                        />
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 whitespace-nowrap">
                        <div className="flex flex-col items-center gap-1.5">
                           <StatusSelect
                            currentStatus={ticket.status}
                            statusOptions={storeSettings.ticketStatuses}
                            onStatusChange={(newStatus) =>
                                handleStatusChange(ticket.id, newStatus)
                            }
                           />
                           {ticket.status === "DELIVERED" || ticket.status === "DELIVERED_UNPAID" || viewType === "delivered" ? (
                             <DeliveredOutcomeBadge
                               ticket={ticket}
                               size="sm"
                               interactive={true}
                               onToggle={() => handleToggleDeliveredOutcome(ticket.id)}
                             />
                           ) : (
                             (() => {
                               const sConf = getStatusConfig(ticket.status, storeSettings.ticketStatuses, ticket);
                               const SIcon = sConf.icon;
                               return (
                                 <div className={`flex items-center gap-1 px-2 py-0.5 text-[9px] font-black rounded-lg border shadow-xs animate-pulse ${sConf.badgeClass}`}>
                                   <SIcon size={9} strokeWidth={2.5} className={`${sConf.colorClass} shrink-0 animate-pulse`} />
                                   <span className="truncate max-w-[150px]">{sConf.tag}</span>
                                 </div>
                               );
                             })()
                           )}
                           {ticket.customerApprovalStatus === 'APPROVED' && (
                             <div className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-black rounded-lg border border-emerald-100 dark:border-emerald-900/30">
                               <Check size={9} strokeWidth={3} />
                               <span>موافق</span>
                             </div>
                           )}
                           {ticket.customerApprovalStatus === 'REJECTED' && (
                             <div className="flex items-center gap-1 px-1.5 py-0.5 bg-rose-50 dark:bg-rose-900/10 text-rose-600 dark:text-rose-400 text-[9px] font-black rounded-lg border border-rose-100 dark:border-rose-900/30">
                               <X size={9} strokeWidth={3} />
                               <span>مرفوض</span>
                             </div>
                           )}
                           {viewType !== "cancelled" &&
                             (isCancellationStatus(ticket.status) || ticket.wasCancelled) && (
                               <CancellationReasonDropdown
                                 value={ticket.cancellationReason || ""}
                                 reasons={cancellationReasons}
                                 onChange={(newReason) =>
                                   handleCancellationReasonChange(ticket.id, newReason)
                                 }
                                 onAddReason={handleAddCancellationReason}
                                 onDeleteReason={handleDeleteCancellationReason}
                                 compact={true}
                               />
                             )}
                        </div>
                      </td>
                      {viewType === "cancelled" && (
                        <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 whitespace-nowrap">
                          <CancellationReasonDropdown
                            value={ticket.cancellationReason || ""}
                            reasons={cancellationReasons}
                            onChange={(newReason) =>
                              handleCancellationReasonChange(ticket.id, newReason)
                            }
                            onAddReason={handleAddCancellationReason}
                            onDeleteReason={handleDeleteCancellationReason}
                          />
                        </td>
                      )}
                      <td
                        className="px-2.5 sm:px-3 py-2.5 sm:py-3 cursor-pointer whitespace-nowrap"
                        onClick={() => openFinancialModal(ticket)}
                        title="انقر لتعديل المالية"
                      >
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className="font-bold text-xs sm:text-sm text-gray-800 dark:text-white font-mono"
                            dir="ltr"
                          >
                            {(ticket.costEstimate || 0).toFixed(2)}
                          </span>
                          <span className="text-[9px] text-gray-400 font-medium">
                            المدفوع: {(ticket.paidAmount || 0).toFixed(2)}
                          </span>
                        </div>
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 whitespace-nowrap">
                        {remaining > 0 ? (
                          <span className="px-2 py-0.5 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-full font-bold font-mono text-xs">
                            {remaining.toFixed(2)}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-green-50 dark:bg-green-900/20 text-green-600 dark:text-green-400 rounded-full font-bold text-xs flex items-center justify-center gap-1">
                            <Check size={11} strokeWidth={3} />
                            <span>خالص</span>
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        <div className="space-y-1.5">
                          <div className="flex flex-col items-center justify-center text-blue-600 dark:text-blue-400">
                            <span
                              className="text-xs font-black tracking-wider"
                              dir="ltr"
                            >
                              {new Date(ticket.createdAt).toLocaleTimeString(
                                "ar-EG",
                                { hour: "2-digit", minute: "2-digit" },
                              )}
                            </span>
                            <div
                              className="flex items-center gap-1 text-[11px] font-bold opacity-80"
                              dir="ltr"
                            >
                              <History size={11} />
                              {new Date(ticket.createdAt).toLocaleDateString(
                                "ar-EG",
                              )}
                            </div>
                          </div>
                          {(viewType === "delivered" || viewType === "delivered_unpaid") && ticket.deliveredAt && (
                            <div className="flex flex-col items-center justify-center text-emerald-600 dark:text-emerald-400 pt-1 border-t border-gray-100 dark:border-slate-700">
                              <span
                                className="text-xs font-black tracking-wider"
                                dir="ltr"
                              >
                                {new Date(
                                  ticket.deliveredAt,
                                ).toLocaleTimeString("ar-EG", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                              <div
                                className="flex items-center gap-1 text-[11px] font-bold opacity-80"
                                dir="ltr"
                              >
                                <PackageCheck size={11} />
                                {new Date(
                                  ticket.deliveredAt,
                                ).toLocaleDateString("ar-EG")}
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-2.5 sm:px-3 py-2.5 sm:py-3 whitespace-nowrap min-w-[200px]">
                        <div className="flex items-center justify-center gap-0.5 sm:gap-1 flex-nowrap shrink-0">
                          <button
                            onClick={() => handleWhatsApp(ticket)}
                            className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/20 rounded-lg transition-all hover:scale-110"
                            title="واتساب"
                          >
                            <MessageCircle size={15} />
                          </button>
                          <button
                            onClick={() => handlePrintReceipt(ticket)}
                            className="p-1.5 text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-lg transition-all hover:scale-110"
                            title="طباعة إيصال للعميل"
                          >
                            <Printer size={15} />
                          </button>
                          <button
                            onClick={() => handlePrintReceiptA4(ticket)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 rounded-lg transition-all hover:scale-110"
                            title="تحميل إيصال PDF"
                          >
                            <FileDown size={15} />
                          </button>
                          <button
                            onClick={() => handlePrintMiniReceipt(ticket)}
                            className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/20 rounded-lg transition-all hover:scale-110"
                            title="طباعة إيصال للصيانة"
                          >
                            <FileText size={15} />
                          </button>
                          <button
                            onClick={() => handleOpenModal(ticket)}
                            className="p-1.5 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-all hover:scale-110"
                            title="تعديل التذكرة"
                          >
                            <Edit2 size={15} />
                          </button>
                          {/* زر عصري لعرض وتعديل ملاحظات الصيانة (ينبض عند وجود ملاحظة) */}
                          {(() => {
                            const hasNotes = Boolean(
                              (ticket.technicianNotes && ticket.technicianNotes.trim().length > 0) ||
                              (ticket.notes && ticket.notes.trim().length > 0)
                            );
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setNotesModalTicket(ticket);
                                }}
                                className={`relative p-1.5 rounded-lg transition-all duration-300 hover:scale-110 group ${
                                  hasNotes
                                    ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/40 dark:border-amber-400/40 shadow-sm shadow-amber-500/20 animate-pulse"
                                    : "text-slate-400 dark:text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                                }`}
                                title={hasNotes ? "ملاحظات الصيانة (توجد ملاحظة مسجلة 📝)" : "عرض وتعديل ملاحظات الصيانة"}
                              >
                                <StickyNote
                                  size={15}
                                  className={`transition-transform duration-200 group-hover:rotate-6 ${
                                    hasNotes ? "fill-amber-500/20 stroke-[2.2]" : ""
                                  }`}
                                />
                                {hasNotes && (
                                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500 shadow-sm" />
                                  </span>
                                )}
                              </button>
                            );
                          })()}
                          {viewType === "active" ? (
                            <button
                              onClick={() => setDeliveryConfirmId(ticket.id)}
                              className="p-1.5 text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-lg transition-all hover:scale-110"
                              title="أرشفة وتسليم"
                            >
                              <Archive size={15} />
                            </button>
                          ) : (
                            <button
                              onClick={() => setRestoreConfirmId(ticket.id)}
                              className="p-1.5 text-orange-600 hover:bg-orange-100 dark:hover:bg-orange-900/20 rounded-lg transition-all hover:scale-110"
                              title="إلغاء التسليم واستعادة التذكرة"
                            >
                              <RotateCcw size={15} />
                            </button>
                          )}
                          <button
                            onClick={() => setCostSummaryTicket(ticket)}
                            className="p-1.5 text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/20 rounded-lg transition-all hover:scale-110"
                            title="عرض ملخص التكاليف والأرباح"
                          >
                            <Coins size={15} />
                          </button>
                          <button
                            onClick={() => initiateDelete(ticket.id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all hover:scale-110"
                            title="حذف"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3 sm:gap-4 lg:gap-5">
          {paginatedTickets.map((ticket) => {
            const statusInfo = getStatusInfo(ticket.status);
            const remaining = calculateRemaining(
              ticket.costEstimate,
              ticket.discount,
              ticket.paidAmount,
            );
            const isDeliveredTicket = ticket.status === "DELIVERED" || ticket.status === "DELIVERED_UNPAID" || viewType === "delivered";
            const barColor = isDeliveredTicket
              ? (ticket.wasCancelled ? "#f43f5e" : "#10b981")
              : getStatusColorHex(statusInfo.color);
            return (
              <div
                key={ticket.id}
                className="group bg-white dark:bg-slate-800 rounded-2xl border border-gray-100 dark:border-slate-700/80 shadow-xs hover:shadow-md transition-all duration-300 flex flex-col overflow-hidden relative text-center"
              >
                <div
                  className="h-1.5 w-full bg-gradient-to-r"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${barColor}, ${barColor}88)`,
                  }}
                ></div>
                <div className="p-3.5 sm:p-4 flex-1 flex flex-col gap-3">
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        onClick={() => setViewingTicket(ticket)}
                        className={`font-mono font-bold px-2 py-0.5 rounded-lg text-xs border cursor-pointer transition-all shadow-2xs ${
                          ticket.status === 'IN_PROGRESS'
                            ? 'bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                            : 'text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-slate-700/60 border-gray-200 dark:border-slate-600 hover:border-primary-500 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-primary-50/50 dark:hover:bg-primary-950/30'
                        }`}
                        dir="ltr"
                        title="انقر لعرض جميع بيانات التذكرة (عرض فقط)"
                      >
                        #{ticket.id}
                      </span>
                      <StatusPulsingBadge statusKey={ticket.status} statusOptions={storeSettings.ticketStatuses} ticket={ticket} size={11} />
                    </div>
                    <div className="flex flex-col items-end gap-1.5 min-w-0">
                      <StatusSelect
                        currentStatus={ticket.status}
                        statusOptions={storeSettings.ticketStatuses}
                        onStatusChange={(newStatus) =>
                          handleStatusChange(ticket.id, newStatus)
                        }
                      />
                      {isDeliveredTicket ? (
                        <DeliveredOutcomeBadge
                          ticket={ticket}
                          size="xs"
                          interactive={true}
                          onToggle={() => handleToggleDeliveredOutcome(ticket.id)}
                        />
                      ) : (
                        (() => {
                          const sConf = getStatusConfig(ticket.status, storeSettings.ticketStatuses, ticket);
                          const SIcon = sConf.icon;
                          return (
                            <div className={`flex items-center gap-1 px-2 py-0.5 text-[9px] font-black rounded-lg border shadow-xs animate-pulse ${sConf.badgeClass}`}>
                              <SIcon size={9} strokeWidth={2.5} className={`${sConf.colorClass} shrink-0 animate-pulse`} />
                              <span className="truncate max-w-[150px]">{sConf.tag}</span>
                            </div>
                          );
                        })()
                      )}
                      {ticket.customerApprovalStatus === 'APPROVED' && (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-900/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-black rounded-lg border border-emerald-100 dark:border-emerald-900/30">
                          <Check size={9} strokeWidth={3} />
                          <span>موافق</span>
                        </div>
                      )}
                      {ticket.customerApprovalStatus === 'REJECTED' && (
                        <div className="flex items-center gap-1 px-1.5 py-0.5 bg-rose-50 dark:bg-rose-900/10 text-rose-600 dark:text-rose-400 text-[9px] font-black rounded-lg border border-rose-100 dark:border-rose-900/30">
                          <X size={9} strokeWidth={3} />
                          <span>مرفوض</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2 pb-2.5 border-b border-gray-50 dark:border-slate-700/50">
                    <div className="w-9 h-9 rounded-full bg-gray-100 dark:bg-slate-700 flex items-center justify-center text-gray-500 shrink-0">
                      <User size={18} />
                    </div>
                    <div className="min-w-0 w-full px-1">
                      <h3
                        onClick={() => setViewingTicket(ticket)}
                        className={`font-bold truncate text-xs sm:text-sm flex items-center gap-1 justify-center cursor-pointer hover:underline hover:opacity-85 transition-all ${ticket.customerGender === 'FEMALE' ? 'text-pink-600 dark:text-pink-400' : ticket.customerGender === 'MALE' ? 'text-blue-600 dark:text-blue-400' : 'text-gray-800 dark:text-white'}`}
                        title="انقر لعرض جميع بيانات التذكرة (عرض فقط)"
                      >
                        {ticket.customerGender === 'MALE' && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.2 text-[9px] font-bold rounded bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/30 shrink-0">
                            <svg className="w-2.5 h-2.5 text-blue-500 dark:text-blue-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                              <circle cx="12" cy="7" r="4" />
                            </svg>
                            <span>السيد</span>
                          </span>
                        )}
                        {ticket.customerGender === 'FEMALE' && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.2 text-[9px] font-bold rounded bg-pink-50 dark:bg-pink-900/20 text-pink-600 dark:text-pink-400 border border-pink-100 dark:border-pink-900/30 shrink-0">
                            <svg className="w-2.5 h-2.5 text-pink-500 dark:text-pink-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M19 21v-2a4 4 0 0 0-3-3.87" />
                              <path d="M10 21v-2a4 4 0 0 0-3-3.87" />
                              <circle cx="12.5" cy="7" r="4" />
                            </svg>
                            <span>السيدة</span>
                          </span>
                        )}
                        <span className="truncate">{ticket.customerName}</span>
                      </h3>
                      {ticket.customerPhone ? (
                        <button
                          type="button"
                          onClick={(e) => openWhatsAppChat(ticket.customerPhone, e)}
                          className="group inline-flex items-center justify-center gap-1.5 text-sm sm:text-base font-black font-mono tracking-wide text-gray-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 mt-0.5 px-2.5 py-1 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-all cursor-pointer"
                          title={`محادثة واتساب مع ${ticket.customerPhone}`}
                          dir="ltr"
                        >
                          <span className="group-hover:underline">{ticket.customerPhone}</span>
                          <MessageCircle size={16} className="text-emerald-500 group-hover:scale-110 transition-transform shrink-0" />
                        </button>
                      ) : (
                        <div className="text-xs text-gray-400 mt-0.5">بدون هاتف</div>
                      )}
                      {ticket.additionalPhones && ticket.additionalPhones.length > 0 && (
                        <div className="flex flex-wrap items-center justify-center gap-1 mt-1">
                          {ticket.additionalPhones.map((phone, pIdx) => (
                            <button
                              key={pIdx}
                              type="button"
                              onClick={(e) => openWhatsAppChat(phone, e)}
                              className="group inline-flex items-center gap-1 text-xs font-mono font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-2 py-0.5 rounded-lg border border-blue-200 dark:border-blue-900/40 transition-colors cursor-pointer"
                              title={`رقم إضافي: ${phone} (محادثة واتساب)`}
                              dir="ltr"
                            >
                              <span className="group-hover:underline">{phone}</span>
                              <MessageCircle size={12} className="text-emerald-500 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-gray-50 dark:bg-slate-700/30 p-3 rounded-xl border border-gray-100 dark:border-slate-700/50">
                    <div className="flex justify-center gap-1.5 mb-1.5 flex-wrap">
                      <span className="text-[9px] bg-white dark:bg-slate-600 px-1.5 py-0.5 rounded border border-gray-200 dark:border-slate-500 text-gray-500 dark:text-gray-300">
                        {ticket.deviceType}
                      </span>
                      {ticket.deviceBrand && (
                        <span className="text-[9px] bg-indigo-50 dark:bg-indigo-900/30 px-1.5 py-0.5 rounded border border-indigo-100 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300">
                          {ticket.deviceBrand}
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-gray-800 dark:text-white text-xs sm:text-sm flex items-center justify-center gap-1 mb-1">
                      <Smartphone size={13} className="text-primary-500 shrink-0" />
                      <span className="truncate">{ticket.deviceModel}</span>
                    </div>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 line-clamp-2 leading-relaxed mb-2.5">
                      {ticket.issueDescription}
                    </p>

                    <div className="flex justify-center mb-2.5">
                      <TechnicianSelect
                        currentTechnician={ticket.technicianName || ""}
                        technicians={storeSettings.technicians || []}
                        onTechnicianChange={(newTech) =>
                          handleTechnicianChange(ticket.id, newTech)
                        }
                      />
                    </div>

                    {(viewType === "cancelled" ||
                      isCancellationStatus(ticket.status) ||
                      ticket.wasCancelled) && (
                      <div className="mb-2.5">
                        <CancellationReasonDropdown
                          value={ticket.cancellationReason || ""}
                          reasons={cancellationReasons}
                          onChange={(newReason) =>
                            handleCancellationReasonChange(ticket.id, newReason)
                          }
                          onAddReason={handleAddCancellationReason}
                          onDeleteReason={handleDeleteCancellationReason}
                          compact={true}
                          fullWidth={true}
                        />
                      </div>
                    )}

                    <div className="flex flex-col items-center gap-1 text-[11px] text-gray-400 bg-white/60 dark:bg-slate-800/60 py-2 px-1 rounded-lg border border-gray-100 dark:border-slate-700">
                      <div className="flex flex-col items-center w-full">
                        <span
                          className="text-xs font-black text-blue-600 dark:text-blue-400 mb-0.5"
                          dir="ltr"
                        >
                          {new Date(ticket.createdAt).toLocaleTimeString(
                            "ar-EG",
                            { hour: "2-digit", minute: "2-digit" },
                          )}
                        </span>
                        <div
                          className="flex items-center gap-1 font-bold text-blue-500 opacity-90 text-[10px]"
                          dir="ltr"
                        >
                          <History size={11} /> استلام:{" "}
                          {new Date(ticket.createdAt).toLocaleDateString(
                            "ar-EG",
                          )}
                        </div>
                      </div>
                      {(viewType === "delivered" || viewType === "delivered_unpaid") && ticket.deliveredAt && (
                        <div className="flex flex-col items-center border-t border-gray-100 dark:border-slate-700 w-full justify-center pt-1.5 mt-1">
                          <span
                            className="text-xs font-black text-emerald-600 dark:text-emerald-400 mb-0.5"
                            dir="ltr"
                          >
                            {new Date(ticket.deliveredAt).toLocaleTimeString(
                              "ar-EG",
                              { hour: "2-digit", minute: "2-digit" },
                            )}
                          </span>
                          <div
                            className="flex items-center gap-1 font-bold text-emerald-500 opacity-90 text-[10px]"
                            dir="ltr"
                          >
                            <PackageCheck size={11} /> تسليم:{" "}
                            {new Date(ticket.deliveredAt).toLocaleDateString(
                              "ar-EG",
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  className="bg-gray-50/90 dark:bg-slate-900/60 p-2.5 sm:p-3 border-t border-gray-100 dark:border-slate-700/80 flex flex-col gap-2"
                >
                  <div
                    className="flex justify-between items-center cursor-pointer hover:opacity-85 transition-opacity px-1"
                    onClick={() => openFinancialModal(ticket)}
                    title="انقر لعرض وتعديل التفاصيل المالية"
                  >
                    <span className="text-[10px] text-gray-500 dark:text-gray-400 font-bold uppercase tracking-wider">
                      المتبقي:
                    </span>
                    <span
                      className={`font-mono font-black text-sm sm:text-base leading-none ${remaining > 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}
                      dir="ltr"
                    >
                      {remaining.toFixed(2)}{" "}
                      <span className="text-[9px] font-sans">ر.س</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-gray-200/50 dark:border-slate-700/60 flex-wrap">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleWhatsApp(ticket);
                      }}
                      className="p-1.5 text-green-600 hover:bg-green-100 dark:hover:bg-green-900/30 rounded-lg transition-all hover:scale-110"
                      title="واتساب"
                    >
                      <MessageCircle size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrintReceipt(ticket);
                      }}
                      className="p-1.5 text-purple-600 hover:bg-purple-100 dark:hover:bg-purple-900/30 rounded-lg transition-all hover:scale-110"
                      title="طباعة إيصال للعميل"
                    >
                      <Printer size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrintReceiptA4(ticket);
                      }}
                      className="p-1.5 text-rose-600 hover:bg-rose-100 dark:hover:bg-rose-900/30 rounded-lg transition-all hover:scale-110"
                      title="تحميل إيصال PDF"
                    >
                      <FileDown size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrintMiniReceipt(ticket);
                      }}
                      className="p-1.5 text-amber-600 hover:bg-amber-100 dark:hover:bg-amber-900/30 rounded-lg transition-all hover:scale-110"
                      title="طباعة إيصال للصيانة"
                    >
                      <FileText size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenModal(ticket);
                      }}
                      className="p-1.5 text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-900/30 rounded-lg transition-all hover:scale-110"
                      title="تعديل التذكرة"
                    >
                      <Edit2 size={15} />
                    </button>
                    {/* زر عصري لعرض وتعديل ملاحظات الصيانة (ينبض عند وجود ملاحظة) */}
                    {(() => {
                      const hasNotes = Boolean(
                        (ticket.technicianNotes && ticket.technicianNotes.trim().length > 0) ||
                        (ticket.notes && ticket.notes.trim().length > 0)
                      );
                      return (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setNotesModalTicket(ticket);
                          }}
                          className={`relative p-1.5 rounded-lg transition-all duration-300 hover:scale-110 group ${
                            hasNotes
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/40 dark:border-amber-400/40 shadow-sm shadow-amber-500/20 animate-pulse"
                              : "text-slate-400 dark:text-slate-500 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                          }`}
                          title={hasNotes ? "ملاحظات الصيانة (توجد ملاحظة مسجلة 📝)" : "عرض وتعديل ملاحظات الصيانة"}
                        >
                          <StickyNote
                            size={15}
                            className={`transition-transform duration-200 group-hover:rotate-6 ${
                              hasNotes ? "fill-amber-500/20 stroke-[2.2]" : ""
                            }`}
                          />
                          {hasNotes && (
                            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500 shadow-sm" />
                            </span>
                          )}
                        </button>
                      );
                    })()}
                    {viewType === "active" ? (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeliveryConfirmId(ticket.id);
                        }}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-100 dark:hover:bg-indigo-900/30 rounded-lg transition-all hover:scale-110"
                        title="أرشفة وتسليم"
                      >
                        <Archive size={15} />
                      </button>
                    ) : (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setRestoreConfirmId(ticket.id);
                        }}
                        className="p-1.5 text-orange-600 hover:bg-orange-100 dark:hover:bg-orange-900/20 rounded-lg transition-all hover:scale-110"
                        title="إلغاء التسليم واستعادة التذكرة"
                      >
                        <RotateCcw size={15} />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setCostSummaryTicket(ticket);
                      }}
                      className="p-1.5 text-teal-600 hover:bg-teal-100 dark:hover:bg-teal-900/30 rounded-lg transition-all hover:scale-110"
                      title="عرض ملخص التكاليف والأرباح"
                    >
                      <Coins size={15} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        initiateDelete(ticket.id);
                      }}
                      className="p-1.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-all hover:scale-110"
                      title="حذف"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Bar */}
      {filteredTickets.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-gray-100 dark:border-slate-700 shadow-sm text-sm">
          <div className="text-gray-500 dark:text-gray-400 font-bold text-xs flex items-center gap-2">
            <span>
              عرض {Math.min((currentPage - 1) * pageSize + 1, filteredTickets.length)} - {Math.min(currentPage * pageSize, filteredTickets.length)} من أصل {filteredTickets.length} تذكرة
            </span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-gray-50 dark:bg-slate-700 border border-gray-200 dark:border-slate-600 text-gray-700 dark:text-gray-200 text-xs rounded-lg px-2 py-1 font-bold outline-none cursor-pointer"
            >
              <option value={12}>12 لكل صفحة</option>
              <option value={24}>24 لكل صفحة</option>
              <option value={48}>48 لكل صفحة</option>
              <option value={96}>96 لكل صفحة</option>
            </select>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 font-bold text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1"
              >
                <span>السابق</span>
              </button>

              <div className="flex items-center gap-1 px-2">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => page === 1 || page === totalPages || Math.abs(page - currentPage) <= 2)
                  .map((page, idx, arr) => {
                    const prevPage = arr[idx - 1];
                    const showEllipsis = prevPage && page - prevPage > 1;
                    return (
                      <React.Fragment key={page}>
                        {showEllipsis && <span className="text-gray-400 text-xs font-bold px-1">...</span>}
                        <button
                          onClick={() => setCurrentPage(page)}
                          className={`w-8 h-8 rounded-xl font-bold text-xs transition-all ${
                            currentPage === page
                              ? "bg-primary-600 text-white shadow-md shadow-primary-500/20"
                              : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700"
                          }`}
                        >
                          {page}
                        </button>
                      </React.Fragment>
                    );
                  })}
              </div>

              <button
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-slate-700 font-bold text-xs text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center gap-1"
              >
                <span>التالي</span>
              </button>
            </div>
          )}
        </div>
      )}

      {financialEditingTicket && (
        <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4 backdrop-blur-md">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-sm shadow-2xl animate-in zoom-in duration-300 transform border-2 border-white/50 dark:border-slate-700/50 overflow-hidden">
            {/* Elegant Header */}
            <div className="p-8 pb-4 text-center">
              <div className="w-20 h-20 bg-blue-600/10 text-blue-600 dark:text-blue-400 rounded-3xl flex items-center justify-center mx-auto mb-4 rotate-3">
                <Wallet size={40} />
              </div>
              <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                تحديث الحسابات
              </h3>
              <p className="text-gray-400 text-sm mt-1 font-medium">
                تذكرة رقم <span className="font-mono">#{financialEditingTicket.id}</span>
              </p>
            </div>

            <div className="px-8 pb-8 space-y-6">
              {/* Cost & Discount Cards */}
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-gray-50 dark:bg-slate-900/50 p-4 rounded-3xl border border-gray-100 dark:border-slate-700 space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1 justify-center">
                    <Calculator size={12} /> التكلفة
                  </label>
                  <input
                    type="number"
                    value={financialForm.cost}
                    onChange={(e) =>
                      setFinancialForm({
                        ...financialForm,
                        cost: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-transparent border-none text-center font-black text-lg focus:ring-0 outline-none p-0 text-gray-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder="0"
                  />
                </div>
                <div className="bg-gray-50 dark:bg-slate-900/50 p-4 rounded-3xl border border-gray-100 dark:border-slate-700 space-y-1">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest flex items-center gap-1 justify-center">
                    <Percent size={12} /> الخصم
                  </label>
                  <input
                    type="number"
                    value={financialForm.discount}
                    onChange={(e) =>
                      setFinancialForm({
                        ...financialForm,
                        discount: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-transparent border-none text-center font-black text-lg focus:ring-0 outline-none p-0 text-orange-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    placeholder="0"
                  />
                </div>
              </div>

              {/* Net Amount Display */}
              <div className="flex justify-between items-center px-6 py-3 bg-blue-50 dark:bg-blue-900/20 rounded-2xl border border-blue-100/50 dark:border-blue-900/30">
                <span className="text-xs font-bold text-blue-600 dark:text-blue-400">الصافي النهائي</span>
                <span className="font-mono font-black text-blue-700 dark:text-blue-300">
                  {Math.max(0, financialForm.cost - financialForm.discount).toLocaleString()} ر.س
                </span>
              </div>

              {/* Payment Section */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-sm font-bold text-gray-700 dark:text-gray-200">
                    المبلغ المدفوع
                  </label>
                  {calculateRemaining(financialForm.cost, financialForm.discount, financialForm.paid) > 0 && (
                    <button
                      onClick={() => setFinancialForm({
                        ...financialForm,
                        paid: Math.max(0, financialForm.cost - financialForm.discount)
                      })}
                      className="text-[10px] font-black bg-emerald-500 text-white px-2.5 py-1 rounded-lg hover:bg-emerald-600 transition-colors shadow-lg shadow-emerald-500/20"
                    >
                      سداد الكل
                    </button>
                  )}
                </div>
                <div className="relative group">
                  <input
                    type="number"
                    value={financialForm.paid}
                    onChange={(e) => setFinancialForm({ ...financialForm, paid: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-white dark:bg-slate-900 border-2 border-emerald-100 dark:border-emerald-900/30 focus:border-emerald-500 rounded-2xl py-4 px-4 text-center font-black text-xl focus:ring-4 focus:ring-emerald-500/10 outline-none transition-all text-gray-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <Coins className="absolute left-4 top-1/2 -translate-y-1/2 text-emerald-500/30 group-focus-within:text-emerald-500 transition-colors" size={20} />
                </div>
              </div>

              {/* Remaining Balance */}
              <div className="pt-4 border-t-2 border-dashed border-gray-100 dark:border-slate-700">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">المبلغ المتبقي</span>
                  <div className={`text-4xl font-black font-mono flex items-baseline gap-1 ${calculateRemaining(financialForm.cost, financialForm.discount, financialForm.paid) > 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                    {calculateRemaining(financialForm.cost, financialForm.discount, financialForm.paid).toLocaleString()}
                    <span className="text-sm font-bold opacity-50">ر.س</span>
                  </div>
                </div>
              </div>
            </div>
            {/* Actions */}
            <div className="p-6 pt-0 flex gap-4">
              <button
                onClick={() => setFinancialEditingTicket(null)}
                className="flex-1 py-4 text-sm font-bold text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              >
                إلغاء
              </button>
              <button
                onClick={saveFinancials}
                className="flex-[2] py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-[1.5rem] font-bold shadow-xl shadow-blue-600/25 active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Save size={20} />
                حفظ التغييرات
              </button>
            </div>
          </div>
        </div>
      )}

      {showShortcutsLegend && (
        <div 
          className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowShortcutsLegend(false)}
        >
          <div 
            className="bg-white dark:bg-slate-800 rounded-[2rem] p-6 w-full max-w-lg shadow-2xl border border-gray-100 dark:border-slate-700 modal-max-h-90 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-slate-700 pb-4 mb-5">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 rounded-2xl">
                  <span className="text-xl">⌨️</span>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-800 dark:text-white">
                    اختصارات لوحة المفاتيح
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                    لتسريع التنقل وتوفير الوقت للفنيين المحترفين
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowShortcutsLegend(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-xl hover:bg-gray-50 dark:hover:bg-slate-700/50 transition-colors"
                title="إغلاق"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-2.5 text-right" dir="rtl">
                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">إنشاء تذكرة جديدة</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Alt</kbd>
                    <span className="text-gray-400">+</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">N</kbd>
                    <span className="text-xs text-gray-400 mx-1">أو بالخارج فقط</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">N</kbd>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">التركيز على حقل البحث</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Alt</kbd>
                    <span className="text-gray-400">+</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">S</kbd>
                    <span className="text-xs text-gray-400 mx-1">أو بالخارج فقط</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">/</kbd>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">حفظ التذكرة (في نافذة الإضافة/التعديل)</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Ctrl / Cmd</kbd>
                    <span className="text-gray-400">+</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Enter</kbd>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">إغلاق أي نافذة منبثقة</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Esc</kbd>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">التبديل بين القائمة والشبكة</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">V</kbd>
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-slate-900/40 rounded-xl border border-gray-100 dark:border-slate-700/50 transition-all">
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">فتح هذه القائمة الإرشادية</span>
                  <div className="flex items-center gap-1" dir="ltr">
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">Shift</kbd>
                    <span className="text-gray-400">+</span>
                    <kbd className="px-2.5 py-1 text-xs font-mono font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-600 rounded shadow-sm">?</kbd>
                  </div>
                </div>
              </div>

              <div className="text-center text-xs text-gray-400 dark:text-gray-500 mt-4 border-t border-gray-100 dark:border-slate-700 pt-4">
                تساعد هذه الاختصارات التقنيين والفنيين على التعامل اللحظي والسريع مع تذاكر الصيانة دون تشتيت الانتباه.
              </div>
            </div>
          </div>
        </div>
      )}

      {costSummaryTicket && (() => {
        const ticket = costSummaryTicket;
        const netCustomerPrice = Math.max(0, (ticket.costEstimate || 0) - (ticket.discount || 0));
        
        let totalPartsCost = 0;
        let totalPartsSell = 0;
        let partsCount = 0;
        const partsList = Array.isArray(ticket.partsUsed) ? ticket.partsUsed : [];
        
        partsList.forEach(p => {
          const buyCost = typeof p?.cost === 'number' ? p.cost : parseFloat(p?.cost as any) || 0;
          const sellPrice = typeof p?.price === 'number' ? p.price : parseFloat(p?.price as any) || 0;
          const qty = typeof p?.quantity === 'number' ? p.quantity : parseInt(p?.quantity as any) || 1;
          
          totalPartsCost += buyCost * qty;
          totalPartsSell += sellPrice * qty;
          partsCount += qty;
        });

        const netProfit = Math.max(0, netCustomerPrice - totalPartsCost);
        const profitMargin = netCustomerPrice > 0 ? ((netProfit / netCustomerPrice) * 100).toFixed(1) : "0.0";
        const servicePriceOnly = Math.max(0, netCustomerPrice - totalPartsSell);

        return (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[110] backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-white dark:bg-slate-800 p-6 md:p-8 rounded-[2rem] shadow-2xl max-w-2xl w-full animate-in zoom-in duration-300 transform border border-gray-100 dark:border-slate-700 modal-max-h-90 overflow-y-auto">
              {/* Header */}
              <div className="flex justify-between items-start mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="p-1 px-2.5 bg-teal-50 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400 font-bold text-xs rounded-full">
                      تقرير الأرباح والتكاليف
                    </span>
                    <span className="text-gray-400 font-mono text-sm leading-none inline-flex items-center gap-1.5">
                      <span>#{ticket.id}</span>
                      <StatusPulsingBadge statusKey={ticket.status} statusOptions={storeSettings.ticketStatuses} size={12} />
                    </span>
                  </div>
                  <h3 className="text-2xl font-black text-gray-900 dark:text-white">
                    تكاليف وأرباح التذكرة المستقلة
                  </h3>
                </div>
                <button
                  onClick={() => setCostSummaryTicket(null)}
                  className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-slate-700 rounded-xl transition-all"
                >
                  <X size={20} />
                </button>
              </div>

              {/* Customer and Device Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-4 mb-6 border border-gray-100 dark:border-slate-700 text-sm">
                <div className="space-y-1">
                  <div className="text-gray-400 font-bold text-xs">العميل والجهاز</div>
                  <div className="font-bold text-gray-800 dark:text-white">{ticket.customerName}</div>
                  {ticket.customerPhone ? (
                    <button
                      type="button"
                      onClick={(e) => openWhatsAppChat(ticket.customerPhone, e)}
                      className="group inline-flex items-center gap-1.5 text-gray-800 dark:text-gray-100 hover:text-emerald-600 dark:hover:text-emerald-400 font-mono text-sm sm:text-base font-extrabold hover:underline transition-colors mt-0.5"
                      title={`محادثة واتساب مع ${ticket.customerPhone}`}
                      dir="ltr"
                    >
                      <span>{ticket.customerPhone}</span>
                      <MessageCircle size={15} className="text-emerald-500 group-hover:scale-110 transition-transform shrink-0" />
                    </button>
                  ) : (
                    <div className="text-gray-500 dark:text-gray-300 font-mono text-xs">بدون رقم هاتف</div>
                  )}
                </div>
                <div className="space-y-1">
                  <div className="text-gray-400 font-bold text-xs">تفاصيل الصيانة</div>
                  <div className="font-bold text-teal-650 dark:text-teal-400">{ticket.deviceModel || "جهاز غير محدد"}</div>
                  <div className="text-gray-500 dark:text-gray-300 text-xs truncate" title={ticket.issueDescription}>
                    {ticket.issueDescription}
                  </div>
                </div>
              </div>

              {/* Stats Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
                {/* Total invoice */}
                <div className="bg-blue-50/50 dark:bg-blue-950/20 border border-blue-100/40 dark:border-blue-900/20 rounded-2xl p-4 text-center">
                  <div className="text-[10px] font-black text-blue-500 uppercase tracking-wider mb-1">صافي المطلوب من العميل</div>
                  <div className="text-2xl font-black text-blue-600 dark:text-blue-400">
                    {netCustomerPrice.toLocaleString()} <span className="text-xs font-normal">ر.س</span>
                  </div>
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
                    بعد خصم {ticket.discount || 0} ر.س
                  </div>
                </div>

                {/* Used parts total cost */}
                <div className="bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100/40 dark:border-rose-900/20 rounded-2xl p-4 text-center">
                  <div className="text-[10px] font-black text-rose-500 uppercase tracking-wider mb-1">تكلفة شراء قطع الغيار</div>
                  <div className="text-2xl font-black text-rose-500">
                    {totalPartsCost.toLocaleString()} <span className="text-xs font-normal">ر.س</span>
                  </div>
                  <div className="text-[10px] text-gray-400 dark:text-gray-500 mt-1">
                    لـ {partsCount} قطعة غيار مستخدمة
                  </div>
                </div>

                {/* Net Profit */}
                <div className="bg-teal-50/50 dark:bg-teal-950/20 border border-teal-100/40 dark:border-teal-900/20 rounded-2xl p-4 text-center">
                  <div className="text-[10px] font-black text-teal-500 uppercase tracking-wider mb-1">صافي ربح التذكرة</div>
                  <div className="text-2xl font-black text-teal-600 dark:text-teal-400">
                    {netProfit.toLocaleString()} <span className="text-xs font-normal">ر.س</span>
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                    هامش الربح {profitMargin}%
                  </div>
                </div>
              </div>

              {/* Progress visual bar */}
              {netCustomerPrice > 0 && (
                <div className="mb-6">
                  <div className="flex justify-between text-xs font-bold mb-1.5 px-0.5">
                    <span className="text-rose-500">الحصة المستهلكة للقطع ({((totalPartsCost / netCustomerPrice) * 100).toFixed(0)}%)</span>
                    <span className="text-teal-500">الأرباح الصافية ({((netProfit / netCustomerPrice) * 100).toFixed(0)}%)</span>
                  </div>
                  <div className="h-2.5 w-full bg-gray-100 dark:bg-slate-700 rounded-full overflow-hidden flex">
                    <div 
                      className="bg-rose-500 h-full transition-all duration-500" 
                      style={{ width: `${Math.min(100, (totalPartsCost / netCustomerPrice) * 100)}%` }}
                    />
                    <div 
                      className="bg-teal-500 h-full flex-1 transition-all duration-500"
                    />
                  </div>
                </div>
              )}

              {/* Part Details breakdown section */}
              <div className="border border-gray-100 dark:border-slate-700 rounded-2xl overflow-hidden mb-6">
                <div className="bg-gray-50 dark:bg-slate-700/50 px-4 py-3 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center">
                  <span className="text-xs font-black text-gray-700 dark:text-gray-200">قطع الغيار المستخدمة وتفاصيلها</span>
                  <span className="text-[10px] font-bold text-gray-400">القيم بالريال السعودي (ر.س)</span>
                </div>

                {partsList.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="bg-gray-50 dark:bg-slate-800 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-slate-700 font-bold">
                          <th className="p-3 text-right">اسم القطعة</th>
                          <th className="p-3 text-center">سعر الشراء (التكلفة)</th>
                          <th className="p-3 text-center">سعر البيع (للعميل)</th>
                          <th className="p-3 text-center">الكمية</th>
                          <th className="p-3 text-center">إجمالي التكلفة</th>
                          <th className="p-3 text-center">إجمالي البيع</th>
                          <th className="p-3 text-center text-teal-600 dark:text-teal-400">صافي ربح البيع</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-slate-700">
                        {partsList.map((part, index) => {
                          const buyCost = typeof part.cost === 'number' ? part.cost : parseFloat(part.cost as any) || 0;
                          const sellPrice = typeof part.price === 'number' ? part.price : parseFloat(part.price as any) || 0;
                          const qty = typeof part.quantity === 'number' ? part.quantity : parseInt(part.quantity as any) || 1;
                          const buyTotal = buyCost * qty;
                          const sellTotal = sellPrice * qty;
                          const partProfit = sellTotal - buyTotal;

                          return (
                            <tr key={index} className="hover:bg-gray-50/50 dark:hover:bg-slate-900/30">
                              <td className="p-3 font-bold text-gray-800 dark:text-gray-200">{part.name}</td>
                              <td className="p-3 text-center font-mono text-gray-500">{buyCost.toFixed(2)}</td>
                              <td className="p-3 text-center font-mono text-gray-500">{sellPrice.toFixed(2)}</td>
                              <td className="p-3 text-center font-mono font-bold">{qty}</td>
                              <td className="p-3 text-center font-mono text-rose-500">{buyTotal.toFixed(2)}</td>
                              <td className="p-3 text-center font-mono text-blue-500">{sellTotal.toFixed(2)}</td>
                              <td className="p-3 text-center font-mono font-bold text-teal-600 dark:text-teal-400 text-left" dir="ltr">
                                {partProfit > 0 ? `+${partProfit.toFixed(2)}` : partProfit.toFixed(2)} ر.س
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-6 text-center text-gray-400 italic text-xs bg-white dark:bg-slate-800">
                    لم تستخدم أي قطع غيار لهذه التذكرة. كامل قيمة الفاتورة تُمثّل أجور صيانة لليد الفنية والخدمات الصافية.
                  </div>
                )}
              </div>

              {/* Labor fee info */}
              <div className="flex justify-between items-center text-xs font-bold bg-amber-50/40 dark:bg-amber-900/10 p-4 rounded-2xl border border-amber-100/30 dark:border-slate-700">
                <span className="text-gray-600 dark:text-gray-300">أجور اليد الفنية وأتعاب هندسة الصيانة الصافية:</span>
                <span className="text-amber-600 dark:text-amber-400 text-sm font-black">
                  {servicePriceOnly.toLocaleString()} ر.س
                </span>
              </div>

              {/* Actions Footer */}
              <div className="mt-8 flex justify-end">
                <button
                  onClick={() => setCostSummaryTicket(null)}
                  className="px-6 py-3 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-800 dark:text-white rounded-2xl font-black text-sm transition-all transform active:scale-95"
                >
                  إغلاق التقرير السريع
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {ticketToDelete && (
        <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl animate-fade-in text-center">
            <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="text-red-600" size={32} />
            </div>
            <h3 className="text-xl font-bold text-gray-800 dark:text-white mb-2">
              حذف التذكرة
            </h3>
            <p className="text-gray-600 dark:text-gray-300 mb-6">
              هل أنت متأكد من رغبتك في حذف هذه التذكرة؟ لا يمكن التراجع عن هذا
              الإجراء.
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={cancelDelete}
                className="px-6 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-slate-700 rounded-lg font-medium transition-colors"
              >
                إلغاء
              </button>
              <button
                onClick={confirmDelete}
                className="px-6 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium shadow-lg shadow-red-500/30 transition-colors"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {deliveryConfirmId && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-slate-800 p-8 rounded-[2rem] shadow-2xl max-w-md w-full animate-in zoom-in duration-300 transform border border-purple-100 dark:border-slate-700">
            <div className="w-20 h-20 bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 rounded-2xl flex items-center justify-center mx-auto mb-6 rotate-3">
              <Archive size={40} />
            </div>

            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-3 text-center">
              تأكيد تسليم وقبض
            </h3>

            {/* Delivery Outcome Selection (تمييز تذاكر تم التسليم بعلامة عصرية عند الإصلاح أو الإلغاء) */}
            <div className="bg-purple-50/60 dark:bg-slate-900/60 rounded-2xl p-4 mb-4 border border-purple-100 dark:border-slate-700">
              <label className="block text-xs font-black text-gray-700 dark:text-gray-200 mb-2.5 text-center">
                حالة نتيجة الصيانة عند التسليم:
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDeliveryOutcome("REPAIRED")}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all font-bold text-xs cursor-pointer ${
                    deliveryOutcome === "REPAIRED"
                      ? "bg-emerald-600 text-white border-emerald-700 shadow-lg shadow-emerald-500/30 ring-2 ring-emerald-400/40 scale-[1.02]"
                      : "bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:border-emerald-300"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 size={18} strokeWidth={2.8} />
                    <Sparkles size={13} className={deliveryOutcome === "REPAIRED" ? "text-amber-300 animate-pulse" : "text-amber-500"} />
                  </div>
                  <span className="font-black">تم الإصلاح بنجاح</span>
                  <span className={`text-[10px] ${deliveryOutcome === "REPAIRED" ? "text-emerald-100" : "text-gray-400"}`}>
                    (إصلاح منجز وعصري)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setDeliveryOutcome("CANCELLED")}
                  className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 transition-all font-bold text-xs cursor-pointer ${
                    deliveryOutcome === "CANCELLED"
                      ? "bg-rose-600 text-white border-rose-700 shadow-lg shadow-rose-500/30 ring-2 ring-rose-400/40 scale-[1.02]"
                      : "bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-700 hover:border-rose-300"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <XCircle size={18} strokeWidth={2.8} />
                    <span className="w-2 h-2 rounded-full bg-current animate-ping"></span>
                  </div>
                  <span className="font-black">ملغي (بدون إصلاح)</span>
                  <span className={`text-[10px] ${deliveryOutcome === "CANCELLED" ? "text-rose-100" : "text-gray-400"}`}>
                    (إلغاء وإعادة للعميل)
                  </span>
                </button>
              </div>
              {deliveryOutcome === "CANCELLED" && (
                <div className="mt-3">
                  <CancellationReasonPicker
                    value={deliveryCancellationReason}
                    reasons={cancellationReasons}
                    onChange={setDeliveryCancellationReason}
                    onAddReason={handleAddCancellationReason}
                    compact={true}
                  />
                </div>
              )}
            </div>

            <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-4 mb-6 border border-gray-100 dark:border-slate-700">
              <div className="flex justify-between items-center mb-1">
                <span className="text-gray-500 dark:text-gray-400 text-sm">التذكرة:</span>
                <span className="font-bold text-gray-900 dark:text-white">#{deliveryConfirmId}</span>
              </div>
              
              {(() => {
                const t = tickets.find(t => t.id === deliveryConfirmId);
                if (!t) return null;
                const remaining = calculateRemaining(t.costEstimate, t.discount, t.paidAmount);
                
                return (
                  <>
                    <div className="flex justify-between items-center mb-4">
                      <span className="text-gray-500 dark:text-gray-400 text-sm">المتبقي:</span>
                      <span className={`text-xl font-black ${remaining > 0 ? 'text-red-500' : 'text-green-500'}`}>
                        {remaining.toLocaleString()} ر.س
                      </span>
                    </div>

                    {remaining > 0 && (
                      <div className="space-y-3">
                        <label className="block text-center text-xs font-bold text-gray-500 dark:text-gray-400">
                          تحصيل المبلغ المتبقي:
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            value={deliveryPaymentInput}
                            onChange={(e) => setDeliveryPaymentInput(parseFloat(e.target.value) || 0)}
                            className="w-full bg-white dark:bg-slate-800 border-2 border-purple-100 dark:border-slate-700 rounded-xl py-3 px-4 text-center font-black text-lg focus:ring-4 focus:ring-purple-500/10 focus:border-purple-500 outline-none transition-all pr-12 text-gray-900 dark:text-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                          />
                          <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">ر.س</span>
                        </div>
                        <p className="text-[10px] text-gray-400 text-center">يمكنك تعديل المبلغ إذا تم دفع جزء فقط</p>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <p className="text-gray-500 dark:text-gray-400 mb-8 text-sm text-center leading-relaxed font-medium">
              سيتم نقل التذكرة للأرشيف وتسجيل تاريخ التسليم اليوم.
            </p>

            <div className="space-y-3">
              <div className="flex gap-4">
                <button
                  onClick={() => {
                    setDeliveryConfirmId(null);
                    setDeliveryPaymentInput(0);
                  }}
                  className="flex-1 px-6 py-4 text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-slate-700/50 hover:bg-gray-200 dark:hover:bg-slate-700 rounded-2xl font-bold transition-all"
                >
                  تراجع
                </button>
                <button
                  onClick={confirmDelivery}
                  className="flex-[1.5] px-6 py-4 text-white bg-purple-600 hover:bg-purple-700 rounded-2xl font-bold shadow-xl shadow-purple-500/25 transition-all flex items-center justify-center gap-3 transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  <Check size={20} />
                  تأكيد وأرشفة
                </button>
              </div>

              {(() => {
                const t = tickets.find((tk) => tk.id === deliveryConfirmId);
                if (!t) return null;
                return (
                  <button
                    onClick={() => {
                      const formattedPhone = formatPhoneForWhatsApp(t.customerPhone);
                      
                      let template = storeSettings.whatsappTemplates?.statusDeliveredMessage || 
                        `شكراً لثقتكم بنا عميلنا العزيز {customerName} 🙏\n\nتم تسليم جهازكم ({deviceBrand} {deviceModel}) بنجاح.\n\nنتمنى أن نكون قد نلنا رضاكم عن الخدمة.\nرقم التذكرة: #{ticketId}`;
                      
                      let message = formatWhatsAppMessage(template, t);

                      window.open(`https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`, "_blank");
                    }}
                    className="w-full py-4 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl font-black text-sm shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 transform hover:scale-[1.02] active:scale-[0.98]"
                  >
                    <MessageCircle size={20} />
                    إرسال رسالة شكر "تم التسليم"
                  </button>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {restoreConfirmId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-slate-800 p-6 rounded-2xl shadow-xl max-w-sm w-full animate-fade-in text-center border border-orange-100 dark:border-slate-700">
            <div className="w-16 h-16 bg-orange-100 dark:bg-orange-900/30 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <ArchiveRestore size={32} />
            </div>
            <h3 className="text-lg font-bold text-gray-800 dark:text-white mb-2">
              استعادة التذكرة / إلغاء التسليم
            </h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6 text-sm leading-relaxed">
              هل تريد إلغاء تسليم هذه التذكرة وإعادتها لقائمة التذاكر النشطة؟
              <br />
              <span className="text-xs text-blue-500 font-bold mt-2 block">
                ستعود التذكرة بحالة "جاهز للاستلام" في قائمة التذاكر النشطة.
              </span>
            </p>
            <div className="flex gap-3 justify-center">
              <button
                onClick={() => setRestoreConfirmId(null)}
                className="px-5 py-2.5 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-slate-700 rounded-xl font-bold transition-all cursor-pointer"
              >
                تراجع
              </button>
              <button
                onClick={confirmRestore}
                className="px-5 py-2.5 text-white bg-orange-600 hover:bg-orange-700 rounded-xl font-bold shadow-lg shadow-orange-500/30 transition-all flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw size={18} />
                إلغاء التسليم واستعادة
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODERN TICKET ADD/EDIT MODAL */}
      {isModalOpen && (
        <TicketFormModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          editingTicket={editingTicket}
          formData={formData}
          setFormData={setFormData}
          storeSettings={storeSettings}
          setStoreSettings={setStoreSettings}
          customers={customers}
          setCustomers={setCustomers}
          onSave={handleSave}
          onQuickAdd={(type) => {
            setQuickAddType(type);
            setQuickAddValue("");
          }}
          calculateRemaining={calculateRemaining}
        />
      )}

      {/* WHATSAPP COMPANY INSPECTION MODAL */}
      {isCompanyInspectionModalOpen && companyInspectionConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-white/20 dark:border-slate-700 overflow-hidden transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-indigo-600 to-blue-700 p-8 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-15 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150 -z-10"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-4 p-4 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:rotate-6">
                        <MessageCircle size={48} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2 drop-shadow-sm font-sans">كشف وإصلاح من الشركة 🔍</h3>
                    <p className="text-white/85 text-xs font-semibold">إرسال طلب إقرار واعتماد الصيانة بأسلوب راقٍ وجميل</p>
                </div>
            </div>

            <div className="p-8 space-y-6">
                <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-5 border border-gray-100 dark:border-slate-700 space-y-3">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{companyInspectionConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{companyInspectionConfirmTicket.deviceBrand} {companyInspectionConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العطل ووصف المشكلة:</span>
                        <span className="font-bold text-gray-800 dark:text-white max-w-[200px] text-left truncate">{companyInspectionConfirmTicket.issueDescription}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">المبلغ الإجمالي للتكلفة:</span>
                        <span className="font-bold text-indigo-600 dark:text-indigo-400 text-lg">{(companyInspectionConfirmTicket.costEstimate || 0).toFixed(2)} ر.س</span>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    <button
                        onClick={() => confirmCompanyInspectionRequest(true)}
                        className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl py-4 flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                        <MessageCircle size={22} />
                        موافقة وإرسال طلب الإذن (واتساب)
                    </button>
                    <button
                        onClick={() => confirmCompanyInspectionRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-4 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98] cursor-pointer"
                    >
                        <CheckCircle2 size={20} className="text-indigo-600 dark:text-indigo-400" />
                        تحديث حالة التذكرة فقط بدون رسالة
                    </button>
                    <button
                        onClick={() => {
                            setIsCompanyInspectionModalOpen(false);
                            setCompanyInspectionConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors cursor-pointer"
                    >
                        تراجع / إلغاء
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP COMPANY CANCELLED MODAL */}
      {isCompanyCancelledModalOpen && companyCancelledConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-white/20 dark:border-slate-700 overflow-y-auto modal-max-h my-auto transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-rose-600 via-red-600 to-red-700 p-6 sm:p-7 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-15 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150 -z-10"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-3 p-3.5 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:rotate-6">
                        <RotateCcw size={40} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-xl sm:text-2xl font-black text-white mb-1.5 drop-shadow-sm font-sans">إلغاء الإصلاح من الشركة وجاري الاستلام ⚠️</h3>
                    <p className="text-white/90 text-xs sm:text-sm font-semibold">إشعار العميل بنقل الجهاز واستلامه من الشركة لمركز الصيانة</p>
                </div>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
                <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-slate-700 space-y-2.5">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{companyCancelledConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{companyCancelledConfirmTicket.deviceBrand} {companyCancelledConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العطل:</span>
                        <span className="font-bold text-gray-800 dark:text-white max-w-[200px] text-left truncate">{companyCancelledConfirmTicket.issueDescription}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">حالة التذكرة:</span>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20 dark:bg-red-400/10 dark:text-red-400 dark:ring-red-400/30">
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
                          تم الغاء الاصلاح من الشركة وجاري الاستلام
                        </span>
                    </div>
                </div>

                <CancellationReasonPicker
                  value={companyCancelledConfirmTicket.cancellationReason || ""}
                  reasons={cancellationReasons}
                  onChange={(reason) =>
                    setCompanyCancelledConfirmTicket((prev) =>
                      prev ? { ...prev, cancellationReason: reason } : prev,
                    )
                  }
                  onAddReason={handleAddCancellationReason}
                  title="سبب الإلغاء من الشركة"
                  compact={true}
                />

                <div className="grid grid-cols-1 gap-3">
                    <button
                        onClick={() => confirmCompanyCancelledRequest(true)}
                        className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl py-4 flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                        <MessageCircle size={22} />
                        تأكيد وإشعار العميل (واتساب)
                    </button>
                    <button
                        onClick={() => confirmCompanyCancelledRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-4 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98] cursor-pointer"
                    >
                        <CheckCircle2 size={20} className="text-red-600 dark:text-red-400" />
                        تحديث حالة التذكرة فقط بدون رسالة
                    </button>
                    <button
                        onClick={() => {
                            setIsCompanyCancelledModalOpen(false);
                            setCompanyCancelledConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors cursor-pointer"
                    >
                        تراجع / إلغاء
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP APPROVAL MODAL */}
      {isApprovalModalOpen && approvalConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-white/20 dark:border-slate-700 overflow-hidden transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-primary-600 to-indigo-700 p-8 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-10 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-4 p-4 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:rotate-12">
                        <MessageCircle size={48} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2 drop-shadow-sm">إرسال طلب موافقة</h3>
                    <p className="text-white/80 text-sm font-medium">سيتم تغيير حالة التذكيرة وإرسال رابط الموافقة للعميل</p>
                </div>
            </div>

            <div className="p-8 space-y-6">
                <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-5 border border-gray-100 dark:border-slate-700 space-y-3">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{approvalConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{approvalConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">التكلفة المتوقعة:</span>
                        <span className="font-bold text-primary-600 dark:text-primary-400 text-lg">{(approvalConfirmTicket.costEstimate || 0).toFixed(2)} ر.س</span>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    <button
                        onClick={() => confirmApprovalRequest(true)}
                        className="w-full bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl py-4 flex items-center justify-center gap-2 font-bold transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98]"
                    >
                        <MessageCircle size={22} />
                        إرسال رسالة واتساب
                    </button>
                    <button
                        onClick={() => confirmApprovalRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-4 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98]"
                    >
                        <CheckCircle2 size={20} />
                        تغيير الحالة فقط بدون رسالة
                    </button>
                    <button
                        onClick={() => {
                            setIsApprovalModalOpen(false);
                            setApprovalConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors"
                    >
                        إلغاء التغيير
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP CANCELLED MODAL */}
      {isCancelledModalOpen && cancelledConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-lg shadow-2xl border border-white/20 dark:border-slate-700 overflow-y-auto modal-max-h my-auto transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-rose-500 to-red-600 p-6 sm:p-7 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-15 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150 -z-10"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-3 p-3.5 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:scale-110">
                        <AlertCircle size={40} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-1.5 drop-shadow-sm font-sans">إلغاء التذكرة / الجهاز ملغي ❌</h3>
                    <p className="text-white/85 text-sm font-medium">سيتم تصنيف هذا الجهاز كملغي. يمكنك تحديد سبب الإلغاء وإرسال إشعار للعميل.</p>
                </div>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
                <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-slate-700 space-y-2.5">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{cancelledConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{cancelledConfirmTicket.deviceBrand} {cancelledConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">رقم التذكرة:</span>
                        <span className="font-mono font-bold text-gray-800 dark:text-white">#{cancelledConfirmTicket.id}</span>
                    </div>
                </div>

                <CancellationReasonPicker
                  value={cancelledConfirmTicket.cancellationReason || ""}
                  reasons={cancellationReasons}
                  onChange={(reason) =>
                    setCancelledConfirmTicket((prev) =>
                      prev ? { ...prev, cancellationReason: reason } : prev,
                    )
                  }
                  onAddReason={handleAddCancellationReason}
                  title="سبب الإلغاء"
                  compact={true}
                />

                <div className="grid grid-cols-1 gap-3">
                    <button
                        type="button"
                        onClick={() => confirmCancelledRequest(true)}
                        className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                        <MessageCircle size={22} />
                        إرسال رسالة واتساب
                    </button>
                    <button
                        type="button"
                        onClick={() => handlePrintMiniReceipt({ ...cancelledConfirmTicket, status: "CANCELLED" })}
                        className="w-full bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer shadow-sm"
                    >
                        <Printer size={20} className="text-amber-600 dark:text-amber-400" />
                        طباعة إيصال للصيانة
                    </button>
                    <button
                        type="button"
                        onClick={() => confirmCancelledRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98] cursor-pointer"
                    >
                        <Archive size={20} className="text-gray-500 dark:text-gray-400" />
                        تحويل إلى الأرشيف (الملغية) دون إرسال
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsCancelledModalOpen(false);
                            setCancelledConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors cursor-pointer"
                    >
                        إلغاء
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP COMPLETED MODAL */}
      {isCompletedModalOpen && completedConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in overflow-y-auto">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-white/20 dark:border-slate-700 overflow-y-auto modal-max-h my-auto transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-emerald-500 to-teal-700 p-6 sm:p-7 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-15 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150 -z-10"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-3 p-3.5 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:scale-110">
                        <MessageCircle size={40} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-1.5 drop-shadow-sm">تم الإصلاح بنجاح! 🎉</h3>
                    <p className="text-white/85 text-sm font-medium">الجهاز جاهز للتسليم الآن. هل ترغب في إرسال إشعار للعميل؟</p>
                </div>
            </div>

            <div className="p-6 sm:p-7 space-y-5">
                <div className="bg-gray-50 dark:bg-slate-900/50 rounded-2xl p-4 sm:p-5 border border-gray-100 dark:border-slate-700 space-y-2.5">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{completedConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{completedConfirmTicket.deviceBrand} {completedConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">المبلغ المطلوب:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 text-lg">
                          {(calculateRemaining(
                            completedConfirmTicket.costEstimate || 0,
                            completedConfirmTicket.discount || 0,
                            completedConfirmTicket.paidAmount || 0
                          )).toFixed(2)} ر.س
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    <button
                        type="button"
                        onClick={() => confirmCompletedRequest(true)}
                        className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl py-3.5 flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                        <MessageCircle size={22} />
                        إرسال رسالة الجاهزية واستلام
                    </button>
                    <button
                        type="button"
                        onClick={() => handlePrintMiniReceipt({ ...completedConfirmTicket, status: "COMPLETED" })}
                        className="w-full bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold transition-all hover:scale-[1.01] active:scale-[0.98] cursor-pointer shadow-sm"
                    >
                        <Printer size={20} className="text-amber-600 dark:text-amber-400" />
                        طباعة إيصال للصيانة
                    </button>
                    <button
                        type="button"
                        onClick={() => confirmCompletedRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-3.5 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98] cursor-pointer"
                    >
                        <CheckCircle2 size={20} />
                        تغيير الحالة فقط بدون إشعار
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsCompletedModalOpen(false);
                            setCompletedConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors cursor-pointer"
                    >
                        إلغاء التغيير
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* WHATSAPP DELIVERED UNPAID MODAL */}
      {isDeliveredUnpaidModalOpen && deliveredUnpaidConfirmTicket && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-[2.5rem] w-full max-w-md shadow-2xl border border-white/20 dark:border-slate-700 overflow-hidden transform transition-all duration-300 scale-100 opacity-100 animate-scale-up">
            <div className="bg-gradient-to-br from-amber-500 to-orange-600 p-8 text-center relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-15 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white to-transparent scale-150 -z-10"></div>
                <div className="relative z-10 flex flex-col items-center">
                    <div className="mb-4 p-4 bg-white/20 backdrop-blur-md rounded-full shadow-lg border border-white/30 transform transition-transform hover:scale-110">
                        <Wallet size={48} className="text-white drop-shadow-lg" />
                    </div>
                    <h3 className="text-2xl font-black text-white mb-2 drop-shadow-sm font-sans">تأكيد التسليم غير المدفوع ⚠️</h3>
                    <p className="text-white/90 text-sm font-medium">سيتم تصنيف هذا الجهاز كـ (تم التسليم غير مدفوع) ونقله إلى القسم الخاص. هل ترغب في إشعار العميل عبر واتساب؟</p>
                </div>
            </div>

            <div className="p-8 space-y-6">
                <div className="bg-amber-50/50 dark:bg-amber-950/20 rounded-2xl p-5 border border-amber-200/50 dark:border-amber-900/30 space-y-3">
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">العميل:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{deliveredUnpaidConfirmTicket.customerName}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">الجهاز:</span>
                        <span className="font-bold text-gray-800 dark:text-white">{deliveredUnpaidConfirmTicket.deviceBrand} {deliveredUnpaidConfirmTicket.deviceModel}</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">المبلغ الإجمالي:</span>
                        <span className="font-bold text-gray-800 dark:text-white font-mono">{(deliveredUnpaidConfirmTicket.costEstimate || 0).toFixed(2)} ر.س</span>
                    </div>
                    <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-500 dark:text-gray-400">المدفوع:</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400 font-mono">{(deliveredUnpaidConfirmTicket.paidAmount || 0).toFixed(2)} ر.س</span>
                    </div>
                    <div className="pt-2 border-t border-amber-200/60 dark:border-amber-900/40 flex justify-between items-center text-sm">
                        <span className="font-bold text-amber-900 dark:text-amber-200">المتبقي غير المدفوع:</span>
                        <span className="font-black text-rose-600 dark:text-rose-400 text-lg font-mono">
                          {(calculateRemaining(
                            deliveredUnpaidConfirmTicket.costEstimate || 0,
                            deliveredUnpaidConfirmTicket.discount || 0,
                            deliveredUnpaidConfirmTicket.paidAmount || 0
                          )).toFixed(2)} ر.س
                        </span>
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-3">
                    <button
                        onClick={() => confirmDeliveredUnpaidRequest(true)}
                        className="w-full bg-[#25D366] hover:bg-[#20ba59] text-white rounded-2xl py-4 flex items-center justify-center gap-2 font-black transition-all shadow-lg shadow-emerald-500/30 hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
                    >
                        <MessageCircle size={22} />
                        إرسال رسالة واتساب والنقل
                    </button>
                    <button
                        onClick={() => confirmDeliveredUnpaidRequest(false)}
                        className="w-full bg-white dark:bg-slate-700 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl py-4 flex items-center justify-center gap-2 font-bold transition-all hover:bg-gray-50 dark:hover:bg-slate-600 active:scale-[0.98] cursor-pointer"
                    >
                        <Wallet size={20} className="text-amber-500" />
                        نقل إلى قسم (تسليم غير مدفوع) دون إشعار
                    </button>
                    <button
                        onClick={() => {
                            setIsDeliveredUnpaidModalOpen(false);
                            setDeliveredUnpaidConfirmTicket(null);
                        }}
                        className="w-full text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 py-2 text-sm font-bold transition-colors cursor-pointer"
                    >
                        إلغاء
                    </button>
                </div>
            </div>
          </div>
        </div>
      )}

      {/* SUCCESS NEW TICKET CREATED & WHATSAPP SEND PROMPT */}
      {newTicketCreated && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center z-[100] p-4 animate-in fade-in duration-300">
          <div className="bg-white dark:bg-slate-800 p-8 rounded-[2.5rem] shadow-2xl max-w-md w-full animate-in zoom-in duration-300 border border-emerald-100 dark:border-slate-705/50 text-center relative overflow-hidden">
            
            {/* Absolute decorative gradient highlights */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-emerald-500/10 dark:bg-emerald-500/5 rounded-full blur-3xl -z-10" />

            {/* Close cross on top left */}
            <button
              onClick={() => setNewTicketCreated(null)}
              className="absolute left-6 top-6 w-8 h-8 rounded-full bg-gray-50 dark:bg-slate-700/50 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-950/30 text-gray-400 dark:text-gray-500 flex items-center justify-center transition-colors"
            >
              <X size={18} />
            </button>

            {/* Animated Ring with Check / Message Icon */}
            <div className="relative w-24 h-24 mx-auto mb-6 flex items-center justify-center">
              <div className="absolute inset-0 bg-emerald-100 dark:bg-emerald-950/40 rounded-3xl rotate-6 animate-pulse" />
              <div className="absolute inset-0 bg-emerald-500/20 dark:bg-emerald-500/10 rounded-3xl -rotate-6" />
              <div className="relative w-16 h-16 bg-[#25D366] text-white rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
                <MessageCircle size={32} className="animate-bounce" />
              </div>
            </div>

            {/* Title / Info */}
            <h3 className="text-2xl font-black text-gray-900 dark:text-white mb-2">
              تم إنشاء التذكرة بنجاح! 🎉
            </h3>
            
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6 max-w-xs mx-auto">
              تذكرة رقم <span className="font-mono font-bold text-gray-800 dark:text-gray-200">#{newTicketCreated.id}</span> للعميل <span className="font-bold text-gray-800 dark:text-gray-200">{newTicketCreated.customerName}</span> قد سُجلت في النظام بنجاح.
            </p>

            {/* Badge for Details */}
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 mb-6 border border-slate-100 dark:border-slate-700 flex flex-col gap-2 text-right">
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">الجهاز والموديل:</span>
                <span className="font-bold text-gray-700 dark:text-gray-200">{newTicketCreated.deviceBrand} {newTicketCreated.deviceModel}</span>
              </div>
              <div className="flex justify-between text-xs">
                <span className="text-gray-400">حالة التذكرة:</span>
                <span className="px-2 py-0.5 rounded-lg bg-yellow-50 dark:bg-yellow-950/30 text-yellow-600 dark:text-yellow-400 font-bold">
                  {newTicketCreated.status === "PENDING" ? "تم استلام الجهاز" : "جديد (بانتظار الفحص)"}
                </span>
              </div>
            </div>

            {/* Buttons / Actions */}
            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  handlePrintReceipt(newTicketCreated);
                }}
                className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-2xl font-bold text-base transition-all flex items-center justify-center gap-3 shadow-md shadow-blue-500/10"
              >
                <Printer size={20} />
                طباعة ايصال للعميل
              </button>

              <button
                onClick={() => {
                  handlePrintReceiptA4(newTicketCreated);
                }}
                className="w-full py-3.5 bg-rose-600 hover:bg-rose-700 active:scale-[0.98] text-white rounded-2xl font-bold text-base transition-all flex items-center justify-center gap-3 shadow-md shadow-rose-500/10"
              >
                <FileDown size={20} />
                تحميل / مشاركة إيصال شامل (A4 PDF)
              </button>

              <button
                onClick={() => {
                  handlePrintMiniReceipt(newTicketCreated);
                }}
                className="w-full py-3.5 bg-white dark:bg-slate-700 hover:bg-gray-50 dark:hover:bg-slate-600 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-slate-600 rounded-2xl font-bold text-base transition-all flex items-center justify-center gap-3"
              >
                <Printer size={20} />
                طباعة ايصال للصيانة
              </button>

              <button
                onClick={() => {
                  handleWhatsApp(newTicketCreated);
                  setNewTicketCreated(null);
                }}
                className="w-full py-3.5 bg-[#25D366] hover:bg-[#20ba59] active:scale-[0.98] text-white rounded-2xl font-black text-base transition-all flex items-center justify-center gap-3 shadow-md shadow-emerald-500/10"
              >
                <MessageCircle size={20} />
                إرسال رسالة واتساب للعميل
              </button>

              <button
                onClick={() => setNewTicketCreated(null)}
                className="w-full py-2.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 text-center font-bold text-sm transition-colors"
              >
                إلغاء
              </button>
            </div>

          </div>
        </div>
      )}

      {/* QUICK ADD MODAL */}
      {quickAddType && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-fade-in">
          <div className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-sm shadow-2xl border border-gray-100 dark:border-slate-700 overflow-hidden transform transition-all duration-300 scale-100 opacity-100 relative">
            <div className="p-6 border-b border-gray-100 dark:border-slate-700 flex justify-between items-center bg-gray-50/50 dark:bg-slate-800/50">
              <h3 className="text-lg font-bold text-gray-800 dark:text-gray-100">
                {quickAddType === "CATEGORY" && "إضافة نوع جهاز جديد"}
                {quickAddType === "BRAND" && "إضافة ماركة جديدة"}
                {quickAddType === "MODEL" && "إضافة موديل جديد"}
                {quickAddType === "ACCESSORY" && "إضافة ملحق جديد"}
                {quickAddType === "PART" && "إضافة قطعة غيار جديدة"}
                {quickAddType === "ISSUE" && "إضافة وصف مشكلة جاهز"}
                {quickAddType === "TECHNICIAN" && "إضافة فني جديد"}
              </h3>
              <button
                onClick={() => {
                  setQuickAddType(null);
                  setQuickAddValue("");
                }}
                className="w-8 h-8 rounded-full bg-gray-100 dark:bg-slate-700 text-gray-500 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-bold text-gray-700 dark:text-gray-300">
                  الاسم <span className="text-red-500">*</span>
                </label>
                <input
                  ref={quickAddInputRef}
                  type="text"
                  className="w-full px-4 py-3 bg-gray-50 dark:bg-slate-700/50 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-primary-500 focus:bg-white dark:focus:bg-slate-700 outline-none text-gray-900 dark:text-white transition-all"
                  value={quickAddValue}
                  onChange={(e) => setQuickAddValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleQuickAddSave();
                  }}
                  placeholder="أدخل الاسم هنا..."
                />
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 dark:border-slate-700 bg-gray-50 dark:bg-slate-800 rounded-b-3xl flex justify-end gap-3 items-center">
              <button
                onClick={() => {
                  setQuickAddType(null);
                  setQuickAddValue("");
                }}
                className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-slate-700 rounded-lg font-bold transition-all border border-transparent hover:border-gray-200 dark:hover:border-slate-600"
              >
                إلغاء
              </button>
              <button
                onClick={handleQuickAddSave}
                disabled={!quickAddValue.trim()}
                className="px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-bold shadow-md shadow-primary-500/20 transition-all disabled:opacity-50"
              >
                حفظ وإضافة
              </button>
            </div>
          </div>
        </div>
      )}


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

      {/* Modern Read-Only Ticket Details Modal */}
      <TicketDetailsModal
        ticket={viewingTicket}
        isOpen={!!viewingTicket}
        onClose={() => setViewingTicket(null)}
        storeSettings={storeSettings}
        onEdit={(t) => handleOpenModal(t)}
        onPrintReceipt={handlePrintReceipt}
        onPrintReceiptA4={handlePrintReceiptA4}
        onPrintMini={handlePrintMiniReceipt}
        onWhatsApp={handleWhatsApp}
        onOpenFinancial={openFinancialModal}
      />

      {/* Modern Maintenance Notes Modal (عرض وتعديل ملاحظات الصيانة) */}
      <MaintenanceNotesModal
        ticket={notesModalTicket}
        isOpen={!!notesModalTicket}
        onClose={() => setNotesModalTicket(null)}
        onSave={(updatedTicket) => {
          setTickets((prev) =>
            prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
          );
          setNotesModalTicket(null);
          showToast("تم حفظ وتحديث ملاحظات الصيانة بنجاح 📝", "success");
        }}
      />

      {/* Manage Cancellation Reasons Modal */}
      <ManageCancellationReasonsModal
        isOpen={isManageReasonsModalOpen}
        onClose={() => setIsManageReasonsModalOpen(false)}
        reasons={cancellationReasons}
        onAddReason={handleAddCancellationReason}
        onDeleteReason={handleDeleteCancellationReason}
        usageCounts={cancellationReasonUsageCounts}
      />
      {/* In-App Receipt Preview Fallback (when browser popup/window.open is blocked) */}
      {receiptPreviewHtml && (
        <div className="fixed inset-0 z-[200] bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-fade-in">
          <div className="relative w-full max-w-4xl h-[92vh] bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-slate-700 overflow-hidden flex flex-col">
            <iframe
              srcDoc={receiptPreviewHtml}
              title="معاينة الإيصال للطباعة"
              className="w-full h-full border-0 bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default Tickets;
