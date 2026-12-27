/** +254712345678 as "0712 345 678", which is how it is read out, and kept on one line. Anything else is left as it is. */
export function phone(number: string): string {
  const local = /^\+?254(\d{3})(\d{3})(\d{3})$/.exec(number);
  return local ? `0${local[1]}\u00A0${local[2]}\u00A0${local[3]}` : number;
}

/** Whether something typed is a Kenyan mobile number, the way the API reads it. */
export function kenyanMobile(typed: string): boolean {
  return /^(?:\+?254|0)?[17]\d{8}$/.test(typed.replace(/[\s\-()./]/g, ""));
}
