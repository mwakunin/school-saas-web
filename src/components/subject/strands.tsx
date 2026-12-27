import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { after, type Strand, titleOf, useSubjectsChanged } from "@/lib/curriculum";

import { TextField } from "../field";
import { FormCard } from "../form-card";
import { LinkButton } from "../text-link";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";

/** What is open: adding (a sub-strand under one, or a strand), changing one, or taking one away. */
type Open = { add: Strand | null } | { change: Strand } | { remove: Strand } | null;

/** The parts of a subject that marks and levels are given for. */
export function Strands({ subjectId, strands, head }: { subjectId: string; strands: Strand[]; head: boolean }) {
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);

  const actions = (strand: Strand, under: boolean) => head && (
    <span className="flex flex-wrap gap-x-5">
      {under && (
        <LinkButton onClick={() => setOpen({ add: strand })}>
          Add under it
          <span className="sr-only">{`, ${titleOf(strand)}`}</span>
        </LinkButton>
      )}
      <LinkButton onClick={() => setOpen({ change: strand })}>
        Change
        <span className="sr-only">{` ${titleOf(strand)}`}</span>
      </LinkButton>
      <LinkButton className="text-owed hover:text-owed" onClick={() => setOpen({ remove: strand })}>
        Remove
        <span className="sr-only">{` ${titleOf(strand)}`}</span>
      </LinkButton>
    </span>
  );

  const row = (strand: Strand, under: boolean) => {
    if (open && "change" in open && open.change.id === strand.id)
      return <ChangeStrand strand={strand} onDone={close} />;
    if (open && "remove" in open && open.remove.id === strand.id)
      return <RemoveStrand strand={strand} onDone={close} />;
    return (
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <span className={under ? "font-semibold" : undefined}>
          {strand.code && `${strand.code} `}
          {titleOf(strand)}
          {strand.isPlaceholder && <Badge variant="waiting" className="ml-2 font-normal">Example</Badge>}
        </span>
        {actions(strand, under)}
      </div>
    );
  };

  return (
    <section aria-labelledby="strands" className="space-y-3">
      <h2 id="strands">Strands</h2>
      {strands.length === 0
        ? <p className="max-w-prose">None yet. Without them the subject can have marks, and no level for each strand.</p>
        : (
            <ul className="max-w-3xl divide-y divide-border border-y border-border">
              {strands.map(strand => (
                <li key={strand.id} className="space-y-2 py-3">
                  {row(strand, true)}
                  {strand.children.length > 0 && (
                    <ul className="space-y-2 pl-5">
                      {strand.children.map(child => <li key={child.id}>{row(child, false)}</li>)}
                    </ul>
                  )}
                  {open && "add" in open && open.add?.id === strand.id && <AddStrand subjectId={subjectId} under={strand} beside={strand.children} onDone={close} />}
                </li>
              ))}
            </ul>
          )}
      {head && (open && "add" in open && !open.add
        ? <AddStrand subjectId={subjectId} beside={strands} onDone={close} />
        : <Button variant="plain" onClick={() => setOpen({ add: null })}>Add a strand</Button>)}
    </section>
  );
}

function StrandForm({ title, action, start, pending, error, unsure, onSubmit, onCancel }: {
  title: string;
  action: string;
  start: { code: string; title: string };
  pending: boolean;
  error: unknown;
  unsure?: string;
  onSubmit: (typed: { code: string; title: string }) => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState(start.code);
  const [words, setWords] = useState(start.title);
  const problem = words.trim() ? null : "Type what it is called.";
  return (
    <FormCard
      title={title}
      action={action}
      pending={pending}
      ready={!problem}
      error={error}
      unsure={unsure}
      onSubmit={() => onSubmit({ code: code.trim(), title: words.trim() })}
      onCancel={onCancel}
    >
      {tried => (
        <>
          <TextField label="Number" hint="As in the curriculum design, such as 1.2" autoComplete="off" maxLength={20} className="max-w-28" value={code} onChange={e => setCode(e.target.value)} />
          <TextField label="What it is called" autoComplete="off" maxLength={300} value={words} onChange={e => setWords(e.target.value)} problem={tried && problem} />
        </>
      )}
    </FormCard>
  );
}

function AddStrand({ subjectId, under, beside, onDone }: { subjectId: string; under?: Strand; beside: Strand[]; onDone: () => void }) {
  const changed = useSubjectsChanged();
  const add = useMutation({
    mutationFn: ({ code, title }: { code: string; title: string }) => answer(api.POST("/learning-areas/{id}/competencies", {
      params: { path: { id: subjectId } },
      body: { title, code: code || undefined, parentId: under?.id, sequence: after(beside) },
    })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <StrandForm
      title={under ? `Add under ${titleOf(under)}` : "Add a strand"}
      action="Add it"
      start={{ code: "", title: "" }}
      pending={add.isPending}
      error={add.error}
      unsure="Look at the list first. If it is there, this was done."
      onSubmit={typed => add.mutate(typed)}
      onCancel={onDone}
    />
  );
}

function ChangeStrand({ strand, onDone }: { strand: Strand; onDone: () => void }) {
  const changed = useSubjectsChanged();
  const save = useMutation({
    mutationFn: ({ code, title }: { code: string; title: string }) =>
      answer(api.PATCH("/competencies/{id}", { params: { path: { id: strand.id } }, body: { title, code: code || null } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <StrandForm
      title={`Change ${titleOf(strand)}`}
      action="Save"
      start={{ code: strand.code ?? "", title: titleOf(strand) }}
      pending={save.isPending}
      error={save.error}
      onSubmit={typed => save.mutate(typed)}
      onCancel={onDone}
    />
  );
}

function RemoveStrand({ strand, onDone }: { strand: Strand; onDone: () => void }) {
  const changed = useSubjectsChanged();
  const remove = useMutation({
    mutationFn: () => answer(api.DELETE("/competencies/{id}", { params: { path: { id: strand.id } } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title={`Remove ${titleOf(strand)}?`} action="Remove" doing="Removing…" undo pending={remove.isPending} error={remove.error} onSubmit={() => remove.mutate()} onCancel={onDone}>
      <p>It can go only while nobody has been given a level for it.</p>
    </FormCard>
  );
}
