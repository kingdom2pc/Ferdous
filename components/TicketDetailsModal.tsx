import React, { useState, useEffect } from "react";
import {
  X,
  Printer,
  MessageCircle,
  Copy,
  Check,
  Smartphone,
  Laptop,
  Gamepad2,
  Tablet,
  Cpu,
  Wrench,
  User,
  Calendar,
  DollarSign,
  CheckCircle2,
  XCircle,
  Clock as ClockIcon,
  Tag,
  Phone,
  Edit2,
  Eye,
  FileText,
  ShieldCheck,
  Layers,
  History,
  PackageCheck,
  Coins,
  Share2,
  MessageSquareWarning,
} from "lucide-react";
import { Ticket, StoreSettings } from "../types";
import { StatusPulsingBadge, getStatusConfig, DeliveredOutcomeBadge } from "./Tickets";
import { cleanStatusText, getStatusColorClassesByColor, isCancellationStatus } from "../constants";

interface TicketDetailsModalProps {
  ticket: Ticket | null;
  isOpen: boolean;
  onClose: () => void;
  storeSettings: StoreSettings;
  onEdit?: (ticket: Ticket) => void;
  onPrintReceipt?: (ticket: Ticket) => void | Promise<void>;
  onPrintReceiptA4?: (ticket: Ticket) => void | Promise<void>;
  onPrintMini?: (ticket: Ticket) => void | Promise<void>;
  onWhatsApp?: (ticket: Ticket) => void;
  onOpenFinancial?: (ticket: Ticket) => void;
}

export const TicketDetailsModal: React.FC<TicketDetailsModalProps> = ({
  ticket,
  isOpen,
  onClose,
  storeSettings,
  onEdit,
  onPrintReceipt,
  onPrintReceiptA4,
  onPrintMini,
  onWhatsApp,
  onOpenFinancial,
}) => {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedAdditionalIndex, setCopiedAdditionalIndex] = useState<number | null>(null);

  // Keyboard shortcuts (Escape to close, Ctrl+P to print receipt)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || !ticket) return;
      if (e.key === "Escape" || e.code === "Escape") {
        onClose();
      } else if (
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === "p" || e.code === "KeyP" || e.key === "ح")
      ) {
        e.preventDefault();
        if (onPrintReceipt) {
          onPrintReceipt(ticket);
        } else if (onPrintReceiptA4) {
          onPrintReceiptA4(ticket);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, ticket, onClose, onPrintReceipt, onPrintReceiptA4]);

  if (!isOpen || !ticket) return null;

  // Resolve status definition & configuration
  const statusConf = getStatusConfig(ticket.status, storeSettings?.ticketStatuses);
  const statusDef = (storeSettings?.ticketStatuses || []).find(
    (s) => s.key === ticket.status
  ) || { label: statusConf.label, color: statusConf.color, type: "ACTIVE" };

  const getStatusColorClasses = (color: string) => {
    return getStatusColorClassesByColor(color).badgeClass;
  };

  const remaining = Math.max(
    0,
    (ticket.costEstimate || 0) - (ticket.discount || 0) - (ticket.paidAmount || 0)
  );

  const handleCopyId = () => {
    navigator.clipboard.writeText(ticket.id);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
  };

  const handleCopyPhone = () => {
    navigator.clipboard.writeText(ticket.customerPhone || "");
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const handleCopyAdditionalPhone = (phone: string, idx: number) => {
    navigator.clipboard.writeText(phone);
    setCopiedAdditionalIndex(idx);
    setTimeout(() => setCopiedAdditionalIndex(null), 2000);
  };

  const getDeviceIcon = (type?: string) => {
    switch (type) {
      case "LAPTOP":
        return <Laptop className="w-5 h-5" />;
      case "TABLET":
        return <Tablet className="w-5 h-5" />;
      case "CONSOLE":
        return <Gamepad2 className="w-5 h-5" />;
      case "OTHER":
        return <Cpu className="w-5 h-5" />;
      default:
        return <Smartphone className="w-5 h-5" />;
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/70 backdrop-blur-sm flex items-center justify-center z-[120] p-3 sm:p-4 overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-gray-100 dark:border-slate-800 max-w-4xl w-full modal-max-h flex flex-col overflow-hidden text-right animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* MODAL HEADER */}
        <div className="p-4 sm:p-6 border-b border-gray-100 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 flex-wrap">
            {/* Ticket ID Badge */}
            <div className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-gray-200 dark:border-slate-700 px-3 py-1.5 rounded-xl shadow-xs">
              <span className="text-gray-400 text-xs font-bold">رقم التذكرة:</span>
              <span className="font-mono font-black text-gray-900 dark:text-white text-base" dir="ltr">
                #{ticket.id}
              </span>
              <StatusPulsingBadge statusKey={ticket.status} statusOptions={storeSettings?.ticketStatuses} ticket={ticket} size={13} />
              <button
                onClick={handleCopyId}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors rounded-md"
                title="نسخ رقم التذكرة"
              >
                {copiedId ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
              </button>
            </div>

            {/* Read-only Badge */}
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50 shadow-xs">
              <Eye size={14} />
              <span>عرض تفاصيل التذكرة (للقراءة فقط)</span>
            </span>

            {/* Status / Outcome Badge */}
            {ticket.status === "DELIVERED" || ticket.status === "DELIVERED_UNPAID" ? (
              <DeliveredOutcomeBadge ticket={ticket} size="md" showFullLabel={true} />
            ) : (
              <>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold border shadow-xs ${getStatusColorClasses(
                    statusDef.color
                  )}`}
                >
                  {(() => {
                    const sConf = getStatusConfig(ticket.status, storeSettings?.ticketStatuses, ticket);
                    const SIcon = sConf.icon;
                    return <SIcon size={13} strokeWidth={2.5} className="text-current animate-pulse shrink-0 drop-shadow-xs" />;
                  })()}
                  <span>{cleanStatusText(statusDef.label)}</span>
                </span>

                {(() => {
                  const sConf = getStatusConfig(ticket.status, storeSettings?.ticketStatuses, ticket);
                  const SIcon = sConf.icon;
                  return (
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold rounded-xl border shadow-xs animate-pulse ${sConf.badgeClass}`}>
                      <SIcon size={13} strokeWidth={2.5} className={`${sConf.colorClass} shrink-0 animate-pulse`} />
                      <span>{sConf.tag}</span>
                    </span>
                  );
                })()}

                {ticket.status === "COMPLETED" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-xl bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40 shadow-xs">
                    <CheckCircle2 size={13} strokeWidth={2.5} />
                    <span>تم الإصلاح بنجاح</span>
                  </span>
                )}

                {ticket.status === "CANCELLED" && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40 shadow-xs">
                    <XCircle size={13} strokeWidth={2.5} />
                    <span>ملغية</span>
                  </span>
                )}
              </>
            )}
          </div>

          {/* Top Quick Actions & Close */}
          <div className="flex items-center gap-2">
            {onWhatsApp && (
              <button
                onClick={() => onWhatsApp(ticket)}
                className="p-2 sm:px-3 sm:py-2 text-xs font-bold text-green-700 dark:text-green-300 bg-green-50 dark:bg-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/50 rounded-xl transition-all flex items-center gap-1.5 border border-green-200 dark:border-green-800/40 shadow-xs"
                title="مراسلة عبر واتساب"
              >
                <MessageCircle size={16} />
                <span className="hidden sm:inline">واتساب</span>
              </button>
            )}

            {onPrintReceipt && (
              <button
                onClick={() => onPrintReceipt(ticket)}
                className="p-2 sm:px-3 sm:py-2 text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 rounded-xl transition-all flex items-center gap-1.5 border border-purple-200 dark:border-purple-800/40 shadow-xs"
                title="طباعة إيصال حراري"
              >
                <Printer size={16} />
                <span className="hidden sm:inline">إيصال حراري</span>
              </button>
            )}

            {onEdit && (
              <button
                onClick={() => {
                  onClose();
                  onEdit(ticket);
                }}
                className="p-2 sm:px-3 sm:py-2 text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-xl transition-all flex items-center gap-1.5 border border-blue-200 dark:border-blue-800/40 shadow-xs"
                title="فتح نموذج التعديل"
              >
                <Edit2 size={16} />
                <span className="hidden sm:inline">تعديل</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-slate-700/60 rounded-xl transition-colors"
              title="إغلاق النافذة (Esc)"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* MODAL BODY (SCROLLABLE) */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6 custom-scrollbar text-right">
          {/* CANCELLATION REASON BANNER (if cancelled or reason exists) */}
          {(ticket.cancellationReason || isCancellationStatus(ticket.status) || ticket.wasCancelled) && (
            <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/25 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5">
                <MessageSquareWarning size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-rose-600 dark:text-rose-400">
                  سبب الإلغاء
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white mt-0.5">
                  {ticket.cancellationReason?.trim()
                    ? ticket.cancellationReason
                    : "لم يتم تحديد سبب للإلغاء بعد"}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 1: CUSTOMER & DEVICE BENTO CARDS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Customer Information Card */}
            <div className="bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <User size={18} />
                  </div>
                  <h4 className="font-bold text-sm text-gray-700 dark:text-gray-200">
                    بيانات العميل
                  </h4>
                </div>
                {ticket.customerGender && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
                      ticket.customerGender === "FEMALE"
                        ? "bg-pink-50 text-pink-600 border-pink-200 dark:bg-pink-900/20 dark:text-pink-400 dark:border-pink-800"
                        : "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800"
                    }`}
                  >
                    <span>{ticket.customerGender === "FEMALE" ? "السيدة" : "السيد"}</span>
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-xs text-gray-400 font-medium mb-0.5">اسم العميل:</div>
                  <div className="text-lg font-black text-gray-900 dark:text-white">
                    {ticket.customerName || "غير محدد"}
                  </div>
                </div>

                <div className="flex items-center justify-between bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                  <div>
                    <div className="text-[11px] text-gray-400 font-medium">رقم الهاتف:</div>
                    {ticket.customerPhone ? (
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = ticket.customerPhone?.replace(/[^\d]/g, "") || "";
                          let formatted = cleaned;
                          if (formatted.startsWith("00")) formatted = formatted.substring(2);
                          if (formatted.startsWith("05") && formatted.length === 10) formatted = "966" + formatted.substring(1);
                          else if (formatted.startsWith("5") && formatted.length === 9) formatted = "966" + formatted;
                          window.open(`https://wa.me/${formatted}`, "_blank");
                        }}
                        className="group flex items-center gap-1.5 text-base sm:text-lg font-mono font-black tracking-wide text-gray-900 dark:text-white hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                        title="انقر لبدء محادثة واتساب فورية"
                        dir="ltr"
                      >
                        <span className="group-hover:underline">{ticket.customerPhone}</span>
                        <MessageCircle size={17} className="text-emerald-500 group-hover:scale-110 transition-transform shrink-0" />
                      </button>
                    ) : (
                      <div className="text-base font-mono font-bold text-gray-400" dir="ltr">
                        بدون هاتف
                      </div>
                    )}
                  </div>
                  {ticket.customerPhone && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={handleCopyPhone}
                        className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700"
                        title="نسخ رقم الهاتف"
                      >
                        {copiedPhone ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const cleaned = ticket.customerPhone?.replace(/[^\d]/g, "") || "";
                          let formatted = cleaned;
                          if (formatted.startsWith("00")) formatted = formatted.substring(2);
                          if (formatted.startsWith("05") && formatted.length === 10) formatted = "966" + formatted.substring(1);
                          else if (formatted.startsWith("5") && formatted.length === 9) formatted = "966" + formatted;
                          window.open(`https://wa.me/${formatted}`, "_blank");
                        }}
                        className="p-1.5 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
                        title="محادثة واتساب"
                      >
                        <MessageCircle size={14} />
                      </button>
                      <a
                        href={`tel:${ticket.customerPhone}`}
                        className="p-1.5 text-blue-600 hover:text-blue-700 dark:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30"
                        title="اتصال هاتفياً"
                      >
                        <Phone size={14} />
                      </a>
                    </div>
                  )}
                </div>

                {/* Additional Phones List */}
                {ticket.additionalPhones && ticket.additionalPhones.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-dashed border-gray-200 dark:border-slate-700">
                    <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      <span>هواتف إضافية للعميل:</span>
                    </div>
                    {ticket.additionalPhones.map((phone, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-white dark:bg-slate-800 p-2 rounded-xl border border-gray-100 dark:border-slate-700"
                      >
                        <div>
                          <div className="text-[10px] text-gray-400 font-medium">
                            رقم إضافي ({idx + 1}):
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const cleaned = phone.replace(/[^\d]/g, "") || "";
                              let formatted = cleaned;
                              if (formatted.startsWith("00")) formatted = formatted.substring(2);
                              if (formatted.startsWith("05") && formatted.length === 10) formatted = "966" + formatted.substring(1);
                              else if (formatted.startsWith("5") && formatted.length === 9) formatted = "966" + formatted;
                              window.open(`https://wa.me/${formatted}`, "_blank");
                            }}
                            className="group flex items-center gap-1 text-sm font-mono font-bold text-gray-850 dark:text-gray-100 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors cursor-pointer"
                            title="انقر لبدء محادثة واتساب"
                            dir="ltr"
                          >
                            <span className="group-hover:underline">{phone}</span>
                            <MessageCircle size={14} className="text-emerald-500 group-hover:scale-110 transition-transform shrink-0" />
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleCopyAdditionalPhone(phone, idx)}
                            className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 rounded-lg hover:bg-gray-50 dark:hover:bg-slate-700"
                            title="نسخ الرقم"
                          >
                            {copiedAdditionalIndex === idx ? (
                              <Check size={13} className="text-emerald-500" />
                            ) : (
                              <Copy size={13} />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const cleaned = phone.replace(/[^\d]/g, "") || "";
                              let formatted = cleaned;
                              if (formatted.startsWith("00")) formatted = formatted.substring(2);
                              if (formatted.startsWith("05") && formatted.length === 10) formatted = "966" + formatted.substring(1);
                              else if (formatted.startsWith("5") && formatted.length === 9) formatted = "966" + formatted;
                              window.open(`https://wa.me/${formatted}`, "_blank");
                            }}
                            className="p-1.5 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
                            title="محادثة واتساب"
                          >
                            <MessageCircle size={13} />
                          </button>
                          <a
                            href={`tel:${phone}`}
                            className="p-1.5 text-blue-600 hover:text-blue-700 dark:text-blue-400 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/30"
                            title="اتصال هاتفياً"
                          >
                            <Phone size={13} />
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {ticket.customerId && (
                  <div className="text-[11px] text-gray-400 font-mono">
                    معرف العميل (ID): {ticket.customerId}
                  </div>
                )}
              </div>
            </div>

            {/* Device Information Card */}
            <div className="bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                    {getDeviceIcon(ticket.deviceType)}
                  </div>
                  <h4 className="font-bold text-sm text-gray-700 dark:text-gray-200">
                    بيانات الجهاز
                  </h4>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-white dark:bg-slate-700 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-slate-600">
                    {ticket.deviceType || "هاتف ذكي"}
                  </span>
                  {ticket.deviceBrand && (
                    <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800/40">
                      {ticket.deviceBrand}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-xs text-gray-400 font-medium mb-0.5">موديل الجهاز:</div>
                  <div className="text-lg font-black text-gray-900 dark:text-white">
                    {ticket.deviceModel || "غير محدد"}
                  </div>
                </div>

                {/* Accessories */}
                <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                  <div className="text-[11px] text-gray-400 font-medium mb-1.5">
                    الملحقات المستلمة مع الجهاز:
                  </div>
                  {ticket.accessories && ticket.accessories.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {ticket.accessories.map((acc, idx) => (
                        <span
                          key={idx}
                          className="px-2 py-0.5 bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300 rounded-md text-xs font-semibold flex items-center gap-1"
                        >
                          <Tag size={10} className="text-primary-500" />
                          <span>{acc}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-400 italic">لا توجد ملحقات مستلمة</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 2: ISSUE DESCRIPTION & FAULT */}
          <div className="bg-amber-50/40 dark:bg-amber-950/20 p-4 sm:p-5 rounded-2xl border border-amber-200/70 dark:border-amber-900/40">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h4 className="font-bold text-sm text-amber-900 dark:text-amber-300">
                العطل والمشكلة المُبلغ عنها:
              </h4>
            </div>
            <p className="text-sm sm:text-base text-gray-800 dark:text-gray-200 leading-relaxed font-medium bg-white/70 dark:bg-slate-900/60 p-3.5 rounded-xl border border-amber-100 dark:border-amber-900/30">
              {ticket.issueDescription || "لم يتم تدوين وصف للمشكلة"}
            </p>
          </div>

          {/* SECTION 3: TECHNICAL MAINTENANCE & APPROVAL STATUS */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Technician Progress Card */}
            <div className="bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-teal-100 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Wrench size={18} />
                  </div>
                  <h4 className="font-bold text-sm text-gray-700 dark:text-gray-200">
                    تقرير الصيانة والفني
                  </h4>
                </div>
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800/40">
                  الفني: {ticket.technicianName || "غير محدد"}
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] text-gray-400 font-medium">ملاحظات الفني / التشخيص:</div>
                <div className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700 min-h-[55px] leading-relaxed">
                  {ticket.technicianNotes || "لا توجد ملاحظات مسجلة من الفني حتى الآن"}
                </div>
              </div>
            </div>

            {/* Customer Approval Card */}
            <div className="bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <ShieldCheck size={18} />
                  </div>
                  <h4 className="font-bold text-sm text-gray-700 dark:text-gray-200">
                    موافقة العميل على التكلفة
                  </h4>
                </div>

                {ticket.customerApprovalStatus === "APPROVED" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/40">
                    <CheckCircle2 size={12} /> موافق
                  </span>
                ) : ticket.customerApprovalStatus === "REJECTED" ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200 dark:border-rose-800/40">
                    <XCircle size={12} /> مرفوض
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-purple-50 text-purple-600 dark:bg-purple-950/40 dark:text-purple-400 border border-purple-200 dark:border-purple-800/40">
                    <ClockIcon size={12} /> بانتظار الرد
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[11px] text-gray-400 font-medium">ملاحظات الموافقة وتاريخها:</div>
                <div className="text-xs text-gray-700 dark:text-gray-300 bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700 min-h-[55px] space-y-1">
                  <div>{ticket.customerApprovalNotes || "لا توجد ملاحظات إضافية حول الموافقة."}</div>
                  {ticket.customerApprovalDate && (
                    <div className="text-[10px] text-gray-400 pt-1 border-t border-gray-100 dark:border-slate-700/60" dir="ltr">
                      تاريخ التحديث: {new Date(ticket.customerApprovalDate).toLocaleString("ar-EG")}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4: USED PARTS (IF ANY) */}
          {Array.isArray(ticket.partsUsed) && ticket.partsUsed.length > 0 && (
            <div className="bg-gray-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-orange-100 dark:bg-orange-900/40 text-orange-600 dark:text-orange-400 flex items-center justify-center shrink-0">
                    <Layers size={18} />
                  </div>
                  <h4 className="font-bold text-sm text-gray-700 dark:text-gray-200">
                    قطع الغيار المستهلكة في الصيانة
                  </h4>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 bg-orange-50 dark:bg-orange-950/40 text-orange-600 dark:text-orange-400 rounded-lg border border-orange-200 dark:border-orange-800/40">
                  {ticket.partsUsed.length} قطعة
                </span>
              </div>

              <div className="overflow-x-auto custom-scrollbar">
                <table className="w-full text-center text-xs">
                  <thead>
                    <tr className="bg-white dark:bg-slate-800 border-b border-gray-200 dark:border-slate-700 text-gray-500 dark:text-gray-400">
                      <th className="py-2.5 px-3 font-bold text-right">القطعة</th>
                      <th className="py-2.5 px-3 font-bold">الكمية</th>
                      <th className="py-2.5 px-3 font-bold">سعر الوحدة</th>
                      <th className="py-2.5 px-3 font-bold">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-slate-700/60">
                    {ticket.partsUsed.map((part, index) => (
                      <tr key={index} className="hover:bg-white/50 dark:hover:bg-slate-800/40">
                        <td className="py-2 px-3 font-bold text-right text-gray-800 dark:text-gray-200">
                          {part.name}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-gray-600 dark:text-gray-300">
                          {part.quantity}
                        </td>
                        <td className="py-2 px-3 font-mono text-gray-600 dark:text-gray-300" dir="ltr">
                          {(part.price || 0).toFixed(2)} ر.س
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-primary-600 dark:text-primary-400" dir="ltr">
                          {(part.total || (part.price * part.quantity) || 0).toFixed(2)} ر.س
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECTION 5: FINANCIAL BREAKDOWN (BENTO 4-CARDS) */}
          <div className="bg-white dark:bg-slate-800 p-4 sm:p-5 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <DollarSign size={18} />
                </div>
                <h4 className="font-bold text-sm text-gray-800 dark:text-white">
                  الملخص المالي للتذكرة
                </h4>
              </div>
              {onOpenFinancial && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenFinancial(ticket);
                  }}
                  className="text-xs font-bold text-primary-600 hover:text-primary-700 dark:text-primary-400 hover:underline flex items-center gap-1"
                >
                  <span>تعديل الحساب المالي</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {/* Cost Estimate */}
              <div className="bg-gray-50 dark:bg-slate-750/70 p-3.5 rounded-xl border border-gray-100 dark:border-slate-700/80 text-center">
                <span className="text-[11px] text-gray-400 font-bold block mb-1">
                  التكلفة التقديرية
                </span>
                <span className="text-lg sm:text-xl font-mono font-black text-gray-800 dark:text-white" dir="ltr">
                  {(ticket.costEstimate || 0).toFixed(2)}
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">ر.س</span>
              </div>

              {/* Discount */}
              <div className="bg-gray-50 dark:bg-slate-750/70 p-3.5 rounded-xl border border-gray-100 dark:border-slate-700/80 text-center">
                <span className="text-[11px] text-gray-400 font-bold block mb-1">
                  الخصم الممنوح
                </span>
                <span className="text-lg sm:text-xl font-mono font-black text-amber-600 dark:text-amber-400" dir="ltr">
                  {(ticket.discount || 0).toFixed(2)}
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">ر.س</span>
              </div>

              {/* Paid Amount */}
              <div className="bg-gray-50 dark:bg-slate-750/70 p-3.5 rounded-xl border border-gray-100 dark:border-slate-700/80 text-center">
                <span className="text-[11px] text-gray-400 font-bold block mb-1">
                  المبلغ المدفوع (عربون)
                </span>
                <span className="text-lg sm:text-xl font-mono font-black text-blue-600 dark:text-blue-400" dir="ltr">
                  {(ticket.paidAmount || 0).toFixed(2)}
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">ر.س</span>
              </div>

              {/* Remaining */}
              <div
                className={`p-3.5 rounded-xl border text-center ${
                  remaining > 0
                    ? "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/40"
                    : "bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40"
                }`}
              >
                <span className="text-[11px] text-gray-500 dark:text-gray-400 font-bold block mb-1">
                  المبلغ المتبقي
                </span>
                <span
                  className={`text-lg sm:text-xl font-mono font-black ${
                    remaining > 0
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                  dir="ltr"
                >
                  {remaining.toFixed(2)}
                </span>
                <span className="text-[10px] text-gray-400 block mt-0.5">
                  {remaining > 0 ? "متبقي للدفع" : "خالص بالكامل ✨"}
                </span>
              </div>
            </div>
          </div>

          {/* SECTION 6: TIMESTAMPS & AUDIT DATES */}
          <div className="bg-gray-50 dark:bg-slate-800/50 p-3.5 sm:p-4 rounded-2xl border border-gray-200/70 dark:border-slate-700/70">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-center">
              {/* Receipt Date */}
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-gray-100 dark:border-slate-700">
                <div className="flex items-center justify-center gap-1 text-blue-600 dark:text-blue-400 font-bold mb-1">
                  <History size={13} />
                  <span>تاريخ الاستلام</span>
                </div>
                <div className="font-mono font-bold text-gray-800 dark:text-gray-200" dir="ltr">
                  {new Date(ticket.createdAt).toLocaleTimeString("ar-EG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
                <div className="text-gray-400 text-[10px]">
                  {new Date(ticket.createdAt).toLocaleDateString("ar-EG")}
                </div>
              </div>

              {/* Delivery Date (if any) */}
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-gray-100 dark:border-slate-700">
                <div className="flex items-center justify-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold mb-1">
                  <PackageCheck size={13} />
                  <span>تاريخ التسليم</span>
                </div>
                {ticket.deliveredAt ? (
                  <>
                    <div className="font-mono font-bold text-emerald-600 dark:text-emerald-400" dir="ltr">
                      {new Date(ticket.deliveredAt).toLocaleTimeString("ar-EG", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                    <div className="text-gray-400 text-[10px]">
                      {new Date(ticket.deliveredAt).toLocaleDateString("ar-EG")}
                    </div>
                  </>
                ) : (
                  <span className="text-gray-400 text-[11px] block mt-1">لم يتم التسليم بعد</span>
                )}
              </div>

              {/* Last Updated */}
              <div className="bg-white dark:bg-slate-800 p-2.5 rounded-xl border border-gray-100 dark:border-slate-700">
                <div className="flex items-center justify-center gap-1 text-gray-500 dark:text-gray-400 font-bold mb-1">
                  <ClockIcon size={13} />
                  <span>آخر تحديث</span>
                </div>
                <div className="font-mono font-bold text-gray-700 dark:text-gray-300" dir="ltr">
                  {new Date(ticket.updatedAt || ticket.createdAt).toLocaleTimeString("ar-EG", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
                <div className="text-gray-400 text-[10px]">
                  {new Date(ticket.updatedAt || ticket.createdAt).toLocaleDateString("ar-EG")}
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 7: ADDITIONAL NOTES & SIGNATURE IF PRESENT */}
          {(ticket.notes || ticket.customerSignature) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ticket.notes && (
                <div className="bg-gray-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-gray-200/80 dark:border-slate-700/80">
                  <div className="text-xs text-gray-400 font-bold mb-1.5">ملاحظات عامة:</div>
                  <p className="text-xs sm:text-sm text-gray-700 dark:text-gray-300 leading-relaxed bg-white dark:bg-slate-800 p-3 rounded-xl border border-gray-100 dark:border-slate-700">
                    {ticket.notes}
                  </p>
                </div>
              )}

              {ticket.customerSignature && (
                <div className="bg-gray-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-gray-200/80 dark:border-slate-700/80 text-center">
                  <div className="text-xs text-gray-400 font-bold mb-2">توقيع العميل الإلكتروني:</div>
                  <div className="bg-white p-2 rounded-xl border border-gray-200 inline-block max-w-full">
                    <img
                      src={ticket.customerSignature}
                      alt="توقيع العميل"
                      className="max-h-24 object-contain mx-auto"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="p-4 sm:p-5 border-t border-gray-100 dark:border-slate-800 bg-gray-50/70 dark:bg-slate-800/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-gray-200 font-bold text-xs sm:text-sm hover:bg-gray-50 dark:hover:bg-slate-700 transition-colors shadow-xs cursor-pointer"
            >
              إغلاق النافذة
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onPrintReceiptA4 && (
              <button
                onClick={() => onPrintReceiptA4(ticket)}
                className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 font-bold text-xs sm:text-sm hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shadow-xs flex items-center gap-1.5"
                title="تحميل وطباعة إيصال A4"
              >
                <Printer size={15} />
                <span>إيصال A4</span>
              </button>
            )}

            {onPrintMini && (
              <button
                onClick={() => onPrintMini(ticket)}
                className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 font-bold text-xs sm:text-sm hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors shadow-xs flex items-center gap-1.5"
                title="طباعة إيصال صيانة مصغر"
              >
                <FileText size={15} />
                <span>إيصال للصيانة</span>
              </button>
            )}

            {onEdit && (
              <button
                onClick={() => {
                  onClose();
                  onEdit(ticket);
                }}
                className="px-4 py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white font-bold text-xs sm:text-sm transition-all shadow-md shadow-primary-500/20 active:scale-95 flex items-center gap-1.5"
              >
                <Edit2 size={15} />
                <span>تعديل بيانات التذكرة</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
