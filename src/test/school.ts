import type { Listed, Pupil } from "@/lib/register";

/** A small school to stand behind a page: this year and next, two grades, and who is in them. */
export const YEAR = { id: "y26", schoolId: "s", year: 2026, isCurrent: true };
export const NEXT_YEAR = { id: "y27", schoolId: "s", year: 2027, isCurrent: false };

const grade = (sequence: number) => ({ id: `g${sequence}`, schoolId: "s", name: `Grade ${sequence}`, sequence, phase: sequence > 6 ? "junior" : "primary" });

export const stream = (id: string, sequence: number, name: string, academicYearId = YEAR.id) => {
  const { schoolId, ...gradeLevel } = grade(sequence);
  return { id, schoolId, gradeLevelId: gradeLevel.id, academicYearId, name, classTeacherId: null, gradeLevel };
};

export const term = (number: number, over: object = {}) => ({
  id: `t${number}`,
  schoolId: "s",
  academicYearId: YEAR.id,
  number,
  startsOn: `2026-0${number * 4 - 3}-05`,
  endsOn: `2026-0${number * 4 - 3}-28`,
  isCurrent: number === 1,
  resultsClearedAt: null,
  ...over,
});

const list = (body: unknown[]) => ({ status: 200, body });

/** What the pages ask for to know the school's years, terms, grades and classes. */
export const schoolAnswers = ({ years = [YEAR], terms = [term(1)], grades = [grade(4), grade(5)], streams = [stream("4b", 4, "Blue"), stream("4g", 4, "Green"), stream("5b", 5, "Blue")] } = {}) => ({
  "GET /academic-years": list(years),
  "GET /terms": list(terms),
  "GET /grade-levels": list(grades),
  "GET /streams": list(streams),
});

/** A smaller one in its third term: Grade 1 Blue and Grade 2 East. */
export const shape = schoolAnswers({
  terms: [
    term(1, { startsOn: "2026-01-05", endsOn: "2026-04-03", isCurrent: false }),
    term(2, { startsOn: "2026-04-27", endsOn: "2026-07-31" }),
    term(3, { startsOn: "2026-08-24", endsOn: "2026-10-30", isCurrent: true }),
  ],
  grades: [grade(1), grade(2)],
  streams: [stream("c2", 2, "East"), stream("c1", 1, "Blue")],
});

/** Who is signed in. */
export const signedIn = (...roles: string[]) => ({
  "GET /me": { status: 200, body: { userId: "me", name: "Me", email: "me@school.test", roles, school: { id: "s", name: "St Mary’s", subdomain: "st", status: "active" } } },
});

const blue = { id: "4b", name: "Blue", gradeLevel: { id: "g4", name: "Grade 4", sequence: 4, phase: "primary" } };

export const pupil: Pupil = {
  id: "amina",
  schoolId: "s",
  admissionNumber: "2024/007",
  upiNumber: null,
  birthCertNumber: null,
  givenName: "Amina",
  middleNames: null,
  familyName: "Hassan",
  preferredName: null,
  dateOfBirth: "2016-03-09",
  sex: "female",
  photoUrl: null,
  userId: null,
  status: "active",
  admittedOn: "2024-01-08",
  exitedOn: null,
  previousSchool: null,
  currentEnrollment: { id: "e", streamId: "4b", boardingStatus: "day", startedOn: "2026-01-05", stream: blue },
  enrollments: [{ id: "e", schoolId: "s", studentId: "amina", streamId: "4b", boardingStatus: "day", startedOn: "2026-01-05", endedOn: null, stream: blue }],
  guardians: [],
};

/** Somebody in the same class, as a row of the register. */
export const listed = (id: string, givenName: string): Listed => ({ ...pupil, id, givenName });
