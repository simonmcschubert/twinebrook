import { expect, it } from "vitest";
import { z } from "zod";
import { choiceParam, idParam, isEmail, textParam } from "./search";

it("keeps what makes sense in the address and drops the rest", () => {
  expect(textParam("a@example.org")).toBe("a@example.org");
  expect(textParam(2026)).toBeUndefined();
  expect(choiceParam(["intro", "review"], "review")).toBe("review");
  expect(choiceParam(["intro", "review"], "other")).toBeUndefined();
  expect(choiceParam(["intro", "review"], undefined)).toBeUndefined();
  const id = "0b0f6a0e-3c1d-4f43-9a53-0d6d6c7d1a11";
  expect(idParam(id)).toBe(id);
  expect(idParam(`${id}0`)).toBeUndefined();
  expect(idParam({ id })).toBeUndefined();
});

it.each([
  "name@example.org",
  "first.last+tag@mail.example.org",
  "o'neil@example.org",
  "name@example",
  "name@@example.org",
  ".name@example.org",
  "na..me@example.org",
  "name@-example.org",
  "name example@example.org",
  "ä@example.org",
  "name@example.o",
  "",
])("judges %j like the server", (value) => {
  expect(isEmail(value)).toBe(z.email().safeParse(value).success);
});

it.each([
  "0b0f6a0e-3c1d-4f43-9a53-0d6d6c7d1a11",
  "0B0F6A0E-3C1D-4F43-9A53-0D6D6C7D1A11",
  "11111111-1111-1111-1111-111111111111",
  "00000000-0000-0000-0000-000000000000",
  "ffffffff-ffff-ffff-ffff-ffffffffffff",
  "FFFFFFFF-FFFF-FFFF-FFFF-FFFFFFFFFFFF",
  "0b0f6a0e3c1d4f439a530d6d6c7d1a11",
])("judges the id %s like the server", (value) => {
  expect(idParam(value) !== undefined).toBe(z.uuid().safeParse(value).success);
});
