/*
 * Answers that a built app asked for before its code had loaded
 * (build/fast-start.ts). In development there are none.
 */
declare global {
  interface Window {
    earlyRequests?: Map<string, Promise<Response | undefined>>;
  }
}

// Tells an early script that comes after the app that it is too late.
window.earlyRequests ??= new Map();

/** Older answers are asked for again. */
const MAX_AGE_MS = 30_000;

/** The answer to a request made early, once; undefined without one, or if it failed on the way. */
export async function takeEarly(url: string): Promise<Response | undefined> {
  const early = window.earlyRequests;
  const request = early?.get(url);
  if (!early || !request) return undefined;
  early.delete(url);
  if (performance.now() > MAX_AGE_MS) return undefined;
  const response = await request;
  // The next answer may already be for someone else.
  if (!response?.ok) early.clear();
  return response;
}

/** After a change, answers from before it are out of date; after a 401 they may be of someone else. */
export const forgetEarly = () => window.earlyRequests?.clear();
