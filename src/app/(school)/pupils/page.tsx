"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { ClassChoice } from "@/components/class-choice";
import { Choice } from "@/components/field";
import { PageTitle, Stale, Waiting } from "@/components/page-states";
import { Pages } from "@/components/pages";
import { TextLink } from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { RowName, Table, TableHead, Td, Th, Tr } from "@/components/ui/table";
import { counted } from "@/lib/counted";
import { useIsOffice } from "@/lib/me";
import { classOf } from "@/lib/pupil";
import { fullName, PAGE, register, type Status } from "@/lib/register";
import { classesIn, schoolShape } from "@/lib/school";
import { useKept } from "@/lib/use-kept";

const SHOWN: Record<Status | "all", string> = {
  active: "Here now",
  all: "Everybody, past and present",
  transferred_out: "Moved to another school",
  graduated: "Finished here",
  withdrawn: "Withdrawn",
  deceased: "Died",
};

export default function Register() {
  const q = (useSearchParams().get("q") ?? "").trim();
  // Another search starts afresh, without the choices made about the last one.
  return <Found key={q} q={q} />;
}

function Found({ q }: { q: string }) {
  const office = useIsOffice();
  const shape = useQuery(schoolShape);
  const [streamId, setStream] = useKept("class");
  const [show, setShow] = useKept("show");
  const [from, setFrom] = useKept("from");
  const offset = Number(from) || 0;
  // Somebody looked for by name may have left.
  const status = show && show in SHOWN ? show as Status | "all" : q ? "all" : "active";
  const found = useQuery({ ...register({ q, streamId: streamId || undefined, status, offset }), placeholderData: keepPreviousData });

  const total = found.data?.total ?? 0;
  const title = q ? `Pupils matching “${q}”` : "Register";

  return (
    <>
      <Stale query={found} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <PageTitle>{title}</PageTitle>
          {q && <p><TextLink href="/pupils">See the whole register</TextLink></p>}
        </div>
        {office && !q && <Button asChild><Link href="/pupils/new">Admit a pupil</Link></Button>}
      </div>

      <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
        <ClassChoice
          classes={shape.data ? classesIn(shape.data) : []}
          none="Every class"
          value={streamId ?? ""}
          onChange={(event) => {
            setStream(event.target.value);
            setFrom("");
          }}
        />
        <Choice
          label="Show"
          value={status}
          onChange={(event) => {
            setShow(event.target.value);
            setFrom("");
          }}
        >
          {Object.entries(SHOWN).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </Choice>
      </div>
      {!shape.data && shape.error && (
        <div>
          <p>The classes could not be loaded, so there are none to choose from.</p>
          <Waiting query={shape} />
        </div>
      )}

      {!found.data || (found.isPlaceholderData && total === 0)
        ? <Waiting query={found} />
        : total === 0
          ? <p role="status">{q ? `No pupil matches “${q}”. Try one name on its own, or only the last digits of the admission number.` : "No pupils to show."}</p>
          : (
              <>
                <p role="status">{found.isPlaceholderData ? "Loading…" : counted(total, "pupil", "pupils")}</p>
                {!found.isPlaceholderData && (
                    <Table caption={title}>
                      <TableHead>
                        <Th>Pupil</Th>
                        <Th>Admission number</Th>
                        <Th from="sm">Class</Th>
                      </TableHead>
                      <tbody>
                        {found.data.students.map(student => (
                          <Tr key={student.id}>
                            <RowName>
                              <TextLink href={office ? `/pupils/${student.id}` : `/pupils/${student.id}/record`}>{fullName(student)}</TextLink>
                              <span className="block text-base text-muted-foreground sm:hidden">{classOf(student)}</span>
                            </RowName>
                            <Td>{student.admissionNumber}</Td>
                            <Td from="sm">{classOf(student)}</Td>
                          </Tr>
                        ))}
                      </tbody>
                    </Table>
                )}
                <Pages of={total} each={PAGE} offset={offset} loading={found.isPlaceholderData} onGo={next => setFrom(next ? String(next) : "")} />
              </>
            )}
    </>
  );
}
