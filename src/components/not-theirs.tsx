import { TextLink } from "./text-link";

/** In place of a child who is not, or no longer, one of theirs. */
export function NotTheirs() {
  return (
    <p>
      {"This is not one of your children. "}
      <TextLink href="/children">See your children</TextLink>
    </p>
  );
}
