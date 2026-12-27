"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { ClassChoice } from "@/components/class-choice";
import { TextBox } from "@/components/field";
import { FormCard } from "@/components/form-card";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Refusals } from "@/components/refusals";
import { PlainLink, TextLink } from "@/components/text-link";
import { TickList } from "@/components/tick-list";
import { Alert } from "@/components/ui/alert";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { answer } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import { type Certificate, certificateFile, certificatesIn, type Finishing, finishingClasses, useCertificatesChanged } from "@/lib/certificates";
import { counted } from "@/lib/counted";
import { onDay, today } from "@/lib/dates";
import { type OnRoll, rollOf } from "@/lib/marks";
import { oneByOne, type Refused } from "@/lib/one-by-one";
import { fullName } from "@/lib/register";
import { resultsIn } from "@/lib/results";
import { schoolShape, type SchoolShape } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

export default function Certificates() {
  const shape = useQuery(schoolShape);
  return (
    <>
      <div className="space-y-1">
        <PageTitle>Certificates</PageTitle>
        <p className="max-w-prose text-muted-foreground">
          For pupils who have finished Grade 6 and go on to junior school, or Grade 9 and go on to senior school.
        </p>
      </div>
      {shape.data ? <Choose shape={shape.data} /> : <Waiting query={shape} />}
    </>
  );
}

function Choose({ shape }: { shape: SchoolShape }) {
  const [asked, setClass] = useKept("class");
  const all = finishingClasses(shape);
  const ended = all.filter(({ term }) => term.endsOn <= today());
  const next = all.filter(({ term }) => term.endsOn > today()).at(-1)?.term;
  const chosen = ended.find(({ of }) => of.id === asked) ?? ended[0];
  return (
    <>
      {chosen && (
        <div className="max-w-sm">
          <ClassChoice classes={ended.map(({ of }) => ({ ...of, name: `${of.name}, ${of.year}` }))} value={chosen.of.id} onChange={event => setClass(event.target.value)} />
        </div>
      )}
      {next && <p>{`${next.name} ends on ${onDay(next.endsOn)}. Certificates for its classes can be issued from that day.`}</p>}
      {all.length === 0 && <p>They can be issued once Grade 6 or Grade 9 has a class, and a third term.</p>}
      {chosen && <InClass key={chosen.of.id} {...chosen} />}
    </>
  );
}

/** Somebody who left before the end did not finish the year here. */
const leftEarly = (pupil: OnRoll, { term }: Pick<Finishing, "term">) => pupil.endedOn !== null && pupil.endedOn < term.endsOn;

function InClass({ of, term }: Finishing) {
  const roll = useQuery(rollOf(of.id, term.id));
  const results = useQuery(resultsIn(term.id, { streamId: of.id }));
  const issued = useQuery(certificatesIn(term.id));
  const [done, setDone] = useState<{ issued: number; left: Refused<OnRoll>[] } | null>(null);

  const waiting = [roll, results, issued].find(query => !query.data);
  if (waiting)
    return <Waiting query={waiting} />;

  const certificateOf = new Map(issued.data!.map(one => [one.enrollmentId, one]));
  const has = new Set(results.data!.map(one => one.enrollmentId));
  const without = roll.data!.filter(pupil => !certificateOf.has(pupil.enrollmentId));
  const ready = without.filter(pupil => has.has(pupil.enrollmentId));
  const none = without.filter(pupil => !has.has(pupil.enrollmentId));
  const have = roll.data!.flatMap((pupil) => {
    const certificate = certificateOf.get(pupil.enrollmentId);
    return certificate ? [{ pupil, certificate }] : [];
  });

  return (
    <>
      <Stale query={[issued, results, roll]} />
      {done && done.issued > 0 && <Alert variant="done" role="status">{`${counted(done.issued, "certificate", "certificates")} issued.`}</Alert>}
      <Refusals of={done?.left ?? []} undone={["certificate was not issued", "certificates were not issued"]} nameOf={fullName} hrefOf={pupil => `/pupils/${pupil.studentId}/results`} />
      {roll.data!.length === 0 && <p role="status">{`Nobody was in ${of.name} in ${term.name}.`}</p>}
      {none.length > 0 && (
        <p>
          {none.length === roll.data!.length
            ? `The results of ${of.name} for ${term.name} are not worked out yet, and a certificate is made from them. `
            : `No results for ${term.name}, so no certificate: ${none.map(fullName).join(", ")}. `}
          <TextLink href={`/results?term=${term.id}&class=${of.id}`}>Go to the results</TextLink>
        </p>
      )}
      {ready.length > 0 && <Issue of={of} term={term} ready={ready} onDone={setDone} />}
      {have.length > 0 && <Issued of={of} term={term} rows={have} />}
    </>
  );
}

function Issue({ of, term, ready, onDone }: Finishing & { ready: OnRoll[]; onDone: (done: { issued: number; left: Refused<OnRoll>[] }) => void }) {
  const changed = useCertificatesChanged();
  /** Whom somebody has ticked or left out by hand. For the rest, also those whose results come later, it goes by whether they stayed. */
  const [picked, setPicked] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [comment, setComment] = useState("");
  const [count, setCount] = useState(0);
  const soFar = useRef<{ count: number; left: Refused<OnRoll>[] }>({ count: 0, left: [] });
  const out = new Set(ready.filter(pupil => !(picked.get(pupil.enrollmentId) ?? !leftEarly(pupil, { term }))).map(pupil => pupil.enrollmentId));
  const going = ready.filter(pupil => !out.has(pupil.enrollmentId));

  const issue = useMutation({
    mutationFn: () => oneByOne(going, ({ enrollmentId }) => answer(api.POST("/transition-certificates", {
      body: { enrollmentId, termId: term.id, headComment: comment.trim() || undefined },
    })), (count, left) => {
      soFar.current = { count, left };
      setCount(count);
    }),
    // Also after it stopped half way: those it got to have theirs, or were refused.
    onSettled: () => {
      const { count, left } = soFar.current;
      onDone({ issued: count - left.length, left });
      return changed();
    },
  });

  return (
    <FormCard
      title={`${of.name}, ${of.year}`}
      action={`Issue ${counted(going.length, "certificate", "certificates")}`}
      doing={`Issuing ${Math.min(count + 1, going.length)} of ${going.length}…`}
      pending={issue.isPending}
      ready={going.length > 0}
      error={issue.error}
      unsure="The last one it tried may be issued already. The list below shows who has theirs."
      onSubmit={() => {
        soFar.current = { count: 0, left: [] };
        setCount(0);
        issue.mutate();
      }}
    >
      {tried => (
        <>
          <p>
            <strong>A certificate never changes once it is issued</strong>
            {`, and a pupil gets only one for Grade ${of.gradeLevel.sequence}. It carries their results of ${term.name}, so look at those first.`}
          </p>
          <TickList
            legend="Who has finished"
            all={ready}
            idOf={pupil => pupil.enrollmentId}
            labelOf={pupil => `${fullName(pupil)}, ${pupil.admissionNumber}`}
            hintOf={pupil => leftEarly(pupil, { term }) ? `Left the class on ${onDay(pupil.endedOn!)}` : undefined}
            out={out}
            onChange={next => setPicked(new Map([...picked, ...ready.map(({ enrollmentId }) => [enrollmentId, !next.has(enrollmentId)] as const)]))}
            disabled={issue.isPending}
            tried={tried}
          />
          <TextBox
            label="Your comment, if any"
            hint="The same one is printed on each. For a comment of their own, tick one pupil at a time."
            maxLength={2000}
            disabled={issue.isPending}
            value={comment}
            onChange={event => setComment(event.target.value)}
          />
        </>
      )}
    </FormCard>
  );
}

function Issued({ of, term, rows }: Finishing & { rows: { pupil: OnRoll; certificate: Certificate }[] }) {
  return (
    <section aria-label="Issued" className="space-y-2">
      <h2>Issued</h2>
      <Table caption={`Certificates of ${of.name}, ${term.year}`} className="max-w-2xl">
        <TableHead>
          <Th>Pupil</Th>
          <Th from="sm">Issued on</Th>
          <Th>Certificate</Th>
        </TableHead>
        <tbody>
          {rows.map(({ pupil, certificate }) => (
            <Tr key={certificate.id}>
              <RowName><TextLink href={`/pupils/${pupil.studentId}/results`}>{fullName(pupil)}</TextLink></RowName>
              <Td from="sm">{onDay(certificate.issuedAt)}</Td>
              <Td>
                <PlainLink href={certificateFile(certificate.id)} target="_blank">
                  Print
                  <span className="sr-only">{` the certificate of ${fullName(pupil)}`}</span>
                </PlainLink>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </section>
  );
}
