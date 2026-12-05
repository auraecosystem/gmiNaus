import { clearAccessToken, getAccessToken, googleSignIn } from './googleWorkspaceAuth';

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
  due?: string;
  completed?: string;
  updated?: string;
}

async function fetchWithWorkspaceToken(
  url: string,
  init: RequestInit = {},
  retried = false
): Promise<Response> {
  let token = getAccessToken();
  if (!token) {
    const auth = await googleSignIn();
    token = auth.accessToken;
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401 && !retried) {
    clearAccessToken();
    return fetchWithWorkspaceToken(url, init, true);
  }

  return res;
}

export async function listTaskLists(): Promise<GoogleTaskList[]> {
  const res = await fetchWithWorkspaceToken(
    'https://tasks.googleapis.com/tasks/v1/users/@me/lists'
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to load Google Task lists (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { items?: GoogleTaskList[] };
  return data.items ?? [];
}

export async function listTasks(taskListId: string): Promise<GoogleTask[]> {
  const params = new URLSearchParams({
    showCompleted: 'true',
    showHidden: 'true',
    maxResults: '100',
  });
  const res = await fetchWithWorkspaceToken(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks?${params.toString()}`
  );
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to load tasks (${res.status}): ${text}`);
  }
  const data = (await res.json()) as { items?: GoogleTask[] };
  return (data.items ?? []).filter((t) => Boolean(t.title?.trim()));
}

export async function setTaskCompleted(
  taskListId: string,
  taskId: string,
  completed: boolean
): Promise<GoogleTask> {
  const body = completed
    ? { status: 'completed', completed: new Date().toISOString() }
    : { status: 'needsAction', completed: null };

  const res = await fetchWithWorkspaceToken(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to update task (${res.status}): ${text}`);
  }

  return (await res.json()) as GoogleTask;
}

export async function createTask(
  taskListId: string,
  title: string
): Promise<GoogleTask> {
  const res = await fetchWithWorkspaceToken(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: title.trim() }),
    }
  );

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Failed to create task (${res.status}): ${text}`);
  }

  return (await res.json()) as GoogleTask;
}
