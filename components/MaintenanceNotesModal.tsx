import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  X,
  Check,
  StickyNote,
  User,
  Clock,
  Smartphone,
  Trash2,
  FileText,
  Calendar,
  CheckCircle2,
  Wrench,
} from "lucide-react";
import { Ticket } from "../types";

interface MaintenanceNotesModalProps {
  ticket: Ticket | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updatedTicket: Ticket) => void;
}

export const MaintenanceNotesModal: React.FC<MaintenanceNotesModalProps> = ({
  ticket,
  isOpen,
  onClose,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<"technician" | "internal">("technician");
  const [technicianNotes, setTechnicianNotes] = useState("");
  const [internalNotes, setInternalNotes] = useState("");
  const [isSavedRecently, setIsSavedRecently] = useState(false);

  useEffect(() => {
    if (ticket && isOpen) {
      setTechnicianNotes(ticket.technicianNotes || "");
      setInternalNotes(ticket.notes || "");
      setIsSavedRecently(false);
      // If technician notes are empty but internal notes exist, open internal tab
      if (!ticket.technicianNotes?.trim() && ticket.notes?.trim()) {
        setActiveTab("internal");
      } else {
        setActiveTab("technician");
      }
    }
  }, [ticket, isOpen]);

  if (!isOpen || !ticket) return null;

  const handleSave = () => {
    const updatedTicket: Ticket = {
      ...ticket,
      technicianNotes: technicianNotes.trim(),
      notes: internalNotes.trim(),
      updatedAt: new Date().toISOString(),
    };
    onSave(updatedTicket);
    setIsSavedRecently(true);
    setTimeout(() => {
      onClose();
    }, 220);
  };

  const handleAddTimestamp = () => {
    const now = new Date();
    const formatted = `[${now.toLocaleDateString("ar-SA")} ${now.toLocaleTimeString("ar-SA", {
      hour: "2-digit",
      minute: "2-digit",
    })}] `;

    if (activeTab === "technician") {
      setTechnicianNotes((prev) => (prev ? `${prev}\n${formatted}` : formatted));
    } else {
      setInternalNotes((prev) => (prev ? `${prev}\n${formatted}` : formatted));
    }
  };

  const handleClearCurrent = () => {
    if (activeTab === "technician") {
      setTechnicianNotes("");
    } else {
      setInternalNotes("");
    }
  };

  const hasTechNotes = Boolean(technicianNotes.trim());
  const hasIntNotes = Boolean(internalNotes.trim());
  const currentValue = activeTab === "technician" ? technicianNotes : internalNotes;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-md transition-all"
        dir="rtl"
        onClick={onClose}
        onKeyDown={handleKeyDown}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 12 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-3xl overflow-hidden flex flex-col max-h-[92vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-6 py-5 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 dark:bg-amber-500/15 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <StickyNote className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center flex-wrap gap-x-3 gap-y-1">
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                    ملاحظات الصيانة والتشخيص
                  </h3>
                  <span className="font-mono tabular-nums text-sm sm:text-base font-extrabold text-amber-600 dark:text-amber-400">
                    #{ticket.id}
                  </span>
                </div>
                <p className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mt-1">
                  عرض وتعديل الملاحظات الفنية المباشرة للتذكرة
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
              title="إغلاق (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Ticket Quick Info Bar */}
          <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm sm:text-base">
            <div className="flex items-center flex-wrap gap-x-3 gap-y-1.5">
              <span className="inline-flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                <Smartphone className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  {ticket.deviceBrand} {ticket.deviceModel}
                </span>
              </span>
              <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
              <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>{ticket.customerName}</span>
              </span>
              {ticket.technicianName && (
                <>
                  <span className="text-slate-300 dark:text-slate-600 select-none">·</span>
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300">
                    <Wrench className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>الفني: {ticket.technicianName}</span>
                  </span>
                </>
              )}
            </div>

            {ticket.updatedAt && (
              <span className="inline-flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                <Clock className="w-4 h-4 shrink-0" />
                <span>
                  آخر تحديث:{" "}
                  {new Date(ticket.updatedAt).toLocaleTimeString("ar-SA", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </span>
            )}
          </div>

          {/* Navigation Tabs & Quick Actions */}
          <div className="px-6 pt-5 pb-1 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/60 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("technician")}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm sm:text-base font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  activeTab === "technician"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm ring-1 ring-slate-200/90 dark:ring-slate-700"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <StickyNote
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === "technician"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                />
                <span>تقرير وملاحظات الصيانة</span>
                {hasTechNotes && (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      activeTab === "technician"
                        ? "text-amber-500"
                        : "text-emerald-500/80"
                    }`}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("internal")}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm sm:text-base font-bold transition-all flex items-center gap-2 cursor-pointer ${
                  activeTab === "internal"
                    ? "bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm ring-1 ring-slate-200/90 dark:ring-slate-700"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <FileText
                  className={`w-4 h-4 shrink-0 ${
                    activeTab === "internal"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                />
                <span>ملاحظات إضافية / خاصة</span>
                {hasIntNotes && (
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 ${
                      activeTab === "internal"
                        ? "text-amber-500"
                        : "text-emerald-500/80"
                    }`}
                  />
                )}
              </button>
            </div>

            {/* Utility Controls */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddTimestamp}
                className="min-h-[44px] px-4 py-2 text-sm sm:text-base font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:border-amber-400 dark:hover:border-amber-500/60 hover:bg-amber-50/50 dark:hover:bg-amber-950/20 transition-colors flex items-center gap-2 cursor-pointer"
                title="إدراج التاريخ والوقت الحالي"
              >
                <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>ختم الوقت</span>
              </button>

              {((activeTab === "technician" && hasTechNotes) ||
                (activeTab === "internal" && hasIntNotes)) && (
                <button
                  type="button"
                  onClick={handleClearCurrent}
                  className="min-h-[44px] px-3.5 py-2 text-sm sm:text-base font-semibold rounded-xl border border-transparent text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:border-rose-200/80 dark:hover:border-rose-900/50 transition-colors flex items-center gap-1.5 cursor-pointer"
                  title="مسح الحقل الحالي"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>مسح</span>
                </button>
              )}
            </div>
          </div>

          {/* Body Content */}
          <div className="px-6 py-5 overflow-y-auto flex-1 flex flex-col">
            <label
              htmlFor="maintenance-notes-editor"
              className="block text-sm sm:text-base font-bold text-slate-800 dark:text-slate-200 mb-2.5"
            >
              {activeTab === "technician"
                ? "نص ملاحظات الصيانة وتقرير الفني:"
                : "نص الملاحظات الإضافية / الخاصة بالتذكرة:"}
            </label>

            <textarea
              id="maintenance-notes-editor"
              autoFocus
              rows={9}
              value={currentValue}
              onChange={(e) =>
                activeTab === "technician"
                  ? setTechnicianNotes(e.target.value)
                  : setInternalNotes(e.target.value)
              }
              placeholder={
                activeTab === "technician"
                  ? "اكتب هنا تفاصيل الفحص، حالة العطل، خطوات الإصلاح المتبعة، توصيات الفني، أو أية معلومات تخص صيانة الجهاز..."
                  : "اكتب هنا أية ملاحظات إضافية خاصة بالمحل أو العميل..."
              }
              className="w-full px-4 py-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/60 focus:bg-white dark:focus:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-base sm:text-lg leading-relaxed outline-none focus:ring-4 focus:ring-amber-500/15 focus:border-amber-500 transition-all resize-y min-h-[220px] flex-1"
            />

            <div className="flex items-center justify-between mt-3 text-sm text-slate-500 dark:text-slate-400">
              <span className="tabular-nums font-medium">
                {currentValue.length} حرف
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <span>اضغط</span>
                <kbd className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ctrl + Enter
                </kbd>
                <span>للحفظ السريع</span>
              </span>
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-900/90 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-5 py-2.5 text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            >
              إلغاء
            </button>

            <button
              type="button"
              onClick={handleSave}
              className={`min-h-[46px] px-7 py-2.5 rounded-xl text-sm sm:text-base font-black transition-all flex items-center gap-2.5 cursor-pointer ${
                isSavedRecently
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white shadow-sm"
              }`}
            >
              {isSavedRecently ? (
                <>
                  <CheckCircle2 className="w-5 h-5" />
                  <span>تم الحفظ!</span>
                </>
              ) : (
                <>
                  <Check className="w-5 h-5" />
                  <span>حفظ الملاحظات</span>
                </>
              )}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
