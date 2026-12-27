"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useState } from "react";

import { Field, FIELD } from "@/components/field";
import { PageTitle, Problem } from "@/components/page-states";
import { TextLink } from "@/components/text-link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Table, TableHead, Td, Th } from "@/components/ui/table";
import { answer, NoAnswer, Refusal } from "@/lib/api/answer";
import { api } from "@/lib/api/client";
import type { paths } from "@/lib/api/schema";
import { counted } from "@/lib/counted";
import { COLUMNS, NEEDED, sheetText } from "@/lib/sheet";

type Result = paths["/students/import"]["post"]["responses"][200]["content"]["application/json"];
type Row = Result["problems"][number];

const SAMPLE = `data:text/csv;charset=utf-8,${encodeURIComponent(`${COLUMNS.join(",")}\r\n`)}`;

export default function AddPupils() {
  const client = useQueryClient();
  const [file, setFile] = useState<{ name: string; csv: string } | null>(null);

  const check = useMutation({
    mutationFn: (csv: string) => answer(api.POST("/students/import", { body: { csv, dryRun: true } })),
  });
  const load = useMutation({
    mutationFn: (csv: string) => answer(api.POST("/students/import", { body: { csv, dryRun: false } })),
    // Looking again settles it: pupils that were loaded are now on the register, and say so.
    onError: (error, csv) => (error instanceof NoAnswer || outOfDate(error)) && check.mutate(csv),
    // After no answer too, since the pupils may be there.
    onSettled: () => void client.invalidateQueries(),
  });

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const chosen = input.files?.[0];
    if (!chosen)
      return;
    // The sheet before goes first, so that it cannot be loaded while this one is read.
    load.reset();
    check.reset();
    setFile(null);
    const csv = sheetText(await chosen.arrayBuffer());
    // So the same file, corrected and saved, can be chosen again.
    input.value = "";
    setFile({ name: chosen.name, csv });
    check.mutate(csv);
  };

  if (load.data) {
    return (
      <>
        <PageTitle tab="Add pupils">{`${counted(load.data.students, "pupil is", "pupils are")} on the register`}</PageTitle>
        <Classes classes={load.data.classes} />
        <p><TextLink href="/">See the balances</TextLink></p>
      </>
    );
  }

  const found = check.data;
  const mayBeLoaded = load.error instanceof NoAnswer;

  return (
    <>
      <div className="max-w-2xl space-y-3">
        <PageTitle>Add pupils</PageTitle>
        <p>
          Put your pupils in a spreadsheet, one on each row, and save it as CSV. The first row names the columns. These
          five are needed; the rest can be left out or left blank.
        </p>
        <ul className="flex flex-wrap gap-2">
          {NEEDED.map(column => <li key={column} className="bg-muted px-2 py-0.5">{column}</li>)}
        </ul>
        <p>
          <a href={SAMPLE} download="pupils.csv" className="font-semibold text-primary underline underline-offset-2">Download an empty sheet with every column</a>
        </p>
        <Field label="Your sheet" hint="A CSV file. Nothing is saved until you have seen what is in it.">
          {props => <input {...props} type="file" accept=".csv,text/csv" onChange={choose} disabled={check.isPending || load.isPending} className={FIELD} />}
        </Field>
      </div>

      {check.isPending && <p role="status">{`Checking ${file?.name}…`}</p>}
      {mayBeLoaded
        ? (
            <Alert variant="problem" role="alert">
              There was no answer, so the pupils may or may not be loaded. Checking the sheet again tells you which: if it
              says all of them are already on the register, the sheet was loaded, and there is nothing to correct. If it
              says so of only some, somebody else added those, and the sheet was not loaded.
            </Alert>
          )
        : outOfDate(load.error)
          ? (
              <Alert variant="problem" role="alert">
                Nothing was loaded, because the register changed after this sheet was checked. It has been checked again.
              </Alert>
            )
          : <Problem error={load.error} />}
      <Problem error={check.error} />
      {check.error && file && <Button variant="plain" onClick={() => check.mutate(file.csv)}>Check it again</Button>}

      {found && file && (
        <section aria-label="What is in the sheet" className="space-y-5">
          {found.problems.length > 0
            ? (
                <>
                  <div role="status">
                    <h2 className="text-owed">
                      {mayBeLoaded
                        ? `What ${file.name} says now`
                        : `${counted(found.problems.length, "thing", "things")} to put right in ${file.name}`}
                    </h2>
                  </div>
                  {!mayBeLoaded && <p>Nothing has been loaded. Correct these in the sheet, save it, and choose it again.</p>}
                  <Rows rows={found.problems} caption={mayBeLoaded ? "What was found" : "What to put right"} />
                </>
              )
            : (
                <>
                  <div role="status">
                    <h2>{`${file.name} is ready: ${counted(found.students, "pupil", "pupils")}`}</h2>
                  </div>
                  <p>
                    {`${counted(found.boarders, "boarder", "boarders")}. ${counted(found.guardians.added, "new parent", "new parents")}, and ${found.guardians.alreadyHere} already on file.`}
                  </p>
                  <Classes classes={found.classes} />
                </>
              )}
          {found.warnings.length > 0 && (
            <>
              <h2>{`${counted(found.warnings.length, "thing", "things")} to look at`}</h2>
              <p>These do not stop the sheet being loaded.</p>
              <Rows rows={found.warnings} caption="Worth looking at" />
            </>
          )}
          {found.problems.length === 0 && (
            <Button onClick={() => load.mutate(file.csv)} busy={load.isPending && "Loading…"}>
              {`Load ${counted(found.students, "pupil", "pupils")}`}
            </Button>
          )}
        </section>
      )}
    </>
  );
}

/** The sheet was fine when it was checked and is refused now, so somebody changed the register in between. */
const outOfDate = (error: unknown) => error instanceof Refusal && (error.status === 409 || error.status === 422);

function Classes({ classes }: { classes: Result["classes"] }) {
  return (
    <ul className="columns-2 sm:columns-3">
      {classes.map(c => <li key={c.name}>{`${c.name}: ${c.students}`}</li>)}
    </ul>
  );
}

/** Row numbers are the spreadsheet's own, so they can be found by them. */
function Rows({ rows, caption }: { rows: Row[]; caption: string }) {
  const shown = rows.slice(0, 100);
  return (
    <>
      <Table caption={caption} className="max-w-4xl">
        <TableHead>
          <Th>Row</Th>
          <Th>Column</Th>
          <Th>What was found</Th>
        </TableHead>
        <tbody>
          {shown.map((row, index) => (
            <tr key={index}>
              <Td>{row.row}</Td>
              <Td>{row.column}</Td>
              <Td>{row.message}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
      {rows.length > shown.length && <p>{`And ${rows.length - shown.length} more.`}</p>}
    </>
  );
}
