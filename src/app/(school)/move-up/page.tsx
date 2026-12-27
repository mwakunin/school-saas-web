"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { ClassChoice } from "@/components/class-choice";
import { TextField, Tick } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { counted } from "@/lib/counted";
import { onDay, today } from "@/lib/dates";
import { useIsHead } from "@/lib/me";
import { type Left, moveUp, nextClasses } from "@/lib/move-up";
import { fullName, inClass, type Listed, useRegisterChanged } from "@/lib/register";
import { type SchoolClass, schoolShape, type SchoolShape } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function MoveUp() {
  const shape = useQuery(schoolShape);
  return (
    <>
      <div className="space-y-1">
        <PageTitle>Move a class up</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          For the start of a year. Everybody in a class goes into their next one together, and their marks and bills stay with the class they were in.
        </p>
      </div>
      {shape.data ? <Choose shape={shape.data} /> : <Waiting query={shape} />}
    </>
  );
}

function Choose({ shape }: { shape: SchoolShape }) {
  const [asked, setFrom] = useKept("class");
  const from = shape.classes.find(one => one.id === asked);
  const pupils = useQuery(inClass(from?.id ?? ""));
  const [done, setDone] = useState<{ moved: number; to: string; left: Left[] } | null>(null);

  return (
    <>
      <div className="max-w-sm">
        <ClassChoice
          label="Which class"
          classes={shape.classes}
          none="Choose"
          value={from?.id ?? ""}
          onChange={(event) => {
            setFrom(event.target.value);
            setDone(null);
          }}
        />
      </div>
      {done && <Outcome {...done} />}
      <Stale query={pupils} />
      {from && (!pupils.data
        ? <Waiting query={pupils} />
        : pupils.data.length === 0
          ? !done?.moved && <p role="status">{`Nobody is in ${from.name}, ${from.year} now.`}</p>
          : <Going key={from.id} from={from} pupils={pupils.data} shape={shape} onDone={setDone} />)}
    </>
  );
}

function Outcome({ moved, to, left }: { moved: number; to: string; left: Left[] }) {
  return (
    <>
      {moved > 0 && <Alert variant="done" role="status">{`${counted(moved, "pupil", "pupils")} ${to}.`}</Alert>}
      {left.length > 0 && (
        <Alert variant="problem" role="alert">
          <p>{`${counted(left.length, "pupil was", "pupils were")} not moved:`}</p>
          <ul>
            {left.map(({ pupil, why }) => (
              <li key={pupil.id}>
                <TextLink href={`/pupils/${pupil.id}/record`}>{fullName(pupil)}</TextLink>
                {`: ${why}`}
              </li>
            ))}
          </ul>
        </Alert>
      )}
    </>
  );
}

const FINISHED = "finished";

function Going({ from, pupils, shape, onDone }: {
  from: SchoolClass;
  pupils: Listed[];
  shape: SchoolShape;
  onDone: (done: { moved: number; to: string; left: Left[] }) => void;
}) {
  const head = useIsHead();
  const changed = useRegisterChanged();
  const last = from.gradeLevel.sequence === shape.grades.at(-1)?.sequence;
  const next = nextClasses(from, shape.classes);
  const [chosen, setChosen] = useState(last ? FINISHED : next[0]?.id ?? "");
  const [staying, setStaying] = useState<ReadonlySet<string>>(new Set());
  const [count, setCount] = useState(0);
  const soFar = useRef<{ count: number; left: Left[] }>({ count: 0, left: [] });
  const target = shape.classes.find(one => one.id === chosen);
  const finished = chosen === FINISHED;

  // The first day of the year they go into, and the last of the one they finish.
  const ofYear = (year?: number) => shape.terms.filter(term => term.year === year);
  const suggested = finished ? ofYear(from.year)[0]?.endsOn : ofYear(target?.year).at(-1)?.startsOn;
  const [typedDay, setDay] = useState<string | null>(null);
  const on = typedDay ?? suggested ?? today();

  const going = pupils.filter(pupil => !staying.has(pupil.id));
  const move = useMutation({
    mutationFn: () => moveUp({
      pupils: going,
      goal: finished ? { finished: true } : { into: chosen },
      on,
      onEach: (count, left) => {
        soFar.current = { count, left };
        setCount(count);
      },
    }),
    // Also after it stopped half way: those it got to were moved or refused all the same.
    onSettled: () => {
      const { count, left } = soFar.current;
      onDone({ moved: count - left.length, to: finished ? "finished here" : `moved into ${target!.name}, ${target!.year}`, left });
      return changed();
    },
  });

  if (!last && next.length === 0) {
    return (
      <Alert variant="plain">
        {`There is no class after Grade ${from.gradeLevel.sequence} in a later year yet. `}
        {head
          ? (
              <>
                {"Add the year and its classes under "}
                <TextLink href="/calendar">Terms and classes</TextLink>
                {" first."}
              </>
            )
          : "Ask the head to add the year and its classes first."}
      </Alert>
    );
  }

  const dayProblem = on ? null : "Choose the day.";
  const pickProblem = going.length > 0 ? null : "Tick at least one pupil.";

  return (
    <FormCard
      title={`${from.name}, ${from.year}`}
      action={finished ? `Record that ${counted(going.length, "pupil has", "pupils have")} finished` : `Move ${counted(going.length, "pupil", "pupils")}`}
      doing={`${finished ? "Recording" : "Moving"} ${Math.min(count + 1, going.length)} of ${going.length}…`}
      pending={move.isPending}
      ready={!dayProblem && !pickProblem}
      error={move.error}
      unsure="The last pupil it tried may be done already. The list below shows who is left."
      onSubmit={() => {
        soFar.current = { count: 0, left: [] };
        setCount(0);
        move.mutate();
      }}
    >
      {tried => (
        <>
          {last
            ? (
                <p>
                  {`Grade ${from.gradeLevel.sequence} is the last grade here, so these pupils finish. If they are to get certificates, `}
                  <TextLink href="/certificates">issue them</TextLink>
                  {" first."}
                </p>
              )
            : <ClassChoice label="Into" classes={next} value={chosen} disabled={move.isPending} onChange={e => setChosen(e.target.value)} />}
          <TextField
            label={finished ? "Last day here" : "First day in the new class"}
            type="date"
            value={on}
            disabled={move.isPending}
            onChange={e => setDay(e.target.value)}
            problem={tried && dayProblem}
          />
          {!finished && on > today() && <p className="text-muted-foreground">{`They are listed in the new class from now, although it starts on ${onDay(on)}.`}</p>}
          <fieldset disabled={move.isPending}>
            <legend className="mb-1 font-semibold">{finished ? "Who is finishing" : "Who is going"}</legend>
            <p className="text-base text-muted-foreground">Untick whoever is not. They stay where they are.</p>
            {pupils.map(pupil => (
              <Tick
                key={pupil.id}
                label={`${fullName(pupil)}, ${pupil.admissionNumber}`}
                checked={!staying.has(pupil.id)}
                onChange={(event) => {
                  const next = new Set(staying);
                  if (event.target.checked)
                    next.delete(pupil.id);
                  else
                    next.add(pupil.id);
                  setStaying(next);
                }}
              />
            ))}
            {tried && pickProblem && <p className="font-semibold text-owed">{pickProblem}</p>}
          </fieldset>
        </>
      )}
    </FormCard>
  );
}
