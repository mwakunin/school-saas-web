/**
 * Puts the keyboard on the first field that needs putting right. Without it,
 * somebody on a phone presses the button and sees nothing happen, because the
 * field that complains is above the screen.
 */
export function toFirstProblem(within: HTMLElement | null) {
  const from = document.activeElement;
  // By the next frame the fields that were just checked say what is wrong with them.
  requestAnimationFrame(() => {
    // Unless somebody was quicker, and is typing in one already.
    if (document.activeElement === from || document.activeElement === document.body)
      within?.querySelector<HTMLElement>("[aria-invalid]")?.focus();
  });
}
