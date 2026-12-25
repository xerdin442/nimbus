'use client';

import { useState } from 'react';
import { NativeSelect } from '@/components/ui/native-select';
import { CodeBlock } from './code';

/** What each event sends, one at a time. */
export function WebhookExample({
  examples,
}: {
  examples: { event: string; json: string }[];
}) {
  const [event, setEvent] = useState(examples[0].event);
  return (
    <>
      <label className="grid gap-1.5 text-sm font-semibold">
        Event
        <NativeSelect
          aria-label="Event"
          value={event}
          onChange={({ target }) => setEvent(target.value)}
        >
          {examples.map(({ event: name }) => (
            <option key={name}>{name}</option>
          ))}
        </NativeSelect>
      </label>
      <CodeBlock
        title="What your site gets"
        code={examples.find((example) => example.event === event)!.json}
      />
    </>
  );
}
