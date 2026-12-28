import { Ticket, Customer } from "../types";

// UTF-8 BOM byte sequence ensures Microsoft Excel opens Arabic text correctly
const UTF8_BOM = "\uFEFF";

export function exportTicketsToCSV(tickets: Ticket[]) {
  const headers = [
    "رقم التذكرة",
    "تاريخ الإنشاء",
    "اسم العميل",
    "رقم الجوال",
    "نوع الجهاز",
    "الماركة",
    "الموديل",
    "الرقم التسلسلي (IMEI)",
    "وصف العطل",
    "ملاحظات الفني",
    "الحالة",
    "التكلفة المتوقعة (ر.س)",
    "الخصم (ر.س)",
    "المبلغ المدفوع (ر.س)",
    "المتبقي (ر.س)",
    "حالة الاعتماد",
  ];

  const statusMap: Record<string, string> = {
    RECEIVED: "تم الاستلام",
    UNDER_INSPECTION: "قيد الفحص",
    WAITING_PARTS: "في انتظار القطع",
    WAITING_APPROVAL: "بانتظار موافقة العميل",
    REPAIRED: "تمت الصيانة (جاهز)",
    DELIVERED: "تم التسليم",
    CANCELLED: "ملغاة / لم يتم الإصلاح",
  };

  const rows = tickets.map((t) => {
    const costEstimate = t.costEstimate || 0;
    const discount = t.discount || 0;
    const paidAmount = t.paidAmount || 0;
    const netTotal = Math.max(0, costEstimate - discount);
    const remaining = Math.max(0, netTotal - paidAmount);

    return [
      t.id,
      t.createdAt ? new Date(t.createdAt).toLocaleString("ar-EG") : "",
      t.customerName || "",
      t.customerPhone || "",
      t.deviceType || "",
      t.deviceBrand || "",
      t.deviceModel || "",
      t.serialNumber || "",
      (t.issueDescription || "").replace(/\n/g, " "),
      (t.technicianNotes || "").replace(/\n/g, " "),
      statusMap[t.status] || t.status || "",
      costEstimate,
      discount,
      paidAmount,
      remaining,
      t.customerApprovalStatus === "APPROVED"
        ? "موافق"
        : t.customerApprovalStatus === "REJECTED"
        ? "مرفوض"
        : "قيد الانتظار",
    ];
  });

  const csvContent =
    UTF8_BOM +
    [headers.map(escapeCSVField).join(","), ...rows.map((r) => r.map(escapeCSVField).join(","))].join("\n");

  downloadFile(
    csvContent,
    `tickets_export_${new Date().toISOString().split("T")[0]}.csv`,
    "text/csv;charset=utf-8;"
  );
}

export function exportCustomersToCSV(customers: Customer[]) {
  const headers = [
    "معرف العميل",
    "اسم العميل",
    "رقم الجوال",
    "البريد الإلكتروني",
    "العنوان",
    "ملاحظات",
    "تاريخ التسجيل",
  ];

  const rows = customers.map((c) => [
    c.id,
    c.name || "",
    c.phone || "",
    c.email || "",
    (c.address || "").replace(/\n/g, " "),
    (c.notes || "").replace(/\n/g, " "),
    c.createdAt ? new Date(c.createdAt).toLocaleString("ar-EG") : "",
  ]);

  const csvContent =
    UTF8_BOM +
    [headers.map(escapeCSVField).join(","), ...rows.map((r) => r.map(escapeCSVField).join(","))].join("\n");

  downloadFile(
    csvContent,
    `customers_export_${new Date().toISOString().split("T")[0]}.csv`,
    "text/csv;charset=utf-8;"
  );
}

function escapeCSVField(field: any): string {
  if (field === null || field === undefined) return '""';
  const str = String(field).replace(/"/g, '""');
  return `"${str}"`;
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
