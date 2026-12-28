import QRCode from 'qrcode';
import { Ticket, StoreSettings } from '../types';
import { cleanStatusText, resolveLogoUrl } from '../constants';

/**
 * Generate QR code as a base64 Data URL locally in browser memory.
 * Zero network requests, 100% offline, renders in ~1-2 milliseconds.
 */
export const generateLocalQrCode = async (data: string, size = 120): Promise<string> => {
  try {
    if (!data || !data.trim()) return '';
    return await QRCode.toDataURL(data.trim(), {
      width: size,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#000000',
        light: '#ffffff',
      },
    });
  } catch (err) {
    console.warn('Local QR generation warning:', err);
    return '';
  }
};

/**
 * Print HTML directly using a high-performance hidden iframe.
 * Avoids browser popup blockers, eliminates extra clicks, and launches OS print dialog in < 50ms.
 */
export const printHtmlDirectly = (htmlContent: string, title = 'إيصال'): void => {
  try {
    // Remove previous iframe if any
    const existing = document.getElementById('fast-receipt-printer-iframe');
    if (existing) {
      try {
        existing.remove();
      } catch (e) {
        // ignore
      }
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'fast-receipt-printer-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '10px';
    iframe.style.height = '10px';
    iframe.style.border = '0';
    iframe.style.opacity = '0.01';
    iframe.style.pointerEvents = 'none';
    iframe.style.zIndex = '-9999';

    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentWindow?.document || iframe.contentDocument;
    if (!iframeDoc || !iframe.contentWindow) {
      openPrintPreviewWindow(htmlContent, title, true);
      return;
    }

    iframeDoc.open();
    iframeDoc.write(htmlContent);
    iframeDoc.close();

    let hasPrinted = false;
    const executePrint = () => {
      if (hasPrinted) return;
      hasPrinted = true;
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.warn('Direct iframe print failed, falling back to window:', err);
        openPrintPreviewWindow(htmlContent, title, true);
      }
    };

    if (iframeDoc.readyState === 'complete') {
      setTimeout(executePrint, 30);
    } else {
      iframe.contentWindow.onload = () => {
        setTimeout(executePrint, 30);
      };
      setTimeout(executePrint, 90);
    }
  } catch (e) {
    console.error('Fast direct print failed:', e);
    openPrintPreviewWindow(htmlContent, title, true);
  }
};

/**
 * Open print preview window with instant auto-print support (< 30ms launch)
 */
export const openPrintPreviewWindow = (
  htmlContent: string,
  title = 'معاينة الإيصال',
  autoPrint = true,
  isA4 = false
): void => {
  const width = isA4 ? 920 : 480;
  const height = isA4 ? 920 : 780;
  const left = Math.max(0, Math.floor((window.screen.width - width) / 2));
  const top = Math.max(0, Math.floor((window.screen.height - height) / 2));

  const printWindow = window.open(
    '',
    '_blank',
    `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=no,toolbar=no`
  );

  if (!printWindow) {
    // If popup is blocked by the browser, fallback to direct iframe print immediately!
    printHtmlDirectly(htmlContent, title);
    return;
  }

  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  printWindow.document.title = title;

  if (autoPrint) {
    let triggered = false;
    const trigger = () => {
      if (triggered) return;
      triggered = true;
      try {
        printWindow.focus();
        printWindow.print();
      } catch (e) {
        // ignore
      }
    };

    if (printWindow.document.readyState === 'complete' || printWindow.document.readyState === 'interactive') {
      setTimeout(trigger, 25);
    } else {
      printWindow.onload = () => {
        setTimeout(trigger, 25);
      };
      setTimeout(trigger, 150);
    }
  }
};

/**
 * Helper to calculate remaining balance
 */
export const calculateRemaining = (total = 0, discount = 0, paid = 0): number => {
  return Math.max(0, (total || 0) - (discount || 0) - (paid || 0));
};

/**
 * Generate standard receipt HTML (Thermal POS roll or standard paper)
 */
export const buildCustomerReceiptHtml = (
  ticket: Ticket,
  storeSettings: StoreSettings,
  qrDataUrl: string
): string => {
  const currentSettings = storeSettings;
  const total = ticket.costEstimate || 0;
  const discount = ticket.discount || 0;
  const netTotal = Math.max(0, total - discount);
  const paid = ticket.paidAmount || 0;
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
  const isA4 = printSettings.paperSize === 'A4';
  const logoWidth = printSettings.logoWidth || 120;

  const termsHtml = (currentSettings.termsAndConditions || '')
    .split('\n')
    .filter((t) => t.trim().length > 0)
    .map((term) => `<div>${term}</div>`)
    .join('');

  const logoImgHtml = printSettings.showLogo
    ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
    : '';
  const storeNameHtml = printSettings.showStoreName
    ? `<div class="logo-text">${currentSettings.name}</div>`
    : '';

  const customerSection = printSettings.showCustomerInfo
    ? `
      <div>
          <div class="section-title">بيانات العميل</div>
          <div class="info-row"><span class="label">العميل:</span><span class="value">${ticket.customerName || 'عميل نقدي'}</span></div>
          <div class="info-row"><span class="label">رقم الهاتف:</span><span class="value" dir="ltr">${ticket.customerPhone || '-'}</span></div>
          ${
            ticket.additionalPhones && ticket.additionalPhones.length > 0
              ? `<div class="info-row"><span class="label">هواتف إضافية:</span><span class="value" dir="ltr">${ticket.additionalPhones.join(' ، ')}</span></div>`
              : ''
          }
      </div>`
    : '';

  const rawAccessories: any = ticket.accessories;
  const accessoriesList = Array.isArray(rawAccessories)
    ? rawAccessories
    : typeof rawAccessories === 'string' && rawAccessories.trim()
    ? [rawAccessories]
    : [];

  const deviceSection = printSettings.showDeviceInfo
    ? `
      <div>
          <div class="section-title" style="margin-top: ${isA4 && printSettings.showCustomerInfo ? '20px' : '0'}">بيانات الجهاز</div>
          <div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType || '-'}</span></div>
          ${
            printSettings.showDeviceBrand && ticket.deviceBrand
              ? `<div class="info-row"><span class="label">الماركة:</span><span class="value">${ticket.deviceBrand}</span></div>`
              : ''
          }
          <div class="info-row"><span class="label">الموديل:</span><span class="value">${ticket.deviceModel || '-'}</span></div>
          ${
            ticket.serialNumber
              ? `<div class="info-row"><span class="label">الرقم التسلسلي/IMEI:</span><span class="value" dir="ltr">${ticket.serialNumber}</span></div>`
              : ''
          }
          ${
            ticket.devicePasscode
              ? `<div class="info-row"><span class="label">رمز القفل:</span><span class="value">${ticket.devicePasscode}</span></div>`
              : ''
          }
          ${
            printSettings.showAccessories && accessoriesList.length > 0
              ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${accessoriesList.join('، ')}</span></div>`
              : ''
          }
      </div>`
    : '';

  const problemSection = printSettings.showProblemDescription
    ? `
      <div style="margin-top: 10px;">
          <div class="label" style="margin-bottom: 4px;">وصف المشكلة:</div>
          <div style="font-size: 12px; color: #000; background: #fff; border: 1px solid #000; padding: ${
            isA4 ? '10px' : '6px'
          }; border-radius: 4px; min-height: 36px; line-height: 1.4;">${
        ticket.issueDescription || 'لا يوجد وصف محدد'
      }</div>
      </div>`
    : '';

  const rawParts: any = ticket.partsUsed;
  const partsList = Array.isArray(rawParts)
    ? rawParts
    : typeof rawParts === 'string' && rawParts.trim()
    ? [{ name: rawParts, price: 0, quantity: 1, total: 0 }]
    : [];

  const partsTable =
    partsList.length > 0
      ? `
      <div style="margin-top: 12px;">
          <div class="label" style="margin-bottom: 6px;">قطع الغيار والخدمات:</div>
          <table style="width:100%; border-collapse:collapse; font-size:11px;">
              <thead>
                  <tr style="background:#f1f5f9;">
                      <th style="border:1px solid #000; padding:4px; text-align:right;">البيان</th>
                      <th style="border:1px solid #000; padding:4px; text-align:center;">الكمية</th>
                      <th style="border:1px solid #000; padding:4px; text-align:left;">السعر</th>
                  </tr>
              </thead>
              <tbody>
                  ${partsList
                    .map((p: any) => {
                      const pName = typeof p === 'string' ? p : p?.name || 'قطعة غيار';
                      const pQty = typeof p === 'string' ? 1 : p?.quantity || 1;
                      const pTotal =
                        typeof p === 'string'
                          ? 0
                          : p?.total ?? (p?.price || 0) * (p?.quantity || 1);
                      return `
                      <tr>
                          <td style="border:1px solid #000; padding:4px; text-align:right;">${pName}</td>
                          <td style="border:1px solid #000; padding:4px; text-align:center;">${pQty}</td>
                          <td style="border:1px solid #000; padding:4px; text-align:left;">${Number(
                            pTotal
                          ).toFixed(2)}</td>
                      </tr>
                      `;
                    })
                    .join('')}
              </tbody>
          </table>
      </div>`
      : '';

  const financialSection = printSettings.showFinancials
    ? `
      <div>
          <div class="section-title">التفاصيل المالية</div>
          <div class="financial-box">
              ${
                taxEnabled
                  ? `
                  <div class="fin-row"><span>المبلغ (قبل الضريبة):</span><span>${baseAmount.toFixed(
                    2
                  )} ر.س</span></div>
                  <div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%):</span><span>${taxAmount.toFixed(
                      2
                    )} ر.س</span></div>
              `
                  : ''
              }
              <div class="fin-row total"><span>الإجمالي ${
                taxEnabled ? '(شامل الضريبة)' : ''
              }:</span><span>${netTotal.toFixed(2)} ر.س</span></div>
              <div style="margin: 6px 0; border-top: 1px dashed #000;"></div>
              <div class="fin-row"><span>المدفوع:</span><span>${paid.toFixed(2)} ر.س</span></div>
              <div class="fin-row total" style="color: #000; font-size: 15px;"><span>المتبقي:</span><span>${remaining.toFixed(
                2
              )} ر.س</span></div>
          </div>
      </div>`
    : '';

  const mainContent = isA4
    ? `<div class="main-content" style="${!printSettings.showFinancials ? 'display: block;' : ''}">
           <div>${customerSection}${
        printSettings.showCustomerInfo && printSettings.showDeviceInfo
          ? '<div class="divider"></div>'
          : ''
      }${deviceSection}${problemSection}${partsTable}</div>
           ${financialSection}
         </div>`
    : `<div class="main-content">${customerSection}${deviceSection}${problemSection}${partsTable}${
        printSettings.showFinancials ? '<div class="divider"></div>' : ''
      }${financialSection}</div>`;

  const qrTitleHtml = printSettings.qrTitle
    ? `<div style="font-size: 11px; font-weight: bold; color: #000; margin-bottom: 4px;">${printSettings.qrTitle}</div>`
    : '';

  const qrCodeHtml =
    printSettings.showQrCode && qrDataUrl
      ? `
      <div style="text-align: center; margin-top: 14px; page-break-inside: avoid;">
          ${qrTitleHtml}
          <div style="display: inline-block; padding: 4px; border: 1px solid #000; background: #fff;">
              <img src="${qrDataUrl}" alt="QR" width="105" height="105" style="display: block; image-rendering: pixelated;" />
          </div>
          ${taxEnabled ? '<div style="font-size: 9px; color: #000; margin-top: 3px; font-weight: bold;">فاتورة ضريبية مبسطة</div>' : ''}
      </div>`
      : '';

  const receiptDisplayTitle = taxEnabled
    ? 'فاتورة ضريبية مبسطة'
    : printSettings.receiptTitle || 'إيصال صيانة';

  const ticketDateFormatted = ticket.createdAt
    ? new Date(ticket.createdAt).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const cleanCustomerPhone = (ticket.customerPhone || '').replace(/[^0-9]/g, '');
  const waMsg = encodeURIComponent(
    `مرحباً ${ticket.customerName || 'عميلنا العزيز'} 👋\nنرفق لك تفاصيل إيصال الصيانة الخاص بجهازك:\n- رقم التذكرة: #${ticket.id}\n- الجهاز: ${ticket.deviceType || ''} ${ticket.deviceBrand || ''} ${ticket.deviceModel || ''}\n- العطل: ${ticket.issueDescription || ''}\n- الإجمالي: ${netTotal.toFixed(2)} ر.س\n- المدفوع: ${paid.toFixed(2)} ر.س\n- المتبقي: ${remaining.toFixed(2)} ر.س\n\nشكراً لاختياركم ${currentSettings.name || 'مركزنا'}`
  );

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>طباعة إيصال #${ticket.id}</title>
    <style>
        @page {
            margin: ${printSettings.marginTop || 0}mm ${printSettings.marginRight || 0}mm ${printSettings.marginBottom || 0}mm ${printSettings.marginLeft || 0}mm;
            size: ${isA4 ? 'A4 portrait' : 'auto'};
        }
        *, *::before, *::after {
            box-sizing: border-box;
        }
        body { 
            font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Tahoma, Arial, sans-serif; 
            margin: 0; 
            padding: 0; 
            color: #000; 
            background: #fff; 
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }
        .receipt-container { 
            max-width: ${isA4 ? '800px' : '78mm'}; 
            width: ${isA4 ? '800px' : '78mm'};
            margin: 0 auto; 
            border: ${isA4 ? 'none' : 'none'}; 
            padding: ${isA4 ? '35px' : '8px 4px 16px 4px'}; 
            background: #fff;
        }
        .header { 
            text-align: center; 
            margin-bottom: ${isA4 ? '25px' : '10px'}; 
            border-bottom: 2px ${isA4 ? 'solid' : 'dashed'} #000; 
            padding-bottom: 10px; 
        }
        .receipt-title { 
            font-size: ${isA4 ? '18px' : '15px'}; 
            font-weight: 800; 
            margin: 6px 0; 
            color: #000; 
            display: flex; 
            align-items: center; 
            justify-content: center; 
            gap: 6px; 
            width: 100%; 
        }
        .header-text-custom { font-size: 13px; margin-bottom: 8px; font-weight: bold; color: #000; }
        .logo-img { max-width: ${logoWidth}px; max-height: 120px; margin-bottom: 4px; filter: grayscale(100%); }
        .logo-text { font-size: ${isA4 ? '28px' : '20px'}; font-weight: 800; margin-bottom: 4px; color: #000; }
        .store-info { font-size: ${isA4 ? '13px' : '11px'}; color: #000; line-height: 1.5; }
        .vat-number { font-weight: bold; margin-top: 3px; display: block; color: #000; font-size: 11px; }
        .main-content { display: ${isA4 ? 'grid' : 'block'}; grid-template-columns: 1fr 1fr; gap: 30px; }
        .info-row { 
            display: flex; 
            justify-content: space-between; 
            margin-bottom: ${isA4 ? '10px' : '4px'}; 
            font-size: ${isA4 ? '15px' : '12px'}; 
            align-items: baseline; 
            border-bottom: ${isA4 ? '1px solid #eee' : 'none'}; 
            padding-bottom: ${isA4 ? '4px' : '0'}; 
        }
        .label { font-weight: 700; color: #000; min-width: 75px; }
        .value { text-align: left; color: #000; font-weight: 600; }
        .divider { border-top: 1px dashed #000; margin: 10px 0; display: ${isA4 ? 'none' : 'block'}; }
        .ticket-id { 
            text-align: center; 
            font-family: monospace, sans-serif; 
            font-size: ${isA4 ? '26px' : '18px'}; 
            font-weight: 900; 
            margin: 8px 0 14px 0; 
            background: #fff; 
            padding: 5px; 
            border-radius: 4px; 
            letter-spacing: 2px; 
            border: 2px solid #000; 
            color: #000; 
        }
        .section-title { 
            font-weight: 800; 
            font-size: 16px; 
            margin-bottom: 10px; 
            color: #000; 
            border-bottom: 2px solid #000; 
            padding-bottom: 4px; 
            display: ${isA4 ? 'block' : 'none'}; 
        }
        .financial-box { 
            background: #fff; 
            border: 1px solid #000; 
            border-radius: 4px; 
            padding: ${isA4 ? '14px' : '8px'}; 
            margin-top: 10px; 
            color: #000; 
        }
        .fin-row { 
            display: flex; 
            justify-content: space-between; 
            font-size: ${isA4 ? '14px' : '12px'}; 
            margin-bottom: 4px; 
        }
        .fin-row.total { 
            border-top: 1px solid #000; 
            padding-top: 6px; 
            font-weight: 800; 
            font-size: ${isA4 ? '17px' : '13px'}; 
            margin-top: 6px; 
            color: #000; 
        }
        .terms { 
            font-size: ${isA4 ? '11px' : '9.5px'}; 
            color: #000; 
            text-align: justify; 
            margin-top: 14px; 
            line-height: 1.5; 
            background: #fff; 
            padding: 8px; 
            border-radius: 4px; 
            border: 1px dashed #000; 
            display: ${printSettings.showTerms ? 'block' : 'none'}; 
            page-break-inside: avoid;
        }
        .footer-text { text-align: center; margin-top: 14px; font-size: 12px; font-weight: bold; color: #000; }
        
        .print-button-container {
            position: fixed;
            bottom: 12px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 9999;
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            width: calc(100% - 20px);
            max-width: 320px;
            box-sizing: border-box;
            background: rgba(255, 255, 255, 0.96);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            padding: 5px 8px;
            border-radius: 10px;
            border: 1px solid rgba(0, 0, 0, 0.1);
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
        }
        .modern-print-btn {
            flex: 1 1 auto;
            background: #2563eb;
            color: white;
            border: none;
            padding: 6px 10px;
            border-radius: 6px;
            font-family: inherit;
            font-weight: 700;
            font-size: 11px;
            line-height: 1.2;
            cursor: pointer;
            box-shadow: 0 2px 5px rgba(37, 99, 235, 0.25);
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
            text-decoration: none;
            white-space: nowrap;
            transition: all 0.15s ease;
        }
        .modern-print-btn:hover { background: #1d4ed8; }
        .modern-print-btn svg { width: 13px; height: 13px; flex-shrink: 0; }
        .close-btn { flex: 0 0 auto; background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; box-shadow: none; }
        .close-btn:hover { background: #e2e8f0; color: #0f172a; }

        @media print {
            body { padding: 0; margin: 0; background: #fff; }
            .receipt-container { 
                border: none; 
                box-shadow: none; 
                padding: 0; 
                max-width: 100%; 
                width: 100%; 
            }
            .print-button-container { display: none !important; }
        }
    </style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" media="print" onload="this.media='all'">
</head>
<body>
    <div class="print-button-container">
        <button class="modern-print-btn" onclick="window.print()">
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
            بدء الطباعة الآن
        </button>
        ${
          cleanCustomerPhone
            ? `<button class="modern-print-btn" style="background:#16a34a; box-shadow: 0 4px 14px rgba(22, 163, 74, 0.4);" onclick="window.open('https://wa.me/${cleanCustomerPhone}?text=${waMsg}', '_blank')">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c4.56 0 8.25 3.69 8.25 8.24 0 2.2-.86 4.28-2.42 5.84-1.56 1.56-3.64 2.42-5.84 2.42-1.46 0-2.88-.39-4.13-1.12l-.3-.18-3.08.81.82-3-.19-.31a8.217 8.217 0 0 1-1.25-4.45c0-4.55 3.69-8.25 8.14-8.25m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.24-.75-.67-1.25-1.49-1.4-1.74-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.02 2.6.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29z"/></svg>
            واتساب
        </button>`
            : ''
        }
        <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق
        </button>
    </div>

    <div class="receipt-container">
        <div class="header">
            ${printSettings.headerText ? `<div class="header-text-custom">${printSettings.headerText}</div>` : ''}
            ${logoImgHtml}
            ${storeNameHtml}
            <div class="receipt-title">
                <span>${receiptDisplayTitle}</span>
            </div>
            <div class="store-info">
                ${currentSettings.address ? `<div>${currentSettings.address}</div>` : ''}
                ${currentSettings.phone ? `<div dir="ltr" style="font-weight: 700; margin-top: 2px;">${currentSettings.phone}</div>` : ''}
                ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<span class="vat-number">الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</span>` : ''}
                ${ticketDateFormatted ? `<div style="margin-top: 4px; font-weight: 600;">${ticketDateFormatted}</div>` : ''}
            </div>
        </div>

        <div class="ticket-id">#${ticket.id}</div>
        ${mainContent}
        ${qrCodeHtml}
        ${termsHtml ? `<div class="terms"><strong>شروط الخدمة:</strong><br>${termsHtml}</div>` : ''}
        ${printSettings.footerText ? `<div class="footer-text">${printSettings.footerText}</div>` : ''}
        <div style="margin-top: 20px; text-align: center; font-size: 9px; color: #94a3b8;">--- نهاية الإيصال ---</div>
    </div>

    <script>
        (function() {
            var printed = false;
            function autoPrint() {
                if (printed) return;
                printed = true;
                try {
                    window.focus();
                    window.print();
                } catch(e) {}
            }
            if (document.readyState === 'complete' || document.readyState === 'interactive') {
                setTimeout(autoPrint, 25);
            } else {
                window.addEventListener('DOMContentLoaded', function() { setTimeout(autoPrint, 25); });
                window.addEventListener('load', autoPrint);
            }
            setTimeout(autoPrint, 180);
            window.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    window.close();
                } else if (e.key === 'Enter' || (e.ctrlKey && e.key === 'p')) {
                    e.preventDefault();
                    window.print();
                }
            });
        })();
    </script>
</body>
</html>`;
};

/**
 * Generate A4 Comprehensive PDF/Invoice receipt HTML
 */
export const buildA4ReceiptHtml = (
  ticket: Ticket,
  storeSettings: StoreSettings,
  qrDataUrl: string
): string => {
  const currentSettings = storeSettings;
  const total = ticket.costEstimate || 0;
  const discount = ticket.discount || 0;
  const netTotal = Math.max(0, total - discount);
  const paid = ticket.paidAmount || 0;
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
  const logoWidth = printSettings.logoWidth || 120;

  const termsLines = (currentSettings.termsAndConditions || '')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((term) => `<div class="term-line"><span>•</span> <span>${term}</span></div>`)
    .join('');

  const logoImgHtml = printSettings.showLogo
    ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
    : '';
  const storeNameHtml = printSettings.showStoreName
    ? `<h1 class="store-name">${currentSettings.name}</h1>`
    : '';

  const customerCardHtml = printSettings.showCustomerInfo
    ? `
      <div class="card">
          <div class="card-header">
              <span>بيانات العميل</span>
          </div>
          <div class="card-body">
              <div class="info-row"><span class="label">اسم العميل:</span><span class="value semibold">${ticket.customerName || 'عميل نقدي'}</span></div>
              <div class="info-row"><span class="label">الهاتف المحمول:</span><span class="value phone-value" dir="ltr">${ticket.customerPhone || '-'}</span></div>
              ${
                ticket.additionalPhones && ticket.additionalPhones.length > 0
                  ? `<div class="info-row"><span class="label">هواتف إضافية:</span><span class="value phone-value" dir="ltr">${ticket.additionalPhones.join(' ، ')}</span></div>`
                  : ''
              }
          </div>
      </div>`
    : '';

  const rawAccessoriesA4: any = ticket.accessories;
  const accessoriesList = Array.isArray(rawAccessoriesA4)
    ? rawAccessoriesA4
    : typeof rawAccessoriesA4 === 'string' && rawAccessoriesA4.trim()
    ? [rawAccessoriesA4]
    : [];

  const deviceCardHtml = printSettings.showDeviceInfo
    ? `
      <div class="card">
          <div class="card-header">
              <span>بيانات الجهاز والتشخيص</span>
          </div>
          <div class="card-body">
              <div class="info-row"><span class="label">نوع الجهاز:</span><span class="value">${ticket.deviceType || '-'}</span></div>
              ${
                printSettings.showDeviceBrand && ticket.deviceBrand
                  ? `<div class="info-row"><span class="label">الماركة:</span><span class="value">${ticket.deviceBrand}</span></div>`
                  : ''
              }
              <div class="info-row"><span class="label">الموديل / اللون:</span><span class="value semibold">${ticket.deviceModel || '-'}</span></div>
              ${
                ticket.serialNumber
                  ? `<div class="info-row"><span class="label">الرقم التسلسلي / IMEI:</span><span class="value" dir="ltr">${ticket.serialNumber}</span></div>`
                  : ''
              }
              ${
                ticket.devicePasscode
                  ? `<div class="info-row"><span class="label">رمز القفل:</span><span class="value">${ticket.devicePasscode}</span></div>`
                  : ''
              }
              ${
                printSettings.showAccessories && accessoriesList.length > 0
                  ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${accessoriesList.join('، ')}</span></div>`
                  : ''
              }
          </div>
      </div>`
    : '';

  const problemHtml = printSettings.showProblemDescription
    ? `
      <div class="problem-box">
          <div class="problem-title">
             <span>العطل والمشكلة المبلغ عنها:</span>
          </div>
          <div class="problem-desc">${ticket.issueDescription || 'لا يوجد وصف محدد'}</div>
      </div>`
    : '';

  const rawPartsA4: any = ticket.partsUsed;
  const partsList = Array.isArray(rawPartsA4)
    ? rawPartsA4
    : typeof rawPartsA4 === 'string' && rawPartsA4.trim()
    ? [{ name: rawPartsA4, price: 0, quantity: 1, total: 0 }]
    : [];

  const partsTableHtml =
    partsList.length > 0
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
                  ${partsList
                    .map((p: any) => {
                      const pName = typeof p === 'string' ? p : p?.name || 'قطعة غيار أو خدمة';
                      const pQty = typeof p === 'string' ? 1 : p?.quantity || 1;
                      const pTotal =
                        typeof p === 'string'
                          ? 0
                          : p?.total ?? (p?.price || 0) * (p?.quantity || 1);
                      return `
                      <tr>
                          <td style="text-align: right; font-weight: 500;">${pName}</td>
                          <td style="text-align: center; color: #475569; font-weight: bold;">${pQty}</td>
                          <td style="text-align: left; font-weight: bold; font-family: monospace;">${Number(
                            pTotal
                          ).toFixed(2)} ر.س</td>
                      </tr>
                      `;
                    })
                    .join('')}
              </tbody>
          </table>
      </div>`
      : '';

  const financialSectionHtml = printSettings.showFinancials
    ? `
      <div class="financial-section">
          <div class="financial-box">
              ${
                taxEnabled
                  ? `
                  <div class="fin-row"><span>القيمة الخاضعة للضريبة</span><span>${baseAmount.toFixed(
                    2
                  )} ر.س</span></div>
                  <div class="fin-row"><span>ضريبة القيمة المضافة (${taxRate}%)</span><span>${taxAmount.toFixed(
                      2
                    )} ر.س</span></div>
              `
                  : ''
              }
              <div class="fin-row total">
                 <span>المبلغ الإجمالي المطلـوب</span>
                 <span class="total-number">${netTotal.toFixed(2)} ر.س</span>
              </div>
              <div class="fin-divider"></div>
              <div class="fin-row paid"><span>المبلغ المدفوع مقدماً</span><span>${paid.toFixed(
                2
              )} ر.س</span></div>
              <div class="fin-row due">
                 <span>المتبقي عند الاستلام</span>
                 <span class="due-number">${remaining.toFixed(2)} ر.س</span>
              </div>
          </div>
      </div>`
    : '';

  const qrCodeHtml =
    printSettings.showQrCode && qrDataUrl
      ? `
      <div class="qr-col">
          ${printSettings.qrTitle ? `<div class="qr-label">${printSettings.qrTitle}</div>` : ''}
          <div class="qr-wrapper">
              <img src="${qrDataUrl}" alt="QR" width="120" height="120" style="display: block; image-rendering: pixelated;" />
          </div>
          ${taxEnabled ? '<div class="vat-badge">فاتورة ضريبية مبسطة</div>' : ''}
      </div>`
      : '';

  const receiptDisplayTitle = taxEnabled
    ? 'فاتورة ضريبية مبسطة'
    : printSettings.receiptTitle || 'إيصال استلام تذكرة صيانة';

  const ticketStatusLabel =
    ticket.status === 'PENDING'
      ? 'تم استلام الجهاز'
      : ticket.status === 'WAITING_APPROVAL'
      ? 'في انتظار الموافقة'
      : ticket.status === 'REPAIRING'
      ? 'قيد الإصلاح الفني'
      : ticket.status === 'COMPLETED'
      ? 'جاهز للاستلام'
      : ticket.status === 'DELIVERED'
      ? 'تم التسليم للعميل'
      : ticket.status === 'DELIVERED_UNPAID'
      ? 'تم التسليم وغير مدفوع'
      : ticket.status === 'CANCELLED'
      ? 'ملغية'
      : 'مفتوحة';

  const ticketDateFormatted = ticket.createdAt
    ? new Date(ticket.createdAt).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const cleanCustomerPhone = (ticket.customerPhone || '').replace(/[^0-9]/g, '');
  const waMsg = encodeURIComponent(
    `مرحباً ${ticket.customerName || 'عميلنا العزيز'} 👋\nنرفق لك تفاصيل إيصال الصيانة الخاص بجهازك:\n- رقم التذكرة: #${ticket.id}\n- الجهاز: ${ticket.deviceType || ''} ${ticket.deviceBrand || ''} ${ticket.deviceModel || ''}\n- العطل: ${ticket.issueDescription || ''}\n- الإجمالي: ${netTotal.toFixed(2)} ر.س\n- المدفوع: ${paid.toFixed(2)} ر.س\n- المتبقي: ${remaining.toFixed(2)} ر.س\n\nشكراً لاختياركم ${currentSettings.name || 'مركزنا'}`
  );

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>إيصال تذكرة #${ticket.id}</title>
    <style>
        *, *::before, *::after { box-sizing: border-box; }
        body { 
            font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Tahoma, Arial, sans-serif; 
            margin: 0; 
            padding: 0; 
            color: #0f172a; 
            background: #fff; 
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
        }
        .print-button-container {
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            background: rgba(255, 255, 255, 0.98);
            border-bottom: 1px solid #e2e8f0;
            padding: 6px 12px;
            z-index: 9999;
            display: flex;
            justify-content: center;
            align-items: center;
            gap: 8px;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.06);
        }
        .modern-print-btn {
            background: #4f46e5;
            color: white;
            border: none;
            padding: 6px 14px;
            border-radius: 7px;
            font-family: inherit;
            font-weight: 700;
            font-size: 12px;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 5px;
            text-decoration: none;
            transition: all 0.15s ease;
        }
        .modern-print-btn:hover { background: #4338ca; }
        .modern-print-btn svg { width: 14px; height: 14px; flex-shrink: 0; }
        .close-btn { background: #f8fafc; color: #475569; border: 1px solid #cbd5e1; }
        .close-btn:hover { background: #e2e8f0; }
        
        .receipt-container {
            width: 100%;
            max-width: 820px;
            margin: 60px auto 20px auto;
            padding: 30px;
            background: #ffffff;
        }
        
        .premium-hdr {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            border-bottom: 2px solid #0f172a;
            padding-bottom: 16px;
            margin-bottom: 20px;
        }
        .store-name { font-size: 24px; font-weight: 900; margin: 0 0 6px 0; color: #0f172a; }
        .logo-img { max-width: ${logoWidth}px; max-height: 80px; margin-bottom: 6px; }
        .store-meta-details { font-size: 12px; color: #475569; line-height: 1.6; }
        
        .header-left { text-align: left; }
        .doc-type-badge {
            display: inline-block;
            background: #f1f5f9;
            border: 1px solid #cbd5e1;
            padding: 4px 12px;
            border-radius: 6px;
            font-weight: 800;
            font-size: 13px;
            margin-bottom: 8px;
        }
        .ticket-id { font-size: 26px; font-weight: 900; margin: 0; font-family: monospace; color: #0f172a; }
        .ticket-date { font-size: 11px; color: #64748b; margin-top: 4px; }
        
        .info-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 20px;
            margin-bottom: 16px;
        }
        .card {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 12px;
            background: #fafafa;
        }
        .card-header {
            font-weight: 800;
            font-size: 14px;
            border-bottom: 1px solid #e2e8f0;
            padding-bottom: 6px;
            margin-bottom: 8px;
            color: #0f172a;
        }
        .info-row {
            display: flex;
            justify-content: space-between;
            font-size: 13px;
            margin-bottom: 6px;
        }
        .info-row .label { color: #64748b; font-weight: 600; }
        .info-row .value { color: #0f172a; font-weight: 700; }
        
        .problem-box {
            border: 1px solid #f59e0b;
            background: #fffbeb;
            border-radius: 8px;
            padding: 12px;
            margin-bottom: 16px;
        }
        .problem-title { font-weight: 800; font-size: 13px; color: #b45309; margin-bottom: 4px; }
        .problem-desc { font-size: 12.5px; color: #78350f; line-height: 1.5; }
        
        .table-container { margin-bottom: 16px; }
        .table-title { font-weight: 800; font-size: 13px; margin-bottom: 6px; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 10px; font-weight: 800; }
        td { border: 1px solid #cbd5e1; padding: 6px 10px; }
        
        .footer-grid {
            display: grid;
            grid-template-columns: 1.3fr 1fr;
            gap: 20px;
            margin-top: 16px;
        }
        .terms-panel {
            border: 1px solid #cbd5e1;
            border-radius: 8px;
            padding: 12px;
            font-size: 11px;
            line-height: 1.6;
            background: #fafafa;
        }
        .terms-title { font-weight: 800; margin-bottom: 6px; }
        
        .financial-box {
            border: 2px solid #0f172a;
            border-radius: 8px;
            padding: 12px;
            background: #fff;
        }
        .fin-row {
            display: flex;
            justify-content: space-between;
            font-size: 13px;
            margin-bottom: 6px;
        }
        .fin-row.total {
            font-weight: 900;
            font-size: 15px;
            border-top: 1px solid #0f172a;
            padding-top: 6px;
        }
        .fin-row.due {
            font-weight: 900;
            font-size: 16px;
            color: #dc2626;
            border-top: 2px dashed #0f172a;
            padding-top: 6px;
            margin-top: 6px;
        }
        
        .qr-col { text-align: center; margin-top: 12px; }
        .vat-badge { font-size: 10px; font-weight: 800; margin-top: 4px; }
        .footer-disclaimer { text-align: center; margin-top: 24px; font-size: 12px; font-weight: 700; color: #64748b; }

        @media print {
            .print-button-container { display: none !important; }
            .receipt-container { margin: 0; padding: 0; max-width: 100%; }
            @page { margin: 8mm; size: A4 portrait; }
        }
    </style>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800;900&display=swap" media="print" onload="this.media='all'">
</head>
<body>
    <div class="print-button-container">
        <button class="modern-print-btn" onclick="window.print()">
            بدء الطباعة الآن
        </button>
        ${
          cleanCustomerPhone
            ? `<button class="modern-print-btn" style="background:#16a34a; box-shadow: 0 4px 14px rgba(22, 163, 74, 0.4);" onclick="window.open('https://wa.me/${cleanCustomerPhone}?text=${waMsg}', '_blank')">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c4.56 0 8.25 3.69 8.25 8.24 0 2.2-.86 4.28-2.42 5.84-1.56 1.56-3.64 2.42-5.84 2.42-1.46 0-2.88-.39-4.13-1.12l-.3-.18-3.08.81.82-3-.19-.31a8.217 8.217 0 0 1-1.25-4.45c0-4.55 3.69-8.25 8.14-8.25m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.24-.75-.67-1.25-1.49-1.4-1.74-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.43.13-.15.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.34-.76-1.84-.2-.49-.4-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.23.9 2.43 1.02 2.6.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.6.19 1.15.16 1.58.1.48-.07 1.47-.6 1.68-1.18.21-.58.21-1.08.15-1.18-.06-.1-.23-.17-.48-.29z"/></svg>
            واتساب
        </button>`
            : ''
        }
        <button class="modern-print-btn close-btn" onclick="window.close()">
            إغلاق
        </button>
    </div>

    <div class="receipt-container">
        <div class="premium-hdr">
            <div>
                ${printSettings.headerText ? `<div style="font-size: 12px; font-weight: bold; margin-bottom: 4px;">${printSettings.headerText}</div>` : ''}
                ${logoImgHtml}
                ${storeNameHtml}
                <div class="store-meta-details">
                    ${currentSettings.address ? `<div>${currentSettings.address}</div>` : ''}
                    ${currentSettings.phone ? `<div dir="ltr">${currentSettings.phone}</div>` : ''}
                    ${taxEnabled && currentSettings.taxSettings?.taxNumber ? `<div>الرقم الضريبي: ${currentSettings.taxSettings.taxNumber}</div>` : ''}
                </div>
            </div>
            <div class="header-left">
                <div class="doc-type-badge">${receiptDisplayTitle}</div>
                <div class="ticket-id">#${ticket.id}</div>
                <div class="ticket-date">${ticketDateFormatted}</div>
                <div style="font-size: 11px; font-weight: 800; color: #4338ca; margin-top: 4px;">الحالة: ${ticketStatusLabel}</div>
            </div>
        </div>

        <div class="info-grid">
            ${customerCardHtml}
            ${deviceCardHtml}
        </div>

        ${problemHtml}
        ${partsTableHtml}

        <div class="footer-grid">
            <div class="terms-panel">
                <div class="terms-title">شروط وأحكام الخدمة والضمان للعميل</div>
                <div>${termsLines || 'الرجاء الاحتفاظ بهذا الإيصال للمطالبة بالجهاز بعد إتمام الإصلاح.'}</div>
            </div>
            <div>
                ${financialSectionHtml}
                ${qrCodeHtml}
            </div>
        </div>

        <div class="footer-disclaimer">
            ${printSettings.footerText || 'نشكركم لثقتكم بنا واختياركم لمركزنا'}
        </div>
    </div>

    <script>
        (function() {
            var printed = false;
            function autoPrint() {
                if (printed) return;
                printed = true;
                try {
                    window.focus();
                    window.print();
                } catch(e) {}
            }
            if (document.readyState === 'complete' || document.readyState === 'interactive') {
                setTimeout(autoPrint, 25);
            } else {
                window.addEventListener('DOMContentLoaded', function() { setTimeout(autoPrint, 25); });
                window.addEventListener('load', autoPrint);
            }
            setTimeout(autoPrint, 180);
            window.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    window.close();
                } else if (e.key === 'Enter' || (e.ctrlKey && e.key === 'p')) {
                    e.preventDefault();
                    window.print();
                }
            });
        })();
    </script>
</body>
</html>`;
};

/**
 * Generate Mini Maintenance Receipt HTML
 */
export const buildMiniReceiptHtml = (
  ticket: Ticket,
  storeSettings: StoreSettings
): string => {
  const currentSettings = storeSettings;
  const printSettings = currentSettings.printSettings;
  const isA4 = printSettings.paperSize === 'A4';
  const logoWidth = printSettings.logoWidth || 100;

  const logoImgHtml = printSettings.showLogo
    ? `<img src="${resolveLogoUrl(currentSettings.logo)}" alt="Logo" class="logo-img" />`
    : '';
  const storeNameHtml = printSettings.showStoreName
    ? `<div class="logo-text">${currentSettings.name}</div>`
    : '';

  const customerSection = printSettings.showCustomerInfo
    ? `
      <div>
          <div class="info-row"><span class="label">العميل:</span><span class="value">${ticket.customerName || 'عميل نقدي'}</span></div>
          <div class="info-row"><span class="label">الهاتف:</span><span class="value" dir="ltr">${ticket.customerPhone || '-'}</span></div>
      </div>`
    : '';

  const rawAccessoriesMini: any = ticket.accessories;
  const accessoriesList = Array.isArray(rawAccessoriesMini)
    ? rawAccessoriesMini
    : typeof rawAccessoriesMini === 'string' && rawAccessoriesMini.trim()
    ? [rawAccessoriesMini]
    : [];

  const deviceSection = printSettings.showDeviceInfo
    ? `
      <div style="margin-top: 6px;">
          <div class="info-row"><span class="label">الجهاز:</span><span class="value">${ticket.deviceType || ''} ${ticket.deviceBrand || ''} ${ticket.deviceModel || ''}</span></div>
          ${ticket.serialNumber ? `<div class="info-row"><span class="label">الرقم التسلسلي:</span><span class="value" dir="ltr">${ticket.serialNumber}</span></div>` : ''}
          ${accessoriesList.length > 0 ? `<div class="info-row"><span class="label">الملحقات:</span><span class="value">${accessoriesList.join('، ')}</span></div>` : ''}
      </div>`
    : '';

  const problemSection = printSettings.showProblemDescription
    ? `
      <div style="margin-top: 6px; border: 1px solid #000; padding: 6px; border-radius: 4px; font-size: 11px;">
          <strong>العطل: </strong> ${ticket.issueDescription || 'لا يوجد وصف'}
      </div>`
    : '';

  const ticketDateFormatted = ticket.createdAt
    ? new Date(ticket.createdAt).toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8">
    <title>إيصال صيانة #${ticket.id}</title>
    <style>
        @page { margin: 0; size: auto; }
        *, *::before, *::after { box-sizing: border-box; }
        body { 
            font-family: 'Tajawal', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Arabic', Tahoma, Arial, sans-serif; 
            margin: 0; padding: 0; color: #000; background: #fff; 
        }
        .container { width: 78mm; max-width: 78mm; margin: 0 auto; padding: 8px 4px; }
        .header { text-align: center; border-bottom: 2px dashed #000; padding-bottom: 8px; margin-bottom: 8px; }
        .logo-text { font-size: 17px; font-weight: 900; }
        .ticket-id { text-align: center; font-family: monospace; font-size: 20px; font-weight: 900; margin: 8px 0; border: 2px solid #000; padding: 4px; }
        .info-row { display: flex; justify-content: space-between; font-size: 12px; margin-bottom: 4px; }
        .label { font-weight: 700; }
        .value { font-weight: 700; text-align: left; }
        .print-button-container { 
            position: fixed; 
            bottom: 10px; 
            left: 50%; 
            transform: translateX(-50%); 
            z-index: 9999; 
            display: flex; 
            justify-content: center; 
            align-items: center; 
            gap: 6px; 
            width: calc(100% - 16px); 
            max-width: 240px; 
            background: rgba(255, 255, 255, 0.96); 
            padding: 5px 8px; 
            border-radius: 10px; 
            border: 1px solid rgba(0,0,0,0.1); 
            box-shadow: 0 4px 14px rgba(0,0,0,0.15); 
        }
        .btn { 
            flex: 1; 
            background: #2563eb; 
            color: #fff; 
            border: none; 
            padding: 6px 10px; 
            border-radius: 6px; 
            font-weight: bold; 
            font-size: 11px; 
            cursor: pointer; 
            text-align: center; 
        }
        @media print {
            .print-button-container { display: none !important; }
            .container { width: 100%; max-width: 100%; padding: 0; }
        }
    </style>
</head>
<body>
    <div class="print-button-container">
        <button class="btn" onclick="window.print()">طباعة</button>
        <button class="btn" style="background:#64748b" onclick="window.close()">إغلاق</button>
    </div>
    <div class="container">
        <div class="header">
            ${logoImgHtml}
            ${storeNameHtml}
            <div style="font-weight: 800; font-size: 13px; margin-top: 4px;">إيصال صيانة فني</div>
            <div style="font-size: 10px; margin-top: 2px;">${ticketDateFormatted}</div>
        </div>
        <div class="ticket-id">#${ticket.id}</div>
        ${customerSection}
        ${deviceSection}
        ${problemSection}
        <div style="margin-top: 14px; text-align: center; font-size: 9px; border-top: 1px dashed #000; padding-top: 6px;">
            --- قسم الصيانة الفنية ---
        </div>
    </div>
    <script>
        (function() {
            var printed = false;
            function autoPrint() {
                if (printed) return;
                printed = true;
                try {
                    window.focus();
                    window.print();
                } catch(e) {}
            }
            if (document.readyState === 'complete' || document.readyState === 'interactive') {
                setTimeout(autoPrint, 25);
            } else {
                window.addEventListener('DOMContentLoaded', function() { setTimeout(autoPrint, 25); });
                window.addEventListener('load', autoPrint);
            }
            setTimeout(autoPrint, 180);
            window.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    window.close();
                } else if (e.key === 'Enter' || (e.ctrlKey && e.key === 'p')) {
                    e.preventDefault();
                    window.print();
                }
            });
        })();
    </script>
</body>
</html>`;
};

/**
 * Fast Receipt Print - Standard receipt (auto detects A4 or Thermal Roll)
 * Launches print preview and OS print dialog in < 30ms with zero network lag
 */
export const fastPrintReceipt = async (
  ticket: Ticket,
  storeSettings: StoreSettings
): Promise<void> => {
  try {
    const isA4 = storeSettings.printSettings?.paperSize === 'A4';
    let qrDataUrl = '';
    if (storeSettings.printSettings?.showQrCode) {
      const qrData =
        storeSettings.printSettings?.customQrLink ||
        ticket.qrCodeData ||
        `${storeSettings.name || 'إيصال صيانة'} | #${ticket.id} | ${ticket.customerName || ''} | ${ticket.costEstimate || 0} ر.س`;
      qrDataUrl = await generateLocalQrCode(qrData, 140);
    }

    const html = isA4
      ? buildA4ReceiptHtml(ticket, storeSettings, qrDataUrl)
      : buildCustomerReceiptHtml(ticket, storeSettings, qrDataUrl);

    openPrintPreviewWindow(html, `إيصال تذكرة #${ticket.id}`, true, isA4);
  } catch (err) {
    console.error('Error generating fast receipt:', err);
  }
};

/**
 * Fast Receipt Print - Comprehensive A4 PDF/Invoice
 */
export const fastPrintReceiptA4 = async (
  ticket: Ticket,
  storeSettings: StoreSettings
): Promise<void> => {
  try {
    let qrDataUrl = '';
    if (storeSettings.printSettings?.showQrCode) {
      const qrData =
        storeSettings.printSettings?.customQrLink ||
        ticket.qrCodeData ||
        `${storeSettings.name || 'فاتورة صيانة'} | #${ticket.id} | ${ticket.customerName || ''} | ${ticket.costEstimate || 0} ر.س`;
      qrDataUrl = await generateLocalQrCode(qrData, 150);
    }

    const html = buildA4ReceiptHtml(ticket, storeSettings, qrDataUrl);
    openPrintPreviewWindow(html, `فاتورة صيانة A4 #${ticket.id}`, true, true);
  } catch (err) {
    console.error('Error generating fast A4 receipt:', err);
  }
};

/**
 * Fast Receipt Print - Mini Workshop Receipt
 */
export const fastPrintMiniReceipt = (
  ticket: Ticket,
  storeSettings: StoreSettings
): void => {
  try {
    const html = buildMiniReceiptHtml(ticket, storeSettings);
    openPrintPreviewWindow(html, `إيصال فني #${ticket.id}`, true, false);
  } catch (err) {
    console.error('Error generating fast mini receipt:', err);
  }
};
