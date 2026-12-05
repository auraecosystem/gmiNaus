import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

interface CodeBlockProps {
  language?: string;
  code: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  return (
    <div className="my-3.5 rounded-xl overflow-hidden border border-[#E1E3E1] dark:border-[#333537] bg-[#F8FAFD] dark:bg-[#1E1F20]">
      <div className="flex items-center justify-between px-4 py-2 text-xs text-[#444746] dark:text-[#C4C7C5] bg-[#EFF3F8] dark:bg-[#282A2C] border-b border-[#E1E3E1] dark:border-[#333537]">
        <span className="font-mono">{language || 'code'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-[#1F1F1F] dark:text-[#E3E3E3] whitespace-nowrap shrink-0"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[#0B57D0] dark:text-[#A8C7FA]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy code</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13.5px] leading-relaxed text-[#1F1F1F] dark:text-[#E3E3E3]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  return (
    <div className="gemini-prose text-[#1F1F1F] dark:text-[#E3E3E3]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          pre({ children }) {
            return <>{children}</>;
          },
          code({ className, children, ...props }) {
            const match = /language-([\w-]+)/.exec(className || '');
            const textContent = String(children).replace(/\n$/, '');
            const isBlock = Boolean(match) || textContent.includes('\n');
            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={textContent} />;
            }
            return (
              <code
                className="px-1.5 py-0.5 rounded-md text-[0.875em] bg-[#EFF3F8] dark:bg-[#282A2C] text-[#1F1F1F] dark:text-[#E3E3E3]"
                {...props}
              >
                {children}
              </code>
            );
          },
          a({ href, children }) {
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-x-auto my-3 rounded-xl border border-[#E1E3E1] dark:border-[#333537]">
                <table className="!my-0">{children}</table>
              </div>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
