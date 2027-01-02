/*
 * Reads values from the address. One that makes no sense is dropped instead of
 * showing an error page. Without zod: every page needs this code first, and
 * zod would be a tenth of what the browser loads before it can show anything.
 */

export const textParam = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

export const choiceParam = <const T extends string>(values: readonly T[], value: unknown): T | undefined =>
  values.find((one) => one === value);

// The rule of `z.uuid()`, which the server checks again.
const UUID =
  /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|0{8}-0{4}-0{4}-0{4}-0{12}|f{8}-f{4}-f{4}-f{4}-f{12})$/;
export const idParam = (value: unknown): string | undefined =>
  typeof value === "string" && UUID.test(value) ? value : undefined;

// The rule of `z.email()`, which the server checks again.
const EMAIL =
  /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;
export const isEmail = (value: string) => EMAIL.test(value);
