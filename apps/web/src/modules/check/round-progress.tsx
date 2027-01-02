import type { RoundSummary } from "@membership/shared/api/member";
import { Progress } from "@meldgrove/ui/progress";
import { useT } from "@membership/client/i18n";
import { messages } from "./messages";

/** How many statements have an answer, as a bar and in words. */
export function RoundProgress({ round }: { round: RoundSummary }) {
  const t = useT(messages);
  return (
    <div className="grid gap-2">
      <p className="text-sm">{t("progress", { count: round.answered, of: round.total })}</p>
      <Progress
        value={(round.answered / round.total) * 100}
        aria-hidden="true"
        className="bg-muted *:bg-(--series-now)"
      />
    </div>
  );
}
