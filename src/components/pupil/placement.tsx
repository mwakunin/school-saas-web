import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { dayAfter, onDay, today } from "@/lib/dates";
import { LEAVING, type Pupil, type Status, useRegisterChanged } from "@/lib/register";
import { schoolShape, type Stay } from "@/lib/school";

import { ClassChoice, classesToJoin } from "../class-choice";
import { Choice, TextField } from "../field";
import { FormCard } from "../form-card";
import { Waiting } from "../page-states";
import { LinkButton } from "../text-link";
import { Button } from "../ui/button";
import { StayChoice } from "./stay-choice";

type Placed = Pupil["enrollments"][number];
type Left = Exclude<Status, "active">;

const stayed = (stay: string) => stay === "boarder" ? "boarder" : "day pupil";
const nameOf = ({ stream }: Placed) => `${stream.gradeLevel.name} ${stream.name}`;

/** The class a child is in and has been in, and how they leave and come back. */
export function Placement({ pupil, office }: { pupil: Pupil; office: boolean }) {
  const [open, setOpen] = useState<"class" | "leaving" | "back" | null>(null);
  const close = () => setOpen(null);
  const here = pupil.status === "active";
  const now = pupil.enrollments.find(one => one.endedOn === null);
  const before = pupil.enrollments.filter(one => one.endedOn !== null).toSorted((a, b) => b.startedOn.localeCompare(a.startedOn));

  return (
    <section aria-labelledby="class" className="space-y-3">
      <h2 id="class">Class</h2>
      {now && (
        <p>
          <span className="font-semibold">{nameOf(now)}</span>
          {`, ${stayed(now.boardingStatus)}, since ${onDay(now.startedOn)}`}
        </p>
      )}
      {!now && here && <p>Not in a class. Until they are, they get no bill and no report card.</p>}
      {!here && (
        <p>
          <span className="font-semibold">{LEAVING[pupil.status as Left] ?? "Left"}</span>
          {pupil.exitedOn && `. Last day ${onDay(pupil.exitedOn)}.`}
        </p>
      )}
      {before.length > 0 && (
        <ul aria-label="Earlier classes" className="text-muted-foreground">
          {before.map(one => (
            <li key={one.id}>{`${nameOf(one)}, ${stayed(one.boardingStatus)}, ${onDay(one.startedOn)} to ${onDay(one.endedOn!)}`}</li>
          ))}
        </ul>
      )}

      {open === "leaving" && <Leaving pupil={pupil} since={now?.startedOn ?? pupil.admittedOn} onDone={close} />}
      {(open === "class" || open === "back") && <Joining pupil={pupil} now={now} onDone={close} />}
      {office && !open && (
        <div className="flex flex-wrap gap-x-5 gap-y-3">
          {here
            ? (
                <>
                  <Button variant="plain" onClick={() => setOpen("class")}>{now ? "Change class or boarding" : "Put in a class"}</Button>
                  <LinkButton className="min-h-11 text-owed hover:text-owed" onClick={() => setOpen("leaving")}>They are leaving</LinkButton>
                </>
              )
            : <Button variant="plain" onClick={() => setOpen("back")}>Take back in</Button>}
        </div>
      )}
    </section>
  );
}

/** Puts a child in a class: their first one, another one, or one to come back to. */
function Joining({ pupil, now, onDone }: { pupil: Pupil; now?: Placed; onDone: () => void }) {
  const shape = useQuery(schoolShape);
  const changed = useRegisterChanged();
  const back = pupil.status !== "active";
  const [streamId, setStream] = useState(now?.streamId ?? "");
  const [boardingStatus, setStay] = useState<Stay>((now ?? pupil.enrollments[0])?.boardingStatus === "boarder" ? "boarder" : "day");
  // They were in a class until the day they left, and cannot be in two on one day.
  const earliest = back && pupil.exitedOn ? dayAfter(pupil.exitedOn) : now ? dayAfter(now.startedOn) : null;
  const [startedOn, setStarted] = useState(() => earliest && earliest > today() ? earliest : today());

  const save = useMutation({
    mutationFn: () => {
      const params = { path: { id: pupil.id } };
      const enrollment = { streamId, boardingStatus, startedOn };
      return back
        ? answer(api.POST("/students/{id}/readmit", { params, body: { enrollment } }))
        : answer(api.POST("/students/{id}/enrollments", { params, body: enrollment }));
    },
    onSuccess: onDone,
    onSettled: changed,
  });

  if (!shape.data)
    return <Waiting query={shape} />;

  const same = streamId === now?.streamId && boardingStatus === now.boardingStatus;
  const classProblem = !streamId ? "Choose the class." : same ? "They are in this class already. Choose another, or change day or boarding." : null;
  const dateProblem = !startedOn
    ? "Choose the day."
    : earliest && startedOn < earliest
      ? back ? `Their last day was ${onDay(pupil.exitedOn!)}. Choose a later one.` : `They joined the class they are in on ${onDay(now!.startedOn)}. Choose a later day.`
      : null;

  return (
    <FormCard
      title={back ? `Take ${pupil.givenName} back in` : now ? "Change class or boarding" : "Put in a class"}
      action={back ? "Take back in" : "Save"}
      pending={save.isPending}
      ready={!classProblem && !dateProblem}
      error={save.error}
      unsure="Look at the class above first. If it is the new one, this was done."
      onSubmit={() => save.mutate()}
      onCancel={onDone}
    >
      {tried => (
        <>
          <ClassChoice classes={classesToJoin(shape.data)} none="Choose" value={streamId} onChange={e => setStream(e.target.value)} problem={tried && classProblem} />
          <StayChoice value={boardingStatus} onChange={setStay} />
          <TextField
            label={now ? "From" : "First day"}
            type="date"
            hint={now && "Marks before this day stay with the class they are in now"}
            value={startedOn}
            onChange={e => setStarted(e.target.value)}
            problem={tried && dateProblem}
          />
          {now && <p className="text-muted-foreground">A bill that has been raised stays as it is. Change it on their account if the fees differ.</p>}
        </>
      )}
    </FormCard>
  );
}

function Leaving({ pupil, since, onDone }: { pupil: Pupil; since: string; onDone: () => void }) {
  const changed = useRegisterChanged();
  const [status, setStatus] = useState<Left | "">("");
  const [exitedOn, setExited] = useState(today);
  const save = useMutation({
    mutationFn: (left: Left) => answer(api.POST("/students/{id}/exit", { params: { path: { id: pupil.id } }, body: { status: left, exitedOn } })),
    onSuccess: onDone,
    onSettled: changed,
  });
  const dateProblem = !exitedOn ? "Choose the day." : exitedOn < since ? `They were in their class from ${onDay(since)}. Choose a later day.` : null;

  return (
    <FormCard
      title={`${pupil.givenName} is leaving`}
      action="Record it"
      undo
      pending={save.isPending}
      ready={Boolean(status) && !dateProblem}
      error={save.error}
      onSubmit={() => status && save.mutate(status)}
      onCancel={onDone}
    >
      {tried => (
        <>
          <p>They come off their class list and get no more bills. Their record, marks and account stay, and so does anything they owe.</p>
          <Choice label="Why" value={status} onChange={e => setStatus(e.target.value as Left | "")} problem={tried && !status && "Choose the reason."}>
            <option value="">Choose</option>
            {Object.entries(LEAVING).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </Choice>
          <TextField label="Last day" type="date" value={exitedOn} onChange={e => setExited(e.target.value)} problem={tried && dateProblem} />
        </>
      )}
    </FormCard>
  );
}
