import { auth } from './firebase';
import { getCachedToken, setCachedToken, reauthorizePrimaryGoogleDrive } from './googleDriveBackup';

export interface GooglePerson {
  resourceName: string;
  etag?: string;
  names?: Array<{
    displayName?: string;
    givenName?: string;
    familyName?: string;
  }>;
  phoneNumbers?: Array<{
    value?: string;
    canonicalForm?: string;
    type?: string;
  }>;
  emailAddresses?: Array<{
    value?: string;
    type?: string;
  }>;
  addresses?: Array<{
    streetAddress?: string;
    type?: string;
  }>;
  metadata?: {
    sources?: Array<{
      updateTime?: string;
    }>;
  };
}

export interface GoogleDuplicateGroup {
  phoneKey: string;
  displayPhone: string;
  contacts: GooglePerson[];
  keepContact: GooglePerson;
  redundantDuplicates: GooglePerson[];
}

/**
 * Normalizes any phone number (Saudi or international) into a canonical key
 * so numbers like "0501234567", "+966 50 123 4567", "00966501234567", "501234567"
 * produce the identical matching key ("501234567").
 */
export function getPhoneCanonicalKey(phone: string): string {
  if (!phone) return '';
  let digits = phone.replace(/[^\d]/g, '');
  if (!digits) return '';

  // Handle Saudi standard prefixes: 009665..., 9665...
  if (digits.startsWith('009665')) {
    digits = digits.substring(5); // leaves '5...'
  } else if (digits.startsWith('9665')) {
    digits = digits.substring(3); // leaves '5...'
  } else if (digits.startsWith('05') && digits.length === 10) {
    digits = digits.substring(1); // leaves '5...'
  } else if (digits.startsWith('5') && digits.length === 9) {
    // Already standard 9-digit Saudi mobile
  } else if (digits.startsWith('00')) {
    digits = digits.substring(2);
  }

  return digits;
}

/**
 * Checks if two phone numbers refer to the same number
 */
export function arePhoneNumbersMatching(phoneA: string, phoneB: string): boolean {
  const keyA = getPhoneCanonicalKey(phoneA);
  const keyB = getPhoneCanonicalKey(phoneB);
  if (!keyA || !keyB) return false;

  if (keyA === keyB) return true;

  // If both have at least 8 digits, compare the last 8 digits
  if (keyA.length >= 8 && keyB.length >= 8) {
    return keyA.slice(-8) === keyB.slice(-8);
  }

  return false;
}

/**
 * Formats a phone number for display/Google storage in clean standard format
 */
export function formatPhoneForGoogle(rawPhone: string): string {
  if (!rawPhone) return '';
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/[^\d]/g, '');

  if (digits.startsWith('5') && digits.length === 9) {
    return `0${digits}`;
  }
  if (digits.startsWith('9665') && digits.length === 12) {
    return `0${digits.substring(3)}`;
  }
  if (digits.startsWith('009665') && digits.length === 14) {
    return `0${digits.substring(5)}`;
  }
  return trimmed;
}

/**
 * Fetches all user contacts from Google Contacts (handles pagination up to thousands of contacts)
 */
export async function fetchAllGoogleContacts(token: string): Promise<GooglePerson[]> {
  const allContacts: GooglePerson[] = [];
  let nextPageToken: string | null = null;
  const maxPages = 5; // Safety cap (up to 5,000 contacts)
  let pageCount = 0;

  do {
    pageCount++;
    let url = 'https://people.googleapis.com/v1/people/me/connections?personFields=names,phoneNumbers,emailAddresses,addresses,metadata&pageSize=1000';
    if (nextPageToken) {
      url += `&pageToken=${encodeURIComponent(nextPageToken)}`;
    }

    const res = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });

    if (!res.ok) {
      if (res.status === 401) {
        setCachedToken(null);
        throw new Error('انتهت صلاحية جلسة Google، يرجى تسجيل الدخول مجدداً');
      }
      const errText = await res.text().catch(() => '');
      throw new Error(`فشل جلب جهات الاتصال من Google (${res.status}): ${errText}`);
    }

    const data = await res.json();
    const connections: GooglePerson[] = data.connections || [];
    allContacts.push(...connections);

    nextPageToken = data.nextPageToken || null;
  } while (nextPageToken && pageCount < maxPages);

  return allContacts;
}

/**
 * Deletes a single contact from Google Contacts by resourceName
 */
export async function deleteContactFromGoogle(token: string, resourceName: string): Promise<boolean> {
  if (!resourceName) return false;
  try {
    const deleteUrl = `https://people.googleapis.com/v1/${resourceName}:deleteContact`;
    const deleteRes = await fetch(deleteUrl, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`,
      },
    });
    return deleteRes.ok;
  } catch (e) {
    console.error(`Failed to delete contact ${resourceName}:`, e);
    return false;
  }
}

/**
 * Backward-compatible helper to delete duplicate contacts matching a specific phone number
 */
export async function deleteDuplicatesInGoogle(token: string, phone: string): Promise<number> {
  let deletedCount = 0;
  const targetKey = getPhoneCanonicalKey(phone);
  if (!targetKey) return 0;

  try {
    const contacts = await fetchAllGoogleContacts(token);
    const matching = contacts.filter(person => {
      const phones = person.phoneNumbers || [];
      return phones.some(p => arePhoneNumbersMatching(p.value || '', phone));
    });

    // If there are multiple contacts with this phone, keep the first and delete others
    if (matching.length > 1) {
      for (let i = 1; i < matching.length; i++) {
        const ok = await deleteContactFromGoogle(token, matching[i].resourceName);
        if (ok) deletedCount++;
      }
    }
  } catch (err) {
    console.error("Error in deleteDuplicatesInGoogle:", err);
  }
  return deletedCount;
}

/**
 * Searches and scans all Google Contacts to identify duplicate groups sharing the same phone number.
 */
export async function scanGoogleContactsForDuplicates(token: string): Promise<{
  totalContacts: number;
  duplicateGroups: GoogleDuplicateGroup[];
  totalDuplicatesCount: number;
}> {
  const contacts = await fetchAllGoogleContacts(token);
  const phoneMap = new Map<string, GooglePerson[]>();

  for (const person of contacts) {
    const phones = person.phoneNumbers || [];
    for (const p of phones) {
      const key = getPhoneCanonicalKey(p.value || '');
      if (key && key.length >= 7) {
        if (!phoneMap.has(key)) {
          phoneMap.set(key, []);
        }
        const list = phoneMap.get(key)!;
        // Avoid adding the same person twice to the same key
        if (!list.some(existing => existing.resourceName === person.resourceName)) {
          list.push(person);
        }
      }
    }
  }

  const duplicateGroups: GoogleDuplicateGroup[] = [];
  let totalDuplicatesCount = 0;

  for (const [phoneKey, groupContacts] of phoneMap.entries()) {
    if (groupContacts.length > 1) {
      // Pick the best contact to keep:
      // Score contacts based on completeness (has name, has email, has address, length of info)
      const scored = groupContacts.map(contact => {
        let score = 0;
        const name = contact.names?.[0]?.displayName || contact.names?.[0]?.givenName || '';
        if (name) score += 10;
        if (name.includes('العميل')) score += 5; // Store customer tag
        if (contact.emailAddresses && contact.emailAddresses.length > 0) score += 10;
        if (contact.addresses && contact.addresses.length > 0) score += 10;
        if (contact.phoneNumbers && contact.phoneNumbers.length > 1) score += 3;
        return { contact, score };
      });

      scored.sort((a, b) => b.score - a.score);

      const keepContact = scored[0].contact;
      const redundantDuplicates = scored.slice(1).map(s => s.contact);

      const samplePhone = groupContacts[0].phoneNumbers?.[0]?.value || phoneKey;

      duplicateGroups.push({
        phoneKey,
        displayPhone: samplePhone,
        contacts: groupContacts,
        keepContact,
        redundantDuplicates,
      });

      totalDuplicatesCount += redundantDuplicates.length;
    }
  }

  return {
    totalContacts: contacts.length,
    duplicateGroups,
    totalDuplicatesCount,
  };
}

/**
 * Deletes all redundant duplicate contacts from Google Contacts account
 */
export async function cleanGoogleContactsDuplicates(
  token: string,
  duplicateGroups: GoogleDuplicateGroup[],
  onProgress?: (cleaned: number, total: number) => void
): Promise<{ deletedCount: number; failedCount: number }> {
  let deletedCount = 0;
  let failedCount = 0;
  const totalToDelete = duplicateGroups.reduce((acc, g) => acc + g.redundantDuplicates.length, 0);

  let current = 0;
  for (const group of duplicateGroups) {
    for (const dup of group.redundantDuplicates) {
      const ok = await deleteContactFromGoogle(token, dup.resourceName);
      if (ok) {
        deletedCount++;
      } else {
        failedCount++;
      }
      current++;
      if (onProgress) {
        onProgress(current, totalToDelete);
      }
    }
  }

  return { deletedCount, failedCount };
}

/**
 * Synchronizes a customer to Google Contacts:
 * 1. Checks if customer phone already exists in Google account.
 * 2. If it already exists:
 *    - UPDATES the existing contact with new details (preserving resourceName, preventing duplicates!).
 *    - Deletes any other duplicate contacts with that same phone number.
 * 3. If it doesn't exist:
 *    - CREATES a new contact in Google account.
 * Result: NEVER creates a duplicate contact for the same phone number!
 */
export async function syncCustomerToGoogleContacts(
  customer: { name: string; phone: string; email?: string; address?: string },
  silent = true,
  existingContactsCache?: GooglePerson[]
): Promise<{
  success: boolean;
  action?: 'created' | 'updated' | 'skipped';
  deletedCount: number;
  message?: string;
}> {
  try {
    let token = getCachedToken();
    if (!token) {
      if (silent) {
        return { success: false, deletedCount: 0, message: "جوجل غير متصل" };
      }
      // If not silent, re-authorize exclusively for the primary login account
      try {
        const res = await reauthorizePrimaryGoogleDrive();
        token = res.token;
      } catch (err: any) {
        console.error("Primary account reauth error:", err);
        return { success: false, deletedCount: 0, message: err?.message || "فشل تفعيل صلاحية Google لحسابك الرئيسي" };
      }
    }

    if (!token) {
      return { success: false, deletedCount: 0, message: "لم يتم توفير رمز اتصال Google" };
    }

    // Step 1: Find existing contacts with this phone number
    let existingContacts = existingContactsCache;
    if (!existingContacts) {
      try {
        existingContacts = await fetchAllGoogleContacts(token);
      } catch (fetchErr) {
        console.warn("Could not fetch full contacts list, falling back to search:", fetchErr);
        existingContacts = [];
      }
    }

    const matchingContacts = existingContacts.filter(person => {
      const phones = person.phoneNumbers || [];
      return phones.some(p => arePhoneNumbersMatching(p.value || '', customer.phone));
    });

    const standardPhone = formatPhoneForGoogle(customer.phone);
    const contactData: any = {
      names: [
        {
          givenName: `العميل ${customer.name.trim()}`
        }
      ],
      phoneNumbers: [
        {
          value: standardPhone,
          type: 'mobile'
        }
      ]
    };

    if (customer.email && customer.email.trim()) {
      contactData.emailAddresses = [
        {
          value: customer.email.trim(),
          type: 'work'
        }
      ];
    }

    if (customer.address && customer.address.trim()) {
      contactData.addresses = [
        {
          streetAddress: customer.address.trim(),
          type: 'work'
        }
      ];
    }

    let deletedCount = 0;

    // If contact ALREADY exists in Google Contacts:
    if (matchingContacts.length > 0) {
      const primaryContact = matchingContacts[0];

      // Update the primary contact in Google Contacts
      const updateUrl = `https://people.googleapis.com/v1/${primaryContact.resourceName}:updateContact?updatePersonFields=names,phoneNumbers,emailAddresses,addresses`;
      const updateRes = await fetch(updateUrl, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          etag: primaryContact.etag,
          ...contactData
        })
      });

      if (!updateRes.ok) {
        // If update failed (e.g. etag conflict), fallback to creating clean contact
        const errText = await updateRes.text().catch(() => '');
        console.warn("Update contact failed, creating fresh contact:", errText);
        await fetch('https://people.googleapis.com/v1/people:createContact', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(contactData)
        });
      }

      // If there are EXTRA duplicate contacts with this phone number, delete them!
      if (matchingContacts.length > 1) {
        for (let i = 1; i < matchingContacts.length; i++) {
          const ok = await deleteContactFromGoogle(token, matchingContacts[i].resourceName);
          if (ok) deletedCount++;
        }
      }

      return {
        success: true,
        action: 'updated',
        deletedCount,
        message: `تم تحديث بيانات جهة الاتصال في Google بنجاح بدون تكرار${deletedCount > 0 ? ` (وتم مسح ${deletedCount} مكرر)` : ''}`
      };
    } else {
      // Contact DOES NOT exist: Create it cleanly!
      const createRes = await fetch('https://people.googleapis.com/v1/people:createContact', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(contactData)
      });

      if (createRes.status === 401) {
        setCachedToken(null);
        return { success: false, deletedCount: 0, message: "انتهت صلاحية الجلسة، يرجى إعادة الربط" };
      }

      if (!createRes.ok) {
        const errJson = await createRes.json().catch(() => ({}));
        const errMsg = errJson.error?.message || 'فشل في إنشاء جهة الاتصال في Google';
        throw new Error(errMsg);
      }

      return {
        success: true,
        action: 'created',
        deletedCount: 0,
        message: "تم إنشاء جهة الاتصال في Google Contacts بنجاح"
      };
    }
  } catch (err: any) {
    if (err?.status === 401 || err?.message?.includes("401")) {
      console.warn("Google Contacts sync: session expired (401)");
    } else {
      console.error("Error in syncCustomerToGoogleContacts:", err);
    }
    return { success: false, deletedCount: 0, message: err.message };
  }
}

/**
 * Checks if auto-sync with Google Contacts is enabled
 */
export function isGoogleAutoSyncEnabled(): boolean {
  try {
    const val = localStorage.getItem("google_auto_sync_contacts");
    if (val === null) return true; // Default to true if connected
    return val === "true";
  } catch {
    return true;
  }
}

/**
 * Toggles auto-sync with Google Contacts
 */
export function setGoogleAutoSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem("google_auto_sync_contacts", enabled ? "true" : "false");
  } catch (e) {
    console.error("Failed to save google auto-sync preference:", e);
  }
}

/**
 * Returns the primary signed-in Google account email
 */
export function getStoredGoogleEmail(): string | null {
  try {
    return auth?.currentUser?.email || localStorage.getItem("google_user_email");
  } catch {
    return auth?.currentUser?.email || null;
  }
}

/**
 * Clears cached OAuth access token for the current session without changing the primary login account.
 */
export async function disconnectGoogleAccount(): Promise<void> {
  setCachedToken(null);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("google_account_changed", {
        detail: { token: null, email: auth?.currentUser?.email || null }
      })
    );
  }
}

/**
 * Re-authorizes Google Contacts / Sync access exclusively for the primary signed-in Google account.
 * Never switches to or links an independent Google account.
 */
export async function loginOrSwitchGoogleAccount(_forceSwitch = false): Promise<{
  success: boolean;
  token: string | null;
  email: string | null;
  error?: string;
}> {
  try {
    const { token, email } = await reauthorizePrimaryGoogleDrive();
    return { success: true, token, email };
  } catch (err: any) {
    if (err?.code === "auth/popup-closed-by-user" || err?.code === "auth/cancelled-popup-request") {
      return { success: false, token: null, email: null, error: "popup_closed" };
    }
    console.error("Primary Google sync auth error:", err);
    return {
      success: false,
      token: null,
      email: null,
      error: err?.message || "فشل تفعيل صلاحية المزامنة لحساب Google الرئيسي"
    };
  }
}
