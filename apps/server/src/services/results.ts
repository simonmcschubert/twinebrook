import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import { DIMENSIONS, type Dimension } from "@membership/shared/dimensions";
import { MIN_PEERS, scoresOf, type DimensionScores, type RoundResults } from "@membership/shared/scoring";
import type { ClosedRound, DimensionDetail, Results } from "@membership/shared/api/member";
import { audit, type LogActor } from "../core/audit";
import { today } from "../core/dates";
import type { DbOrTx, Tx } from "../db/client";
import { organizations, rounds } from "../db/schema";
import { notFound } from "../http/errors";
import { experimentCards, withoutState } from "./experiments";
import { isActive } from "./organizations";
import { answersOf } from "./rounds";

type Closed = { id: string; number: number; closedAt: Date; results: RoundResults };

/** Closed rounds without their statements, oldest first. Results of an open round never leave the database. */
export async function closedRounds(db: DbOrTx, organizationId: string): Promise<Closed[]> {
  return (await db
    .select({ id: rounds.id, number: rounds.number, closedAt: rounds.closedAt, results: rounds.results })
    .from(rounds)
    .where(and(eq(rounds.organizationId, organizationId), isNotNull(rounds.closedAt)))
    .orderBy(asc(rounds.number))) as Closed[];
}

export const toClosedRound = (round: Closed): ClosedRound => ({
  id: round.id,
  number: round.number,
  closedAt: round.closedAt.toISOString(),
  scores: scoresOf(round.results),
});

/**
 * Averages the latest closed scores of active organizations. Every organization
 * counts once, whatever its size. Null for a dimension fewer than MIN_PEERS
 * organizations have a score for. Only admin analytics includes everyone.
 */
export async function averageScores(
  db: DbOrTx,
  excludeOrganizationId: string | null,
): Promise<DimensionScores> {
  const { rows } = await db.execute<{ dimension: Dimension; score: number }>(sql`
    select d.dimension, avg((newest.results #>> array['dimensions', d.dimension, 'score'])::float8) as score
    from organizations o
    cross join lateral (
      select r.results from rounds r
      where r.organization_id = o.id and r.closed_at is not null
      order by r.number desc limit 1
    ) newest
    cross join unnest(${sql.param(DIMENSIONS)}::text[]) as d (dimension)
    where ${isActive(today())}
      ${excludeOrganizationId === null ? sql`` : sql`and o.id <> ${excludeOrganizationId}`}
      and newest.results #>> array['dimensions', d.dimension, 'score'] is not null
    group by d.dimension
    having count(*) >= ${MIN_PEERS}`);
  const known = new Map(rows.map(({ dimension, score }) => [dimension, score]));
  return Object.fromEntries(DIMENSIONS.map((key) => [key, known.get(key) ?? null])) as DimensionScores;
}

export async function focusOf(db: DbOrTx, organizationId: string): Promise<Dimension[]> {
  const [row] = await db
    .select({ focus: organizations.focus })
    .from(organizations)
    .where(eq(organizations.id, organizationId));
  return row?.focus ?? [];
}

export async function resultsFor(db: DbOrTx, organizationId: string): Promise<Results> {
  const [closed, peers, focus] = await Promise.all([
    closedRounds(db, organizationId),
    averageScores(db, organizationId),
    focusOf(db, organizationId),
  ]);
  return { rounds: closed.map(toClosedRound), peers, focus };
}

const MAX_SUGGESTIONS = 3;

/** One dimension in a closed round, by default the newest. */
export async function dimensionDetail(
  db: DbOrTx,
  organizationId: string,
  dimension: Dimension,
  roundId?: string,
): Promise<DimensionDetail> {
  const closed = await closedRounds(db, organizationId);
  const index = roundId ? closed.findIndex((round) => round.id === roundId) : closed.length - 1;
  const round = closed[index];
  if (!round) throw notFound();
  const before = closed[index - 1];
  const [[asked], answers, previous, cards, peers] = await Promise.all([
    db.select({ statements: rounds.statements }).from(rounds).where(eq(rounds.id, round.id)),
    answersOf(db, round.id),
    before && answersOf(db, before.id),
    experimentCards(db, organizationId),
    averageScores(db, organizationId),
  ]);
  if (!asked) throw notFound();
  return {
    dimension,
    round: toClosedRound(round),
    result: round.results.dimensions[dimension],
    peers: peers[dimension],
    history: closed.map((one) => ({
      number: one.number,
      closedAt: one.closedAt.toISOString(),
      score: one.results.dimensions[dimension].score,
    })),
    statements: asked.statements
      .filter((statement) => statement.dimension === dimension)
      .map(({ id, text }) => ({
        id,
        text,
        answer: answers.get(id) ?? null,
        previous: previous?.get(id),
      })),
    suggestions: cards
      .filter((card) => card.published && card.dimension === dimension && !card.run)
      .slice(0, MAX_SUGGESTIONS)
      .map(withoutState),
  };
}

export async function changeFocus(
  tx: Tx,
  actor: LogActor & { organization: { id: string; name: string } },
  focus: Dimension[],
) {
  await tx.update(organizations).set({ focus }).where(eq(organizations.id, actor.organization.id));
  await audit(tx, {
    category: "member",
    action: "focus.changed",
    actor,
    organization: actor.organization,
    subject: DIMENSIONS.filter((dimension) => focus.includes(dimension)).join(", "),
  });
}
