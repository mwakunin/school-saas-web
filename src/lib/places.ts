import type { Me } from "./me";

export type Role = Me["roles"][number];

export interface Place {
  href: string;
  label: string;
  /** Who it is for. The API refuses the rest, whatever is drawn. */
  roles: Role[];
  /** Pages with another address that belong to it. */
  under?: string[];
}

const OFFICE: Role[] = ["admin", "bursar"];
const HEAD: Role[] = ["admin"];
const TEACHING: Role[] = ["admin", "teacher"];
const STAFF: Role[] = ["admin", "bursar", "teacher"];
const PARENTS: Role[] = ["guardian"];

/** Every place in the app, in the order the header lists them. */
export const SECTIONS: { name: string; places: Place[] }[] = [
  {
    name: "Money",
    places: [
      { href: "/", label: "Balances", roles: OFFICE, under: ["/classes"] },
      { href: "/mpesa", label: "M-Pesa", roles: OFFICE },
      { href: "/reminders", label: "Reminders", roles: OFFICE },
      { href: "/fees", label: "Fees", roles: OFFICE },
      { href: "/bills", label: "Raise bills", roles: OFFICE },
    ],
  },
  {
    name: "Learning",
    places: [
      { href: "/marks", label: "Marks", roles: TEACHING },
      { href: "/results", label: "Results", roles: TEACHING },
      { href: "/report-cards", label: "Report cards", roles: TEACHING },
      { href: "/certificates", label: "Certificates", roles: HEAD },
      { href: "/subjects", label: "Subjects", roles: TEACHING },
    ],
  },
  {
    name: "Pupils",
    places: [
      { href: "/pupils", label: "Register", roles: STAFF },
      { href: "/parents", label: "Parents", roles: OFFICE },
      { href: "/import", label: "Add from a sheet", roles: OFFICE },
      { href: "/move-up", label: "Move a class up", roles: OFFICE },
    ],
  },
  {
    name: "School",
    places: [
      { href: "/calendar", label: "Terms and classes", roles: HEAD },
      { href: "/staff", label: "Staff", roles: HEAD },
      { href: "/details", label: "School details", roles: HEAD },
      { href: "/paybill", label: "M-Pesa number", roles: HEAD },
      { href: "/history", label: "History", roles: HEAD },
    ],
  },
  {
    // Last, so that somebody who also works here starts with their work.
    name: "My children",
    places: [{ href: "/children", label: "My children", roles: PARENTS }],
  },
];

const within = (path: string, folder: string) => path === folder || path.startsWith(`${folder}/`);

/** The place a page belongs to, by the longest address that fits. */
export function placeAt(path: string): Place | undefined {
  const fits = SECTIONS.flatMap(section => section.places).flatMap(place =>
    [place.href, ...place.under ?? []].filter(href => href === "/" ? path === "/" : within(path, href)).map(href => ({ place, href })));
  return fits.sort((a, b) => b.href.length - a.href.length)[0]?.place;
}

export const mayOpen = (place: Place, roles: readonly Role[]) => place.roles.some(role => roles.includes(role));

/** The sections somebody has, with only the places in them that are theirs. */
export function sectionsFor(roles: readonly Role[]) {
  return SECTIONS
    .map(section => ({ ...section, places: section.places.filter(place => mayOpen(place, roles)) }))
    .filter(section => section.places.length > 0);
}

/** Where somebody starts. */
export const homeOf = (roles: readonly Role[]) => sectionsFor(roles)[0]?.places[0]?.href;
