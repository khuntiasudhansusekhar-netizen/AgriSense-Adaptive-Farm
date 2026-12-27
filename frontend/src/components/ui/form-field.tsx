import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface FormFieldProps {
  /** Matches the child control's `id` for accessible `<label htmlFor>` association. */
  htmlFor: string;
  label: string;
  /** Optional short hint shown beneath the input (id = `${htmlFor}-helper`). */
  helperText?: string;
  /** Validation error message shown with `role="alert"` (id = `${htmlFor}-error`). */
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Build a consistent `aria-describedby` attribute matching `FormField`'s error/helper IDs.
 */
export function getFormFieldDescribedBy(
  htmlFor: string,
  options: { error?: string; helperText?: string; extraIds?: Array<string | undefined> },
): string | undefined {
  const ids = [
    options.error ? `${htmlFor}-error` : undefined,
    options.helperText ? `${htmlFor}-helper` : undefined,
    ...(options.extraIds ?? []),
  ].filter(Boolean);
  return ids.length > 0 ? ids.join(" ") : undefined;
}

/** Reusable accessible form field wrapper (Label + Control + Helper/Error text). */
export function FormField({
  htmlFor,
  label,
  helperText,
  error,
  required = false,
  className,
  children,
}: FormFieldProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={htmlFor}>
        {label}
        {required && (
          <span className="ml-0.5 text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>

      {children}

      {helperText && (
        <p id={`${htmlFor}-helper`} className="text-xs text-muted-foreground">
          {helperText}
        </p>
      )}

      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="text-xs text-destructive"
        >
          {error}
        </p>
      )}
    </div>
  );
}
