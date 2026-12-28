import { auth, googleProvider } from './firebase';
import { signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import { getCachedToken, setCachedToken } from './googleDriveBackup';

export interface GoogleTaskList {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string; // RFC 3339 timestamp
  completed?: string; // RFC 3339 timestamp
}

/**
 * Handle API error and clean token on 401
 */
async function handleTasksApiError(res: Response, fallbackMessage: string): Promise<Error> {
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

  if (res.status === 401) {
    setCachedToken(null);
    return new Error(`انتهت صلاحية جلسة Google (رمز 401). يرجى إعادة تسجيل الدخول المزامنة.`);
  }

  return new Error(`${fallbackMessage}: ${details}`);
}

/**
 * Fetch all task lists for the user
 */
export async function getGoogleTaskLists(token: string): Promise<GoogleTaskList[]> {
  const url = 'https://tasks.googleapis.com/tasks/v1/users/@me/lists';
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل جلب قوائم مهام Google");
  }

  const data = await res.json();
  return data.items || [];
}

/**
 * Fetch tasks in a specific task list
 */
export async function getGoogleTasksInList(token: string, listId: string): Promise<GoogleTask[]> {
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?showCompleted=true&showHidden=true&maxResults=100`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل جلب مهام Google");
  }

  const data = await res.json();
  return data.items || [];
}

/**
 * Create a new task in a specific task list
 */
export async function createGoogleTask(
  token: string,
  listId: string,
  task: { title: string; notes?: string; due?: string }
): Promise<GoogleTask> {
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(task),
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل إنشاء مهمة جديدة في Google Tasks");
  }

  return await res.json();
}

/**
 * Update/PATCH an existing task (e.g., set completed status or title/notes)
 */
export async function updateGoogleTask(
  token: string,
  listId: string,
  taskId: string,
  patch: Partial<GoogleTask>
): Promise<GoogleTask> {
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`;
  
  // Note: For PATCH, we only send the fields we want to update
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(patch),
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل تحديث المهمة في Google Tasks");
  }

  return await res.json();
}

/**
 * Delete a google task
 */
export async function deleteGoogleTask(token: string, listId: string, taskId: string): Promise<void> {
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل حذف المهمة من Google Tasks");
  }
}

/**
 * Move a task from one list to another
 */
export async function moveGoogleTask(
  token: string,
  srcListId: string,
  destListId: string,
  task: GoogleTask
): Promise<GoogleTask> {
  // 1. Create in destination list
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(destListId)}/tasks`;
  const body: Partial<GoogleTask> = {
    title: task.title,
    notes: task.notes,
    due: task.due,
    status: task.status,
  };
  const createRes = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!createRes.ok) {
    throw await handleTasksApiError(createRes, "فشل نقل المهمة (خطوة الإنشاء في القائمة الجديدة)");
  }

  const newCreatedTask = await createRes.json();

  // 2. Delete from source list
  const deleteUrl = `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(srcListId)}/tasks/${encodeURIComponent(task.id)}`;
  const deleteRes = await fetch(deleteUrl, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!deleteRes.ok) {
    console.error("Failed to delete source task after move:", await deleteRes.text());
  }

  return newCreatedTask;
}

/**
 * Create a new Google Task List
 */
export async function createGoogleTaskList(token: string, title: string): Promise<GoogleTaskList> {
  const url = 'https://tasks.googleapis.com/tasks/v1/users/@me/lists';
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title }),
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل إنشاء قائمة مهام جديدة في Google");
  }

  return await res.json();
}

/**
 * Update / PATCH a Google Task List's title
 */
export async function updateGoogleTaskList(token: string, listId: string, title: string): Promise<GoogleTaskList> {
  const url = `https://tasks.googleapis.com/tasks/v1/users/@me/lists/${encodeURIComponent(listId)}`;
  const res = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id: listId, title }),
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل تحديث اسم قائمة المهام في Google");
  }

  return await res.json();
}

/**
 * Delete a Google Task List
 */
export async function deleteGoogleTaskList(token: string, listId: string): Promise<void> {
  const url = `https://tasks.googleapis.com/tasks/v1/users/@me/lists/${encodeURIComponent(listId)}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await handleTasksApiError(res, "فشل حذف قائمة المهام من Google");
  }
}

/**
 * Sign in dialog helper to connect Google and return the access token
 */
export async function connectGoogleForTasks(): Promise<string | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      setCachedToken(credential.accessToken);
      if (result.user?.email) {
        localStorage.setItem("google_user_email", result.user.email);
        localStorage.setItem("gdrive_connected", "true"); // Shared connection indicator
      }
      return credential.accessToken;
    }
    return null;
  } catch (err: any) {
    console.error("connectGoogleForTasks popup error:", err);
    throw err;
  }
}
