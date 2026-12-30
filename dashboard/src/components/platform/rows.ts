import { formatDistanceToNowStrict } from 'date-fns';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/errors';

/** Rows come in one after another. Later ones don't keep people waiting. */
export const ARRIVES =
  'animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-backwards duration-300';
export const turnDelay = (turn: number) => ({
  animationDelay: `${Math.min(turn, 12) * 60}ms`,
});

export const ago = (at: string) =>
  Math.abs(Date.now() - Date.parse(at)) < 60_000
    ? 'just now'
    : formatDistanceToNowStrict(new Date(at), { addSuffix: true });

export const toastError = (error: Error) => toast.error(errorMessage(error));
