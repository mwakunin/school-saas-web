import { useMutation } from "@tanstack/react-query";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { counted } from "@/lib/counted";
import { type Marked, type OnRoll, useMarksChanged } from "@/lib/marks";
import { fullName } from "@/lib/register";

import { FormCard } from "../form-card";
import { SaveProblem } from "../page-states";
import { Button } from "../ui/button";

/** Closes an assessment, so that it counts. `without` is who in this class has nothing at all. */
export function Finish({ marked, without, className, onDone }: { marked: Marked; without: OnRoll[]; className: string; onDone: () => void }) {
  const changed = useMarksChanged();
  const finish = useMutation({
    mutationFn: () => answer(api.POST("/assessments/{id}/publish", { params: { path: { id: marked.id } } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title="Finish marking" action="Marking is finished" pending={finish.isPending} error={finish.error} onSubmit={() => finish.mutate()} onCancel={onDone}>
      {without.length > 0 && (
        <p>
          {`${counted(without.length, "pupil has", "pupils have")} no ${marked.maxScore === null ? "level" : "mark"}: ${without.map(fullName).join(", ")}. It counts as nothing, not as zero.`}
        </p>
      )}
      {marked.streamId === null && <p className="font-semibold">{`This finishes it for every class that has it. Only ${className} is looked at here.`}</p>}
      <p>It then counts in the term’s results. Nobody can change a mark unless it is opened again.</p>
    </FormCard>
  );
}

/** Takes one that was set up by mistake off the lists. */
export function Remove({ marked, onDone }: { marked: Marked; onDone: () => void }) {
  const changed = useMarksChanged();
  const remove = useMutation({
    mutationFn: () => answer(api.POST("/assessments/{id}/void", { params: { path: { id: marked.id } } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  const marks = marked.scores.filter(score => score.rawScore !== null || score.level !== null || score.isAbsent).length;
  return (
    <FormCard title="Remove it" action="Remove it" doing="Removing…" undo pending={remove.isPending} error={remove.error} onSubmit={() => remove.mutate()} onCancel={onDone}>
      <p>
        {`This is for one that was set up by mistake. It goes off the list${marked.streamId === null ? " of every class that has it" : ""}, and nothing more can be marked in it. `}
        {`It can be put back${marks > 0 ? `, with the ${counted(marks, "mark", "marks")} on it` : ""}.`}
      </p>
    </FormCard>
  );
}

/** Takes that back. */
export function PutBack({ marked }: { marked: Marked }) {
  const changed = useMarksChanged();
  const back = useMutation({
    mutationFn: () => answer(api.POST("/assessments/{id}/restore", { params: { path: { id: marked.id } } })),
    onSettled: changed,
  });
  return (
    <div className="space-y-3">
      <SaveProblem error={back.error} />
      <Button variant="plain" busy={back.isPending && "Putting it back…"} onClick={() => back.mutate()}>Put it back</Button>
    </div>
  );
}

/** Opens a finished one, to put a mark right. */
export function OpenAgain({ marked, subject, onDone }: { marked: Marked; subject: string; onDone: () => void }) {
  const changed = useMarksChanged();
  const open = useMutation({
    mutationFn: () => answer(api.POST("/assessments/{id}/unpublish", { params: { path: { id: marked.id } } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  return (
    <FormCard title="Open it again" action="Open it again" doing="Opening…" undo pending={open.isPending} error={open.error} onSubmit={() => open.mutate()} onCancel={onDone}>
      <p>{`The term’s ${subject} results are taken down for every class, for parents too, until the head works them out again. Report cards the parents have stay as they are. The others can be made again after that.`}</p>
    </FormCard>
  );
}
