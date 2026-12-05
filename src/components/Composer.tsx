import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  FileText,
  Globe,
  Link2,
  Mic,
  MicOff,
  Plus,
  Square,
  X,
} from 'lucide-react';
import type { Attachment, GemPreset } from '../types/chat';

interface ComposerProps {
  value: string;
  onChange: (next: string) => void;
  attachments: Attachment[];
  onAddAttachments: (files: FileList) => void;
  onRemoveAttachment: (id: string) => void;
  useSearch: boolean;
  onToggleSearch: () => void;
  useUrlContext: boolean;
  onToggleUrlContext: () => void;
  activeGem: GemPreset | null;
  onClearGem: () => void;
  isStreaming: boolean;
  onSubmit: () => void;
  onStop: () => void;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

export const Composer: React.FC<ComposerProps> = ({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  useSearch,
  onToggleSearch,
  useUrlContext,
  onToggleUrlContext,
  activeGem,
  onClearGem,
  isStreaming,
  onSubmit,
  onStop,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const hasUrlInText = /https?:\/\/[^\s]+/i.test(value);
  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming;

  const handleToggleVoice = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceNote('Voice dictation is not supported in this browser.');
      window.setTimeout(() => setVoiceNote(null), 3000);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = navigator.language || 'en-US';
      rec.onresult = (event) => {
        const parts: string[] = [];
        for (let i = 0; i < event.results.length; i += 1) {
          parts.push(event.results[i][0].transcript);
        }
        const spoken = parts.join(' ').trim();
        if (spoken) {
          onChange(value ? `${value.trimEnd()} ${spoken}` : spoken);
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 pb-4 pt-2">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            onAddAttachments(e.dataTransfer.files);
          }
        }}
        className={`rounded-[28px] bg-[#F0F4F9] dark:bg-[#1E1F20] border transition-colors px-4 pt-3.5 pb-3 ${
          isDragging
            ? 'border-[#0B57D0] dark:border-[#A8C7FA] bg-[#E8F0FE] dark:bg-[#282A2C]'
            : 'border-[#DCE1E8] dark:border-[#333537] focus-within:border-[#0B57D0]/50 dark:focus-within:border-[#A8C7FA]/50'
        }`}
      >
        {/* Active Gem indicator */}
        {activeGem && (
          <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-[#E1E3E1] dark:border-[#333537] text-xs">
            <span className="text-[#444746] dark:text-[#C4C7C5]">
              Gem: <strong className="font-medium text-[#1F1F1F] dark:text-[#E3E3E3]">{activeGem.name}</strong>
            </span>
            <button
              type="button"
              onClick={onClearGem}
              className="inline-flex items-center gap-1 text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white"
            >
              <span>Reset</span>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Attachment preview strip */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-3">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="relative group flex items-center gap-2 rounded-xl bg-white dark:bg-[#282A2C] border border-[#E1E3E1] dark:border-[#3C4043] overflow-hidden"
              >
                {att.kind === 'image' && att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 object-cover"
                  />
                ) : (
                  <div className="flex items-center gap-2 px-3 py-2 text-xs text-[#1F1F1F] dark:text-[#E3E3E3]">
                    <FileText className="w-4 h-4 text-[#0B57D0] dark:text-[#A8C7FA] shrink-0" />
                    <span className="truncate max-w-[140px]">{att.name}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="absolute top-1 right-1 p-0.5 rounded-full bg-black/65 text-white hover:bg-black transition-colors"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Prompt textarea */}
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              if (canSend) onSubmit();
            }
          }}
          placeholder="Ask Gemini"
          aria-label="Ask Gemini"
          className="w-full bg-transparent text-[15.5px] leading-relaxed text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#5F6368] dark:placeholder:text-[#9AA0A6] focus:outline-none resize-none max-h-[220px]"
        />

        {/* Toolbar */}
        <div className="flex items-center justify-between gap-2 pt-2.5">
          <div className="flex items-center gap-1.5 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md,.csv,.json,.ts,.tsx,.js,.jsx,.py,.html,.css"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onAddAttachments(e.target.files);
                }
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
              aria-label="Add image or text file"
              title="Upload image or file"
            >
              <Plus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onToggleSearch}
              aria-pressed={useSearch}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                useSearch
                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Ground answers with Google Search"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Search</span>
            </button>

            <button
              type="button"
              onClick={onToggleUrlContext}
              aria-pressed={useUrlContext || hasUrlInText}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                useUrlContext || hasUrlInText
                  ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF]'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              title="Read web pages from URLs in your prompt"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>URL context</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleVoice}
              className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                isListening
                  ? 'bg-[#FCE8E6] text-[#B3261E] dark:bg-[#3F1F1E] dark:text-[#F2B8B5]'
                  : 'text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
              aria-label={isListening ? 'Stop dictation' : 'Use microphone'}
              title={isListening ? 'Stop dictation' : 'Use microphone'}
            >
              {isListening ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#1F1F1F] text-white dark:bg-[#E3E3E3] dark:text-[#131314] hover:opacity-90 transition-opacity"
                aria-label="Stop generating"
                title="Stop generating"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onSubmit}
                disabled={!canSend}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full transition-colors ${
                  canSend
                    ? 'bg-[#0B57D0] text-white hover:bg-[#0842A0] dark:bg-[#A8C7FA] dark:text-[#041E49] dark:hover:bg-[#8AB4F8]'
                    : 'bg-black/5 text-[#9AA0A6] dark:bg-white/5 dark:text-[#5F6368] cursor-not-allowed'
                }`}
                aria-label="Send message"
                title="Send message"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {voiceNote ? (
        <p className="text-center text-xs text-[#B3261E] dark:text-[#F2B8B5] mt-2">
          {voiceNote}
        </p>
      ) : (
        <p className="text-center text-xs text-[#747775] dark:text-[#8E918F] mt-2">
          Gemini can make mistakes, so double-check it.
        </p>
      )}
    </div>
  );
};
