import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useSmartDropdown, isTouchDevice } from "../utils/dropdownPosition";
import {
  X,
  Save,
  User,
  Smartphone,
  Cpu,
  Plus,
  Search,
  UserPlus,
  Phone,
  Tag,
  ScanLine,
  Plug,
  ShoppingCart,
  CreditCard,
  ClipboardList,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Trash2,
  Layers,
  FileText,
  Clock,
  LayoutGrid,
  ListOrdered,
  AlertCircle,
  HelpCircle,
  MessageCircle,
  Wrench,
  Pencil,
  Coins,
  RotateCcw,
  CheckCheck,
  Package,
  XCircle,
  Zap,
  CornerDownLeft
} from "lucide-react";
import { Customer, Ticket, StoreSettings, UsedPart, TicketStatusDefinition } from "../types";
import { ModernDropdown, StatusSelect, StatusPulsingBadge, openWhatsAppChat } from "./Tickets";
import { CancellationReasonPicker } from "./CancellationReasonSelector";
import { DEFAULT_CANCELLATION_REASONS, isCancellationStatus } from "../constants";

interface TicketFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingTicket: Ticket | null;
  formData: Partial<Ticket>;
  setFormData: React.Dispatch<React.SetStateAction<Partial<Ticket>>>;
  storeSettings: StoreSettings;
  setStoreSettings?: React.Dispatch<React.SetStateAction<StoreSettings>> | ((settings: StoreSettings | ((prev: StoreSettings) => StoreSettings)) => void);
  customers: Customer[];
  setCustomers: React.Dispatch<React.SetStateAction<Customer[]>>;
  onSave: (dataToSave?: Partial<Ticket>) => void;
  onQuickAdd: (type: "CATEGORY" | "BRAND" | "MODEL" | "ISSUE" | "ACCESSORY" | "PART" | "TECHNICIAN") => void;
  calculateRemaining: (cost: any, discount: any, paid: any) => number;
}

type ModalTab = "CUSTOMER_DEVICE" | "ISSUE_ACCESSORIES" | "PARTS" | "FINANCIAL" | "TECH_NOTES";

interface IndexedCustomerPhone {
  raw: string;
  norm: string;
  core: string;
  isPrimary: boolean;
}

interface IndexedCustomerEntry {
  customer: Customer;
  nameTrimmed: string;
  primaryNorm: string;
  phones: IndexedCustomerPhone[];
}

interface CustomerPhoneIndex {
  entries: IndexedCustomerEntry[];
  exactMap: Map<string, IndexedCustomerEntry[]>;
  prefixMap: Map<string, IndexedCustomerEntry[]>;
}

interface PhoneMatchResult {
  customer: Customer;
  isExact: boolean;
  matchedPhone: string;
}

interface PhoneAutofillFieldProps {
  externalPhone: string;
  customerId: string;
  customerName: string;
  isEditing: boolean;
  customerPhoneIndex: CustomerPhoneIndex;
  resetNonce: number;
  appliedNotice: string | null;
  normalizePhoneDigits: (raw: string) => string;
  normalizePhoneForMatch: (raw: string) => string;
  onPhoneChange: (val: string) => void;
  onClearPhone: () => void;
  onAutofillCustomer: (customer: Customer) => void;
  onAddAdditionalPhone: () => void;
  onPopoverOpenChange: (isOpen: boolean) => void;
}

const PhoneAutofillField: React.FC<PhoneAutofillFieldProps> = React.memo(({
  externalPhone,
  customerId,
  customerName,
  isEditing,
  customerPhoneIndex,
  resetNonce,
  appliedNotice,
  normalizePhoneDigits,
  normalizePhoneForMatch,
  onPhoneChange,
  onClearPhone,
  onAutofillCustomer,
  onAddAdditionalPhone,
  onPopoverOpenChange,
}) => {
  const [localPhone, setLocalPhone] = useState(externalPhone || "");
  const [isSkipped, setIsSkipped] = useState(false);
  const [isInputActive, setIsInputActive] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const lastEmittedPhoneRef = useRef(externalPhone || "");
  const closePhonePopover = useCallback(() => setIsInputActive(false), []);

  // Sync external phone only when changed externally (reset, "اختيار مسجل", modal reopen)
  useEffect(() => {
    const nextExt = externalPhone || "";
    if (nextExt !== lastEmittedPhoneRef.current) {
      lastEmittedPhoneRef.current = nextExt;
      setLocalPhone(nextExt);
    }
  }, [externalPhone]);

  useEffect(() => {
    const nextExt = externalPhone || "";
    lastEmittedPhoneRef.current = nextExt;
    setLocalPhone(nextExt);
    setIsSkipped(false);
    setIsInputActive(false);
    setHighlightedIndex(0);
  }, [resetNonce]);

  const normalizedTypedPhone = useMemo(
    () => normalizePhoneForMatch(localPhone),
    [localPhone, normalizePhoneForMatch]
  );

  // O(1) prefix & exact map lookup + zero sorting on keystrokes (entries are pre-sorted)
  const matches = useMemo<PhoneMatchResult[]>(() => {
    if (isEditing || isSkipped) return [];
    const inputNorm = normalizedTypedPhone;
    if (inputNorm.length < 3) return [];

    const inputCore = inputNorm.startsWith("0") ? inputNorm.slice(1) : inputNorm;
    const currentNameTrimmed = (customerName || "").trim();

    // 6 priority buckets capped at 4 items -> no .sort(), no localeCompare
    const buckets: PhoneMatchResult[][] = [[], [], [], [], [], []];
    const seenIds = new Set<string>();

    const evaluateCandidates = (pool: IndexedCustomerEntry[], allowContains: boolean) => {
      for (let i = 0; i < pool.length; i++) {
        const entry = pool[i];
        const cust = entry.customer;
        if (seenIds.has(cust.id)) continue;

        if (
          customerId === cust.id &&
          currentNameTrimmed === entry.nameTrimmed &&
          entry.primaryNorm === inputNorm
        ) {
          continue;
        }

        let bestScore = 6;
        let bestRaw = "";
        let exactMatch = false;

        for (let j = 0; j < entry.phones.length; j++) {
          const candidate = entry.phones[j];
          const pNorm = candidate.norm;
          const pCore = candidate.core;

          let score = 6;
          let isExact = false;

          if (pNorm === inputNorm || (inputCore.length >= 9 && pCore === inputCore)) {
            isExact = true;
            score = candidate.isPrimary ? 0 : 1;
          } else if (pNorm.startsWith(inputNorm) || (inputCore.length >= 3 && pCore.startsWith(inputCore))) {
            score = candidate.isPrimary ? 2 : 3;
          } else if (allowContains && (pNorm.includes(inputNorm) || (inputCore.length >= 4 && pCore.includes(inputCore)))) {
            score = candidate.isPrimary ? 4 : 5;
          }

          if (score < bestScore) {
            bestScore = score;
            bestRaw = candidate.raw;
            exactMatch = isExact;
          }
        }

        if (bestScore < 6 && buckets[bestScore].length < 4) {
          seenIds.add(cust.id);
          buckets[bestScore].push({
            customer: cust,
            isExact: exactMatch,
            matchedPhone: bestRaw,
          });
          if (buckets[0].length >= 4) return true; // Early exit: already 4 exact primary matches
        }
      }
      return false;
    };

    // Fast Path 1: Exact O(1) lookup
    const exactPool = customerPhoneIndex.exactMap.get(inputNorm) || (inputCore.length >= 9 ? customerPhoneIndex.exactMap.get(inputCore) : undefined);
    if (exactPool) {
      if (evaluateCandidates(exactPool, false)) {
        return buckets[0].slice(0, 4);
      }
    }

    // Fast Path 2: Prefix O(1) lookup (3 or 4 chars)
    const key4 = inputNorm.length >= 4 ? inputNorm.slice(0, 4) : inputNorm.slice(0, 3);
    const coreKey = inputCore.length >= 4 ? inputCore.slice(0, 4) : inputCore.slice(0, 3);
    const prefixPool = customerPhoneIndex.prefixMap.get(key4);
    if (prefixPool) {
      evaluateCandidates(prefixPool, false);
    }
    if (coreKey && coreKey !== key4) {
      const corePool = customerPhoneIndex.prefixMap.get(coreKey);
      if (corePool) evaluateCandidates(corePool, false);
    }

    let totalPrefix = buckets[0].length + buckets[1].length + buckets[2].length + buckets[3].length;
    if (totalPrefix < 4 && inputNorm.length >= 4) {
      // Fallback substring scan only if prefix matches < 4, stop early when 4 found
      for (let i = 0; i < customerPhoneIndex.entries.length; i++) {
        const entry = customerPhoneIndex.entries[i];
        const cust = entry.customer;
        if (seenIds.has(cust.id)) continue;
        if (
          customerId === cust.id &&
          currentNameTrimmed === entry.nameTrimmed &&
          entry.primaryNorm === inputNorm
        ) {
          continue;
        }
        let bestScore = 6;
        let bestRaw = "";
        for (let j = 0; j < entry.phones.length; j++) {
          const candidate = entry.phones[j];
          if (candidate.norm.includes(inputNorm) || candidate.core.includes(inputCore)) {
            const s = candidate.isPrimary ? 4 : 5;
            if (s < bestScore) {
              bestScore = s;
              bestRaw = candidate.raw;
            }
          }
        }
        if (bestScore < 6) {
          seenIds.add(cust.id);
          buckets[bestScore].push({
            customer: cust,
            isExact: false,
            matchedPhone: bestRaw,
          });
          totalPrefix++;
          if (totalPrefix >= 4 && buckets[4].length >= 4) break;
        }
      }
    }

    const result: PhoneMatchResult[] = [];
    for (let b = 0; b < 6 && result.length < 4; b++) {
      for (let k = 0; k < buckets[b].length && result.length < 4; k++) {
        result.push(buckets[b][k]);
      }
    }
    return result;
  }, [isEditing, isSkipped, normalizedTypedPhone, customerId, customerName, customerPhoneIndex]);

  const showPopover = !isEditing && !isSkipped && isInputActive && matches.length > 0;

  const { position: phonePopoverPos } = useSmartDropdown({
    isOpen: showPopover,
    onClose: closePhonePopover,
    triggerRef: containerRef,
    dropdownRef: popoverRef,
    options: {
      matchTriggerWidth: true,
      minWidth: 260,
      preferredMaxHeight: 320,
      align: "right",
      gap: 6,
    },
  });

  useEffect(() => {
    onPopoverOpenChange(showPopover);
  }, [showPopover, onPopoverOpenChange]);

  const renderHighlightedPhone = useCallback((rawPhone: string, queryDigits: string) => {
    if (!rawPhone || !queryDigits) return <span>{rawPhone}</span>;
    const altQuery = queryDigits.startsWith("0") ? queryDigits.slice(1) : queryDigits;
    let idx = rawPhone.indexOf(queryDigits);
    let len = queryDigits.length;
    if (idx === -1 && altQuery.length >= 3) {
      idx = rawPhone.indexOf(altQuery);
      len = altQuery.length;
    }
    if (idx === -1) return <span>{rawPhone}</span>;
    return (
      <span>
        {rawPhone.slice(0, idx)}
        <mark className="bg-blue-100 dark:bg-blue-900/70 text-blue-700 dark:text-blue-300 font-black rounded px-0.5">
          {rawPhone.slice(idx, idx + len)}
        </mark>
        {rawPhone.slice(idx + len)}
      </span>
    );
  }, []);

  const handleSelectMatch = useCallback((cust: Customer) => {
    const norm = normalizePhoneForMatch(cust.phone || "") || cust.phone || "";
    lastEmittedPhoneRef.current = norm;
    setLocalPhone(norm);
    setIsInputActive(false);
    setIsSkipped(false);
    onAutofillCustomer(cust);
  }, [normalizePhoneForMatch, onAutofillCustomer]);

  return (
    <>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
            <span>رقم الهاتف الأساسي</span>
            <span className="text-rose-500">*</span>
          </label>
          <button
            type="button"
            onClick={onAddAdditionalPhone}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800/60 text-[11px] font-bold transition-all shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
            title="إضافة رقم جوال إضافي للعميل (+)"
          >
            <Plus size={12} strokeWidth={3} />
            <span>رقم إضافي</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          {localPhone && (
            <button
              type="button"
              onClick={(e) => openWhatsAppChat(localPhone, e)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 hover:underline transition-colors"
              title={`محادثة واتساب مع ${localPhone}`}
            >
              <MessageCircle size={12} />
              <span>محادثة واتساب</span>
            </button>
          )}
          <span className="text-[11px] text-gray-400 font-mono">
            {localPhone.length} / 10 أرقام
          </span>
        </div>
      </div>

      <div ref={containerRef} className={`relative ${showPopover ? "z-[70]" : "z-10"}`}>
        <div className="relative">
          <Phone
            size={16}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="tel"
            maxLength={10}
            required
            className={`w-full pl-14 pr-10 py-2.5 bg-white dark:bg-slate-700/80 border rounded-xl focus:ring-2 outline-none text-xs sm:text-sm text-gray-900 dark:text-white font-mono transition-colors ${
              localPhone.length === 10
                ? "border-emerald-500 focus:ring-emerald-500"
                : localPhone.length > 0
                ? "border-amber-400 focus:ring-amber-500"
                : "border-gray-200 dark:border-slate-600 focus:ring-primary-500"
            }`}
            value={localPhone}
            onFocus={() => setIsInputActive(true)}
            onChange={(e) => {
              const val = normalizePhoneDigits(e.target.value).slice(0, 10);
              lastEmittedPhoneRef.current = val;
              setLocalPhone(val);
              setHighlightedIndex(0);
              if (val.length < 3 && isSkipped) {
                setIsSkipped(false);
              }
              setIsInputActive(true);
              onPhoneChange(val);
            }}
            onKeyDown={(e) => {
              if (!showPopover) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlightedIndex((prev) => (prev + 1) % matches.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightedIndex((prev) => (prev - 1 + matches.length) % matches.length);
              } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                const chosen = matches[highlightedIndex] || matches[0];
                if (chosen) handleSelectMatch(chosen.customer);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                e.nativeEvent.stopPropagation();
                setIsSkipped(true);
                setIsInputActive(false);
              }
            }}
            placeholder="05xxxxxxxx"
            dir="ltr"
          />
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {localPhone.length === 10 && (
              <Check size={15} className="text-emerald-500 font-bold" />
            )}
            {!isEditing && localPhone && (
              <button
                type="button"
                onClick={() => {
                  lastEmittedPhoneRef.current = "";
                  setLocalPhone("");
                  setIsSkipped(false);
                  setHighlightedIndex(0);
                  onClearPhone();
                }}
                className="p-0.5 rounded-full text-gray-400 hover:text-rose-500 hover:bg-gray-100 dark:hover:bg-slate-600 transition-colors cursor-pointer"
                title="مسح الرقم"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Modern Floating Phone Autofill Popover (New Ticket Only - Portal & iPad visualViewport Safe) */}
        {showPopover && phonePopoverPos &&
          createPortal(
            <div
              ref={popoverRef}
              dir="rtl"
              style={{
                top: phonePopoverPos.openUpwards ? undefined : phonePopoverPos.top,
                bottom: phonePopoverPos.openUpwards ? phonePopoverPos.bottom : undefined,
                left: phonePopoverPos.left,
                width: phonePopoverPos.width,
                maxWidth: "calc(100vw - 20px)",
              }}
              className="fixed z-[9999] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_22px_50px_-12px_rgba(15,23,42,0.32)] dark:shadow-[0_22px_50px_-12px_rgba(0,0,0,0.8)] ring-2 ring-blue-500/20 overflow-hidden isolate"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3.5 py-2.5 bg-blue-50 dark:bg-slate-800 border-b border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                    <Zap size={11} />
                  </span>
                  <span className="text-[11px] font-extrabold text-slate-800 dark:text-slate-100 truncate">
                    تعبئة تلقائية سريعة
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-blue-100/80 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[10px] font-bold shrink-0">
                    {matches.length} مطابق
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsSkipped(true);
                    setIsInputActive(false);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition-colors cursor-pointer shrink-0 touch-manipulation"
                >
                  <X size={12} />
                  <span>تخطي</span>
                </button>
              </div>

              <div
                className="p-1.5 space-y-1 overflow-y-auto custom-scrollbar overscroll-contain bg-white dark:bg-slate-900"
                style={{ maxHeight: Math.max(110, phonePopoverPos.maxHeight - 82) }}
              >
                {matches.map(({ customer: matchedCust, isExact, matchedPhone }, idx) => {
                  const isHighlighted = idx === (highlightedIndex < matches.length ? highlightedIndex : 0);
                  const initial = (matchedCust.name || "ع").trim().charAt(0);
                  return (
                    <button
                      key={matchedCust.id}
                      type="button"
                      onMouseEnter={() => setHighlightedIndex(idx)}
                      onClick={() => handleSelectMatch(matchedCust)}
                      className={`w-full text-right flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 transition-colors cursor-pointer group touch-manipulation ${
                        isHighlighted
                          ? "bg-blue-50 dark:bg-slate-800 ring-1 ring-blue-300 dark:ring-blue-700 shadow-2xs"
                          : "bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${
                            isExact
                              ? "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-xs ring-2 ring-emerald-200 dark:ring-emerald-800/60"
                              : "bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-xs"
                          }`}
                        >
                          {initial}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                              {matchedCust.name}
                            </span>
                            {isExact && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 size={10} />
                                تطابق تام
                              </span>
                            )}
                          </div>
                          <div
                            className="text-[11px] text-slate-500 dark:text-slate-400 font-mono flex items-center gap-1.5 flex-wrap mt-0.5"
                            dir="ltr"
                          >
                            {renderHighlightedPhone(matchedCust.phone || "", normalizedTypedPhone)}
                            {matchedPhone && matchedPhone !== matchedCust.phone && (
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-sans" dir="rtl">
                                (رقم إضافي: {matchedPhone})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold shrink-0 transition-colors ${
                          isExact
                            ? "bg-emerald-600 text-white shadow-xs group-hover:bg-emerald-700"
                            : isHighlighted
                            ? "bg-blue-600 text-white shadow-xs"
                            : "bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 group-hover:bg-blue-600 group-hover:text-white"
                        }`}
                      >
                        <span>تعبئة</span>
                        <CornerDownLeft size={12} />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="px-3.5 py-1.5 bg-slate-50 dark:bg-slate-800 border-t border-slate-200/80 dark:border-slate-700 hidden sm:flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                <span>↑↓ للتنقل • Enter للتعبئة الفورية</span>
                <span>Esc للتخطي</span>
              </div>
            </div>,
            document.body
          )}
      </div>

      {/* Compact Inline Pill on Blur if Exact Match Pending */}
      {!isEditing &&
        !isSkipped &&
        !isInputActive &&
        matches[0]?.isExact && (
          <div className="mt-1.5 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60">
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-200 truncate">
                عميل مسجل مطابق: {matches[0].customer.name}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleSelectMatch(matches[0].customer)}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
              >
                تعبئة تلقائية
              </button>
              <button
                type="button"
                onClick={() => setIsSkipped(true)}
                className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-slate-600 text-[11px] font-bold transition-colors cursor-pointer"
              >
                تخطي
              </button>
            </div>
          </div>
        )}

      {/* Instant Autofill Applied Confirmation */}
      {appliedNotice && (
        <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          <CheckCheck size={13} />
          <span>تمت تعبئة بيانات «{appliedNotice}» تلقائياً</span>
        </div>
      )}
    </>
  );
});

export const TicketFormModal: React.FC<TicketFormModalProps> = React.memo(({
  isOpen,
  onClose,
  editingTicket,
  formData: parentFormData,
  setFormData: parentSetFormData,
  storeSettings,
  setStoreSettings,
  customers,
  setCustomers,
  onSave,
  onQuickAdd,
  calculateRemaining,
}) => {
  // Local fast-buffered state: isolates keystrokes from the 6,700-line Tickets component for instant 0ms latency
  const [formData, setLocalFormData] = useState<Partial<Ticket>>(() => parentFormData || {});

  // Sync from parent when editingTicket changes
  const prevEditingTicketIdRef = useRef(editingTicket?.id);

  useEffect(() => {
    if (editingTicket?.id !== prevEditingTicketIdRef.current) {
      setLocalFormData(parentFormData || {});
      prevEditingTicketIdRef.current = editingTicket?.id;
    }
  }, [editingTicket?.id, parentFormData]);

  // Keep a ref to formData so callbacks always see latest state without delay
  const formDataRef = useRef(formData);
  formDataRef.current = formData;

  const syncTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Flush to parent immediately before critical actions like save or unmount
  const flushToParent = useCallback(() => {
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
    parentSetFormData(formDataRef.current);
  }, [parentSetFormData]);

  // Flush on unmount so parent always receives latest state when modal closes
  useEffect(() => {
    return () => {
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      parentSetFormData(formDataRef.current);
    };
  }, [parentSetFormData]);

  // Quiet idle sync to parentSetFormData wrapped in startTransition so heavy parent re-renders never block typing
  const syncToParent = useCallback((data: Partial<Ticket>) => {
    if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    syncTimeoutRef.current = setTimeout(() => {
      React.startTransition(() => {
        parentSetFormData(data);
      });
    }, 2500);
  }, [parentSetFormData]);

  // Wrap setFormData so any state change updates local instantly without blocking UI
  const setFormData = useCallback((action: React.SetStateAction<Partial<Ticket>>) => {
    setLocalFormData((prev) => {
      const next = typeof action === "function" ? action(prev) : action;
      formDataRef.current = next;
      syncToParent(next);
      return next;
    });
  }, [syncToParent]);

  const handleSaveCommit = useCallback(() => {
    flushToParent();
    onSave(formDataRef.current);
  }, [flushToParent, onSave]);

  const [activeTab, setActiveTab] = useState<ModalTab>("CUSTOMER_DEVICE");
  // Default to comprehensive ("all") view as requested ("افتراضي شامل في نافذة التذاكر")
  const [viewMode, setViewMode] = useState<"tabs" | "all">(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("ticket_form_view_mode");
      if (saved === "tabs" || saved === "all") return saved;
    }
    return "all";
  });

  const handleSetViewMode = (mode: "tabs" | "all") => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("ticket_form_view_mode", mode);
      } catch {}
    }
  };

  // Customer search & selection
  const [customerSearch, setCustomerSearch] = useState("");
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [customerMode, setCustomerMode] = useState<"search" | "new">("search");
  const [isPhoneAutofillOpen, setIsPhoneAutofillOpen] = useState(false);
  const [autofillAppliedNotice, setAutofillAppliedNotice] = useState<string | null>(null);
  const [phoneFieldResetNonce, setPhoneFieldResetNonce] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const customerNameInputRef = useRef<HTMLInputElement>(null);
  const autofillNoticeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Spare parts input states & refs
  const [newPartName, setNewPartName] = useState("");
  const [newPartPrice, setNewPartPrice] = useState("");
  const [newPartCost, setNewPartCost] = useState("");
  const [newPartQuantity, setNewPartQuantity] = useState(1);
  const [savePartToInventory, setSavePartToInventory] = useState(false);
  const [partMessage, setPartMessage] = useState<{ text: string; type: "success" | "info" | "error" } | null>(null);
  const [editingPartIndex, setEditingPartIndex] = useState<number | null>(null);
  const [editingPartNameValue, setEditingPartNameValue] = useState("");
  const [showPartSuggestions, setShowPartSuggestions] = useState(false);
  const [partDropdownTab, setPartDropdownTab] = useState<"ALL" | "INVENTORY" | "FREQUENT">("ALL");
  const [highlightedPartIndex, setHighlightedPartIndex] = useState<number>(-1);
  const [isAddPartOpen, setIsAddPartOpen] = useState(false);
  const partNameInputRef = useRef<HTMLInputElement>(null);
  const partInputContainerRef = useRef<HTMLDivElement>(null);
  const priceInputRef = useRef<HTMLInputElement>(null);
  const costInputRef = useRef<HTMLInputElement>(null);
  const customerDropdownBtnRef = useRef<HTMLButtonElement>(null);
  const customerDropdownMenuRef = useRef<HTMLDivElement>(null);
  const closeCustomerDropdown = useCallback(() => setShowCustomerDropdown(false), []);

  const { position: customerDropdownPos } = useSmartDropdown({
    isOpen: showCustomerDropdown,
    onClose: closeCustomerDropdown,
    triggerRef: customerDropdownBtnRef,
    dropdownRef: customerDropdownMenuRef,
    options: {
      preferredWidth: 360,
      minWidth: 260,
      maxWidth: 384,
      preferredMaxHeight: 340,
      align: "left",
      gap: 8,
    },
  });

  // Close part suggestions dropdown on outside click/touch
  useEffect(() => {
    const handlePartOutsideClick = (e: Event) => {
      if (
        partInputContainerRef.current &&
        !partInputContainerRef.current.contains(e.target as Node)
      ) {
        setShowPartSuggestions(false);
        setHighlightedPartIndex(-1);
      }
    };
    if (showPartSuggestions) {
      document.addEventListener("pointerdown", handlePartOutsideClick, true);
      document.addEventListener("mousedown", handlePartOutsideClick);
      document.addEventListener("touchstart", handlePartOutsideClick, { passive: true });
    }
    return () => {
      document.removeEventListener("pointerdown", handlePartOutsideClick, true);
      document.removeEventListener("mousedown", handlePartOutsideClick);
      document.removeEventListener("touchstart", handlePartOutsideClick);
    };
  }, [showPartSuggestions]);

  // Focus search when dropdown opens (skip autoFocus on touch/iPad so keyboard doesn't cover list)
  useEffect(() => {
    if (showCustomerDropdown && searchInputRef.current && !isTouchDevice()) {
      setTimeout(() => searchInputRef.current?.focus(), 120);
    }
  }, [showCustomerDropdown]);

  // Reset tab to first when opening new ticket and collapse add part form
  useEffect(() => {
    if (isOpen) {
      setIsAddPartOpen(false);
      setIsPhoneAutofillOpen(false);
      setAutofillAppliedNotice(null);
      setPhoneFieldResetNonce((n) => n + 1);
      if (!editingTicket) {
        setActiveTab("CUSTOMER_DEVICE");
        setCustomerMode("search");
      }
    }
  }, [isOpen, editingTicket]);

  // Cleanup autofill notice timer
  useEffect(() => {
    return () => {
      if (autofillNoticeTimeoutRef.current) clearTimeout(autofillNoticeTimeoutRef.current);
    };
  }, []);

  // Keyboard shortcuts (Esc to close modal when autofill didn't handle it, Ctrl+Enter / Cmd+Enter / Numpad to save)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape" || e.code === "Escape") {
        if (e.defaultPrevented) return;
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter")
      ) {
        e.preventDefault();
        handleSaveCommit();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, handleSaveCommit]);

  const filteredCustomers = useMemo(() => {
    if (!customerSearch) return customers.slice(0, 15);
    const searchLower = customerSearch.toLowerCase();
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(searchLower) ||
        c.phone.includes(customerSearch)
    ).slice(0, 20);
  }, [customers, customerSearch]);

  const normalizePhoneDigits = useCallback((raw: string) => {
    return (raw || "")
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[^\d]/g, "");
  }, []);

  const normalizePhoneForMatch = useCallback(
    (raw: string) => {
      let digits = normalizePhoneDigits(raw);
      if (digits.startsWith("00966")) digits = "0" + digits.slice(5);
      else if (digits.startsWith("966") && digits.length >= 11) digits = "0" + digits.slice(3);
      return digits;
    },
    [normalizePhoneDigits]
  );

  const customerPhoneIndex = useMemo<CustomerPhoneIndex>(() => {
    const collator = new Intl.Collator("ar");
    const entries: IndexedCustomerEntry[] = customers.map((cust) => {
      const phones = [
        { raw: cust.phone || "", isPrimary: true },
        ...(cust.additionalPhones || []).map((p) => ({ raw: p, isPrimary: false })),
      ]
        .map((item) => {
          const norm = normalizePhoneForMatch(item.raw);
          return {
            raw: item.raw,
            norm,
            core: norm.startsWith("0") ? norm.slice(1) : norm,
            isPrimary: item.isPrimary,
          };
        })
        .filter((item) => item.norm.length > 0);

      return {
        customer: cust,
        nameTrimmed: (cust.name || "").trim(),
        primaryNorm: normalizePhoneForMatch(cust.phone || ""),
        phones,
      };
    });

    // Sort once by name so search never needs localeCompare per keystroke
    entries.sort((a, b) => collator.compare(a.nameTrimmed, b.nameTrimmed));

    const exactMap = new Map<string, IndexedCustomerEntry[]>();
    const prefixMap = new Map<string, IndexedCustomerEntry[]>();

    const pushMap = (map: Map<string, IndexedCustomerEntry[]>, key: string, entry: IndexedCustomerEntry) => {
      if (!key) return;
      let list = map.get(key);
      if (!list) {
        list = [entry];
        map.set(key, list);
      } else if (list[list.length - 1] !== entry) {
        list.push(entry);
      }
    };

    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      for (let j = 0; j < entry.phones.length; j++) {
        const p = entry.phones[j];
        pushMap(exactMap, p.norm, entry);
        if (p.core.length >= 9) pushMap(exactMap, p.core, entry);

        if (p.norm.length >= 3) pushMap(prefixMap, p.norm.slice(0, 3), entry);
        if (p.norm.length >= 4) pushMap(prefixMap, p.norm.slice(0, 4), entry);
        if (p.core.length >= 3) pushMap(prefixMap, p.core.slice(0, 3), entry);
        if (p.core.length >= 4) pushMap(prefixMap, p.core.slice(0, 4), entry);
      }
    }

    return { entries, exactMap, prefixMap };
  }, [customers, normalizePhoneForMatch]);

  const handleSelectCustomer = useCallback((customer: Customer) => {
    const normalizedPhone = normalizePhoneForMatch(customer.phone || "");
    setFormData((prev) => ({
      ...prev,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: normalizedPhone || customer.phone,
      additionalPhones: Array.isArray(customer.additionalPhones) ? [...customer.additionalPhones] : [],
    }));
    setShowCustomerDropdown(false);
    setCustomerSearch("");
    setIsPhoneAutofillOpen(false);
    setPhoneFieldResetNonce((n) => n + 1);
  }, [normalizePhoneForMatch, setFormData]);

  const handleAutofillCustomer = useCallback((customer: Customer) => {
    handleSelectCustomer(customer);
    setAutofillAppliedNotice(customer.name);
    if (autofillNoticeTimeoutRef.current) clearTimeout(autofillNoticeTimeoutRef.current);
    autofillNoticeTimeoutRef.current = setTimeout(() => {
      setAutofillAppliedNotice(null);
    }, 2800);
  }, [handleSelectCustomer]);

  const handlePhoneInputSync = useCallback((val: string) => {
    formDataRef.current = { ...formDataRef.current, customerPhone: val };
    setAutofillAppliedNotice(null);
    React.startTransition(() => {
      setFormData((prev) => (prev.customerPhone === val ? prev : { ...prev, customerPhone: val }));
    });
  }, [setFormData]);

  const handleClearPhone = useCallback(() => {
    formDataRef.current = { ...formDataRef.current, customerPhone: "" };
    setAutofillAppliedNotice(null);
    setFormData((prev) => ({ ...prev, customerPhone: "" }));
  }, [setFormData]);

  const handleAddNewCustomerMode = () => {
    setCustomerMode("new");
    setIsPhoneAutofillOpen(false);
    setAutofillAppliedNotice(null);
    setPhoneFieldResetNonce((n) => n + 1);
    setFormData((prev) => ({
      ...prev,
      customerName: "",
      customerPhone: "",
      customerId: "",
      additionalPhones: [],
    }));
    setShowCustomerDropdown(false);
    setTimeout(() => customerNameInputRef.current?.focus(), 100);
  };

  const handleUseSearchAsName = () => {
    if (customerSearch.trim()) {
      setCustomerMode("new");
      setIsPhoneAutofillOpen(false);
      setAutofillAppliedNotice(null);
      setPhoneFieldResetNonce((n) => n + 1);
      setFormData((prev) => ({
        ...prev,
        customerName: customerSearch,
        customerId: "",
        customerPhone: "",
        additionalPhones: [],
      }));
      setShowCustomerDropdown(false);
      setCustomerSearch("");
    }
  };

  // Additional phones helpers
  const handleAddAdditionalPhone = useCallback(() => {
    setFormData((prev) => ({
      ...prev,
      additionalPhones: [...(prev.additionalPhones || []), ""],
    }));
  }, [setFormData]);

  const handleUpdateAdditionalPhone = (index: number, value: string) => {
    const cleaned = value.replace(/[^\d]/g, "");
    setFormData((prev) => {
      const list = [...(prev.additionalPhones || [])];
      list[index] = cleaned;
      return { ...prev, additionalPhones: list };
    });
  };

  const handleRemoveAdditionalPhone = (index: number) => {
    setFormData((prev) => {
      const list = (prev.additionalPhones || []).filter((_, i) => i !== index);
      return { ...prev, additionalPhones: list };
    });
  };

  // Accessories state & management (Edit & Delete support)
  const [editingAccessory, setEditingAccessory] = useState<string | null>(null);
  const [editingAccessoryValue, setEditingAccessoryValue] = useState("");
  const [newInlineAccessory, setNewInlineAccessory] = useState("");
  const [isAddingAccessoryInline, setIsAddingAccessoryInline] = useState(false);
  const [isAccessoryManageMode, setIsAccessoryManageMode] = useState(false);

  const allAccessories = useMemo(() => {
    const fromSettings = storeSettings.deviceAccessories || [];
    const fromTicket = formData.accessories || [];
    const combined = [...fromSettings];
    for (const item of fromTicket) {
      if (item && !combined.includes(item)) {
        combined.push(item);
      }
    }
    return combined;
  }, [storeSettings.deviceAccessories, formData.accessories]);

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

  const handleStartEditAccessory = (acc: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingAccessory(acc);
    setEditingAccessoryValue(acc);
  };

  const handleSaveEditAccessory = (oldAcc: string) => {
    const trimmed = editingAccessoryValue.trim();
    if (!trimmed || trimmed === oldAcc) {
      setEditingAccessory(null);
      setEditingAccessoryValue("");
      return;
    }

    // Update in storeSettings
    if (setStoreSettings) {
      setStoreSettings((prev: StoreSettings) => {
        const list = prev.deviceAccessories || [];
        const exists = list.includes(trimmed);
        const updated = list.map((item) => (item === oldAcc ? trimmed : item));
        return {
          ...prev,
          deviceAccessories: exists ? updated.filter((item, idx) => updated.indexOf(item) === idx) : updated,
        };
      });
    }

    // Update in current formData.accessories
    setFormData((prev) => {
      const current = prev.accessories || [];
      const updated = current.map((item) => (item === oldAcc ? trimmed : item));
      return {
        ...prev,
        accessories: updated,
      };
    });

    setEditingAccessory(null);
    setEditingAccessoryValue("");
  };

  const handleDeleteAccessory = (accToDelete: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();

    // Remove from storeSettings
    if (setStoreSettings) {
      setStoreSettings((prev: StoreSettings) => ({
        ...prev,
        deviceAccessories: (prev.deviceAccessories || []).filter((item) => item !== accToDelete),
      }));
    }

    // Remove from current ticket accessories
    setFormData((prev) => ({
      ...prev,
      accessories: (prev.accessories || []).filter((item) => item !== accToDelete),
    }));

    if (editingAccessory === accToDelete) {
      setEditingAccessory(null);
      setEditingAccessoryValue("");
    }
  };

  const handleAddInlineAccessory = () => {
    const trimmed = newInlineAccessory.trim();
    if (!trimmed) return;

    // Add to storeSettings if not exists
    if (setStoreSettings) {
      setStoreSettings((prev: StoreSettings) => {
        const list = prev.deviceAccessories || [];
        if (list.includes(trimmed)) return prev;
        return {
          ...prev,
          deviceAccessories: [...list, trimmed],
        };
      });
    }

    // Automatically select it for the current ticket
    setFormData((prev) => {
      const current = prev.accessories || [];
      if (current.includes(trimmed)) return prev;
      return {
        ...prev,
        accessories: [...current, trimmed],
      };
    });

    setNewInlineAccessory("");
    setIsAddingAccessoryInline(false);
  };

  // Common issues management
  const handleSelectCommonIssue = (issue: string) => {
    if (!issue) return;
    setFormData((prev) => ({
      ...prev,
      issueDescription: prev.issueDescription
        ? prev.issueDescription + "\n- " + issue
        : "- " + issue,
    }));
  };

  // Spare parts management
  const FREQUENT_PARTS = useMemo(() => [
    "شاشة",
    "بطارية",
    "مدخل شحن (كونكتور)",
    "كاميرا خلفية",
    "كاميرا أمامية",
    "سماعة أذن",
    "سبيكر خارجي",
    "مايكروفون",
    "زر باور / بصمة",
    "أزرار الصوت",
    "غطاء خلفي (ظهر)",
    "لوحة أم (مذربورد)",
    "معجون حراري",
    "آي سي باور (IC Power)",
    "تنظيف وصيانة داخلية",
  ], []);

  interface PartSuggestionItem {
    name: string;
    source: "inventory" | "frequent";
  }

  const allAvailableParts = useMemo<PartSuggestionItem[]>(() => {
    const inventoryList = storeSettings.spareParts || [];
    const inventoryItems: PartSuggestionItem[] = inventoryList.map((name) => ({
      name,
      source: "inventory",
    }));

    const frequentItems: PartSuggestionItem[] = FREQUENT_PARTS.filter(
      (fp) => !inventoryList.some((ip) => ip.trim().toLowerCase() === fp.trim().toLowerCase())
    ).map((name) => ({
      name,
      source: "frequent",
    }));

    return [...inventoryItems, ...frequentItems];
  }, [storeSettings.spareParts, FREQUENT_PARTS]);

  const filteredPartSuggestions = useMemo<PartSuggestionItem[]>(() => {
    let list = allAvailableParts;
    if (partDropdownTab === "INVENTORY") {
      list = list.filter((p) => p.source === "inventory");
    } else if (partDropdownTab === "FREQUENT") {
      list = list.filter((p) => p.source === "frequent");
    }

    if (!newPartName.trim()) {
      return list;
    }

    const term = newPartName.trim().toLowerCase();
    return list.filter((p) => p.name.toLowerCase().includes(term));
  }, [allAvailableParts, newPartName, partDropdownTab]);

  const handleSelectSuggestion = (partName: string) => {
    setNewPartName(partName);
    setShowPartSuggestions(false);
    setHighlightedPartIndex(-1);
    setTimeout(() => {
      priceInputRef.current?.focus();
      priceInputRef.current?.select();
    }, 60);
  };

  const handlePartInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showPartSuggestions) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setShowPartSuggestions(true);
        setHighlightedPartIndex(0);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddNewPart();
        return;
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedPartIndex((prev) =>
        prev < filteredPartSuggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedPartIndex((prev) =>
        prev > 0 ? prev - 1 : filteredPartSuggestions.length - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (highlightedPartIndex >= 0 && filteredPartSuggestions[highlightedPartIndex]) {
        handleSelectSuggestion(filteredPartSuggestions[highlightedPartIndex].name);
      } else if (newPartName.trim()) {
        handleSelectSuggestion(newPartName.trim());
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setShowPartSuggestions(false);
      setHighlightedPartIndex(-1);
    }
  };

  const calculatePartsTotal = (parts: UsedPart[] = []) => {
    return parts.reduce((sum, p) => sum + (Number(p.total) || ((Number(p.price) || 0) * (Number(p.quantity) || 1))), 0);
  };

  const handleAddNewPart = (
    nameInput?: string,
    priceInput?: number | string,
    costInput?: number | string,
    quantityInput?: number
  ) => {
    const rawName = nameInput !== undefined ? nameInput : newPartName;
    const cleanName = (rawName || "").trim();
    if (!cleanName) {
      setPartMessage({ text: "يرجى كتابة أو اختيار اسم قطعة الغيار لإضافتها", type: "error" });
      setTimeout(() => setPartMessage(null), 3000);
      return;
    }

    const priceVal = priceInput !== undefined ? (parseFloat(String(priceInput)) || 0) : (parseFloat(newPartPrice) || 0);
    const costVal = costInput !== undefined ? (parseFloat(String(costInput)) || 0) : (parseFloat(newPartCost) || 0);
    const qtyVal = quantityInput !== undefined ? Math.max(1, quantityInput) : Math.max(1, newPartQuantity || 1);

    const existingParts = (formData.partsUsed || []).map((p: any) =>
      typeof p === "string" ? { name: p, price: 0, quantity: 1, total: 0, cost: 0 } : p
    );

    const existingIndex = existingParts.findIndex(
      (p) => (p.name || "").trim().toLowerCase() === cleanName.toLowerCase()
    );

    let updatedParts: UsedPart[];
    if (existingIndex > -1) {
      // If it already exists, increment its quantity and update price if a new price was supplied
      updatedParts = existingParts.map((p, idx) => {
        if (idx === existingIndex) {
          const newQty = (p.quantity || 1) + qtyVal;
          const finalPrice = priceVal > 0 ? priceVal : (p.price || 0);
          const finalCost = costVal > 0 ? costVal : (p.cost || 0);
          return {
            ...p,
            price: finalPrice,
            cost: finalCost,
            quantity: newQty,
            total: finalPrice * newQty,
          };
        }
        return p;
      });
      setPartMessage({
        text: `تمت زيادة كمية القطعة "${cleanName}" إلى ${(existingParts[existingIndex].quantity || 1) + qtyVal} بنجاح!`,
        type: "success",
      });
    } else {
      const newPart: UsedPart = {
        name: cleanName,
        price: priceVal,
        cost: costVal,
        quantity: qtyVal,
        total: priceVal * qtyVal,
      };
      updatedParts = [...existingParts, newPart];
      setPartMessage({
        text: `تمت إضافة القطعة "${cleanName}" بنجاح!`,
        type: "success",
      });
    }

    const newPartsTotal = calculatePartsTotal(updatedParts);

    // Save to storeSettings if requested
    if (savePartToInventory && setStoreSettings) {
      const currentList = storeSettings.spareParts || [];
      if (!currentList.some((s) => s.toLowerCase() === cleanName.toLowerCase())) {
        setStoreSettings((prev: StoreSettings) => ({
          ...prev,
          spareParts: [...(prev.spareParts || []), cleanName],
        }));
      }
    }

    const oldPartsTotal = calculatePartsTotal(formData.partsUsed || []);

    setFormData((prev) => {
      const currentCost = Number(prev.costEstimate) || 0;
      let updatedCost: number;
      if (currentCost === 0 || currentCost === oldPartsTotal) {
        updatedCost = newPartsTotal;
      } else {
        const labor = Math.max(0, currentCost - oldPartsTotal);
        updatedCost = labor + newPartsTotal;
      }
      return {
        ...prev,
        partsUsed: updatedParts,
        costEstimate: updatedCost,
      };
    });

    setNewPartName("");
    setNewPartPrice("");
    setNewPartCost("");
    setNewPartQuantity(1);
    setShowPartSuggestions(false);
    setTimeout(() => setPartMessage(null), 3500);
  };

  const handleAddPart = (partName: string) => {
    handleAddNewPart(partName, 0, 0, 1);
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

    const oldPartsTotal = calculatePartsTotal(formData.partsUsed || []);
    const newPartsTotal = calculatePartsTotal(updatedParts);

    setFormData((prev) => {
      const currentCost = Number(prev.costEstimate) || 0;
      let updatedCost: number;
      if (currentCost === 0 || currentCost === oldPartsTotal) {
        updatedCost = newPartsTotal;
      } else {
        const labor = Math.max(0, currentCost - oldPartsTotal);
        updatedCost = labor + newPartsTotal;
      }
      return {
        ...prev,
        partsUsed: updatedParts,
        costEstimate: updatedCost,
      };
    });
  };

  const handleRemovePart = (index: number) => {
    const targetPart = formData.partsUsed?.[index];
    const updatedParts =
      formData.partsUsed?.filter((_, i) => i !== index) || [];

    const oldPartsTotal = calculatePartsTotal(formData.partsUsed || []);
    const newPartsTotal = calculatePartsTotal(updatedParts);

    setFormData((prev) => {
      const currentCost = Number(prev.costEstimate) || 0;
      let updatedCost: number;
      if (currentCost === 0 || currentCost === oldPartsTotal) {
        updatedCost = newPartsTotal;
      } else {
        const labor = Math.max(0, currentCost - oldPartsTotal);
        updatedCost = labor + newPartsTotal;
      }
      return {
        ...prev,
        partsUsed: updatedParts,
        costEstimate: updatedCost,
      };
    });
    if (targetPart) {
      setPartMessage({
        text: `تم حذف القطعة "${targetPart.name}" من التذكرة`,
        type: "info",
      });
      setTimeout(() => setPartMessage(null), 2500);
    }
  };

  const handleStartEditPartName = (index: number, currentName: string) => {
    setEditingPartIndex(index);
    setEditingPartNameValue(currentName);
  };

  const handleSavePartName = (index: number) => {
    const cleanName = editingPartNameValue.trim();
    if (cleanName) {
      const updatedParts = [...(formData.partsUsed || [])];
      if (updatedParts[index]) {
        updatedParts[index] = { ...updatedParts[index], name: cleanName };
        setFormData((prev) => ({ ...prev, partsUsed: updatedParts }));
      }
    }
    setEditingPartIndex(null);
    setEditingPartNameValue("");
  };

  // Financial helpers
  const handleSetFullPayment = () => {
    const cost = Number(formData.costEstimate) || 0;
    const discount = Number(formData.discount) || 0;
    const net = Math.max(0, cost - discount);
    setFormData((prev) => ({ ...prev, paidAmount: net }));
  };

  const handleSetHalfPayment = () => {
    const cost = Number(formData.costEstimate) || 0;
    const discount = Number(formData.discount) || 0;
    const net = Math.max(0, cost - discount);
    setFormData((prev) => ({ ...prev, paidAmount: Math.round(net / 2) }));
  };

  const handleResetPayment = () => {
    setFormData((prev) => ({ ...prev, paidAmount: 0 }));
  };

  const handleResetDiscount = () => {
    setFormData((prev) => ({ ...prev, discount: 0 }));
  };

  // Real-time calculations
  const partsCount = formData.partsUsed?.length || 0;
  const partsTotalSum = calculatePartsTotal(formData.partsUsed || []);
  const remainingAmount = calculateRemaining(
    formData.costEstimate,
    formData.discount,
    formData.paidAmount
  );

  const tabs: { id: ModalTab; label: string; icon: React.ReactNode; badge?: string | number }[] = [
    {
      id: "CUSTOMER_DEVICE",
      label: "العميل والجهاز",
      icon: <User size={17} />,
      badge: formData.customerName ? "✓" : undefined,
    },
    {
      id: "ISSUE_ACCESSORIES",
      label: "العطل والملحقات",
      icon: <Smartphone size={17} />,
      badge: formData.issueDescription?.trim() ? "✓" : undefined,
    },
    {
      id: "PARTS",
      label: "قطع الغيار",
      icon: <ShoppingCart size={17} />,
      badge: partsCount > 0 ? `${partsCount}` : undefined,
    },
    {
      id: "FINANCIAL",
      label: "الحساب والمالية",
      icon: <CreditCard size={17} />,
      badge: (Number(formData.costEstimate) || 0) > 0 ? `${(Number(formData.costEstimate) || 0).toFixed(0)} ر.س` : undefined,
    },
    {
      id: "TECH_NOTES",
      label: "الفني والملاحظات",
      icon: <ClipboardList size={17} />,
    },
  ];

  const currentTabIndex = tabs.findIndex((t) => t.id === activeTab);

  const handleNextTab = () => {
    if (currentTabIndex < tabs.length - 1) {
      setActiveTab(tabs[currentTabIndex + 1].id);
    }
  };

  const handlePrevTab = () => {
    if (currentTabIndex > 0) {
      setActiveTab(tabs[currentTabIndex - 1].id);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-3 md:p-5 lg:p-6 bg-black/60 backdrop-blur-md animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-slate-900 rounded-none sm:rounded-3xl w-full max-w-5xl h-full sm:h-auto max-h-full sm:modal-max-h flex flex-col shadow-2xl border-0 sm:border border-gray-200/90 dark:border-slate-800 overflow-hidden animate-scale-up">
        {/* ================= MODAL HEADER ================= */}
        <div className="px-3.5 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] sm:pt-4 pb-3 sm:pb-4 border-b border-gray-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 bg-slate-50/70 dark:bg-slate-900/90 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div
              className={`p-2 sm:p-2.5 rounded-2xl shrink-0 ${
                editingTicket
                  ? "bg-gradient-to-tr from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/20"
                  : "bg-gradient-to-tr from-primary-600 to-emerald-600 text-white shadow-md shadow-primary-500/20"
              }`}
            >
              {editingTicket ? <Cpu size={20} /> : <Plus size={20} />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white truncate">
                  {editingTicket
                    ? `تعديل التذكرة #${editingTicket.id}`
                    : "إضافة تذكرة صيانة جديدة"}
                </h3>
                <div className="flex items-center gap-1.5">
                  {editingTicket && (
                    <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 font-mono">
                      #{editingTicket.id}
                    </span>
                  )}
                  <StatusPulsingBadge statusKey={formData.status || "PENDING"} statusOptions={storeSettings.ticketStatuses} ticket={formData as Ticket} size={12} />
                </div>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                {editingTicket
                  ? "تحديث تفاصيل العميل، فحص العطل، قطع الغيار والحسابات المالية"
                  : "تسجيل جهاز العميل وفحص المشكلة والبدء في دورة الصيانة"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0 mr-auto sm:mr-0">
            {/* Ticket Status Selector directly in header */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-xl border border-gray-200/80 dark:border-slate-700 shadow-2xs">
              <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                حالة التذكرة:
              </span>
              <StatusSelect
                currentStatus={formData.status || "PENDING"}
                statusOptions={storeSettings.ticketStatuses}
                onStatusChange={(status) => {
                  setFormData((prev) => {
                    const next: Partial<Ticket> = { ...prev, status };
                    if (status === "DELIVERED") {
                      if (!prev.deliveredAt) next.deliveredAt = new Date().toISOString();
                      if (prev.wasCancelled === undefined && prev.wasRepaired === undefined) {
                        next.wasRepaired = true;
                        next.wasCancelled = false;
                      }
                    }
                    return next;
                  });
                }}
                className="py-0.5 px-2.5 text-xs"
              />
              {formData.status === "DELIVERED" && (
                <div className="flex items-center gap-1 border-r border-gray-200 dark:border-slate-700 pr-1.5 mr-1">
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        wasRepaired: true,
                        wasCancelled: false,
                      }))
                    }
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                      formData.wasCancelled !== true
                        ? "bg-emerald-500 text-white shadow-xs"
                        : "bg-gray-100 dark:bg-slate-700 text-gray-500 hover:text-emerald-600"
                    }`}
                    title="تمييز التذكرة كـ تم الإصلاح بنجاح"
                  >
                    <CheckCircle2 size={11} strokeWidth={2.8} />
                    <span>تم الإصلاح</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        wasRepaired: false,
                        wasCancelled: true,
                      }))
                    }
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-black transition-all flex items-center gap-1 cursor-pointer ${
                      formData.wasCancelled === true
                        ? "bg-rose-500 text-white shadow-xs"
                        : "bg-gray-100 dark:bg-slate-700 text-gray-500 hover:text-rose-600"
                    }`}
                    title="تمييز التذكرة كـ ملغية (بدون إصلاح)"
                  >
                    <XCircle size={11} strokeWidth={2.8} />
                    <span>ملغي</span>
                  </button>
                </div>
              )}
            </div>

            {/* View Mode Toggle: Tabs vs All (Comprehensive default) */}
            <div className="flex items-center p-1 bg-gray-100 dark:bg-slate-800 rounded-xl border border-gray-200 dark:border-slate-700 shadow-2xs">
              <button
                type="button"
                onClick={() => handleSetViewMode("all")}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "all"
                    ? "bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-xs ring-1 ring-black/5 dark:ring-white/10"
                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400"
                }`}
                title="عرض شامل لجميع الأقسام في شاشة واحدة (الوضع الافتراضي)"
              >
                <LayoutGrid size={13} />
                <span>شامل</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  افتراضي
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode("tabs")}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewMode === "tabs"
                    ? "bg-white dark:bg-slate-700 text-primary-600 dark:text-primary-400 shadow-xs ring-1 ring-black/5 dark:ring-white/10"
                    : "text-gray-500 hover:text-gray-800 dark:text-gray-400"
                }`}
                title="عرض مقسم بتبويبات سريعة ومنظمة"
              >
                <Layers size={13} />
                <span>تبويبات</span>
              </button>
            </div>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-full bg-gray-100 dark:bg-slate-800 flex items-center justify-center text-gray-500 hover:bg-rose-100 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors shrink-0 cursor-pointer"
              title="إغلاق (Esc)"
              aria-label="إغلاق النافذة"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* ================= TABS NAVIGATION (IN TABS MODE) ================= */}
        {viewMode === "tabs" && (
          <div className="bg-slate-50/50 dark:bg-slate-900/60 border-b border-gray-200/70 dark:border-slate-800 px-4 sm:px-6 py-2 overflow-x-auto custom-scrollbar shrink-0">
            <div className="flex items-center gap-1 sm:gap-2 min-w-max">
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 cursor-pointer ${
                      isActive
                        ? "bg-primary-600 text-white shadow-md shadow-primary-500/20 scale-[1.02]"
                        : "text-gray-600 dark:text-gray-300 hover:bg-gray-100/80 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className={isActive ? "text-white" : "text-gray-400 dark:text-gray-500"}>
                      {tab.icon}
                    </span>
                    <span>{tab.label}</span>
                    {tab.badge && (
                      <span
                        className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono ${
                          isActive
                            ? "bg-white/25 text-white"
                            : "bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400 border border-primary-100 dark:border-primary-900/40"
                        }`}
                      >
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= QUICK-JUMP NAVIGATION (IN ALL / COMPREHENSIVE MODE) ================= */}
        {viewMode === "all" && (
          <div className="bg-slate-50/80 dark:bg-slate-900/90 border-b border-gray-200/70 dark:border-slate-800 px-4 sm:px-6 py-2 overflow-x-auto custom-scrollbar shrink-0">
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-max">
              <span className="text-[11px] font-bold text-gray-400 dark:text-gray-500 ml-1">
                انتقال سريع:
              </span>
              {tabs.map((tab, idx) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    const el = document.getElementById(`ticket-sec-${tab.id}`);
                    el?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-gray-600 dark:text-gray-300 hover:text-primary-600 dark:hover:text-primary-400 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-gray-200 dark:hover:border-slate-700 transition-all cursor-pointer"
                >
                  <span className="text-gray-400">{tab.icon}</span>
                  <span>{idx + 1}. {tab.label}</span>
                  {tab.badge && (
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full font-bold font-mono bg-primary-50 dark:bg-primary-950/50 text-primary-600 dark:text-primary-400">
                      {tab.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ================= MODAL BODY / SECTIONS ================= */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 md:p-7 space-y-5 sm:space-y-6 custom-scrollbar">
          {/* SECTION 1: CUSTOMER & DEVICE */}
          {(viewMode === "all" || activeTab === "CUSTOMER_DEVICE") && (
            <div
              id="ticket-sec-CUSTOMER_DEVICE"
              className={`relative space-y-6 animate-fade-in scroll-mt-4 ${
                isPhoneAutofillOpen || showCustomerDropdown ? "z-50" : "z-20"
              }`}
            >
              {/* Top Banner or Section Header in All View */}
              {viewMode === "all" && (
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-slate-800">
                  <div className="w-2 h-5 bg-blue-600 rounded-full"></div>
                  <h4 className="font-extrabold text-gray-800 dark:text-gray-100 text-base">
                    1. بيانات العميل والجهاز
                  </h4>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Customer Details Card */}
                <div
                  className={`relative lg:col-span-6 bg-slate-50 dark:bg-slate-800 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between space-y-4 ${
                    isPhoneAutofillOpen || showCustomerDropdown ? "z-50" : "z-20"
                  }`}
                >
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg">
                        <User size={18} />
                      </div>
                      <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                        بيانات العميل
                      </span>
                    </div>

                    {!editingTicket && (
                      <div className="relative flex items-center gap-1.5">
                        <button
                          ref={customerDropdownBtnRef}
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setShowCustomerDropdown((prev) => !prev);
                          }}
                          className="px-2.5 py-1.5 bg-white dark:bg-slate-700 hover:bg-blue-50 dark:hover:bg-slate-600 text-blue-600 dark:text-blue-300 rounded-lg text-xs font-bold border border-blue-200 dark:border-slate-600 transition-all shadow-2xs flex items-center gap-1 touch-manipulation"
                        >
                          <Search size={13} />
                          <span>اختيار مسجل</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleAddNewCustomerMode}
                          className="px-2.5 py-1.5 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 text-blue-700 dark:text-blue-300 rounded-lg text-xs font-bold border border-blue-200/60 transition-all flex items-center gap-1 touch-manipulation"
                        >
                          <UserPlus size={13} />
                          <span>جديد</span>
                        </button>

                        {/* Customer Search Dropdown Flyout (Portal & iPad viewport-clamped) */}
                        {showCustomerDropdown && customerDropdownPos &&
                          createPortal(
                            <div
                              ref={customerDropdownMenuRef}
                              dir="rtl"
                              style={{
                                top: customerDropdownPos.openUpwards ? undefined : customerDropdownPos.top,
                                bottom: customerDropdownPos.openUpwards ? customerDropdownPos.bottom : undefined,
                                left: customerDropdownPos.left,
                                width: customerDropdownPos.width,
                                maxWidth: "calc(100vw - 20px)",
                              }}
                              className={`fixed z-[9999] flex flex-col bg-white dark:bg-slate-800 rounded-2xl shadow-2xl border border-gray-200 dark:border-slate-700 overflow-hidden animate-fade-in ring-4 ring-blue-500/10 ${customerDropdownPos.openUpwards ? "origin-bottom" : "origin-top"}`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="relative border-b border-gray-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 shrink-0">
                                <Search
                                  size={15}
                                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                                />
                                <input
                                  ref={searchInputRef}
                                  type="text"
                                  className="w-full pl-9 pr-10 py-3 bg-transparent text-xs sm:text-sm focus:outline-none text-gray-900 dark:text-white"
                                  placeholder="ابحث باسم العميل أو رقم الهاتف..."
                                  value={customerSearch}
                                  onChange={(e) => setCustomerSearch(e.target.value)}
                                />
                                {customerSearch && (
                                  <button
                                    type="button"
                                    onClick={() => setCustomerSearch("")}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-rose-500"
                                  >
                                    <X size={15} />
                                  </button>
                                )}
                              </div>

                              <div
                                className="overflow-y-auto custom-scrollbar overscroll-contain divide-y divide-gray-50 dark:divide-slate-700/50"
                                style={{ maxHeight: Math.max(110, customerDropdownPos.maxHeight - 92) }}
                              >
                                {filteredCustomers.length > 0 ? (
                                  filteredCustomers.map((cust) => (
                                    <button
                                      key={cust.id}
                                      type="button"
                                      onClick={() => handleSelectCustomer(cust)}
                                      className="w-full text-right px-4 py-2.5 hover:bg-blue-50/70 dark:hover:bg-slate-700/70 text-xs sm:text-sm flex items-center justify-between group transition-colors touch-manipulation"
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-slate-700 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-xs group-hover:bg-blue-600 group-hover:text-white transition-colors shrink-0">
                                          <User size={13} />
                                        </div>
                                        <div className="min-w-0">
                                          <span className="font-bold text-gray-800 dark:text-gray-200 block truncate">
                                            {cust.name}
                                          </span>
                                          <span className="text-[11px] text-gray-400 font-mono" dir="ltr">
                                            {cust.phone}
                                          </span>
                                        </div>
                                      </div>
                                      <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                                        اختيار ✓
                                      </span>
                                    </button>
                                  ))
                                ) : (
                                  <div className="p-4 text-center">
                                    <p className="text-xs text-gray-400 mb-2">
                                      لا يوجد عميل مطابق للبحث
                                    </p>
                                    {customerSearch && (
                                      <button
                                        type="button"
                                        onClick={handleUseSearchAsName}
                                        className="text-xs text-blue-600 hover:text-blue-700 font-bold bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 rounded-lg flex items-center gap-1 mx-auto"
                                      >
                                        <UserPlus size={13} />
                                        استخدم "{customerSearch}" كاسم جديد
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>

                              <div className="p-2 bg-slate-50 dark:bg-slate-800/90 text-center border-t border-gray-100 dark:border-slate-700 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setShowCustomerDropdown(false)}
                                  className="text-[11px] font-bold text-gray-500 hover:text-gray-700 dark:text-gray-400 px-3 py-1 touch-manipulation"
                                >
                                  إغلاق القائمة
                                </button>
                              </div>
                            </div>,
                            document.body
                          )}
                      </div>
                    )}
                  </div>

                  {/* Gender Selector (السيد / السيدة) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-600 dark:text-gray-300">
                      لقب العميل
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            customerGender: prev.customerGender === "MALE" ? undefined : "MALE",
                          }))
                        }
                        className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${
                          formData.customerGender === "MALE"
                            ? "bg-blue-50 dark:bg-blue-900/30 border-blue-500 text-blue-600 dark:text-blue-400 shadow-xs ring-1 ring-blue-500/20"
                            : "bg-white dark:bg-slate-700/60 border-gray-200 dark:border-slate-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                        <span>السيد (ذكر)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setFormData((prev) => ({
                            ...prev,
                            customerGender: prev.customerGender === "FEMALE" ? undefined : "FEMALE",
                          }))
                        }
                        className={`py-2 px-3 rounded-xl border flex items-center justify-center gap-2 font-bold text-xs transition-all cursor-pointer ${
                          formData.customerGender === "FEMALE"
                            ? "bg-pink-50 dark:bg-pink-900/30 border-pink-500 text-pink-600 dark:text-pink-400 shadow-xs ring-1 ring-pink-500/20"
                            : "bg-white dark:bg-slate-700/60 border-gray-200 dark:border-slate-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50"
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-pink-500"></span>
                        <span>السيدة (أنثى)</span>
                      </button>
                    </div>
                  </div>

                  {/* Customer Name */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
                      <span>اسم العميل</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User
                        size={16}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                      <input
                        ref={customerNameInputRef}
                        type="text"
                        required
                        className="w-full pl-3.5 pr-10 py-2.5 bg-white dark:bg-slate-700/80 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-xs sm:text-sm text-gray-900 dark:text-white transition-all"
                        value={formData.customerName || ""}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            customerName: e.target.value,
                          }))
                        }
                        placeholder="الاسم الكامل للعميل"
                      />
                    </div>
                  </div>

                  {/* Customer Phone (Isolated fast component for zero keystroke lag) */}
                  <div className="space-y-2">
                    <PhoneAutofillField
                      externalPhone={formData.customerPhone || ""}
                      customerId={formData.customerId || ""}
                      customerName={formData.customerName || ""}
                      isEditing={Boolean(editingTicket)}
                      customerPhoneIndex={customerPhoneIndex}
                      resetNonce={phoneFieldResetNonce}
                      appliedNotice={autofillAppliedNotice}
                      normalizePhoneDigits={normalizePhoneDigits}
                      normalizePhoneForMatch={normalizePhoneForMatch}
                      onPhoneChange={handlePhoneInputSync}
                      onClearPhone={handleClearPhone}
                      onAutofillCustomer={handleAutofillCustomer}
                      onAddAdditionalPhone={handleAddAdditionalPhone}
                      onPopoverOpenChange={setIsPhoneAutofillOpen}
                    />

                    {/* Additional Phones List */}
                    {formData.additionalPhones && formData.additionalPhones.length > 0 ? (
                      <div className="space-y-2 pt-2 border-t border-dashed border-gray-200 dark:border-slate-700">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-gray-600 dark:text-gray-300 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                            <span>أرقام الجوال الإضافية للعميل:</span>
                          </span>
                          <button
                            type="button"
                            onClick={handleAddAdditionalPhone}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 hover:bg-blue-100 dark:bg-blue-950/50 dark:hover:bg-blue-900/60 text-blue-600 dark:text-blue-400 text-[11px] font-bold border border-blue-200 dark:border-blue-800/50 transition-colors cursor-pointer"
                            title="إضافة رقم جوال آخر (+)"
                          >
                            <Plus size={11} strokeWidth={3} />
                            <span>إضافة رقم آخر</span>
                          </button>
                        </div>
                        {formData.additionalPhones.map((phone, idx) => (
                          <div key={idx} className="space-y-1 p-2 bg-gray-50/70 dark:bg-slate-700/40 rounded-xl border border-gray-200/80 dark:border-slate-600/70">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">
                                رقم جوال إضافي #{idx + 1}
                              </span>
                              <div className="flex items-center gap-2">
                                {phone && (
                                  <button
                                    type="button"
                                    onClick={(e) => openWhatsAppChat(phone, e)}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 hover:underline transition-colors"
                                    title={`محادثة واتساب مع ${phone}`}
                                  >
                                    <MessageCircle size={11} />
                                    <span>محادثة واتساب</span>
                                  </button>
                                )}
                                <span className="text-[10px] text-gray-400 font-mono">
                                  {phone?.length || 0} / 10
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <div className="relative flex-1">
                                <Phone
                                  size={15}
                                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                                />
                                <input
                                  type="tel"
                                  maxLength={10}
                                  className={`w-full pl-9 pr-9 py-2 bg-white dark:bg-slate-700 border rounded-lg focus:ring-2 outline-none text-xs text-gray-900 dark:text-white font-mono transition-all ${
                                    phone && phone.length === 10
                                      ? "border-emerald-500 focus:ring-emerald-500"
                                      : phone && phone.length > 0
                                      ? "border-amber-400 focus:ring-amber-500"
                                      : "border-gray-200 dark:border-slate-600 focus:ring-primary-500"
                                  }`}
                                  value={phone || ""}
                                  onChange={(e) => handleUpdateAdditionalPhone(idx, e.target.value)}
                                  placeholder="05xxxxxxxx"
                                  dir="ltr"
                                />
                                {phone && phone.length === 10 && (
                                  <Check
                                    size={15}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-emerald-500 font-bold"
                                  />
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleRemoveAdditionalPhone(idx)}
                                className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg border border-rose-200 dark:border-rose-900/50 transition-colors shrink-0 cursor-pointer"
                                title="حذف هذا الرقم"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleAddAdditionalPhone}
                        className="w-full py-2 px-3 rounded-xl border border-dashed border-gray-300 dark:border-slate-600 text-gray-500 dark:text-gray-400 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                      >
                        <Plus size={14} strokeWidth={2.5} className="text-blue-500" />
                        <span>إضافة رقم جوال إضافي للعميل (+)</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Device Details Card */}
                <div className="lg:col-span-6 bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 flex flex-col justify-between space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-lg">
                        <Smartphone size={18} />
                      </div>
                      <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                        بيانات ومواصفات الجهاز
                      </span>
                    </div>

                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400 border border-purple-200/50">
                      {formData.deviceType || "جهاز إلكتروني"}
                    </span>
                  </div>

                  {/* Device Type */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        نوع الجهاز (الفئة)
                      </label>
                      <button
                        type="button"
                        onClick={() => onQuickAdd("CATEGORY")}
                        className="text-purple-600 hover:text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded text-[11px] font-bold border border-purple-200 dark:border-purple-800"
                        title="إضافة نوع جهاز جديد"
                      >
                        + فئة جديدة
                      </button>
                    </div>
                    <ModernDropdown
                      value={formData.deviceType}
                      options={storeSettings.deviceCategories}
                      onChange={(val) =>
                        setFormData((prev) => ({ ...prev, deviceType: val }))
                      }
                      placeholder="اختر نوع الجهاز..."
                      icon={<ScanLine size={16} />}
                    />
                  </div>

                  {/* Device Brand */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        الماركة (Brand)
                      </label>
                      <button
                        type="button"
                        onClick={() => onQuickAdd("BRAND")}
                        className="text-purple-600 hover:text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded text-[11px] font-bold border border-purple-200 dark:border-purple-800"
                        title="إضافة ماركة جديدة"
                      >
                        + ماركة جديدة
                      </button>
                    </div>
                    <ModernDropdown
                      value={formData.deviceBrand}
                      options={storeSettings.deviceBrands}
                      onChange={(val) =>
                        setFormData((prev) => ({ ...prev, deviceBrand: val }))
                      }
                      placeholder="اختر الماركة (Apple, Samsung, إلخ)..."
                      icon={<Tag size={16} />}
                      searchable
                    />
                  </div>

                  {/* Device Model */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        موديل الجهاز (Model)
                      </label>
                      <button
                        type="button"
                        onClick={() => onQuickAdd("MODEL")}
                        className="text-purple-600 hover:text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2 py-0.5 rounded text-[11px] font-bold border border-purple-200 dark:border-purple-800"
                        title="حفظ الموديل في القائمة"
                      >
                        + حفظ موديل
                      </button>
                    </div>
                    <div className="relative">
                      <Cpu
                        size={16}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400"
                      />
                      <input
                        list="modalSavedModels"
                        type="text"
                        className="w-full pl-3.5 pr-10 py-2.5 bg-white dark:bg-slate-700/80 border border-gray-200 dark:border-slate-600 rounded-xl focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none text-xs sm:text-sm text-gray-900 dark:text-white transition-all"
                        value={formData.deviceModel || ""}
                        onChange={(e) =>
                          setFormData((prev) => ({
                            ...prev,
                            deviceModel: e.target.value,
                          }))
                        }
                        placeholder="مثال: iPhone 14 Pro Max / Dell XPS 15"
                      />
                      <datalist id="modalSavedModels">
                        {storeSettings.deviceModels?.map((model) => (
                          <option key={model} value={model} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: ISSUE DESCRIPTION & ACCESSORIES */}
          {(viewMode === "all" || activeTab === "ISSUE_ACCESSORIES") && (
            <div id="ticket-sec-ISSUE_ACCESSORIES" className="space-y-6 animate-fade-in scroll-mt-4">
              {viewMode === "all" && (
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-slate-800 pt-2">
                  <div className="w-2 h-5 bg-purple-600 rounded-full"></div>
                  <h4 className="font-extrabold text-gray-800 dark:text-gray-100 text-base">
                    2. تفاصيل العطل والملحقات المستلمة
                  </h4>
                </div>
              )}

              {/* Problem Description Card */}
              <div className="bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-slate-700/60">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
                      <FileText size={18} />
                    </div>
                    <div>
                      <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                        شرح العطل والمشكلة المُبلغ عنها
                      </span>
                      <span className="text-rose-500 font-bold mr-1">*</span>
                    </div>
                  </div>

                  {/* Actions Toolbar: Common Issues */}
                  <div className="flex items-center gap-2">
                    <div className="w-48 sm:w-56">
                      <ModernDropdown
                        value=""
                        placeholder="أعطال شائعة جاهزة..."
                        options={storeSettings.commonIssues || []}
                        onChange={handleSelectCommonIssue}
                        className="py-1 text-xs"
                        searchable
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => onQuickAdd("ISSUE")}
                      className="text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1.5 rounded-xl text-xs font-bold border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
                      title="تعريف عطل شائع جديد"
                    >
                      + إضافة عطل
                    </button>
                  </div>
                </div>

                {/* Textarea for issue description */}
                <div className="relative">
                  <textarea
                    rows={4}
                    required
                    className="w-full px-4 py-3 bg-white dark:bg-slate-700/80 border border-gray-200 dark:border-slate-600 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-xs sm:text-sm text-gray-900 dark:text-white transition-all resize-y leading-relaxed"
                    value={formData.issueDescription || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        issueDescription: e.target.value,
                      }))
                    }
                    placeholder="اشرح بالتفصيل المشكلة التي يعاني منها الجهاز، وأي تفاصيل ذكرها العميل..."
                  ></textarea>
                </div>
              </div>

              {/* Received Accessories Card with Edit, Delete & Add support */}
              <div className="bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-gray-100 dark:border-slate-700/60">
                  <div className="flex items-center gap-2">
                    <div className="p-1.5 bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 rounded-lg">
                      <Plug size={18} />
                    </div>
                    <div>
                      <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                        الملحقات المستلمة مع الجهاز
                      </span>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        حدد الملحقات المستلمة، ويمكنك تعديل أو حذف أي ملحق مباشرة
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Toggle Manage Mode (Show Edit & Delete controls) */}
                    <button
                      type="button"
                      onClick={() => setIsAccessoryManageMode((prev) => !prev)}
                      className={`px-2.5 py-1 rounded-xl text-xs font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                        isAccessoryManageMode
                          ? "bg-purple-600 text-white border-purple-600 shadow-xs"
                          : "bg-white dark:bg-slate-700/60 text-purple-600 dark:text-purple-300 border-purple-200 dark:border-purple-800/60 hover:bg-purple-50 dark:hover:bg-purple-950/40"
                      }`}
                      title={isAccessoryManageMode ? "إنهاء وضع إدارة الملحقات" : "تفعيل أزرار التعديل والحذف للملحقات"}
                    >
                      <Pencil size={12} />
                      <span>{isAccessoryManageMode ? "إنهاء الإدارة" : "إدارة الملحقات"}</span>
                    </button>

                    {/* Quick Add Button */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingAccessoryInline((prev) => !prev);
                        setEditingAccessory(null);
                      }}
                      className="text-purple-600 hover:text-purple-700 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50 px-2.5 py-1 rounded-xl text-xs font-bold border border-purple-200 dark:border-purple-800 flex items-center gap-1 cursor-pointer transition-colors"
                      title="إضافة ملحق جديد"
                    >
                      <Plus size={13} />
                      <span>ملحق جديد</span>
                    </button>
                  </div>
                </div>

                {/* Inline Add Accessory Form */}
                {isAddingAccessoryInline && (
                  <div className="flex flex-wrap items-center gap-2 p-2.5 bg-purple-50/70 dark:bg-purple-950/30 rounded-xl border border-purple-200 dark:border-purple-800/60 animate-in fade-in slide-in-from-top-1">
                    <input
                      type="text"
                      value={newInlineAccessory}
                      onChange={(e) => setNewInlineAccessory(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddInlineAccessory();
                        } else if (e.key === "Escape") {
                          setIsAddingAccessoryInline(false);
                        }
                      }}
                      placeholder="اكتب اسم الملحق الجديد (مثلاً: شاحن سريع، قلم ذكي، جراب...)"
                      className="flex-1 min-w-[200px] px-3 py-1.5 text-xs font-bold rounded-lg border border-purple-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-purple-500"
                      autoFocus
                    />
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleAddInlineAccessory}
                        disabled={!newInlineAccessory.trim()}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-700 active:scale-95 text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        إضافة للتذكرة
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingAccessoryInline(false);
                          setNewInlineAccessory("");
                        }}
                        className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-lg cursor-pointer"
                        title="إلغاء"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                )}

                {/* Accessory Chips with Select, Edit & Delete */}
                <div className="flex flex-wrap gap-2 pt-0.5">
                  {allAccessories.map((acc) => {
                    const isSelected = formData.accessories?.includes(acc);
                    const isEditing = editingAccessory === acc;

                    if (isEditing) {
                      return (
                        <div
                          key={acc}
                          className="inline-flex items-center gap-1.5 bg-purple-50 dark:bg-purple-950/70 border-2 border-purple-500 rounded-xl p-1 shadow-xs animate-in fade-in"
                        >
                          <input
                            type="text"
                            value={editingAccessoryValue}
                            onChange={(e) => setEditingAccessoryValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveEditAccessory(acc);
                              } else if (e.key === "Escape") {
                                setEditingAccessory(null);
                              }
                            }}
                            className="px-2 py-1 text-xs font-bold rounded-lg bg-white dark:bg-slate-900 text-gray-900 dark:text-white outline-none w-32 sm:w-40 border border-purple-200 dark:border-slate-700 focus:ring-1 focus:ring-purple-500"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEditAccessory(acc)}
                            className="p-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer"
                            title="حفظ الاسم الجديد"
                          >
                            <Check size={13} strokeWidth={3} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingAccessory(null)}
                            className="p-1 bg-gray-200 dark:bg-slate-700 hover:bg-gray-300 text-gray-600 dark:text-gray-300 rounded-lg transition-colors cursor-pointer"
                            title="إلغاء التعديل"
                          >
                            <X size={13} />
                          </button>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={acc}
                        className={`group relative inline-flex items-center rounded-xl border text-xs sm:text-sm font-bold transition-all shadow-2xs ${
                          isSelected
                            ? "bg-purple-600 text-white border-purple-600 shadow-purple-500/20"
                            : "bg-white dark:bg-slate-700/60 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-slate-600 hover:border-purple-300 dark:hover:border-purple-700"
                        }`}
                      >
                        {/* Toggle Selection area */}
                        <button
                          type="button"
                          onClick={() => handleToggleAccessory(acc)}
                          className="px-3 py-1.5 flex items-center gap-1.5 cursor-pointer select-none"
                          title={isSelected ? "إلغاء تحديد الملحق من التذكرة" : "تحديد الملحق للتذكرة"}
                        >
                          {isSelected && <Check size={13} strokeWidth={3} />}
                          <span>{acc}</span>
                        </button>

                        {/* Edit & Delete Action Buttons */}
                        <div
                          className={`flex items-center pl-1.5 border-r ${
                            isSelected
                              ? "border-purple-500/80 text-purple-100"
                              : "border-gray-200 dark:border-slate-600/70 text-gray-400"
                          } ${isAccessoryManageMode ? "flex" : "hidden group-hover:flex"}`}
                        >
                          <button
                            type="button"
                            onClick={(e) => handleStartEditAccessory(acc, e)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isSelected
                                ? "hover:bg-purple-700 text-purple-100 hover:text-white"
                                : "hover:bg-purple-50 dark:hover:bg-slate-600 hover:text-purple-600 dark:hover:text-purple-300"
                            }`}
                            title={`تعديل ملحق «${acc}»`}
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteAccessory(acc, e)}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              isSelected
                                ? "hover:bg-rose-700 text-rose-100 hover:text-white"
                                : "hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 dark:hover:text-rose-400"
                            }`}
                            title={`حذف ملحق «${acc}» نهائياً`}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {allAccessories.length === 0 && (
                    <p className="text-xs text-gray-400 italic py-1">
                      لا توجد ملحقات مسجلة حالياً. انقر على «ملحق جديد» لإضافة ملحق مستلم مع الجهاز.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: SPARE PARTS */}
          {(viewMode === "all" || activeTab === "PARTS") && (
            <div id="ticket-sec-PARTS" className="space-y-6 animate-fade-in scroll-mt-4">
              {viewMode === "all" && (
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-slate-800 pt-2">
                  <div className="w-2 h-5 bg-orange-500 rounded-full"></div>
                  <h4 className="font-extrabold text-gray-800 dark:text-gray-100 text-base">
                    3. قطع الغيار والمستهلكات المستخدمة
                  </h4>
                </div>
              )}

              {/* Feedback toast / message for parts */}
              {partMessage && (
                <div
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs font-bold animate-fade-in ${
                    partMessage.type === "success"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800"
                      : partMessage.type === "error"
                      ? "bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800"
                      : "bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {partMessage.type === "success" && <CheckCircle2 size={16} />}
                    {partMessage.type === "error" && <AlertCircle size={16} />}
                    {partMessage.type === "info" && <RotateCcw size={16} />}
                    <span>{partMessage.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPartMessage(null)}
                    className="p-1 hover:opacity-70"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 space-y-5">
                {/* Header */}
                <div className="flex items-center gap-2 pb-3 border-b border-gray-200/70 dark:border-slate-700/60">
                  <div className="p-2 bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-xl shadow-2xs">
                    <ShoppingCart size={20} />
                  </div>
                  <div>
                    <span className="font-extrabold text-gray-800 dark:text-gray-100 text-sm sm:text-base">
                      إدارة قطع الغيار والمستهلكات
                    </span>
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                      أضف قطع الغيار المستخدمة لحساب تكلفة الإصلاح وأرباح التذكرة بدقة
                    </p>
                  </div>
                </div>


                {/* Parts Table */}
                <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 shadow-2xs">
                  <table className="w-full text-center text-xs sm:text-sm">
                    <thead>
                      <tr className="bg-slate-100/70 dark:bg-slate-700/50 text-gray-600 dark:text-gray-300 border-b border-gray-200 dark:border-slate-700 font-bold">
                        <th className="px-4 py-3 text-right">اسم القطعة</th>
                        <th className="px-3 py-3 text-center">سعر التكلفة (للشراء)</th>
                        <th className="px-3 py-3 text-center">سعر البيع (للعميل)</th>
                        <th className="px-3 py-3 text-center">الكمية</th>
                        <th className="px-3 py-3 text-center">الإجمالي</th>
                        <th className="px-2 py-3 text-center w-12">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                      {formData.partsUsed && formData.partsUsed.length > 0 ? (
                        formData.partsUsed.map((part, index) => {
                          const isEditingThisName = editingPartIndex === index;
                          const currentQty = Number(part.quantity) || 1;
                          const currentPrice = Number(part.price) || 0;
                          const currentCost = Number(part.cost) || 0;
                          const lineTotal = Number(part.total) || (currentPrice * currentQty);

                          return (
                            <tr
                              key={index}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors"
                            >
                              {/* Part Name with inline edit */}
                              <td className="px-4 py-3 text-right">
                                {isEditingThisName ? (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editingPartNameValue}
                                      onChange={(e) => setEditingPartNameValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === "Enter") handleSavePartName(index);
                                        if (e.key === "Escape") setEditingPartIndex(null);
                                      }}
                                      className="px-2 py-1 bg-white dark:bg-slate-900 border border-orange-400 rounded-lg text-xs font-bold text-gray-900 dark:text-white outline-none w-full max-w-[200px]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleSavePartName(index)}
                                      className="p-1 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-md"
                                      title="حفظ التعديل"
                                    >
                                      <Check size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingPartIndex(null)}
                                      className="p-1 bg-gray-50 text-gray-400 hover:bg-gray-100 rounded-md"
                                      title="إلغاء"
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-gray-800 dark:text-gray-200">
                                      {part.name}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleStartEditPartName(index, part.name)}
                                      className="text-gray-400 hover:text-orange-500 p-0.5 rounded transition-colors"
                                      title="تعديل اسم القطعة"
                                    >
                                      <Pencil size={12} />
                                    </button>
                                  </div>
                                )}
                              </td>

                              {/* Cost Price */}
                              <td className="px-3 py-3">
                                <div className="relative max-w-[110px] mx-auto">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={currentCost > 0 ? currentCost : (part.cost === 0 ? "0" : (part.cost ?? ""))}
                                    onChange={(e) =>
                                      handleUpdatePart(
                                        index,
                                        "cost",
                                        parseFloat(e.target.value) || 0
                                      )
                                    }
                                    className="w-full text-center py-1 bg-slate-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg outline-none focus:ring-1 focus:ring-orange-400 text-xs font-mono font-bold text-gray-800 dark:text-gray-200"
                                    placeholder="0.00"
                                  />
                                </div>
                              </td>

                              {/* Selling Price */}
                              <td className="px-3 py-3">
                                <div className="relative max-w-[110px] mx-auto">
                                  <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={currentPrice > 0 ? currentPrice : (part.price === 0 ? "0" : (part.price ?? ""))}
                                    onChange={(e) =>
                                      handleUpdatePart(
                                        index,
                                        "price",
                                        parseFloat(e.target.value) || 0
                                      )
                                    }
                                    className="w-full text-center py-1 bg-slate-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-600 rounded-lg outline-none focus:ring-1 focus:ring-orange-400 text-xs font-mono font-bold text-gray-800 dark:text-gray-200"
                                    placeholder="0.00"
                                  />
                                </div>
                              </td>

                              {/* Quantity */}
                              <td className="px-3 py-3">
                                <div className="flex items-center justify-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePart(
                                        index,
                                        "quantity",
                                        Math.max(1, currentQty - 1)
                                      )
                                    }
                                    className="w-6 h-6 rounded-lg bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors font-bold text-sm cursor-pointer"
                                  >
                                    -
                                  </button>
                                  <span className="font-mono font-bold w-6 text-center text-gray-800 dark:text-white">
                                    {currentQty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleUpdatePart(
                                        index,
                                        "quantity",
                                        currentQty + 1
                                      )
                                    }
                                    className="w-6 h-6 rounded-lg bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-gray-300 flex items-center justify-center hover:bg-gray-200 dark:hover:bg-slate-600 transition-colors font-bold text-sm cursor-pointer"
                                  >
                                    +
                                  </button>
                                </div>
                              </td>

                              {/* Total */}
                              <td className="px-3 py-3 text-center font-mono font-black text-orange-600 dark:text-orange-400">
                                {lineTotal.toFixed(2)} ر.س
                              </td>

                              {/* Delete */}
                              <td className="px-2 py-3 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemovePart(index)}
                                  className="p-1.5 text-gray-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg transition-colors cursor-pointer"
                                  title="حذف القطعة من التذكرة"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-gray-400 dark:text-gray-500"
                          >
                            <ShoppingCart size={32} className="mx-auto mb-2 opacity-40 text-orange-500" />
                            <p className="text-xs font-bold text-gray-700 dark:text-gray-300">
                              لم يتم إضافة قطع غيار بعد لهذه التذكرة.
                            </p>
                            <p className="text-[11px] opacity-75 mt-0.5">
                              يمكنك اختيار قطع الغيار المستخدمة من قائمة المخزون أدناه.
                            </p>
                          </td>
                        </tr>
                      )}
                    </tbody>
                    {formData.partsUsed && formData.partsUsed.length > 0 && (
                      <tfoot>
                        <tr className="bg-slate-50 dark:bg-slate-900/60 font-bold border-t border-gray-200 dark:border-slate-700 text-xs">
                          <td className="px-4 py-2.5 text-right font-extrabold text-gray-800 dark:text-gray-100">
                            المجموع الكلي ({formData.partsUsed.length} قطعة مختلفة)
                          </td>
                          <td className="px-3 py-2.5 font-mono text-gray-500">
                            تكلفة: {(formData.partsUsed.reduce((sum, p) => sum + ((Number(p.cost) || 0) * (Number(p.quantity) || 1)), 0)).toFixed(2)} ر.س
                          </td>
                          <td className="px-3 py-2.5 font-mono text-gray-500">
                            بيع: {partsTotalSum.toFixed(2)} ر.س
                          </td>
                          <td className="px-3 py-2.5 font-mono font-extrabold text-gray-700 dark:text-gray-300">
                            {formData.partsUsed.reduce((sum, p) => sum + (Number(p.quantity) || 1), 0)} قطع
                          </td>
                          <td className="px-3 py-2.5 font-mono font-black text-orange-600 dark:text-orange-400 text-sm">
                            {partsTotalSum.toFixed(2)} ر.س
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Additional Quick Picker if needed */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs">
                  <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                    <span className="font-bold">أو اختر قطعة مباشرة من المخزون:</span>
                    <div className="w-56">
                      <ModernDropdown
                        value=""
                        placeholder="+ اختر قطعة من المخزون..."
                        options={storeSettings.spareParts || []}
                        onChange={(val) => handleAddNewPart(val, 0, 0, 1)}
                        icon={<Plus size={14} />}
                        searchable
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onQuickAdd("PART")}
                    className="text-xs font-bold text-orange-600 dark:text-orange-400 hover:text-orange-700 bg-orange-50 dark:bg-orange-950/40 px-3.5 py-1.5 rounded-xl border border-orange-200 dark:border-orange-800/60 flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus size={13} />
                    <span>تعريف قطعة جديدة في المخزون العام</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: FINANCIALS & BILLING */}
          {(viewMode === "all" || activeTab === "FINANCIAL") && (
            <div id="ticket-sec-FINANCIAL" className="space-y-6 animate-fade-in scroll-mt-4">
              {viewMode === "all" && (
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-slate-800 pt-2">
                  <div className="w-2 h-5 bg-emerald-500 rounded-full"></div>
                  <h4 className="font-extrabold text-gray-800 dark:text-gray-100 text-base">
                    4. الحسابات والمالية
                  </h4>
                </div>
              )}

              {/* Customer Approval Banner (if present) */}
              {formData.customerApprovalStatus && (
                <div
                  className={`p-4 rounded-2xl border ${
                    formData.customerApprovalStatus === "APPROVED"
                      ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-800/40"
                      : formData.customerApprovalStatus === "REJECTED"
                      ? "bg-rose-50/80 border-rose-200 dark:bg-rose-950/30 dark:border-rose-800/40"
                      : "bg-purple-50/80 border-purple-200 dark:bg-purple-950/30 dark:border-purple-800/40"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${
                          formData.customerApprovalStatus === "APPROVED"
                            ? "bg-emerald-600"
                            : formData.customerApprovalStatus === "REJECTED"
                            ? "bg-rose-600"
                            : "bg-purple-600"
                        }`}
                      >
                        {formData.customerApprovalStatus === "APPROVED" ? (
                          <Check size={16} />
                        ) : formData.customerApprovalStatus === "REJECTED" ? (
                          <X size={16} />
                        ) : (
                          <Clock size={16} />
                        )}
                      </div>
                      <div>
                        <span
                          className={`font-black text-xs sm:text-sm block ${
                            formData.customerApprovalStatus === "APPROVED"
                              ? "text-emerald-800 dark:text-emerald-300"
                              : formData.customerApprovalStatus === "REJECTED"
                              ? "text-rose-800 dark:text-rose-300"
                              : "text-purple-800 dark:text-purple-300"
                          }`}
                        >
                          {formData.customerApprovalStatus === "APPROVED"
                            ? "تم اعتماد الموافقة على التكلفة من قبل العميل"
                            : formData.customerApprovalStatus === "REJECTED"
                            ? "تم رفض التكلفة من قبل العميل"
                            : "بانتظار رد وموافقة العميل على التكلفة"}
                        </span>
                        {formData.customerApprovalDate && (
                          <span className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                            التاريخ: {new Date(formData.customerApprovalDate).toLocaleString("ar-EG")}
                          </span>
                        )}
                      </div>
                    </div>

                    {formData.customerApprovalNotes && (
                      <span className="text-xs italic bg-white/70 dark:bg-slate-900/60 px-3 py-1 rounded-xl text-gray-700 dark:text-gray-300 border border-gray-100 dark:border-slate-800">
                        "{formData.customerApprovalNotes}"
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Financial Inputs 3-Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Cost Estimate Card */}
                <div className="bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl p-4 border border-blue-100 dark:border-blue-900/30 flex flex-col justify-between space-y-3 relative group shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                      التكلفة التقديرية (الإجمالي)
                    </span>
                    {partsTotalSum > 0 && (
                      <span
                        className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800/40 inline-flex items-center gap-1 shadow-2xs"
                        title="تُحسب التكلفة التقديرية تلقائياً وتشمل قطع الغيار المستخدمة دون الحاجة للضغط على أي زر"
                      >
                        <Check size={10} strokeWidth={3} />
                        <span>يشمل القطع تلقائياً ({partsTotalSum.toFixed(2)} ر.س)</span>
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      onKeyDown={(e) =>
                        ["e", "E", "+", "-"].includes(e.key) && e.preventDefault()
                      }
                      className="w-full text-center py-2.5 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900/50 rounded-xl outline-none text-xl sm:text-2xl font-black font-mono text-blue-700 dark:text-blue-300 focus:ring-2 focus:ring-blue-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none shadow-xs"
                      value={formData.costEstimate ?? ""}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          costEstimate: parseFloat(e.target.value) || 0,
                        }))
                      }
                      placeholder="0.00"
                    />
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      ر.س
                    </span>
                  </div>

                  <span className="text-[11px] text-gray-400 text-center">
                    قيمة الصيانة شاملة قطع الغيار وتكلفة الإصلاح
                  </span>
                </div>

                {/* Discount Card */}
                <div className="bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl p-4 border border-amber-100 dark:border-amber-900/30 flex flex-col justify-between space-y-3 relative group shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                      الخصم الممنوح
                    </span>
                    {(Number(formData.discount) || 0) > 0 && (
                      <button
                        type="button"
                        onClick={handleResetDiscount}
                        className="text-[10px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-lg border border-amber-200 dark:border-amber-800/40"
                      >
                        تصفير الخصم ✕
                      </button>
                    )}
                  </div>

                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      onKeyDown={(e) =>
                        ["e", "E", "+", "-"].includes(e.key) && e.preventDefault()
                      }
                      className="w-full text-center py-2.5 bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/50 rounded-xl outline-none text-xl sm:text-2xl font-black font-mono text-amber-700 dark:text-amber-300 focus:ring-2 focus:ring-amber-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none shadow-xs"
                      value={formData.discount ?? ""}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          discount: parseFloat(e.target.value) || 0,
                        }))
                      }
                      placeholder="0.00"
                    />
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      ر.س
                    </span>
                  </div>

                  <span className="text-[11px] text-gray-400 text-center">
                    قيمة أي خصم خاص يُخصم من إجمالي التكلفة
                  </span>
                </div>

                {/* Paid Amount Card */}
                <div className="bg-slate-50/70 dark:bg-slate-800/50 rounded-2xl p-4 border border-emerald-100 dark:border-emerald-900/30 flex flex-col justify-between space-y-3 relative group shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                      المدفوع مقدماً (العربون)
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleSetFullPayment}
                        className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40"
                        title="دفع كامل المبلغ"
                      >
                        كامل
                      </button>
                      <button
                        type="button"
                        onClick={handleSetHalfPayment}
                        className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/40"
                        title="دفع النصف"
                      >
                        50%
                      </button>
                      <button
                        type="button"
                        onClick={handleResetPayment}
                        className="text-[10px] font-bold text-gray-500 bg-gray-100 dark:bg-slate-700 px-1.5 py-0.5 rounded"
                        title="بدون عربون"
                      >
                        0
                      </button>
                    </div>
                  </div>

                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      onKeyDown={(e) =>
                        ["e", "E", "+", "-"].includes(e.key) && e.preventDefault()
                      }
                      className="w-full text-center py-2.5 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/50 rounded-xl outline-none text-xl sm:text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300 focus:ring-2 focus:ring-emerald-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none shadow-xs"
                      value={formData.paidAmount ?? ""}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          paidAmount: parseFloat(e.target.value) || 0,
                        }))
                      }
                      placeholder="0.00"
                    />
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                      ر.س
                    </span>
                  </div>

                  <span className="text-[11px] text-gray-400 text-center">
                    المبلغ الذي سدده العميل مقدماً عند التسليم
                  </span>
                </div>
              </div>

              {/* Grand Summary Card */}
              <div className="bg-gradient-to-br from-slate-900 to-slate-800 dark:from-slate-950 dark:to-slate-900 text-white rounded-2xl p-5 border border-slate-700 shadow-xl">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 items-center">
                  <div className="text-center sm:text-right border-l sm:border-l border-slate-700/80 pl-2">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">
                      التكلفة الإجمالية
                    </span>
                    <span className="text-base sm:text-lg font-mono font-bold text-slate-200">
                      {(Number(formData.costEstimate) || 0).toFixed(2)} ر.س
                    </span>
                  </div>

                  <div className="text-center sm:text-right border-l sm:border-l border-slate-700/80 pl-2">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">
                      الخصم المطبق
                    </span>
                    <span className="text-base sm:text-lg font-mono font-bold text-amber-400">
                      - {(Number(formData.discount) || 0).toFixed(2)} ر.س
                    </span>
                  </div>

                  <div className="text-center sm:text-right border-l sm:border-l border-slate-700/80 pl-2">
                    <span className="text-[11px] text-slate-400 font-bold block mb-1">
                      المسدد مقدماً
                    </span>
                    <span className="text-base sm:text-lg font-mono font-bold text-emerald-400">
                      {(Number(formData.paidAmount) || 0).toFixed(2)} ر.س
                    </span>
                  </div>

                  <div className="text-center sm:text-right col-span-2 sm:col-span-1 bg-slate-800/80 dark:bg-slate-900/90 p-3 rounded-xl border border-slate-700">
                    <span className="text-[11px] text-slate-300 font-extrabold uppercase tracking-wider block mb-0.5">
                      المتبقي للتحصيل
                    </span>
                    <span
                      className={`text-xl sm:text-2xl font-black font-mono ${
                        remainingAmount === 0
                          ? "text-emerald-400"
                          : "text-rose-400 animate-pulse"
                      }`}
                    >
                      {remainingAmount.toFixed(2)} ر.س
                    </span>
                    <span className="text-[10px] text-slate-400 block mt-0.5">
                      {remainingAmount === 0 ? "✓ تم السداد بالكامل" : "مستحق عند استلام الجهاز"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: TECHNICIAN & NOTES */}
          {(viewMode === "all" || activeTab === "TECH_NOTES") && (
            <div id="ticket-sec-TECH_NOTES" className="space-y-6 animate-fade-in scroll-mt-4">
              {viewMode === "all" && (
                <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-slate-800 pt-2">
                  <div className="w-2 h-5 bg-indigo-500 rounded-full"></div>
                  <h4 className="font-extrabold text-gray-800 dark:text-gray-100 text-base">
                    5. الفني المسؤول والملاحظات الداخلية
                  </h4>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                {/* Technician Assignment */}
                <div className="md:col-span-5 bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-gray-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg">
                        <User size={18} />
                      </div>
                      <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                        تعيين الفني المسؤول
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onQuickAdd("TECHNICIAN")}
                      className="text-blue-600 hover:text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/50 px-2 py-0.5 rounded text-[11px] font-bold border border-blue-200 dark:border-blue-800"
                    >
                      + فني جديد
                    </button>
                  </div>

                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    حدد الفني المشرف على إصلاح هذا الجهاز لمتابعة الأداء والتقارير:
                  </p>

                  <ModernDropdown
                    value={formData.technicianName || ""}
                    placeholder="اختر الفني المسؤول..."
                    options={storeSettings.technicians || []}
                    onChange={(val) =>
                      setFormData((prev) => ({
                        ...prev,
                        technicianName: val,
                      }))
                    }
                    icon={<User size={16} />}
                    searchable
                  />

                  {formData.technicianName && (
                    <div className="p-3 bg-blue-50/70 dark:bg-blue-950/30 rounded-xl border border-blue-100 dark:border-blue-900/40 flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300">
                      <CheckCircle2 size={15} />
                      <span>تم تعيين التذكرة لـ: <strong>{formData.technicianName}</strong></span>
                    </div>
                  )}
                </div>

                {/* Technician Internal Notes */}
                <div className="md:col-span-7 bg-slate-50/60 dark:bg-slate-800/40 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-slate-700/60">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
                        <ClipboardList size={18} />
                      </div>
                      <div>
                        <span className="font-bold text-gray-800 dark:text-gray-200 text-sm">
                          ملاحظات الصيانة والتشخيص الداخلي
                        </span>
                        <span className="text-[10px] text-gray-400 block">
                          (ملاحظات خاصة بفريق العمل - لا تظهر في إيصال العميل)
                        </span>
                      </div>
                    </div>
                  </div>

                  <textarea
                    rows={4}
                    className="w-full px-4 py-3 bg-white dark:bg-slate-700/80 border border-gray-200 dark:border-slate-600 rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-xs sm:text-sm text-gray-900 dark:text-white transition-all resize-y leading-relaxed font-mono font-medium"
                    value={formData.technicianNotes || ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        technicianNotes: e.target.value,
                      }))
                    }
                    placeholder="سجل خطوات الفحص، الرقم التسلسلي، نتائج قياس الدوائر، أو أي ملحوظات هندسية للمركز..."
                  ></textarea>
                </div>
              </div>
            </div>
          )}

          {/* CANCELLATION REASON SECTION (when status is CANCELLED, COMPANY_CANCELLED_RECEIVING, or DELIVERED + wasCancelled) */}
          {(isCancellationStatus(formData.status) ||
            (formData.status === "DELIVERED" && formData.wasCancelled === true)) && (
            <CancellationReasonPicker
              value={formData.cancellationReason || ""}
              reasons={storeSettings.cancellationReasons || DEFAULT_CANCELLATION_REASONS}
              onChange={(reason) =>
                setFormData((prev) => ({
                  ...prev,
                  cancellationReason: reason,
                }))
              }
              onAddReason={(newReason) => {
                if (!setStoreSettings) return;
                setStoreSettings((prev) => {
                  const existing = prev.cancellationReasons || DEFAULT_CANCELLATION_REASONS;
                  if (existing.includes(newReason)) return prev;
                  return {
                    ...prev,
                    cancellationReasons: [...existing, newReason],
                  };
                });
              }}
              title="سبب الإلغاء"
            />
          )}
        </div>

        {/* ================= MODAL FOOTER / ACTION BAR ================= */}
        <div className="px-3.5 py-3 sm:p-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-gray-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          {/* Quick Real-Time Summary Ribbon */}
          <div className="flex items-center gap-2.5 sm:gap-3 text-xs text-gray-600 dark:text-gray-300 overflow-hidden w-full sm:w-auto justify-between sm:justify-start">
            <div className="flex items-center gap-1.5 font-bold min-w-0">
              <span className="text-gray-400 shrink-0">العميل:</span>
              <span className="text-gray-900 dark:text-white truncate max-w-[140px] sm:max-w-[180px]">
                {formData.customerName || "لم يحدد بعد"}
              </span>
            </div>

            <span className="text-gray-300 dark:text-slate-700">|</span>

            <div className="hidden md:flex items-center gap-1.5 font-bold">
              <span className="text-gray-400">الجهاز:</span>
              <span className="text-gray-900 dark:text-white truncate max-w-[140px]">
                {formData.deviceBrand} {formData.deviceModel || "..."}
              </span>
            </div>

            <span className="hidden md:inline text-gray-300 dark:text-slate-700">|</span>

            <div className="flex items-center gap-1.5 font-bold shrink-0">
              <span className="text-gray-400">المتبقي:</span>
              <span
                className={`font-mono ${
                  remainingAmount === 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {remainingAmount.toFixed(2)} ر.س
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 sm:gap-2.5 w-full sm:w-auto justify-end">
            {viewMode === "tabs" && (
              <>
                {currentTabIndex > 0 && (
                  <button
                    type="button"
                    onClick={handlePrevTab}
                    className="min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs sm:text-sm font-bold border border-gray-200 dark:border-slate-700 transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronRight size={16} />
                    <span>السابق</span>
                  </button>
                )}

                {currentTabIndex < tabs.length - 1 && (
                  <button
                    type="button"
                    onClick={handleNextTab}
                    className="min-h-[44px] px-3.5 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-gray-800 dark:text-white rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-1 cursor-pointer"
                  >
                    <span>التالي</span>
                    <ChevronLeft size={16} />
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-bold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={handleSaveCommit}
              className="min-h-[44px] flex-1 sm:flex-none justify-center px-5 sm:px-7 py-2.5 bg-gradient-to-r from-primary-600 via-primary-600 to-indigo-600 hover:from-primary-700 hover:to-indigo-700 text-white rounded-xl text-sm font-extrabold shadow-lg shadow-primary-500/25 transition-all transform hover:scale-[1.01] active:scale-[0.98] flex items-center gap-2 cursor-pointer"
            >
              <Save size={17} />
              <span>{editingTicket ? "تحديث وحفظ التعديلات" : "حفظ وإنشاء التذكرة"}</span>
              <kbd className="text-[10px] opacity-75 font-mono hidden lg:inline">(Ctrl+Enter)</kbd>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
