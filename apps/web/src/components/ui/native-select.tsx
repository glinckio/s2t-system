import * as React from 'react';
import { cn } from 'cn';

/**
 * Styled native <select>: works with react-hook-form `register`, and opens the
 * native picker on phones (better than a custom popover on small screens).
 */
function NativeSelect({ className, ...props }: React.ComponentProps<'select'>) {
  return (
    <select
      data-slot="native-select"
      className={cn(
        'border-input h-8 w-full min-w-0 rounded-lg border bg-transparent px-2 text-base outline-none md:text-sm',
        'focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3',
        'aria-invalid:border-destructive dark:bg-input/30 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      {...props}
    />
  );
}

export { NativeSelect };
