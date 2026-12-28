import React, { useState, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Check,
  ChevronDown,
  Plus,
  X,
  Trash2,
  AlertCircle,
  MessageSquareWarning,
} from "lucide-react";
import { useSmartDropdown } from "../utils/dropdownPosition";

interface CancellationReasonDropdownProps {
  value?: string;
  reasons: string[];
  onChange: (reason: string) => void;
  onAddReason: (newReason: string) => void;
  onDeleteReason?: (reason: string) => void;
  placeholder?: string;
  compact?: boolean;
  fullWidth?: boolean;
}

/**
 * Compact portal-based dropdown used inside table rows and cards
 * (especially in the Cancelled Tickets page and for company-cancelled tickets).
 * Supports selecting an existing reason, clearing it, or adding a brand-new reason inline.
 */
export const CancellationReasonDropdown: React.FC<CancellationReasonDropdownProps> = ({
  value = "",
  reasons,
  onChange,
  onAddReason,
  onDeleteReason,
  placeholder = "اختر سبب الإلغاء",
  compact = false,
  fullWidth = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [newReasonInput, setNewReasonInput] = useState("");
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { position } = useSmartDropdown({
    isOpen,
    onClose: () => setIsOpen(false),
    triggerRef: buttonRef,
    dropdownRef,
    options: {
      preferredWidth: 290,
      minWidth: 240,
      preferredMaxHeight: 360,
      align: "right",
      gap: 6,
    },
  });

  const handleAddInline = () => {
    const trimmed = newReasonInput.trim();
    if (!trimmed) return;
    onAddReason(trimmed);
    onChange(trimmed);
    setNewReasonInput("");
    setIsOpen(false);
  };

  const hasValue = Boolean(value && value.trim());

  return (
    <div
      className={`relative ${fullWidth ? "w-full" : "inline-block"}`}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsOpen((prev) => !prev);
        }}
        title={hasValue ? `سبب الإلغاء: ${value} (انقر للتغيير)` : "انقر لاختيار أو إضافة سبب الإلغاء"}
        className={`${fullWidth ? "w-full" : "max-w-[200px]"} inline-flex items-center justify-between gap-2 rounded-xl border transition-all cursor-pointer touch-manipulation ${
          compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-2 text-xs sm:text-sm"
        } ${
          hasValue
            ? "bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-200 font-bold hover:border-rose-300 dark:hover:border-rose-700"
            : "bg-slate-50 dark:bg-slate-800/70 border-dashed border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 font-semibold hover:border-rose-400 hover:text-rose-600 dark:hover:text-rose-400"
        }`}
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <MessageSquareWarning
            size={compact ? 13 : 14}
            className={`shrink-0 ${
              hasValue
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-400 dark:text-slate-500"
            }`}
          />
          <span className="truncate">{hasValue ? value : placeholder}</span>
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 opacity-70 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen &&
        position &&
        createPortal(
          <div
            ref={dropdownRef}
            dir="rtl"
            className={`fixed z-[9999] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden ${
              position.openUpwards ? "origin-bottom" : "origin-top"
            }`}
            style={{
              top: position.openUpwards ? undefined : position.top,
              bottom: position.openUpwards ? position.bottom : undefined,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 20px)",
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            {/* Header + Inline Add */}
            <div className="p-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 px-0.5">
                <span>اختيار أو إضافة سبب الإلغاء</span>
                {hasValue && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange("");
                      setIsOpen(false);
                    }}
                    className="text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
                  >
                    مسح السبب
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newReasonInput}
                  onChange={(e) => setNewReasonInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddInline();
                    }
                  }}
                  placeholder="أضف سبباً جديداً..."
                  className="flex-1 min-w-0 px-2.5 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
                />
                <button
                  type="button"
                  onClick={handleAddInline}
                  disabled={!newReasonInput.trim()}
                  className="px-2.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                  title="إضافة واختيار السبب"
                >
                  <Plus size={15} />
                  <span>إضافة</span>
                </button>
              </div>
            </div>

            {/* Reasons List */}
            <div
              className="p-1.5 space-y-0.5 overflow-y-auto custom-scrollbar overscroll-contain"
              style={{ maxHeight: Math.max(160, position.maxHeight - 96) }}
            >
              {reasons.length === 0 ? (
                <div className="py-5 px-3 text-center text-xs text-slate-400 dark:text-slate-500">
                  لا توجد أسباب محفوظة بعد. أضف سبباً من الأعلى.
                </div>
              ) : (
                reasons.map((reason) => {
                  const isSelected = value === reason;
                  return (
                    <div
                      key={reason}
                      className={`group flex items-center gap-1 rounded-xl transition-colors ${
                        isSelected
                          ? "bg-rose-50 dark:bg-rose-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/80"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onChange(reason);
                          setIsOpen(false);
                        }}
                        className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2.5 text-right text-xs sm:text-sm transition-colors cursor-pointer ${
                          isSelected
                            ? "text-rose-700 dark:text-rose-300 font-bold"
                            : "text-slate-700 dark:text-slate-200 font-medium"
                        }`}
                      >
                        <span className="truncate">{reason}</span>
                        {isSelected && (
                          <Check size={15} className="text-rose-600 dark:text-rose-400 shrink-0" />
                        )}
                      </button>

                      {onDeleteReason && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteReason(reason);
                          }}
                          className="p-1.5 ml-1 rounded-lg text-slate-400 opacity-0 group-hover:opacity-100 hover:text-rose-600 hover:bg-rose-100/70 dark:hover:bg-rose-950/60 transition-all cursor-pointer shrink-0"
                          title="حذف هذا السبب من القائمة"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
};

interface CancellationReasonPickerProps {
  value: string;
  reasons: string[];
  onChange: (reason: string) => void;
  onAddReason: (newReason: string) => void;
  title?: string;
  compact?: boolean;
}

/**
 * Interactive picker for modals (Cancelled modal, Company Cancelled modal,
 * Delivery Cancelled option, and TicketFormModal).
 * Allows choosing from saved reasons, typing a custom reason, or saving a new reason.
 */
export const CancellationReasonPicker: React.FC<CancellationReasonPickerProps> = ({
  value,
  reasons,
  onChange,
  onAddReason,
  title = "سبب الإلغاء",
  compact = false,
}) => {
  const [newReason, setNewReason] = useState("");
  const [showAddInput, setShowAddInput] = useState(false);

  const handleSaveNewReason = () => {
    const trimmed = newReason.trim();
    if (!trimmed) return;
    onAddReason(trimmed);
    onChange(trimmed);
    setNewReason("");
    setShowAddInput(false);
  };

  return (
    <div
      dir="rtl"
      className={`rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 ${
        compact ? "p-3.5 space-y-2.5" : "p-4 space-y-3"
      }`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <label className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
          <MessageSquareWarning size={16} className="text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{title}</span>
          <span className="text-xs font-medium text-slate-400 dark:text-slate-500">(اختياري)</span>
        </label>

        <div className="flex items-center gap-2">
          {value && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-xs font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              مسح
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddInput((prev) => !prev)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800/60 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <Plus size={14} />
            <span>إضافة سبب جديد</span>
          </button>
        </div>
      </div>

      {/* Inline Add New Reason Row */}
      {showAddInput && (
        <div className="flex items-center gap-2">
          <input
            type="text"
            autoFocus
            value={newReason}
            onChange={(e) => setNewReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleSaveNewReason();
              } else if (e.key === "Escape") {
                setShowAddInput(false);
              }
            }}
            placeholder="اكتب سبب الإلغاء الجديد لحفظه في القائمة..."
            className="flex-1 min-w-0 px-3 py-2 text-sm rounded-xl border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
          />
          <button
            type="button"
            onClick={handleSaveNewReason}
            disabled={!newReason.trim()}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-sm font-bold transition-colors shrink-0 cursor-pointer"
          >
            حفظ واختيار
          </button>
        </div>
      )}

      {/* Selectable Saved Reasons */}
      <div className="flex flex-wrap gap-1.5">
        {reasons.map((reason) => {
          const isSelected = value === reason;
          return (
            <button
              key={reason}
              type="button"
              onClick={() => onChange(isSelected ? "" : reason)}
              className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                isSelected
                  ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                  : "bg-white dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-700 hover:text-rose-700 dark:hover:text-rose-300"
              }`}
            >
              {isSelected && <Check size={14} className="shrink-0" />}
              <span>{reason}</span>
            </button>
          );
        })}
      </div>

      {/* Free-text edit / custom input */}
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="أو اكتب سبب الإلغاء مباشرة هنا..."
        className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15 transition-all"
      />
    </div>
  );
};

interface ManageCancellationReasonsModalProps {
  isOpen: boolean;
  onClose: () => void;
  reasons: string[];
  onAddReason: (newReason: string) => void;
  onDeleteReason: (reason: string) => void;
  usageCounts?: Record<string, number>;
}

/**
 * Clean management modal accessed from the Cancelled Tickets page
 * to add or delete reusable cancellation reasons.
 */
export const ManageCancellationReasonsModal: React.FC<ManageCancellationReasonsModalProps> = ({
  isOpen,
  onClose,
  reasons,
  onAddReason,
  onDeleteReason,
  usageCounts = {},
}) => {
  const [newReason, setNewReason] = useState("");

  if (!isOpen) return null;

  const handleAdd = () => {
    const trimmed = newReason.trim();
    if (!trimmed) return;
    onAddReason(trimmed);
    setNewReason("");
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/10 dark:bg-rose-500/15 border border-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertCircle size={22} />
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                إدارة أسباب الإلغاء
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                إضافة وتخصيص أسباب الإلغاء المتاحة للتذاكر الملغية والملغية من الشركة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Add Form */}
        <div className="px-6 py-4 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAdd();
                }
              }}
              placeholder="اكتب سبب إلغاء جديد (مثال: ارتفاع تكلفة قطع الغيار)..."
              className="flex-1 min-w-0 px-4 py-2.5 text-sm sm:text-base rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/15"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={!newReason.trim()}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-sm sm:text-base font-bold transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus size={18} />
              <span>إضافة</span>
            </button>
          </div>
        </div>

        {/* List */}
        <div className="p-6 overflow-y-auto space-y-2 flex-1">
          {reasons.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              لا توجد أسباب إلغاء مضافة حالياً. يمكنك إضافة أول سبب من الحقل أعلاه.
            </div>
          ) : (
            reasons.map((reason) => {
              const count = usageCounts[reason] || 0;
              return (
                <div
                  key={reason}
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-800/50 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {reason}
                    </span>
                    {count > 0 && (
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        · {count} تذكرة
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReason(reason)}
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
                    title="حذف السبب"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900 border-t border-slate-200/80 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-sm sm:text-base font-bold transition-colors cursor-pointer"
          >
            تم
          </button>
        </div>
      </div>
    </div>
  );
};
