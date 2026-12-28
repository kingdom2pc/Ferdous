export async function saveDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("backup_folder_db", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("handles")) {
        db.createObjectStore("handles");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("handles", "readwrite");
      const store = tx.objectStore("handles");
      const putReq = store.put(handle, "save_dir");
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function getDirectoryHandle(): Promise<FileSystemDirectoryHandle | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("backup_folder_db", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("handles")) {
        db.createObjectStore("handles");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("handles", "readonly");
      const store = tx.objectStore("handles");
      const getReq = store.get("save_dir");
      getReq.onsuccess = () => resolve(getReq.result || null);
      getReq.onerror = () => reject(getReq.error);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function removeDirectoryHandle(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("backup_folder_db", 1);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction("handles", "readwrite");
      const store = tx.objectStore("handles");
      const delReq = store.delete("save_dir");
      delReq.onsuccess = () => resolve();
      delReq.onerror = () => reject(delReq.error);
    };
    request.onerror = () => reject(request.error);
  });
}

export async function verifyFolderPermission(
  handle: FileSystemDirectoryHandle,
  reqWrite: boolean = true
): Promise<boolean> {
  try {
    const options: any = { mode: reqWrite ? "readwrite" : "read" };
    // Check if we already have permission
    if ((await (handle as any).queryPermission(options)) === "granted") {
      return true;
    }
    // We cannot trigger requestPermission without user gesture, so we return false if query is not granted.
    return false;
  } catch (e) {
    console.error("Error verifying folder permission:", e);
    return false;
  }
}

export async function requestFolderPermission(
  handle: FileSystemDirectoryHandle,
  reqWrite: boolean = true
): Promise<boolean> {
  try {
    const options: any = { mode: reqWrite ? "readwrite" : "read" };
    if ((await (handle as any).requestPermission(options)) === "granted") {
      return true;
    }
    return false;
  } catch (e) {
    console.error("Error requesting folder permission:", e);
    return false;
  }
}

export async function writeBackupToFolder(
  handle: FileSystemDirectoryHandle,
  data: any
): Promise<string> {
  const now = new Date();
  const dateStr = now.toISOString().split("T")[0];
  const timeStr = `${String(now.getHours()).padStart(2, "0")}-${String(now.getMinutes()).padStart(2, "0")}`;
  const filename = `repair_pro_auto_backup_${dateStr}_${timeStr}.json`;

  try {
    // Get file handle (create it if not exists)
    const fileHandle = await handle.getFileHandle(filename, { create: true });
    
    // Create writeable stream
    const writable = await fileHandle.createWritable();
    
    // Write backup data
    await writable.write(JSON.stringify(data, null, 2));
    
    // Close the file
    await writable.close();
    
    return filename;
  } catch (e) {
    console.error("Error writing backup file to folder handle:", e);
    throw e;
  }
}
