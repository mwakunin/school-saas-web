import { useId } from "react";

import { TextField, Tick } from "../field";

/** What an adult is to a child, and what the school lets them do. */
export interface Link {
  relationship: string;
  isPrimary: boolean;
  receivesInvoices: boolean;
  canCollect: boolean;
}

const USUAL = ["Mother", "Father", "Grandmother", "Grandfather", "Aunt", "Uncle", "Sister", "Brother", "Guardian"];

export function LinkFields({ link, set }: { link: Link; set: (change: Partial<Link>) => void }) {
  const list = useId();
  return (
    <>
      <TextField
        label="What they are to the child"
        list={list}
        autoComplete="off"
        maxLength={50}
        value={link.relationship}
        onChange={e => set({ relationship: e.target.value })}
      />
      <datalist id={list}>
        {USUAL.map(one => <option key={one} value={one} />)}
      </datalist>
      <fieldset>
        <legend className="mb-1 font-semibold">What they do</legend>
        <Tick label="The first to call and to text" checked={link.isPrimary} onChange={e => set({ isPrimary: e.target.checked })} />
        <Tick label="Gets the bills and fee reminders" checked={link.receivesInvoices} onChange={e => set({ receivesInvoices: e.target.checked })} />
        <Tick label="May collect the child from school" checked={link.canCollect} onChange={e => set({ canCollect: e.target.checked })} />
      </fieldset>
    </>
  );
}

export const linkToSend = ({ relationship, ...may }: Link) => ({ ...may, relationship: relationship.trim() || null });
