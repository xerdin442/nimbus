import { Minus, Plus } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { pluralize } from '@/lib/pluralize';

export function PartySize({
  value,
  max,
  onChange,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const step = (by: 1 | -1, label: string, icon: React.ReactNode) => {
    const isDisabled = by < 0 ? value <= 1 : value >= max;
    return (
      <Tooltip>
        <TooltipTrigger
          aria-label={label}
          aria-disabled={isDisabled}
          onClick={() => !isDisabled && onChange(value + by)}
          className="grid size-11 cursor-pointer place-items-center rounded-full bg-secondary outline-none focus-visible:ring-3 focus-visible:ring-ring aria-disabled:cursor-not-allowed aria-disabled:opacity-40 [&>svg]:size-5"
        >
          {icon}
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    );
  };
  return (
    <div className="flex items-center gap-1 font-semibold">
      {step(-1, 'One fewer ticket', <Minus />)}
      <output className="min-w-22 text-center">
        {pluralize(value, 'ticket')}
      </output>
      {step(1, 'One more ticket', <Plus />)}
    </div>
  );
}
