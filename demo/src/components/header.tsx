import Link from 'next/link';
import { CINEMA_NAME } from '@/lib/site';

export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="flex min-h-21 items-center justify-between gap-4 py-4">
      <Link
        href="/"
        className="type-heading rounded-sm py-3 text-xl outline-none focus-visible:ring-3 focus-visible:ring-ring sm:text-2xl"
      >
        {CINEMA_NAME}
      </Link>
      {children}
    </header>
  );
}

/** The width every page shares. */
export function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 sm:px-8">{children}</div>
  );
}
