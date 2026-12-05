import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckSquare,
  ChevronDown,
  Download,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  Loader2,
  Menu,
  Sparkles,
  X,
} from 'lucide-react';
import { Composer } from './components/Composer';
import { GeminiMark } from './components/GeminiMark';
import { InstructionsModal } from './components/InstructionsModal';
import { MessageList } from './components/MessageList';
import { Sidebar } from './components/Sidebar';
import { TasksPanel } from './components/TasksPanel';
import { GEM_PRESETS, MODEL_MODES, STARTER_PROMPTS } from './data/presets';
import { exportChatToGoogleSheets } from './utils/googleSheets';
import type {
  Attachment,
  ChatMessage,
  ChatSession,
  GemPreset,
  GroundingSource,
  ModelModeId,
} from './types/chat';

const SESSIONS_KEY = 'gemini-sessions-v1';
const INSTRUCTIONS_KEY = 'gemini-custom-instructions';
const THEME_KEY = 'gemini-theme';

function loadSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSessions(sessions: ChatSession[]) {
  const savable = sessions.filter((s) => !s.isTemporary && s.messages.length > 0);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(savable));
  } catch {
    // Fallback if images push past localStorage quota: store text-only history
    try {
      const compact = savable.map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({ ...m, attachments: undefined })),
      }));
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage failure
    }
  }
}

function readFileAsAttachment(file: File): Promise<Attachment | null> {
  return new Promise((resolve) => {
    const isImage = file.type.startsWith('image/');
    const reader = new FileReader();
    reader.onerror = () => resolve(null);

    if (isImage) {
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
        if (!base64) {
          resolve(null);
          return;
        }
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          mimeType: file.type || 'image/png',
          kind: 'image',
          data: base64,
          previewUrl: result,
          size: file.size,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        resolve({
          id: crypto.randomUUID(),
          name: file.name,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          data: text.slice(0, 60000),
          size: file.size,
        });
      };
      reader.readAsText(file);
    }
  });
}

export default function App() {
  const [sessions, setSessions] = useState<ChatSession[]>(() => loadSessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [draftModeId, setDraftModeId] = useState<ModelModeId>('hydrogen');
  const [draftGemId, setDraftGemId] = useState<string | null>(null);
  const [isTemporaryDraft, setIsTemporaryDraft] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [useSearch, setUseSearch] = useState(false);
  const [useUrlContext, setUseUrlContext] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [isExportingChatSheet, setIsExportingChatSheet] = useState(false);
  const [chatSheetNotice, setChatSheetNotice] = useState<{
    type: 'success' | 'error';
    message: string;
    url?: string;
  } | null>(null);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  const [customInstructions, setCustomInstructions] = useState<string>(() => {
    try {
      return localStorage.getItem(INSTRUCTIONS_KEY) || '';
    } catch {
      return '';
    }
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) {
      return 'dark';
    }
    return 'light';
  });

  const [isStreaming, setIsStreaming] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId]
  );

  const currentModeId = activeSession ? activeSession.modeId : draftModeId;
  const currentMode = MODEL_MODES.find((m) => m.id === currentModeId) ?? MODEL_MODES[0];
  const currentGemId = activeSession ? activeSession.gemId : draftGemId;
  const currentGem = GEM_PRESETS.find((g) => g.id === currentGemId) ?? null;
  const isTempChat = activeSession ? Boolean(activeSession.isTemporary) : isTemporaryDraft;

  useEffect(() => {
    persistSessions(sessions);
  }, [sessions]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  };

  const handleSaveInstructions = (next: string) => {
    setCustomInstructions(next);
    try {
      localStorage.setItem(INSTRUCTIONS_KEY, next);
    } catch {
      // Ignore
    }
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setActiveSessionId(null);
    setDraftGemId(null);
    setIsTemporaryDraft(false);
    setInput('');
    setAttachments([]);
    setUseSearch(false);
    setUseUrlContext(false);
  };

  const handleToggleTempChat = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setActiveSessionId(null);
    setDraftGemId(null);
    setIsTemporaryDraft((prev) => !prev);
    setInput('');
    setAttachments([]);
  };

  const handleSelectGem = (gem: GemPreset) => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setActiveSessionId(null);
    setDraftGemId(gem.id);
    setIsTemporaryDraft(false);
    setUseSearch(Boolean(gem.defaultSearch));
  };

  const handleModeChange = (nextModeId: ModelModeId) => {
    setDraftModeId(nextModeId);
    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, modeId: nextModeId } : s))
      );
    }
    setModelMenuOpen(false);
  };

  const handleAddAttachments = async (files: FileList) => {
    const list = Array.from(files).slice(0, 6);
    const parsed = await Promise.all(list.map(readFileAsAttachment));
    const valid = parsed.filter((item): item is Attachment => item !== null);
    if (valid.length > 0) {
      setAttachments((prev) => [...prev, ...valid].slice(0, 6));
    }
  };

  const buildEffectiveSystemInstruction = (gemId: string | null): string | undefined => {
    const gem = GEM_PRESETS.find((g) => g.id === gemId);
    const parts: string[] = [];
    if (gem) parts.push(gem.systemInstruction);
    if (customInstructions.trim()) {
      parts.push(`User preferences:\n${customInstructions.trim()}`);
    }
    return parts.length > 0 ? parts.join('\n\n') : undefined;
  };

  const streamResponseForSession = async (
    sessionId: string,
    conversationHistory: ChatMessage[],
    assistantMsgId: string,
    options: {
      modeId: ModelModeId;
      gemId: string | null;
      searchEnabled: boolean;
      urlContextEnabled: boolean;
      shouldGenerateTitle: boolean;
      isTemporary: boolean;
    }
  ) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    let fullText = '';
    let collectedSources: GroundingSource[] = [];
    let collectedQueries: string[] = [];

    const hasUrlsInLatest = /https?:\/\/[^\s]+/i.test(
      conversationHistory[conversationHistory.length - 1]?.text || ''
    );

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          modeId: options.modeId,
          systemInstruction: buildEffectiveSystemInstruction(options.gemId),
          useSearch: options.searchEnabled,
          useUrlContext: options.urlContextEnabled || hasUrlsInLatest,
          messages: conversationHistory.map((m) => ({
            role: m.role,
            text: m.text,
            attachments: m.attachments?.map((a) => ({
              name: a.name,
              mimeType: a.mimeType,
              kind: a.kind,
              data: a.data,
            })),
          })),
        }),
      });

      if (!response.ok || !response.body) {
        let errorMessage = `Request failed with status ${response.status}`;
        try {
          const json = (await response.json()) as { error?: string };
          if (json.error) errorMessage = json.error;
        } catch {
          // Use status fallback
        }
        throw new Error(errorMessage);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const eventBlock of events) {
          const line = eventBlock
            .split('\n')
            .find((l) => l.startsWith('data: '));
          if (!line) continue;
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;

          const parsed = JSON.parse(jsonStr) as {
            type: 'delta' | 'grounding' | 'error' | 'done';
            text?: string;
            sources?: GroundingSource[];
            searchQueries?: string[];
            error?: string;
          };

          if (parsed.type === 'delta' && parsed.text) {
            fullText += parsed.text;
            setSessions((prev) =>
              prev.map((s) =>
                s.id !== sessionId
                  ? s
                  : {
                      ...s,
                      updatedAt: Date.now(),
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, text: fullText } : m
                      ),
                    }
              )
            );
          } else if (parsed.type === 'grounding') {
            collectedSources = parsed.sources || [];
            collectedQueries = parsed.searchQueries || [];
            setSessions((prev) =>
              prev.map((s) =>
                s.id !== sessionId
                  ? s
                  : {
                      ...s,
                      messages: s.messages.map((m) =>
                        m.id === assistantMsgId
                          ? {
                              ...m,
                              sources: collectedSources,
                              searchQueries: collectedQueries,
                            }
                          : m
                      ),
                    }
              )
            );
          } else if (parsed.type === 'error') {
            throw new Error(parsed.error || 'Gemini encountered an error.');
          }
        }
      }

      if (
        options.shouldGenerateTitle &&
        !options.isTemporary &&
        fullText.trim().length > 0
      ) {
        const firstUserText = conversationHistory[0]?.text || '';
        if (firstUserText.trim()) {
          fetch('/api/chat/title', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userMessage: firstUserText,
              assistantMessage: fullText,
            }),
          })
            .then((r) => (r.ok ? r.json() : null))
            .then((data: { title?: string } | null) => {
              if (data?.title) {
                setSessions((prev) =>
                  prev.map((s) => (s.id === sessionId ? { ...s, title: data.title! } : s))
                );
              }
            })
            .catch(() => {
              // Keep initial truncated title
            });
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        // User intentionally stopped generation
        return;
      }
      const message =
        err instanceof Error ? err.message : 'Unable to reach Gemini right now.';
      setSessions((prev) =>
        prev.map((s) =>
          s.id !== sessionId
            ? s
            : {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === assistantMsgId ? { ...m, error: message } : m
                ),
              }
        )
      );
    } finally {
      setIsStreaming(false);
      abortControllerRef.current = null;
    }
  };

  const sendPrompt = async (
    overridePrompt?: string,
    overrideSearch?: boolean
  ) => {
    const text = (overridePrompt ?? input).trim();
    const attached = overridePrompt !== undefined ? [] : attachments;
    if (!text && attached.length === 0) return;
    if (isStreaming) return;

    const searchFlag = overrideSearch ?? useSearch;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text,
      attachments: attached.length > 0 ? attached : undefined,
      createdAt: Date.now(),
    };

    const modeOption =
      MODEL_MODES.find((m) => m.id === currentModeId) ?? MODEL_MODES[0];

    const assistantMsgId = crypto.randomUUID();
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      role: 'model',
      text: '',
      modelLabel: modeOption.name,
      createdAt: Date.now(),
      feedback: null,
    };

    let targetSessionId = activeSessionId;
    let nextHistory: ChatMessage[] = [];
    let shouldGenerateTitle = false;

    if (!activeSession) {
      targetSessionId = crypto.randomUUID();
      shouldGenerateTitle = true;
      const initialTitle = text
        ? text.slice(0, 44) + (text.length > 44 ? '...' : '')
        : attached[0]?.name || 'New chat';

      nextHistory = [userMessage];
      const newSession: ChatSession = {
        id: targetSessionId,
        title: isTemporaryDraft ? 'Temporary chat' : initialTitle,
        messages: [userMessage, assistantPlaceholder],
        modeId: draftModeId,
        gemId: draftGemId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        isTemporary: isTemporaryDraft,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(targetSessionId);
    } else {
      nextHistory = [...activeSession.messages, userMessage];
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id
            ? {
                ...s,
                updatedAt: Date.now(),
                messages: [...s.messages, userMessage, assistantPlaceholder],
              }
            : s
        )
      );
    }

    if (overridePrompt === undefined) {
      setInput('');
      setAttachments([]);
    }

    window.setTimeout(() => scrollToBottom('smooth'), 40);

    await streamResponseForSession(targetSessionId!, nextHistory, assistantMsgId, {
      modeId: currentModeId,
      gemId: currentGemId,
      searchEnabled: searchFlag,
      urlContextEnabled: useUrlContext,
      shouldGenerateTitle,
      isTemporary: isTempChat,
    });
  };

  const handleRegenerate = async (modelMessageId: string) => {
    if (!activeSession || isStreaming) return;
    const msgIdx = activeSession.messages.findIndex((m) => m.id === modelMessageId);
    if (msgIdx <= 0) return;

    const historyUpToUser = activeSession.messages.slice(0, msgIdx);
    const replacementId = crypto.randomUUID();
    const modeOption =
      MODEL_MODES.find((m) => m.id === activeSession.modeId) ?? MODEL_MODES[0];

    const placeholder: ChatMessage = {
      id: replacementId,
      role: 'model',
      text: '',
      modelLabel: modeOption.name,
      createdAt: Date.now(),
      feedback: null,
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: Date.now(),
              messages: [...historyUpToUser, placeholder],
            }
          : s
      )
    );

    await streamResponseForSession(activeSession.id, historyUpToUser, replacementId, {
      modeId: activeSession.modeId,
      gemId: activeSession.gemId,
      searchEnabled: useSearch,
      urlContextEnabled: useUrlContext,
      shouldGenerateTitle: false,
      isTemporary: Boolean(activeSession.isTemporary),
    });
  };

  const handleEditUserMessage = async (messageId: string, nextText: string) => {
    if (!activeSession || isStreaming) return;
    const msgIdx = activeSession.messages.findIndex((m) => m.id === messageId);
    if (msgIdx < 0) return;

    const prior = activeSession.messages.slice(0, msgIdx);
    const updatedUser: ChatMessage = {
      ...activeSession.messages[msgIdx],
      text: nextText,
      createdAt: Date.now(),
    };
    const nextHistory = [...prior, updatedUser];
    const replacementId = crypto.randomUUID();
    const modeOption =
      MODEL_MODES.find((m) => m.id === activeSession.modeId) ?? MODEL_MODES[0];

    const placeholder: ChatMessage = {
      id: replacementId,
      role: 'model',
      text: '',
      modelLabel: modeOption.name,
      createdAt: Date.now(),
      feedback: null,
    };

    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              updatedAt: Date.now(),
              messages: [...nextHistory, placeholder],
            }
          : s
      )
    );

    await streamResponseForSession(activeSession.id, nextHistory, replacementId, {
      modeId: activeSession.modeId,
      gemId: activeSession.gemId,
      searchEnabled: useSearch,
      urlContextEnabled: useUrlContext,
      shouldGenerateTitle: false,
      isTemporary: Boolean(activeSession.isTemporary),
    });
  };

  const handleFeedback = (messageId: string, feedback: 'up' | 'down' | null) => {
    if (!activeSession) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === activeSession.id
          ? {
              ...s,
              messages: s.messages.map((m) =>
                m.id === messageId ? { ...m, feedback } : m
              ),
            }
          : s
      )
    );
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
    }
  };

  const handleRenameSession = (id: string, title: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title } : s))
    );
  };

  const handleExportMarkdown = () => {
    if (!activeSession || activeSession.messages.length === 0) return;
    const lines: string[] = [`# ${activeSession.title}`, ''];
    for (const msg of activeSession.messages) {
      lines.push(msg.role === 'user' ? '## You' : '## Gemini');
      lines.push('');
      lines.push(msg.text || '(No text)');
      lines.push('');
      if (msg.sources && msg.sources.length > 0) {
        lines.push('**Sources**');
        for (const src of msg.sources) {
          lines.push(`- [${src.title}](${src.uri})`);
        }
        lines.push('');
      }
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeSession.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'gemini-chat'}.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleExportChatToSheet = async () => {
    if (!activeSession || activeSession.messages.length === 0 || isExportingChatSheet) return;
    setExportMenuOpen(false);
    setIsExportingChatSheet(true);
    setChatSheetNotice(null);
    try {
      const { spreadsheetUrl } = await exportChatToGoogleSheets(
        activeSession.title,
        activeSession.messages
      );
      setChatSheetNotice({
        type: 'success',
        message: 'Chat exported to Google Sheets.',
        url: spreadsheetUrl,
      });
    } catch (err: unknown) {
      setChatSheetNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export chat to Google Sheets.',
      });
    } finally {
      setIsExportingChatSheet(false);
    }
  };

  const hasMessages = Boolean(activeSession && activeSession.messages.length > 0);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-white dark:bg-[#131314] text-[#1F1F1F] dark:text-[#E3E3E3]">
      <Sidebar
        open={sidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onToggleDesktop={() => setSidebarOpen((p) => !p)}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        sessions={sessions}
        activeSessionId={activeSessionId}
        activeGemId={currentGemId}
        gems={GEM_PRESETS}
        theme={theme}
        hasCustomInstructions={Boolean(customInstructions.trim())}
        onNewChat={handleNewChat}
        onSelectSession={(id) => {
          abortControllerRef.current?.abort();
          setIsStreaming(false);
          setActiveSessionId(id);
          setIsTemporaryDraft(false);
        }}
        onRenameSession={handleRenameSession}
        onDeleteSession={handleDeleteSession}
        onSelectGem={handleSelectGem}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onOpenInstructions={() => setInstructionsOpen(true)}
      />

      <main className="flex-1 flex flex-col min-w-0 h-full">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="md:hidden p-2 -ml-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#1E1F20]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <span className="font-display text-xl font-medium tracking-tight text-[#1F1F1F] dark:text-[#E3E3E3] whitespace-nowrap shrink-0">
              Gemini
            </span>

            {/* Model mode selector */}
            <div className="relative" ref={modelMenuRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((p) => !p)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#1E1F20] transition-colors whitespace-nowrap shrink-0"
                aria-expanded={modelMenuOpen}
                aria-haspopup="listbox"
              >
                <span>{currentMode.name}</span>
                <ChevronDown className="w-4 h-4 opacity-75" />
              </button>

              {modelMenuOpen && (
                <div
                  role="listbox"
                  aria-label="Choose Gemini model mode"
                  className="absolute left-0 mt-1.5 w-72 rounded-2xl bg-white dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] shadow-lg p-1.5 z-40"
                >
                  {MODEL_MODES.map((mode) => {
                    const selected = mode.id === currentModeId;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        onClick={() => handleModeChange(mode.id)}
                        className={`w-full flex items-start justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                          selected
                            ? 'bg-[#F0F4F9] dark:bg-[#282A2C]'
                            : 'hover:bg-[#F8FAFD] dark:hover:bg-[#282A2C]/60'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">
                            {mode.name}
                          </div>
                          <div className="text-xs text-[#444746] dark:text-[#9AA0A6] mt-0.5">
                            {mode.tagline}
                          </div>
                        </div>
                        {selected && (
                          <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0 mt-0.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasMessages && (
              <div className="relative" ref={exportMenuRef}>
                <button
                  type="button"
                  disabled={isExportingChatSheet}
                  onClick={() => setExportMenuOpen((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#1E1F20] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
                  title="Export conversation"
                  aria-expanded={exportMenuOpen}
                >
                  {isExportingChatSheet ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {isExportingChatSheet ? 'Exporting...' : 'Export'}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 opacity-75" />
                </button>

                {exportMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-60 rounded-2xl bg-white dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] shadow-lg p-1.5 z-40">
                    <button
                      type="button"
                      onClick={handleExportChatToSheet}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0" />
                      <span>Export to Google Sheets</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors"
                    >
                      <Download className="w-4 h-4 text-[#444746] dark:text-[#C4C7C5] shrink-0" />
                      <span>Download Markdown</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setTasksOpen((p) => !p)}
              aria-pressed={tasksOpen}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tasksOpen
                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#1E1F20]'
              }`}
              title="Open Google Tasks"
            >
              <CheckSquare className="w-4 h-4" />
              <span className="hidden sm:inline">Tasks</span>
            </button>

            <button
              type="button"
              onClick={handleToggleTempChat}
              aria-pressed={isTempChat}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isTempChat
                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#1E1F20]'
              }`}
              title="Temporary chats are not saved in Recent history"
            >
              <EyeOff className="w-4 h-4" />
              <span className="hidden sm:inline">Temp chat</span>
            </button>
          </div>
        </header>

        {chatSheetNotice && (
          <div
            className={`mx-4 sm:mx-6 mt-1 mb-2 px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
              chatSheetNotice.type === 'success'
                ? 'bg-[#E6F4EA] dark:bg-[#1E3A2A] border-[#CEEAD6] dark:border-[#2E6B47] text-[#137333] dark:text-[#81C995]'
                : 'bg-[#FCE8E6] dark:bg-[#3F1F1E] border-[#F2B8B5] dark:border-[#8C1D18] text-[#8C1D18] dark:text-[#F2B8B5]'
            }`}
          >
            <div className="flex items-center gap-2.5 flex-wrap">
              <span>{chatSheetNotice.message}</span>
              {chatSheetNotice.url && (
                <a
                  href={chatSheetNotice.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                >
                  <span>Open Google Sheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
            <button
              type="button"
              onClick={() => setChatSheetNotice(null)}
              className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Scrollable chat viewport */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
          {hasMessages && activeSession ? (
            <MessageList
              messages={activeSession.messages}
              isStreaming={isStreaming}
              onRegenerate={handleRegenerate}
              onEditUserMessage={handleEditUserMessage}
              onFeedback={handleFeedback}
            />
          ) : (
            <div className="min-h-full flex flex-col items-center justify-center px-4 sm:px-6 py-10">
              <div className="w-full max-w-3xl space-y-8">
                <div className="space-y-2.5">
                  <div className="inline-flex items-center gap-2.5">
                    <GeminiMark className="w-7 h-7" />
                    {isTempChat && (
                      <span className="text-xs font-medium text-[#444746] dark:text-[#9AA0A6]">
                        Temporary chat · Not saved to history
                      </span>
                    )}
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-medium tracking-tight text-[#1F1F1F] dark:text-[#E3E3E3]">
                    {currentGem ? currentGem.name : 'Where should we start?'}
                  </h1>
                  <p className="text-[15px] text-[#444746] dark:text-[#C4C7C5] max-w-xl">
                    {currentGem
                      ? currentGem.description
                      : 'Ask a question, upload an image or code file, or turn on Search for grounded answers.'}
                  </p>
                </div>

                {/* Starter prompts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.useSearch) setUseSearch(true);
                        sendPrompt(item.prompt, item.useSearch ?? useSearch);
                      }}
                      className="group flex items-start justify-between gap-3 p-4 rounded-2xl text-left bg-[#F8FAFD] dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] hover:border-[#C4C7C5] dark:hover:border-[#444746] transition-colors"
                    >
                      <span className="text-sm leading-snug text-[#1F1F1F] dark:text-[#E3E3E3]">
                        {item.label}
                      </span>
                      <Sparkles className="w-4 h-4 shrink-0 text-[#0B57D0] dark:text-[#A8C7FA] opacity-60 group-hover:opacity-100 transition-opacity mt-0.5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom pinned composer */}
        <Composer
          value={input}
          onChange={setInput}
          attachments={attachments}
          onAddAttachments={handleAddAttachments}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((a) => a.id !== id))
          }
          useSearch={useSearch}
          onToggleSearch={() => setUseSearch((p) => !p)}
          useUrlContext={useUrlContext}
          onToggleUrlContext={() => setUseUrlContext((p) => !p)}
          activeGem={currentGem}
          onClearGem={() => {
            setDraftGemId(null);
            if (activeSessionId) {
              setSessions((prev) =>
                prev.map((s) => (s.id === activeSessionId ? { ...s, gemId: null } : s))
              );
            }
          }}
          isStreaming={isStreaming}
          onSubmit={() => sendPrompt()}
          onStop={() => {
            abortControllerRef.current?.abort();
            setIsStreaming(false);
          }}
        />
      </main>

      <TasksPanel open={tasksOpen} onClose={() => setTasksOpen(false)} />

      <InstructionsModal
        open={instructionsOpen}
        value={customInstructions}
        onClose={() => setInstructionsOpen(false)}
        onSave={handleSaveInstructions}
      />
    </div>
  );
}
