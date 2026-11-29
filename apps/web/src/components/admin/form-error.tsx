import { ApiError } from '@/lib/api';
import { errorMessage } from '@/messages/errors.pt-BR';

/**
 * Inline error next to the action that failed (dialogs cover toasts, and screen readers
 * announce role="alert"). Pass the mutation's `error`.
 */
export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm" role="alert">
      {errorMessage(error instanceof ApiError ? error.code : undefined)}
    </p>
  );
}
