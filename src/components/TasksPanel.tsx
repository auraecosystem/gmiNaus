import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckSquare,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logoutWorkspace,
} from '../utils/googleWorkspaceAuth';
import {
  createTask,
  listTaskLists,
  listTasks,
  setTaskCompleted,
} from '../utils/googleTasks';
import type { GoogleTask, GoogleTaskList } from '../utils/googleTasks';

interface TasksPanelProps {
  open: boolean;
  onClose: () => void;
}

type TaskFilter = 'all' | 'active' | 'completed';

interface PendingMutation {
  type: 'toggle' | 'create';
  task?: GoogleTask;
  nextCompleted?: boolean;
  newTitle?: string;
}

function formatDueDate(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export const TasksPanel: React.FC<TasksPanelProps> = ({ open, onClose }) => {
  const [needsAuth, setNeedsAuth] = useState<boolean>(() => !getAccessToken());
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [selectedListId, setSelectedListId] = useState<string>('');
  const [tasks, setTasks] = useState<GoogleTask[]>([]);
  const [filter, setFilter] = useState<TaskFilter>('all');

  const [loadingLists, setLoadingLists] = useState(false);
  const [loadingTasks, setLoadingTasks] = useState(false);
  const [mutatingTaskId, setMutatingTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [pendingMutation, setPendingMutation] = useState<PendingMutation | null>(null);

  const loadTasksForList = useCallback(async (listId: string) => {
    if (!listId) return;
    setLoadingTasks(true);
    setError(null);
    try {
      const items = await listTasks(listId);
      setTasks(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Tasks.');
    } finally {
      setLoadingTasks(false);
    }
  }, []);

  const loadAllListsAndTasks = useCallback(async () => {
    setLoadingLists(true);
    setError(null);
    try {
      const lists = await listTaskLists();
      setTaskLists(lists);
      const nextId =
        lists.find((l) => l.id === selectedListId)?.id || lists[0]?.id || '';
      setSelectedListId(nextId);
      if (nextId) {
        await loadTasksForList(nextId);
      } else {
        setTasks([]);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Task lists.');
    } finally {
      setLoadingLists(false);
    }
  }, [loadTasksForList, selectedListId]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setUserEmail(user.email || user.displayName || null);
        setNeedsAuth(false);
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!open) return;
    const token = getAccessToken();
    if (token) {
      setNeedsAuth(false);
      loadAllListsAndTasks();
    } else {
      setNeedsAuth(true);
    }
  }, [open, loadAllListsAndTasks]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setError(null);
    try {
      const { user } = await googleSignIn();
      setUserEmail(user.email || user.displayName || null);
      setNeedsAuth(false);
      await loadAllListsAndTasks();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutWorkspace();
    setNeedsAuth(true);
    setUserEmail(null);
    setTaskLists([]);
    setTasks([]);
    setSelectedListId('');
  };

  const executePendingMutation = async () => {
    if (!pendingMutation || !selectedListId) return;
    const action = pendingMutation;
    setPendingMutation(null);
    setError(null);

    if (action.type === 'toggle' && action.task && action.nextCompleted !== undefined) {
      const targetTask = action.task;
      const nextStatus: GoogleTask['status'] = action.nextCompleted
        ? 'completed'
        : 'needsAction';
      const previousTasks = tasks;

      // Optimistic update triggers smooth strikethrough animation immediately
      setMutatingTaskId(targetTask.id);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === targetTask.id
            ? {
                ...t,
                status: nextStatus,
                completed: action.nextCompleted ? new Date().toISOString() : undefined,
              }
            : t
        )
      );

      try {
        const updated = await setTaskCompleted(
          selectedListId,
          targetTask.id,
          action.nextCompleted
        );
        setTasks((prev) =>
          prev.map((t) => (t.id === targetTask.id ? updated : t))
        );
      } catch (err: unknown) {
        setTasks(previousTasks);
        setError(err instanceof Error ? err.message : 'Failed to update task status.');
      } finally {
        setMutatingTaskId(null);
      }
    } else if (action.type === 'create' && action.newTitle) {
      setLoadingTasks(true);
      try {
        const created = await createTask(selectedListId, action.newTitle);
        setTasks((prev) => [created, ...prev]);
        setNewTaskTitle('');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to create task.');
      } finally {
        setLoadingTasks(false);
      }
    }
  };

  const activeCount = useMemo(
    () => tasks.filter((t) => t.status !== 'completed').length,
    [tasks]
  );
  const completedCount = useMemo(
    () => tasks.filter((t) => t.status === 'completed').length,
    [tasks]
  );

  const filteredTasks = useMemo(() => {
    if (filter === 'active') return tasks.filter((t) => t.status !== 'completed');
    if (filter === 'completed') return tasks.filter((t) => t.status === 'completed');
    return tasks;
  }, [tasks, filter]);

  if (!open) return null;

  return (
    <aside
      aria-label="Google Tasks"
      className="fixed inset-y-0 right-0 z-40 w-full sm:w-[390px] lg:static lg:w-[380px] shrink-0 h-full flex flex-col bg-[#F8FAFD] dark:bg-[#1E1F20] border-l border-[#E1E3E1] dark:border-[#2C2D2E] shadow-xl lg:shadow-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 h-14 border-b border-[#E1E3E1] dark:border-[#2C2D2E] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <CheckSquare className="w-5 h-5 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0" />
          <h2 className="font-display text-base font-medium text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
            Google Tasks
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!needsAuth && (
            <>
              <button
                type="button"
                onClick={loadAllListsAndTasks}
                disabled={loadingLists || loadingTasks}
                className="p-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
                aria-label="Refresh Google Tasks"
                title="Refresh tasks"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingLists || loadingTasks ? 'animate-spin' : ''}`}
                />
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                aria-label="Sign out of Google Workspace"
                title={userEmail ? `Signed in as ${userEmail} (Sign out)` : 'Sign out'}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            aria-label="Close Google Tasks panel"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
        {error && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FCE8E6] dark:bg-[#3F1F1E] border border-[#F2B8B5] dark:border-[#8C1D18] text-xs text-[#8C1D18] dark:text-[#F2B8B5]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="flex-1">{error}</span>
          </div>
        )}

        {needsAuth ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-8 gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F0FE] dark:bg-[#004A77]/40 flex items-center justify-center text-[#0B57D0] dark:text-[#A8C7FA]">
              <CheckSquare className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-xs">
              <h3 className="font-display text-base font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                Connect Google Tasks
              </h3>
              <p className="text-xs leading-relaxed text-[#444746] dark:text-[#C4C7C5]">
                Sign in with your Google account to view your task lists and check off completed items.
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                </div>
                <span>{isLoggingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </div>
            </button>
          </div>
        ) : (
          <>
            {/* Task list selector & summary */}
            <div className="space-y-2.5">
              {taskLists.length > 0 && (
                <select
                  aria-label="Select Google Task list"
                  value={selectedListId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedListId(nextId);
                    loadTasksForList(nextId);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-sm font-medium bg-white dark:bg-[#131314] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#E1E3E1] dark:border-[#333537] focus:outline-none focus:ring-2 focus:ring-[#0B57D0] dark:focus:ring-[#A8C7FA]"
                >
                  {taskLists.map((list) => (
                    <option key={list.id} value={list.id}>
                      {list.title}
                    </option>
                  ))}
                </select>
              )}

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#EFF3F8] dark:bg-[#282A2C]">
                  {(['all', 'active', 'completed'] as TaskFilter[]).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                        filter === tab
                          ? 'bg-white dark:bg-[#131314] text-[#1F1F1F] dark:text-[#E3E3E3] shadow-xs'
                          : 'text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>

                <span className="text-xs text-[#444746] dark:text-[#9AA0A6] tabular-nums whitespace-nowrap">
                  {activeCount} active · {completedCount} done
                </span>
              </div>
            </div>

            {/* Add task input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const title = newTaskTitle.trim();
                if (!title || !selectedListId) return;
                setPendingMutation({ type: 'create', newTitle: title });
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add a task to Google Tasks"
                aria-label="New task title"
                className="flex-1 min-w-0 px-3.5 py-2 rounded-xl text-sm bg-white dark:bg-[#131314] text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] border border-[#E1E3E1] dark:border-[#333537] focus:outline-none focus:ring-2 focus:ring-[#0B57D0] dark:focus:ring-[#A8C7FA]"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim() || !selectedListId}
                className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#0B57D0] text-white hover:bg-[#0842A0] dark:bg-[#A8C7FA] dark:text-[#041E49] disabled:opacity-40 transition-colors shrink-0"
                aria-label="Add task"
                title="Add task"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>

            {/* Task list */}
            {loadingLists || loadingTasks ? (
              <div className="flex-1 flex items-center justify-center py-10 text-xs text-[#444746] dark:text-[#9AA0A6] gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading Google Tasks...</span>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-4 text-xs text-[#747775] dark:text-[#8E918F]">
                <p>
                  {tasks.length === 0
                    ? 'No tasks in this list yet.'
                    : `No ${filter} tasks in this list.`}
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {filteredTasks.map((task) => {
                  const isCompleted = task.status === 'completed';
                  const isBusy = mutatingTaskId === task.id;
                  const due = formatDueDate(task.due);

                  return (
                    <li
                      key={task.id}
                      className="group flex items-start gap-2 p-2.5 rounded-xl bg-white dark:bg-[#131314] border border-[#E1E3E1] dark:border-[#333537] transition-colors"
                    >
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isCompleted}
                        aria-label={
                          isCompleted
                            ? `Mark "${task.title}" as incomplete`
                            : `Mark "${task.title}" as completed`
                        }
                        disabled={isBusy}
                        onClick={() =>
                          setPendingMutation({
                            type: 'toggle',
                            task,
                            nextCompleted: !isCompleted,
                          })
                        }
                        className="w-10 h-10 -m-2 flex items-center justify-center shrink-0 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B57D0] dark:focus-visible:ring-[#A8C7FA]"
                      >
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all duration-200 ${
                            isCompleted
                              ? 'bg-[#0B57D0] border-[#0B57D0] dark:bg-[#A8C7FA] dark:border-[#A8C7FA] scale-100'
                              : 'border-[#747775] dark:border-[#8E918F] bg-transparent group-hover:border-[#0B57D0] dark:group-hover:border-[#A8C7FA]'
                          }`}
                        >
                          {isBusy ? (
                            <Loader2 className="w-3 h-3 animate-spin text-white dark:text-[#041E49]" />
                          ) : (
                            <Check
                              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                                isCompleted
                                  ? 'scale-100 text-white dark:text-[#041E49]'
                                  : 'scale-0 text-transparent'
                              }`}
                              strokeWidth={2.5}
                            />
                          )}
                        </span>
                      </button>

                      <div className="flex-1 min-w-0 pt-0.5">
                        <span
                          data-completed={isCompleted ? 'true' : 'false'}
                          className={`task-title-strike inline text-sm leading-snug break-words ${
                            isCompleted
                              ? 'text-[#747775] dark:text-[#8E918F]'
                              : 'text-[#1F1F1F] dark:text-[#E3E3E3]'
                          }`}
                        >
                          {task.title}
                        </span>

                        {(due || task.notes) && (
                          <div className="mt-1 space-y-0.5 text-xs text-[#444746] dark:text-[#9AA0A6]">
                            {due && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3 h-3" />
                                <span>{due}</span>
                              </div>
                            )}
                            {task.notes && (
                              <p className="line-clamp-2 text-[#5F6368] dark:text-[#8E918F]">
                                {task.notes}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {/* Explicit Confirmation Modal for Google Tasks mutations */}
      {pendingMutation && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tasks-confirm-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] shadow-xl p-5 space-y-4">
            <div className="space-y-1.5">
              <h3
                id="tasks-confirm-title"
                className="font-display text-base font-medium text-[#1F1F1F] dark:text-[#E3E3E3]"
              >
                {pendingMutation.type === 'create'
                  ? 'Add task to Google Tasks?'
                  : pendingMutation.nextCompleted
                    ? 'Mark task as completed?'
                    : 'Reopen completed task?'}
              </h3>
              <p className="text-sm text-[#444746] dark:text-[#C4C7C5]">
                {pendingMutation.type === 'create'
                  ? `Create "${pendingMutation.newTitle}" in your selected Google Task list.`
                  : pendingMutation.nextCompleted
                    ? `Update "${pendingMutation.task?.title}" status to completed in Google Tasks.`
                    : `Move "${pendingMutation.task?.title}" back to active in Google Tasks.`}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingMutation(null)}
                className="px-4 py-2 rounded-full text-sm font-medium text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executePendingMutation}
                className="px-4 py-2 rounded-full text-sm font-medium bg-[#0B57D0] text-white hover:bg-[#0842A0] dark:bg-[#A8C7FA] dark:text-[#041E49] dark:hover:bg-[#8AB4F8] transition-colors"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
