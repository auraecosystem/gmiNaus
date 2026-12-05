import React, { useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  Compass,
  Menu,
  MessageSquare,
  Moon,
  PenLine,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatSession, GemPreset } from '../types/chat';

interface SidebarProps {
  open: boolean;
  mobileOpen: boolean;
  onToggleDesktop: () => void;
  onCloseMobile: () => void;
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeGemId: string | null;
  gems: GemPreset[];
  theme: 'light' | 'dark';
  hasCustomInstructions: boolean;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onSelectGem: (gem: GemPreset) => void;
  onToggleTheme: () => void;
  onOpenInstructions: () => void;
}

const GEM_ICONS: Record<string, React.ReactNode> = {
  'coding-partner': <Code2 className="w-4 h-4 shrink-0" />,
  'writing-editor': <PenLine className="w-4 h-4 shrink-0" />,
  'learning-coach': <BookOpen className="w-4 h-4 shrink-0" />,
  'research-brief': <Compass className="w-4 h-4 shrink-0" />,
};

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  mobileOpen,
  onToggleDesktop,
  onCloseMobile,
  sessions,
  activeSessionId,
  activeGemId,
  gems,
  theme,
  hasCustomInstructions,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
  onSelectGem,
  onToggleTheme,
  onOpenInstructions,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const visibleSessions = sessions.filter((s) => {
    if (s.isTemporary) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    if (s.title.toLowerCase().includes(q)) return true;
    return s.messages.some((m) => m.text.toLowerCase().includes(q));
  });

  const commitRename = (id: string) => {
    const trimmed = editDraft.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  };

  const renderSidebarInner = (isExpanded: boolean, isMobile: boolean) => (
    <div className="flex flex-col h-full bg-[#F0F4F9] dark:bg-[#1E1F20] text-[#1F1F1F] dark:text-[#E3E3E3] border-r border-[#E1E3E1] dark:border-[#2C2D2E] select-none">
      {/* Top control row */}
      <div className="flex items-center justify-between px-3 pt-3 pb-2 gap-2">
        <button
          type="button"
          onClick={isMobile ? onCloseMobile : onToggleDesktop}
          className="p-2.5 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          aria-label={isMobile ? 'Close navigation menu' : open ? 'Collapse sidebar' : 'Expand sidebar'}
          title={isMobile ? 'Close menu' : open ? 'Collapse menu' : 'Expand menu'}
        >
          {isMobile ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {isExpanded && (
          <button
            type="button"
            onClick={() => {
              onNewChat();
              if (isMobile) onCloseMobile();
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-sm font-medium bg-[#E3E9F2] hover:bg-[#D3E3FD] text-[#1F1F1F] dark:bg-[#282A2C] dark:hover:bg-[#333537] dark:text-[#E3E3E3] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>New chat</span>
          </button>
        )}
      </div>

      {!isExpanded ? (
        <div className="flex flex-col items-center gap-2 px-2 pt-2 flex-1">
          <button
            type="button"
            onClick={onNewChat}
            className="p-3 rounded-full bg-[#E3E9F2] hover:bg-[#D3E3FD] text-[#1F1F1F] dark:bg-[#282A2C] dark:hover:bg-[#333537] dark:text-[#E3E3E3] transition-colors"
            aria-label="New chat"
            title="New chat"
          >
            <Plus className="w-5 h-5" />
          </button>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-5">
          {/* Search filter */}
          {sessions.some((s) => !s.isTemporary) && (
            <div className="relative">
              <Search className="w-4 h-4 text-[#444746] dark:text-[#9AA0A6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search chats"
                aria-label="Search chats"
                className="w-full pl-9 pr-8 py-2 rounded-full text-sm bg-white/80 dark:bg-[#131314]/80 text-[#1F1F1F] dark:text-[#E3E3E3] placeholder:text-[#747775] border border-[#E1E3E1] dark:border-[#333537] focus:outline-none focus:ring-2 focus:ring-[#0B57D0] dark:focus:ring-[#A8C7FA]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10"
                  aria-label="Clear search"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Gems section */}
          <div>
            <div className="px-2.5 pb-1.5 text-xs font-medium text-[#444746] dark:text-[#9AA0A6]">
              Gems
            </div>
            <div className="space-y-0.5">
              {gems.map((gem) => {
                const isSelected = activeGemId === gem.id;
                return (
                  <button
                    key={gem.id}
                    type="button"
                    onClick={() => {
                      onSelectGem(gem);
                      if (isMobile) onCloseMobile();
                    }}
                    title={gem.description}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-full text-sm text-left transition-colors ${
                      isSelected
                        ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF] font-medium'
                        : 'text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="text-[#444746] dark:text-[#C4C7C5]">
                      {GEM_ICONS[gem.id] || <Compass className="w-4 h-4 shrink-0" />}
                    </span>
                    <span className="truncate">{gem.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent conversations */}
          <div>
            <div className="px-2.5 pb-1.5 text-xs font-medium text-[#444746] dark:text-[#9AA0A6]">
              Recent
            </div>

            {visibleSessions.length === 0 ? (
              <p className="px-2.5 py-2 text-xs text-[#747775] dark:text-[#8E918F]">
                {query.trim() ? 'No matching chats' : 'Your conversations appear here'}
              </p>
            ) : (
              <div className="space-y-0.5">
                {visibleSessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  const isEditing = editingId === session.id;

                  if (isEditing) {
                    return (
                      <div
                        key={session.id}
                        className="flex items-center gap-1 px-2 py-1 rounded-full bg-white dark:bg-[#131314] border border-[#0B57D0] dark:border-[#A8C7FA]"
                      >
                        <input
                          type="text"
                          value={editDraft}
                          autoFocus
                          onChange={(e) => setEditDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(session.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          className="flex-1 min-w-0 bg-transparent text-sm px-1.5 py-0.5 focus:outline-none text-[#1F1F1F] dark:text-[#E3E3E3]"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(session.id)}
                          className="p-1 rounded-full text-[#0B57D0] dark:text-[#A8C7FA] hover:bg-black/5 dark:hover:bg-white/10"
                          aria-label="Save chat title"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={session.id}
                      className={`group flex items-center gap-1 rounded-full pr-1.5 transition-colors ${
                        isActive
                          ? 'bg-[#D3E3FD] text-[#041E49] dark:bg-[#004A77] dark:text-[#C2E7FF] font-medium'
                          : 'text-[#1F1F1F] dark:text-[#E3E3E3] hover:bg-black/5 dark:hover:bg-white/5'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(session.id);
                          if (isMobile) onCloseMobile();
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2.5 px-2.5 py-2 text-sm text-left"
                      >
                        <MessageSquare className="w-4 h-4 shrink-0 opacity-70" />
                        <span className="truncate">{session.title}</span>
                      </button>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingId(session.id);
                            setEditDraft(session.title);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15"
                          aria-label={`Rename ${session.title}`}
                          title="Rename"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteSession(session.id);
                          }}
                          className="p-1.5 rounded-full hover:bg-black/10 dark:hover:bg-white/15 text-[#B3261E] dark:text-[#F2B8B5]"
                          aria-label={`Delete ${session.title}`}
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Footer controls */}
      <div className="p-3 border-t border-[#E1E3E1] dark:border-[#2C2D2E] space-y-1">
        <button
          type="button"
          onClick={onOpenInstructions}
          title="Instructions for Gemini"
          className={`w-full flex items-center ${
            isExpanded ? 'gap-2.5 px-3 py-2 justify-start' : 'justify-center p-2.5'
          } rounded-full text-sm text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors`}
        >
          <SlidersHorizontal className="w-4 h-4 shrink-0" />
          {isExpanded && (
            <span className="truncate flex-1 text-left">
              Instructions{hasCustomInstructions ? ' · Active' : ''}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          className={`w-full flex items-center ${
            isExpanded ? 'gap-2.5 px-3 py-2 justify-start' : 'justify-center p-2.5'
          } rounded-full text-sm text-[#444746] dark:text-[#C4C7C5] hover:bg-black/5 dark:hover:bg-white/10 transition-colors`}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 shrink-0" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" />
          )}
          {isExpanded && (
            <span className="truncate">
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={`hidden md:block shrink-0 h-full transition-[width] duration-200 ease-out ${
          open ? 'w-[272px]' : 'w-[68px]'
        }`}
      >
        {renderSidebarInner(open, false)}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] h-full shadow-2xl">
            {renderSidebarInner(true, true)}
          </aside>
        </div>
      )}
    </>
  );
};
