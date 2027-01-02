import { and, asc, desc, eq, sql } from "drizzle-orm";
import { DIMENSIONS, type Dimension } from "@membership/shared/dimensions";
import { MIN_OUTCOMES, weakestDimensions, type DimensionScores } from "@membership/shared/scoring";
import type { Experiment, ExperimentCard, ExperimentList, RunOutcome } from "@membership/shared/api/member";
import type { DbOrTx } from "../db/client";
import { experiments, runs } from "../db/schema";
import { notFound } from "../http/errors";

type Card = ExperimentCard & { published: boolean };

/** Every experiment, or only one, as one organization sees it, in the order of the dimensions. */
export async function experimentCards(
  db: DbOrTx,
  organizationId: string,
  experimentId?: string,
): Promise<Card[]> {
  const [rows, outcomes, own] = await Promise.all([
    db
      .select({
        id: experiments.id,
        dimension: experiments.dimension,
        title: experiments.title,
        summary: experiments.summary,
        effort: experiments.effort,
        weeks: experiments.weeks,
        published: experiments.published,
      })
      .from(experiments)
      .where(experimentId ? eq(experiments.id, experimentId) : undefined)
      .orderBy(asc(experiments.createdAt), asc(experiments.id)),
    outcomesByExperiment(db, experimentId),
    db
      .selectDistinctOn([runs.experimentId], {
        experimentId: runs.experimentId,
        id: runs.id,
        status: runs.status,
        outcome: runs.outcome,
      })
      .from(runs)
      .where(
        and(
          eq(runs.organizationId, organizationId),
          experimentId ? eq(runs.experimentId, experimentId) : undefined,
        ),
      )
      .orderBy(runs.experimentId, desc(runs.createdAt)),
  ]);
  return DIMENSIONS.flatMap((dimension) => rows.filter((row) => row.dimension === dimension)).map((row) => {
    const run = own.find((one) => one.experimentId === row.id);
    return {
      id: row.id,
      dimension: row.dimension,
      title: row.title,
      summary: row.summary,
      effort: row.effort,
      weeks: row.weeks,
      outcomes: outcomes.get(row.id) ?? null,
      run: run ? { id: run.id, status: run.status, outcome: run.outcome } : null,
      published: row.published,
    };
  });
}

/** Counts each organization's newest finished run; too few organizations stay hidden. */
async function outcomesByExperiment(db: DbOrTx, experimentId?: string) {
  const { rows } = await db.execute<{ id: string } & Record<RunOutcome, number>>(sql`
    select experiment_id as id,
      count(*) filter (where outcome = 'worked') as worked,
      count(*) filter (where outcome = 'partly') as partly,
      count(*) filter (where outcome = 'not') as "not"
    from (
      select distinct on (experiment_id, organization_id) experiment_id, outcome
      from runs
      where status = 'done' ${experimentId ? sql`and experiment_id = ${experimentId}` : sql``}
      order by experiment_id, organization_id, finished_at desc
    ) newest
    where outcome is not null
    group by experiment_id
    having count(*) >= ${MIN_OUTCOMES}`);
  return new Map(rows.map(({ id, worked, partly, not }) => [id, { worked, partly, not }]));
}

const MAX_SUGGESTED = 3;

/** The best next steps: focus first, then the weakest dimensions. Before any results: one per dimension. */
export function suggest(
  cards: Pick<Card, "id" | "dimension" | "run">[],
  focus: Dimension[],
  scores: DimensionScores | null,
): string[] {
  const order = [...new Set([...focus, ...(scores ? weakestDimensions(scores) : []), ...DIMENSIONS])];
  const untried = order.map((dimension) => cards.filter((card) => card.dimension === dimension && !card.run));
  const picked = scores ? untried.flat() : untried.flatMap((list) => list.slice(0, 1));
  return picked.slice(0, MAX_SUGGESTED).map((card) => card.id);
}

export function experimentList(
  cards: Card[],
  focus: Dimension[],
  scores: DimensionScores | null,
): ExperimentList {
  const published = cards.filter((card) => card.published);
  return { suggested: suggest(published, focus, scores), experiments: published.map(withoutState) };
}

export const withoutState = ({ published: _published, ...card }: Card): ExperimentCard => card;

/** An unpublished experiment stays readable for organizations that tried it. */
export async function experimentDetail(
  db: DbOrTx,
  organizationId: string,
  experimentId: string,
): Promise<Experiment> {
  const [[card], [row]] = await Promise.all([
    experimentCards(db, organizationId, experimentId),
    db.select().from(experiments).where(eq(experiments.id, experimentId)),
  ]);
  if (!card || !row || (!card.published && !card.run)) throw notFound();
  return { ...withoutState(card), goal: row.goal, steps: row.steps, success: row.success };
}

export async function publishedExperiment(db: DbOrTx, experimentId: string) {
  const [row] = await db
    .select()
    .from(experiments)
    .where(and(eq(experiments.id, experimentId), eq(experiments.published, true)));
  if (!row) throw notFound();
  return row;
}
