import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

/**
 * Puts API errors where the user will see them: field errors next to their inputs,
 * anything else as a form-level message. Returns that message (or undefined).
 */
export function applyApiError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldsByCode: Partial<Record<string, Path<T>>> = {},
): string | undefined {
  if (!(error instanceof ApiError)) return 'Something went wrong. Please try again.';
  const byCode = fieldsByCode[error.code];
  if (byCode) {
    setError(byCode, { message: error.message }, { shouldFocus: true });
    return undefined;
  }
  const fields = Object.entries(error.fieldErrors);
  fields.forEach(([field, message]) => setError(field as Path<T>, { message }));
  return fields.length ? undefined : error.message;
}
