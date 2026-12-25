'use client';

import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { create } from 'zustand';
import { IconButton } from '@/components/shared/icon-button';
import {
  type Language,
  LANGUAGES,
  type Snippet,
  type TokenKind,
  tokenize,
} from '@/lib/docs-code';
import { cn } from '@/lib/utils';

/** Choosing a language once changes every example on the page. */
const useLanguage = create<{
  language: Language;
  setLanguage: (language: Language) => void;
}>((set) => ({
  language: 'curl',
  setLanguage: (language) => set({ language }),
}));

const COLORS: Record<TokenKind, string> = {
  name: 'text-foreground',
  text: 'text-tungsten',
  value: 'text-(--seat-wheelchair)',
  comment: 'text-muted-foreground',
};

function CopyCode({ code, title }: { code: string; title: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the text and copy it instead.');
    }
  };

  return (
    <IconButton
      variant="ghost"
      label={copied ? 'Copied' : `Copy: ${title}`}
      onClick={copy}
    >
      {copied ? <Check /> : <Copy />}
    </IconButton>
  );
}

function Panel({
  title,
  code,
  tabs,
}: {
  title: string;
  code: string;
  tabs?: React.ReactNode;
}) {
  return (
    <figure className="min-w-0 overflow-hidden rounded-xl bg-[#071c1f]">
      <div className="flex min-h-12 items-center gap-2 border-b py-1.5 pr-1.5 pl-4">
        <figcaption className="min-w-0 flex-1 truncate text-sm font-semibold">
          {title}
        </figcaption>
        {tabs}
        <CopyCode code={code} title={title} />
      </div>
      <pre
        tabIndex={0}
        aria-label={title}
        className="max-h-[28rem] overflow-auto p-4 text-[0.8125rem] leading-relaxed text-[#c9dcd6] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <code>
          {tokenize(code).map(({ text, kind }, index) => (
            <span key={index} className={kind && COLORS[kind]}>
              {text}
            </span>
          ))}
        </code>
      </pre>
    </figure>
  );
}

/** One piece of code, the same in every language. */
export function CodeBlock({ title, code }: { title: string; code: string }) {
  return <Panel title={title} code={code} />;
}

/** A request, in the language the reader chose. */
export function RequestCode({
  title,
  snippet,
}: {
  title: string;
  snippet: Snippet;
}) {
  const { language, setLanguage } = useLanguage();

  return (
    <Panel
      title={title}
      code={snippet[language]}
      tabs={
        <div role="group" aria-label="Language" className="flex shrink-0">
          {LANGUAGES.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === language}
              onClick={() => setLanguage(id)}
              className={cn(
                'h-9 cursor-pointer rounded-md px-2.5 text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                id === language && 'bg-secondary text-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      }
    />
  );
}
