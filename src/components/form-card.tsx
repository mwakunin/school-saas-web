"use client";

import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";

import { NoAnswer } from "@/lib/api/answer";
import { toFirstProblem } from "@/lib/first-problem";

import { SaveProblem } from "./page-states";
import { Button } from "./ui/button";

/**
 * A form that opens where it was asked for, with the keyboard on its title.
 *
 * Fields say what is wrong with them only once somebody has tried to send it:
 * the children are told whether that has happened.
 */
export function FormCard({ title, action, doing = "Saving…", undo, pending, ready = true, error, unsure, onSubmit, onCancel, more, children }: {
  title: string;
  action: string;
  doing?: string;
  /** Takes something back, so the button looks like it. */
  undo?: boolean;
  pending: boolean;
  /** False while something typed has to be put right first. */
  ready?: boolean;
  error: unknown;
  /** What to do when it may or may not have been saved. */
  unsure?: string;
  onSubmit: () => void;
  onCancel?: () => void;
  /** Another button, after the usual two. */
  more?: ReactNode;
  children?: ReactNode | ((tried: boolean) => ReactNode);
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (onCancel)
      heading.current?.focus();
    // Only when it opens. One that is always on the page leaves the keyboard alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTried(true);
    if (!ready)
      toFirstProblem(event.currentTarget);
    else if (!pending)
      onSubmit();
  };

  return (
    <form onSubmit={submit} noValidate aria-label={title} className="max-w-xl space-y-4 border-2 border-primary bg-background p-5">
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      {typeof children === "function" ? children(tried) : children}
      <SaveProblem error={error} unsure={error instanceof NoAnswer ? unsure : undefined} />
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant={undo ? "undo" : "main"} busy={pending && doing}>{action}</Button>
        {onCancel && <Button variant="plain" onClick={onCancel} disabled={pending}>Go back</Button>}
        {more}
      </div>
    </form>
  );
}
