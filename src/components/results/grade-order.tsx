import { useQuery } from "@tanstack/react-query";

import { orderOf, outOf100 } from "@/lib/results";
import type { Grade, Term } from "@/lib/school";

import { Stale, Waiting } from "../page-states";
import { TextLink } from "../text-link";
import { RowName, Table, TableHead, Td, Th, Tr } from "../ui/table";

/** A whole grade in order, its classes together. */
export function GradeOrder({ term, grade }: { term: Term; grade: Grade }) {
  const order = useQuery(orderOf(term.id, { gradeLevelId: grade.id }));
  if (!order.data)
    return <Waiting query={order} />;
  if (order.data.length === 0) {
    return (
      <>
        <Stale query={order} />
        <p role="status">{`There are no marks for ${grade.name} in the results of ${term.name}.`}</p>
      </>
    );
  }
  return (
    <>
      <Stale query={order} />
      <Table caption={`${grade.name} in order, ${term.name}`} className="max-w-3xl">
        <TableHead>
          <Th figure>Place</Th>
          <Th>Pupil</Th>
          <Th>Class</Th>
          <Th figure from="sm">Subjects</Th>
          <Th figure>Average</Th>
        </TableHead>
        <tbody>
          {order.data.map(row => (
            <Tr key={row.enrollmentId}>
              <Td figure>{row.position}</Td>
              <RowName>
                <TextLink href={`/pupils/${row.studentId}/results`}>{row.name}</TextLink>
              </RowName>
              <Td>{row.streamName}</Td>
              <Td figure from="sm">{row.learningAreas}</Td>
              <Td figure>{outOf100(row.overallMean)}</Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </>
  );
}
