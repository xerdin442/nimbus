import type { Metadata } from 'next';
import { TicketScanner } from '@/components/scanner/ticket-scanner';

export const metadata: Metadata = { title: 'Ticket scanner' };

export default function ScanPage() {
  return <TicketScanner />;
}
