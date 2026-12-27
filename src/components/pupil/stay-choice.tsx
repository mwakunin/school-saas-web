import { STAY, type Stay } from "@/lib/school";

const STAYS = Object.keys(STAY) as Stay[];
const SAID = { day: "Day pupil", boarder: "Boarder" } as const;

/** Goes home every day, or lives at the school. Fees differ by it. */
export function StayChoice({ value, onChange }: { value: Stay; onChange: (stay: Stay) => void }) {
  return (
    <fieldset>
      <legend className="mb-1 font-semibold">Day or boarding</legend>
      <div className="flex flex-wrap gap-x-6">
        {STAYS.map(stay => (
          <label key={stay} className="flex min-h-11 items-center gap-3">
            <input type="radio" name="stay" checked={value === stay} onChange={() => onChange(stay)} className="size-5 shrink-0 accent-primary" />
            {SAID[stay]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
