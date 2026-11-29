'use client';

import { type QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { errorMessage } from '@/messages/errors.pt-BR';
import { ApiError } from './api';

interface Options<TData> {
  /** Queries to refetch after success AND after a version conflict (data is stale). */
  invalidate?: QueryKey[];
  success?: string | ((data: TData) => string);
  onSuccess?: (data: TData) => void;
}

/**
 * Mutation with consistent UX: pt-BR error toast from the API error code,
 * optional success toast, and cache invalidation.
 */
export function useApiMutation<TVars, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
  options: Options<TData> = {},
) {
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all(
      (options.invalidate ?? []).map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  return useMutation({
    mutationFn: fn,
    onSuccess: async (data) => {
      await refresh();
      if (options.success) {
        toast.success(
          typeof options.success === 'function' ? options.success(data) : options.success,
        );
      }
      options.onSuccess?.(data);
    },
    onError: async (error) => {
      const code = error instanceof ApiError ? error.code : undefined;
      toast.error(errorMessage(code));
      if (code === 'VERSION_CONFLICT') await refresh();
    },
  });
}
