import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { useId } from "react";

import { cn } from "@/lib/utils";

export const FIELD = "block min-h-11 w-full rounded border border-input bg-background px-3 py-2 placeholder:text-muted-foreground disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-2 aria-invalid:border-owed";

interface About {
  label: string;
  hint?: ReactNode;
  problem?: string | null | false;
}

/** A label, its field, and beside it whatever the person needs to know about it. */
export function Field({ label, hint, problem, children }: About & {
  children: (props: { "id": string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode;
}) {
  const id = useId();
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(" ");
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-semibold">{label}</label>
      {hint && <p id={`${id}-hint`} className="mb-1 text-base text-muted-foreground">{hint}</p>}
      {children({ id, "aria-describedby": described || undefined, "aria-invalid": problem ? true : undefined })}
      {problem && <p id={`${id}-problem`} className="mt-1 font-semibold text-owed">{problem}</p>}
    </div>
  );
}

export function TextField({ label, hint, problem, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & About) {
  return (
    <Field label={label} hint={hint} problem={problem}>
      {props => <input {...rest} {...props} className={cn(FIELD, className)} />}
    </Field>
  );
}

export function TextBox({ label, hint, problem, className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & About) {
  return (
    <Field label={label} hint={hint} problem={problem}>
      {props => <textarea rows={3} {...rest} {...props} className={cn(FIELD, className)} />}
    </Field>
  );
}

/** The browser's own list, which every phone knows how to show. */
export function Choice({ label, hint, problem, className, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & About) {
  return (
    <Field label={label} hint={hint} problem={problem}>
      {props => <select {...rest} {...props} className={cn(FIELD, className)} />}
    </Field>
  );
}

/** A yes or no. The whole line can be pressed. */
export function Tick({ label, hint, className, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={className}>
      <label className="flex min-h-11 w-fit items-center gap-3">
        <input type="checkbox" {...rest} aria-describedby={hint && id} className="size-5 shrink-0 accent-primary" />
        {label}
      </label>
      {hint && <p id={id} className="pl-8 text-base text-muted-foreground">{hint}</p>}
    </div>
  );
}
