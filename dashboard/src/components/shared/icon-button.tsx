import { Button } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';

/** A button with only an icon. Its name shows when it's pointed at or focused. */
export function IconButton({
  label,
  side,
  size = 'icon-lg',
  ...props
}: React.ComponentProps<typeof Button> & {
  label: string;
  side?: React.ComponentProps<typeof TooltipContent>['side'];
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<Button size={size} aria-label={label} {...props} />}
      />
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
