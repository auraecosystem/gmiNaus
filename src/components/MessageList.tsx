import React, { useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Loader2,
  Pencil,
  RotateCcw,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from 'lucide-react';
import type { ChatMessage } from '../types/chat';
import { GeminiMark } from './GeminiMark';
import { MarkdownRenderer } from './MarkdownRenderer';
import { extractTablesFromMarkdown, exportTableToGoogleSheets } from '../utils/googleSheets';

interface MessageListProps {
  messages: ChatMessage[];
  isStreaming: boolean;
  onRegenerate: (modelMessageId: string) => void;
  onEditUserMessage: (messageId: string, nextText: string) => void;
  onFeedback: (messageId: string, feedback: 'up' | 'down' | null) => void;
}

export const MessageList: React.FC<MessageListProps> = ({
  messages,
  isStreaming,
  onRegenerate,
  onEditUserMessage,
  onFeedback,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [expandedSources, setExpandedSources] = useState<Record<string, boolean>>({});
  const [exportingTableKey, setExportingTableKey] = useState<string | null>(null);
  const [exportSuccessUrl, setExportSuccessUrl] = useState<{ url: string; key: string } | null>(null);
  const [exportErrors, setExportErrors] = useState<Record<string, string>>({});

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleSpeak = (id: string, text: string) => {
    if (!('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const plainText = text.replace(/```[\s\S]*?```/g, ' code block ').replace(/[#*_`>]/g, '');
    const utterance = new SpeechSynthesisUtterance(plainText);
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleSaveToSheet = async (
    msgId: string,
    tableIndex: number,
    headers: string[],
    rows: string[][]
  ) => {
    const key = `${msgId}-${tableIndex}`;
    setExportingTableKey(key);
    setExportErrors((prev) => {
      const next = { ...prev };
      delete next[msgId];
      return next;
    });
    try {
      const title = `Gemini Table Export (${new Date().toLocaleDateString()})`;
      const { spreadsheetUrl } = await exportTableToGoogleSheets(title, headers, rows);
      setExportSuccessUrl({ url: spreadsheetUrl, key });
      window.setTimeout(() => {
        setExportSuccessUrl((prev) => (prev?.key === key ? null : prev));
      }, 8000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to export table to Google Sheets.';
      setExportErrors((prev) => ({ ...prev, [msgId]: message }));
    } finally {
      setExportingTableKey(null);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-8 space-y-8">
      {messages.map((msg, idx) => {
        const isLast = idx === messages.length - 1;
        const isCurrentlyStreaming = isLast && msg.role === 'model' && isStreaming;

        if (msg.role === 'user') {
          const isEditing = editingId === msg.id;
          return (
            <div key={msg.id} className="group flex flex-col items-end gap-2">
              {msg.attachments && msg.attachments.length > 0 && (
                <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                  {msg.attachments.map((att) =>
                    att.kind === 'image' && att.previewUrl ? (
                      <img
                        key={att.id}
                        src={att.previewUrl}
                        alt={att.name}
                        referrerPolicy="no-referrer"
                        className="w-40 h-40 object-cover rounded-2xl border border-[#E1E3E1] dark:border-[#333537]"
                      />
                    ) : (
                      <div
                        key={att.id}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F0F4F9] dark:bg-[#282A2C] text-xs text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#E1E3E1] dark:border-[#333537]"
                      >
                        <FileText className="w-4 h-4 shrink-0 text-[#0B57D0] dark:text-[#A8C7FA]" />
                        <span className="truncate max-w-[180px]">{att.name}</span>
                      </div>
                    )
                  )}
                </div>
              )}

              {isEditing ? (
                <div className="w-full max-w-xl rounded-2xl p-3 bg-[#F0F4F9] dark:bg-[#282A2C] border border-[#0B57D0] dark:border-[#A8C7FA]">
                  <textarea
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={3}
                    autoFocus
                    className="w-full bg-transparent text-[15px] text-[#1F1F1F] dark:text-[#E3E3E3] focus:outline-none resize-y"
                  />
                  <div className="flex items-center justify-end gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={!editDraft.trim()}
                      onClick={() => {
                        onEditUserMessage(msg.id, editDraft.trim());
                        setEditingId(null);
                      }}
                      className="px-4 py-1.5 rounded-full text-xs font-medium bg-[#0B57D0] text-white dark:bg-[#A8C7FA] dark:text-[#041E49] disabled:opacity-50"
                    >
                      Update & resend
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 max-w-[85%]">
                  {!isStreaming && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(msg.id);
                        setEditDraft(msg.text);
                      }}
                      className="mt-2 p-1.5 rounded-full opacity-0 group-hover:opacity-100 focus:opacity-100 text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-opacity"
                      aria-label="Edit prompt"
                      title="Edit prompt"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="px-4 py-3 rounded-2xl rounded-tr-sm bg-[#F0F4F9] dark:bg-[#282A2C] text-[15px] leading-relaxed text-[#1F1F1F] dark:text-[#E3E3E3] whitespace-pre-wrap break-words">
                    {msg.text}
                  </div>
                </div>
              )}
            </div>
          );
        }

        // Model message
        const hasSources = Boolean(msg.sources && msg.sources.length > 0);
        const sourcesExpanded = expandedSources[msg.id] ?? true;
        const tables = msg.text ? extractTablesFromMarkdown(msg.text) : [];

        return (
          <div key={msg.id} className="flex items-start gap-3.5 sm:gap-4">
            <div className="pt-0.5 shrink-0">
              <GeminiMark className="w-6 h-6" spinning={isCurrentlyStreaming} />
            </div>

            <div className="flex-1 min-w-0 space-y-3">
              {msg.error ? (
                <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FCE8E6] dark:bg-[#3F1F1E] border border-[#F2B8B5] dark:border-[#8C1D18] text-sm text-[#8C1D18] dark:text-[#F2B8B5]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1 space-y-2">
                    <p>{msg.error}</p>
                    {!isStreaming && (
                      <button
                        type="button"
                        onClick={() => onRegenerate(msg.id)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium underline underline-offset-2 hover:opacity-80"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Try again</span>
                      </button>
                    )}
                  </div>
                </div>
              ) : msg.text ? (
                <MarkdownRenderer content={msg.text} />
              ) : isCurrentlyStreaming ? (
                <div className="space-y-2.5 py-1" aria-label="Generating response">
                  <div className="h-3.5 w-3/4 rounded-full bg-[#EFF3F8] dark:bg-[#282A2C] animate-pulse" />
                  <div className="h-3.5 w-1/2 rounded-full bg-[#EFF3F8] dark:bg-[#282A2C] animate-pulse" />
                </div>
              ) : null}

              {/* Save to Sheet action when table outputs exist */}
              {tables.length > 0 && !isCurrentlyStreaming && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {tables.map((table, tIdx) => {
                    const tableKey = `${msg.id}-${tIdx}`;
                    const isExporting = exportingTableKey === tableKey;
                    const isSuccess = exportSuccessUrl?.key === tableKey;

                    return (
                      <div key={tIdx} className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={isExporting}
                          onClick={() => handleSaveToSheet(msg.id, tIdx, table.headers, table.rows)}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-[#E8F0FE] text-[#0B57D0] hover:bg-[#D3E3FD] dark:bg-[#004A77]/40 dark:text-[#C2E7FF] dark:hover:bg-[#004A77] transition-colors shadow-sm disabled:opacity-60 whitespace-nowrap"
                        >
                          {isExporting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              <span>Saving to Sheet...</span>
                            </>
                          ) : isSuccess ? (
                            <>
                              <Check className="w-4 h-4 text-[#198038] dark:text-[#81C995] shrink-0" />
                              <span>Saved to Google Sheet!</span>
                            </>
                          ) : (
                            <>
                              <FileSpreadsheet className="w-4 h-4 shrink-0" />
                              <span>Save to Sheet{tables.length > 1 ? ` #${tIdx + 1}` : ''}</span>
                            </>
                          )}
                        </button>

                        {isSuccess && exportSuccessUrl && (
                          <a
                            href={exportSuccessUrl.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-[#0B57D0] dark:text-[#A8C7FA] underline underline-offset-2"
                          >
                            <span>Open Google Sheet</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {exportErrors[msg.id] && (
                <p className="text-xs text-[#B3261E] dark:text-[#F2B8B5]">{exportErrors[msg.id]}</p>
              )}

              {/* Grounding sources & search queries */}
              {(hasSources || (msg.searchQueries && msg.searchQueries.length > 0)) && (
                <div className="pt-2 border-t border-[#E1E3E1] dark:border-[#2C2D2E]">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedSources((prev) => ({
                        ...prev,
                        [msg.id]: !sourcesExpanded,
                      }))
                    }
                    className="inline-flex items-center gap-2 text-xs font-medium text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white transition-colors"
                  >
                    <Globe className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
                    <span>
                      Sources{msg.sources ? ` (${msg.sources.length})` : ''}
                    </span>
                    {sourcesExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>

                  {sourcesExpanded && (
                    <div className="mt-2.5 space-y-2">
                      {msg.searchQueries && msg.searchQueries.length > 0 && (
                        <div className="text-xs text-[#444746] dark:text-[#9AA0A6]">
                          Searched: {msg.searchQueries.join(' · ')}
                        </div>
                      )}
                      {msg.sources && msg.sources.length > 0 && (
                        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {msg.sources.map((source) => (
                            <li key={source.uri}>
                              <a
                                href={source.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-start justify-between gap-2 p-2.5 rounded-xl bg-[#F8FAFD] dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] hover:border-[#0B57D0] dark:hover:border-[#A8C7FA] transition-colors text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-[#1F1F1F] dark:text-[#E3E3E3] truncate">
                                    {source.title}
                                  </div>
                                  <div className="text-[#444746] dark:text-[#9AA0A6] truncate mt-0.5">
                                    {source.domain}
                                  </div>
                                </div>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-[#444746] dark:text-[#9AA0A6] mt-0.5" />
                              </a>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Message action toolbar */}
              {!isCurrentlyStreaming && !msg.error && msg.text && (
                <div className="flex items-center gap-1 pt-1 text-[#444746] dark:text-[#C4C7C5]">
                  <button
                    type="button"
                    onClick={() =>
                      onFeedback(msg.id, msg.feedback === 'up' ? null : 'up')
                    }
                    className={`p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors ${
                      msg.feedback === 'up' ? 'text-[#0B57D0] dark:text-[#A8C7FA]' : ''
                    }`}
                    aria-label="Good response"
                    title="Good response"
                  >
                    <ThumbsUp className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onFeedback(msg.id, msg.feedback === 'down' ? null : 'down')
                    }
                    className={`p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors ${
                      msg.feedback === 'down' ? 'text-[#B3261E] dark:text-[#F2B8B5]' : ''
                    }`}
                    aria-label="Bad response"
                    title="Bad response"
                  >
                    <ThumbsDown className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRegenerate(msg.id)}
                    disabled={isStreaming}
                    className="p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors disabled:opacity-40"
                    aria-label="Regenerate response"
                    title="Regenerate"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    className="p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors"
                    aria-label="Copy response"
                    title="Copy"
                  >
                    {copiedId === msg.id ? (
                      <Check className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA]" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>

                  {typeof window !== 'undefined' && 'speechSynthesis' in window && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(msg.id, msg.text)}
                      className={`p-1.5 rounded-full hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors ${
                        speakingId === msg.id ? 'text-[#0B57D0] dark:text-[#A8C7FA]' : ''
                      }`}
                      aria-label={speakingId === msg.id ? 'Stop reading aloud' : 'Read aloud'}
                      title={speakingId === msg.id ? 'Stop listening' : 'Listen'}
                    >
                      {speakingId === msg.id ? (
                        <Square className="w-3.5 h-3.5 fill-current" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  {msg.modelLabel && (
                    <span className="ml-2 text-xs text-[#747775] dark:text-[#8E918F]">
                      {msg.modelLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
