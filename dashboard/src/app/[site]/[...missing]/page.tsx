import { notFound } from 'next/navigation';

/** Unknown pages in the demo get a way back to the demo. */
export default function Page() {
  notFound();
}
