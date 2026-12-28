import { GoogleAuthProvider, reauthenticateWithPopup } from "firebase/auth";
import { auth } from "./firebase";

export interface DriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
  modifiedTime: string;
}

let cachedAccessToken: string | null = null;
let cachedTokenUid: string | null = null;

export function getPrimaryGoogleAccountEmail(): string | null {
  return auth?.currentUser?.email || null;
}

export function setCachedToken(
  token: string | null,
  expiresInSeconds: number = 3500,
  ownerUid?: string | null
) {
  cachedAccessToken = token;
  const resolvedUid = ownerUid ?? auth?.currentUser?.uid ?? null;
  cachedTokenUid = token ? resolvedUid : null;
  if (token) {
    try {
      localStorage.setItem("gdrive_access_token", token);
      localStorage.setItem("gdrive_token_expires_at", String(Date.now() + expiresInSeconds * 1000));
      if (resolvedUid) {
        localStorage.setItem("gdrive_token_uid", resolvedUid);
      }
    } catch (e) {
      console.warn("Failed to persist Google Drive token in localStorage:", e);
    }
  } else {
    try {
      localStorage.removeItem("gdrive_access_token");
      localStorage.removeItem("gdrive_token_expires_at");
      localStorage.removeItem("gdrive_token_uid");
      localStorage.removeItem("gdrive_connected");
    } catch (e) {}
  }
}

export function isTokenExpired(): boolean {
  try {
    const expiresAt = localStorage.getItem("gdrive_token_expires_at");
    if (expiresAt && Date.now() >= Number(expiresAt)) {
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

export function getCachedToken(): string | null {
  const currentUid = auth?.currentUser?.uid || null;
  if (isTokenExpired()) {
    setCachedToken(null);
    return null;
  }
  if (!cachedAccessToken) {
    try {
      cachedAccessToken = localStorage.getItem("gdrive_access_token");
      cachedTokenUid = localStorage.getItem("gdrive_token_uid");
    } catch (e) {
      return null;
    }
  }
  // Ensure a Drive token from a different Google account is never reused
  if (currentUid && cachedTokenUid && cachedTokenUid !== currentUid) {
    setCachedToken(null);
    return null;
  }
  return cachedAccessToken;
}

/**
 * Re-authorizes Google Drive access exclusively for the currently signed-in primary Google account.
 * Never switches accounts or connects an independent Google account.
 */
export async function reauthorizePrimaryGoogleDrive(): Promise<{
  token: string;
  email: string | null;
}> {
  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error("يجب تسجيل الدخول بحساب Google الرئيسي أولاً لاستخدام النسخ الاحتياطي عبر Google Drive.");
  }

  const primaryEmail = currentUser.email || "";
  const provider = new GoogleAuthProvider();
  provider.addScope("https://www.googleapis.com/auth/drive.file");
  provider.addScope("https://www.googleapis.com/auth/drive.metadata.readonly");
  provider.addScope("https://www.googleapis.com/auth/contacts");
  provider.addScope("https://www.googleapis.com/auth/tasks");
  provider.addScope("https://www.googleapis.com/auth/tasks.readonly");
  if (primaryEmail) {
    provider.setCustomParameters({ login_hint: primaryEmail });
  }

  try {
    const result = await reauthenticateWithPopup(currentUser, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("لم يتم الحصول على صلاحية الوصول إلى Google Drive. يرجى الموافقة على الصلاحيات لحسابك الرئيسي.");
    }

    const email = result.user?.email || currentUser.email || null;
    setCachedToken(credential.accessToken, 3500, currentUser.uid);
    try {
      localStorage.setItem("gdrive_connected", "true");
      if (email) {
        localStorage.setItem("google_user_email", email);
      }
    } catch {}

    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("google_account_changed", {
          detail: { token: credential.accessToken, email },
        })
      );
    }

    return { token: credential.accessToken, email };
  } catch (err: any) {
    if (err?.code === "auth/user-mismatch") {
      throw new Error(
        `النسخ الاحتياطي مرتبط بحساب الدخول الرئيسي فقط (${primaryEmail}). يرجى اختيار نفس الحساب عند التأكيد.`
      );
    }
    throw err;
  }
}

const FOLDER_NAME = "Smart Repair Pro Backups";

/**
 * Parses and returns a descriptive error message from a failed fetch response.
 */
async function handleApiError(res: Response, fallbackPrefix: string): Promise<Error> {
  let details = "";
  try {
    const errJson = await res.json();
    if (errJson && errJson.error) {
      details = typeof errJson.error === 'object' 
        ? (errJson.error.message || JSON.stringify(errJson.error))
        : String(errJson.error);
    } else {
      details = JSON.stringify(errJson);
    }
  } catch (_) {
    try {
      details = await res.text();
    } catch (__) {
      details = res.statusText || String(res.status);
    }
  }

  // If the token is invalid or expired, clear it
  if (res.status === 401) {
    setCachedToken(null);
    const authErr = new Error(`انتهت صلاحية جلسة Google Drive (رمز 401). يرجى إعادة الاتصال بالحساب. التفاصيل: ${details}`);
    (authErr as any).status = 401;
    (authErr as any).isAuthError = true;
    return authErr;
  }

  return new Error(`${fallbackPrefix}: ${res.status} - ${details}`);
}

/**
 * Finds the folder with the given name in Google Drive, or creates it if it doesn't exist.
 */
export async function findOrCreateFolder(accessToken: string): Promise<string> {
  try {
    // 1. Search for the folder
    const query = `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!searchRes.ok) {
      throw await handleApiError(searchRes, "فشل البحث عن مجلد النسخ الاحتياطي في Google Drive");
    }

    const searchData = await searchRes.json();
    if (searchData.files && searchData.files.length > 0) {
      return searchData.files[0].id;
    }

    // 2. Folder not found, create it
    const createRes = await fetch("https://www.googleapis.com/drive/v3/files", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: "application/vnd.google-apps.folder",
      }),
    });

    if (!createRes.ok) {
      throw await handleApiError(createRes, "فشل إنشاء مجلد النسخ الاحتياطي في Google Drive");
    }

    const folder = await createRes.json();
    return folder.id;
  } catch (err: any) {
    if (err?.status === 401 || err?.isAuthError || err?.message?.includes("401")) {
      console.warn("Google Drive session expired (401) in findOrCreateFolder:", err?.message || err);
    } else {
      console.error("Error in findOrCreateFolder:", err);
    }
    throw err;
  }
}

/**
 * Uploads a backup JSON payload into Google Drive under the application's folder.
 */
export async function uploadBackupToDrive(
  accessToken: string,
  backupData: any,
  folderId?: string
): Promise<DriveFile> {
  try {
    const parentFolderId = folderId || (await findOrCreateFolder(accessToken));

    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const todayStr = `${year}-${month}-${day}`;
    const filename = `repair_pro_backup_${todayStr}.json`;

    // 1. Search if today's backup file already exists in this folder
    const query = `'${parentFolderId}' in parents and name = '${filename}' and trashed = false`;
    const searchUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name)`;
    const searchRes = await fetch(searchUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!searchRes.ok) {
      throw await handleApiError(searchRes, "فشل البحث عن نسخة احتياطية سابقة لليوم في Google Drive");
    }

    const searchData = await searchRes.json();
    const existingFile = searchData.files && searchData.files.length > 0 ? searchData.files[0] : null;

    if (existingFile) {
      // 2. Overwrite / Update the existing file content
      const updateUrl = `https://www.googleapis.com/upload/drive/v3/files/${existingFile.id}?uploadType=media&fields=id,name,size,createdTime,modifiedTime`;
      const updateRes = await fetch(updateUrl, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(backupData, null, 2),
      });

      if (!updateRes.ok) {
        throw await handleApiError(updateRes, "فشل تحديث النسخة الاحتياطية الحالية لليوم في Google Drive");
      }

      return await updateRes.json();
    } else {
      // 3. Create a new backup file
      const fileMetadata = {
        name: filename,
        parents: [parentFolderId],
        mimeType: "application/json",
      };

      const boundary = "smart_repair_pro_boundary";
      const body = [
        `--${boundary}`,
        "Content-Type: application/json; charset=UTF-8",
        "",
        JSON.stringify(fileMetadata),
        `--${boundary}`,
        "Content-Type: application/json",
        "",
        JSON.stringify(backupData, null, 2),
        `--${boundary}--`,
      ].join("\r\n");

      const uploadRes = await fetch(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime,modifiedTime",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": `multipart/related; boundary=${boundary}`,
          },
          body,
        }
      );

      if (!uploadRes.ok) {
        throw await handleApiError(uploadRes, "فشل رفع ملف النسخة الاحتياطية الجديد إلى Google Drive");
      }

      return await uploadRes.json();
    }
  } catch (err: any) {
    if (err?.status === 401 || err?.isAuthError || err?.message?.includes("401")) {
      console.warn("Google Drive session expired (401) in uploadBackupToDrive:", err?.message || err);
    } else {
      console.error("Error in uploadBackupToDrive:", err);
    }
    throw err;
  }
}

/**
 * Lists all application backup JSON files from Google Drive under the specific folder.
 */
export async function listDriveBackups(
  accessToken: string,
  folderId?: string
): Promise<DriveFile[]> {
  try {
    const parentFolderId = folderId || (await findOrCreateFolder(accessToken));

    // Request matching files in parent folder ordered by creation date descending
    const query = `'${parentFolderId}' in parents and name contains 'repair_pro_backup_' and trashed=false`;
    const listUrl = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(
      query
    )}&orderBy=${encodeURIComponent("createdTime desc")}&fields=files(id,name,size,createdTime,modifiedTime)`;

    const res = await fetch(listUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!searchResOrListRes(res)) {
      throw await handleApiError(res, "فشل جلب قائمة الملفات من Google Drive");
    }

    const data = await res.json();
    return data.files || [];
  } catch (err: any) {
    if (err?.status === 401 || err?.isAuthError || err?.message?.includes("401")) {
      console.warn("Google Drive session expired (401) in listDriveBackups:", err?.message || err);
    } else {
      console.error("Error in listDriveBackups:", err);
    }
    throw err;
  }
}

function searchResOrListRes(res: Response): boolean {
  return res.ok;
}

/**
 * Downloads a backup payload from Google Drive.
 */
export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<any> {
  try {
    const downloadUrl = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
    const res = await fetch(downloadUrl, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      throw await handleApiError(res, "فشل تحميل ملف النسخة الاحتياطية من Google Drive");
    }

    return await res.json();
  } catch (err: any) {
    if (err?.status === 401 || err?.isAuthError || err?.message?.includes("401")) {
      console.warn("Google Drive session expired (401) in downloadDriveBackup:", err?.message || err);
    } else {
      console.error("Error in downloadDriveBackup:", err);
    }
    throw err;
  }
}

/**
 * Deletes a backup from Google Drive.
 */
export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  try {
    const url = `https://www.googleapis.com/drive/v3/files/${fileId}`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (!res.ok) {
      throw await handleApiError(res, "فشل حذف ملف النسخة الاحتياطية من Google Drive");
    }
  } catch (err: any) {
    if (err?.status === 401 || err?.isAuthError || err?.message?.includes("401")) {
      console.warn("Google Drive session expired (401) in deleteDriveBackup:", err?.message || err);
    } else {
      console.error("Error in deleteDriveBackup:", err);
    }
    throw err;
  }
}
