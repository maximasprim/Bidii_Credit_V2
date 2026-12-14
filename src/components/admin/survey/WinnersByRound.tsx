import { useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import type { CampaignRound, CampaignWinner } from "../../../lib/surveyApi";
import WinnersReel from "./WinnersReel";

interface Group { key: string; label: string; final: boolean; winners: CampaignWinner[] }

/**
 * The winners of a campaign. A long campaign has one round per month (or period) plus its final winners; staff pick a round
 * from the chips and watch that round's reel. The final winners come first, then the rounds in the order HR arranged them (newest on top unless moved). A campaign with no rounds simply shows its reel.
 */
export default function WinnersByRound({ cid, winners, rounds, colour }: { cid: string; winners: CampaignWinner[]; rounds: CampaignRound[]; colour: string }) {
  const groups = useMemo<Group[]>(() => {
    const live = rounds.filter((r) => r.winners.length > 0);
    const out: Group[] = [
      ...live.filter((r) => r.kind === "final").map((r) => ({ key: r.id, label: r.label, final: true, winners: r.winners })),
      ...live.filter((r) => r.kind !== "final").map((r) => ({ key: r.id, label: r.label, final: false, winners: r.winners })),
    ];
    if (winners.length > 0) out.push({ key: "loose", label: out.length ? "Other winners" : "Winners", final: false, winners });
    return out;
  }, [winners, rounds]);
  const [picked, setPicked] = useState<string | null>(null);
  if (groups.length === 0) return null;
  const cur = groups.find((g) => g.key === picked) ?? groups[0];

  return (
    <div className="space-y-3">
      {(groups.length > 1 || rounds.length > 0) && (
        <div role="tablist" aria-label="Winners by round" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {groups.map((g) => {
            const on = g.key === cur.key;
            return (
              <button key={g.key} type="button" role="tab" aria-selected={on} onClick={() => setPicked(g.key)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 hover:-translate-y-px"
                style={on ? { backgroundColor: colour, color: "#fff", boxShadow: `0 6px 14px -8px ${colour}` } : { backgroundColor: `${colour}12`, color: "var(--color-ink-700)" }}>
                {g.final && <Trophy size={12} aria-hidden="true" />}
                {g.label}
              </button>
            );
          })}
        </div>
      )}
      <div key={cur.key} className="cc-rise" style={{ animationDuration: ".4s" }}>
        <WinnersReel cid={cid} winners={cur.winners} colour={colour} />
      </div>
    </div>
  );
}
