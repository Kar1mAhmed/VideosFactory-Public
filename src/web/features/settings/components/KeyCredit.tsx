// A key's credit: a bar of what is left, the numbers, the plan, when the credits reset and the plan
// renews, the day they run out at this pace, and a problem someone reported. A Modal account shows
// dollars of this month's credit (used, left), when the figures were read, and why it takes no jobs.
import type { KeyCreditView, KeyFlag } from "../../../../../shared/contracts/settings";
import { calendarDate, when, wholeNumber } from "../../../lib/format";
import { Meter, StatusChip } from "../../../ui";
import { FLAG_LABEL, LEVEL_LABEL, LEVEL_TONE, MODAL_LEVEL_LABEL } from "../labels";

/** How a reported problem goes away (credits.rules.ts flagClears on the server). */
const CLEARS: Record<KeyFlag, string> = {
  out_of_credits: "Clears by itself when the credits come back, or with Clear flag.",
  refused: "Clears by itself when the key works again, or with Clear flag.",
  blocked: "Stays until someone uses Clear flag.",
  other: "Stays until someone uses Clear flag.",
};

export interface KeyCreditProps {
  credit: KeyCreditView;
}

const dollars = (n: number) => `$${n.toFixed(2)}`;

export function KeyCredit({ credit: c }: KeyCreditProps) {
  const tone = LEVEL_TONE[c.level];
  const modal = c.unit === "usd";
  const amount = (n: number) => (modal ? dollars(n) : wholeNumber(n));
  const facts = [
    c.plan ? `${c.plan.charAt(0).toUpperCase()}${c.plan.slice(1)} plan` : "",
    modal && c.used != null ? `${dollars(c.used)} used this month` : "",
    c.resetsAt ? `${Date.parse(c.resetsAt) < Date.now() ? "reset was due" : modal ? "credit starts over" : "resets"} ${calendarDate(c.resetsAt)}` : "",
    c.renewsAt ? `renews ${calendarDate(c.renewsAt)}` : "",
    c.checkedAt ? `${modal ? "updated" : "checked"} ${when(c.checkedAt)}` : "",
  ].filter(Boolean);
  return (
    <span className="key-credit">
      <span className="key-credit-head">
        <StatusChip tone={tone}>{c.flag ? FLAG_LABEL[c.flag.problem] : (modal ? MODAL_LEVEL_LABEL : LEVEL_LABEL)[c.level]}</StatusChip>
        <span>
          {c.left != null && c.quota != null ? (
            <>
              <strong>{amount(c.left)}</strong> of {amount(c.quota)} {modal ? "credit" : "credits"} left
            </>
          ) : c.level === "error" ? (
            c.error
          ) : (
            c.summary
          )}
        </span>
      </span>
      {c.left != null && c.quota ? (
        <Meter
          value={c.left / c.quota}
          tone={tone === "neutral" ? "ink" : tone}
          label={modal ? "Credit left" : "Credits left"}
          valueText={`${amount(c.left)} of ${amount(c.quota)}`}
        />
      ) : null}
      {facts.length ? (
        <span className="key-credit-line">
          {facts.join(" · ")}
          {c.stale ? " (old: press Refresh)" : ""}
        </span>
      ) : null}
      {modal && c.level === "error" ? (
        <span className="key-credit-line key-credit-warn">
          Usage could not be read, so no job goes to this account. Fix the key or redeploy the app, then press Refresh.
        </span>
      ) : null}
      {modal && c.level === "out" ? (
        <span className="key-credit-line key-credit-warn">
          This month's credit is used up: no job goes to this account until {c.resetsAt ? calendarDate(c.resetsAt) : "the credit starts over"}.
        </span>
      ) : null}
      {modal && c.assumed ? (
        <span className="key-credit-line">
          The monthly credit is taken as {c.quota != null ? dollars(c.quota) : "$30"} (the Starter plan); Modal does not report its size. It is set when the app
          is deployed (VF_MONTHLY_CREDIT_USD).
        </span>
      ) : null}
      {c.runsOutAt ? (
        <span className="key-credit-line key-credit-warn">
          At this pace the {modal ? "credit runs" : "credits run"} out around {calendarDate(c.runsOutAt)}, before {modal ? "it starts over" : "they reset"}.
        </span>
      ) : null}
      {c.flag ? (
        <span className="key-credit-line key-credit-warn">
          Reported by {c.flag.byName}
          {c.flag.at ? `, ${when(c.flag.at)}` : ""}
          {c.flag.note ? `: ${c.flag.note}` : ""}. {CLEARS[c.flag.problem]}
        </span>
      ) : null}
    </span>
  );
}
