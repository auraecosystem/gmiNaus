import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface InstructionsModalProps {
  open: boolean;
  value: string;
  onClose: () => void;
  onSave: (nextValue: string) => void;
}

export const InstructionsModal: React.FC<InstructionsModalProps> = ({
  open,
  value,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    if (open) {
      setDraft(value);
    }
  }, [open, value]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="instructions-dialog-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#1E1F20] border border-[#E1E3E1] dark:border-[#333537] shadow-xl p-6">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h2
              id="instructions-dialog-title"
              className="text-lg font-medium text-[#1F1F1F] dark:text-[#E3E3E3]"
            >
              Instructions for Gemini
            </h2>
            <p className="text-sm text-[#444746] dark:text-[#C4C7C5] mt-1">
              Set persistent preferences such as your role, preferred language, or response style.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={5}
          placeholder="Example: Keep explanations concise, prefer TypeScript examples, and structure complex answers with bulleted takeaways."
          className="w-full rounded-xl p-3.5 text-sm bg-[#F8FAFD] dark:bg-[#131314] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#E1E3E1] dark:border-[#333537] focus:outline-none focus:ring-2 focus:ring-[#0B57D0] dark:focus:ring-[#A8C7FA] resize-y"
        />

        <div className="flex items-center justify-between mt-5 gap-3">
          <button
            type="button"
            onClick={() => setDraft('')}
            className="px-3 py-2 text-sm font-medium text-[#444746] dark:text-[#C4C7C5] hover:text-[#1F1F1F] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Clear
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-[#444746] dark:text-[#C4C7C5] hover:bg-[#F0F4F9] dark:hover:bg-[#282A2C] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft.trim());
                onClose();
              }}
              className="px-5 py-2 rounded-full text-sm font-medium bg-[#0B57D0] text-white hover:bg-[#0842A0] dark:bg-[#A8C7FA] dark:text-[#041E49] dark:hover:bg-[#8AB4F8] transition-colors whitespace-nowrap shrink-0"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
