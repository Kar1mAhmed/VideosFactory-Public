// Text for Claude about key credits: the list in check_key_credits and the note under get_api_key.
import type { KeyCreditView } from "../../../../shared/contracts/settings";
import { covers, creditLine } from "./credits.rules";

interface Listed {
  id: string;
  name: string;
  isDefault: boolean;
  projects: { name: string }[];
  credit: KeyCreditView;
}

/** Every ElevenLabs key with what it has left, when it resets and any problem. */
export function creditsMarkdown(keys: Listed[]): string {
  if (!keys.length) return "No ElevenLabs keys have been added. Ask a person to add one under Settings, Configuration.";
  const lines = keys.map(
    (k) =>
      `- **${k.name}** (\`${k.id}\`${k.isDefault ? ", default" : ""}): ${creditLine(k.credit)}. Used by ${k.projects.map((p) => p.name).join(", ") || "no project"}.`,
  );
  return `## ElevenLabs keys\n\n${lines.join("\n")}\n\nOne credit is about one character of text (Flash models: half). A project uses its own key; when that key cannot cover the job, use another key that can (pass its name as \`key\` to \`get_api_key\`), and tell the person which key you used and why. If a key fails while you generate (out of credits, blocked, refused), call \`report_key_problem\`.`;
}

/**
 * The Modal accounts for Claude: credit used and left this month, when it was read, and which accounts take no jobs.
 * An account under $1 left, or whose usage cannot be read, is skipped by every voice and footage job.
 */
export function modalCreditsMarkdown(accounts: { name: string; credit: KeyCreditView }[]): string {
  if (!accounts.length) return "No Modal accounts are set up on the Configuration page.";
  const lines = accounts.map(({ name, credit: c }) => {
    const read = c.checkedAt ? ` · read ${c.checkedAt.slice(0, 16).replace("T", " ")} UTC` : "";
    if (c.level === "error") return `- **${name}**: **usage unreadable**: ${c.error}; takes no jobs${read}`;
    const figures =
      c.used != null && c.quota != null && c.left != null
        ? `$${c.used.toFixed(2)} used of $${c.quota.toFixed(2)}, **$${c.left.toFixed(2)} left**${c.assumed ? " (credit size assumed)" : ""}`
        : c.summary;
    const state = c.level === "out" ? " · **out of credit**; takes no jobs" : c.level === "low" ? " · **low**" : "";
    return `- **${name}**: ${figures}${state}${read}`;
  });
  const left = accounts.reduce((sum, a) => sum + (a.credit.level === "error" ? 0 : (a.credit.left ?? 0)), 0);
  const resets = accounts.find((a) => a.credit.resetsAt)?.credit.resetsAt;
  return [
    `## Modal credit this month`,
    ...lines,
    `Total left on readable accounts: $${left.toFixed(2)}${resets ? ` · credit starts over ${resets.slice(0, 10)}` : ""}`,
  ].join("\n");
}

/** The note under a key handed out by get_api_key: its credit, and what to do when it is short. */
export function keyCreditNote(credit: KeyCreditView, instead: Listed | null, need: number): string {
  const head = `Credit: ${creditLine(credit)}.`;
  if (covers(credit, need)) return head;
  if (instead)
    return `${head}\n\n**This key cannot cover about ${need.toLocaleString("en-US")} credits.** Use **${instead.name}** instead (${creditLine(instead.credit)}): call \`get_api_key\` again with \`key: "${instead.name}"\`, and tell the person you switched keys for this job.`;
  return `${head}\n\n**This key cannot cover about ${need.toLocaleString("en-US")} credits, and no other key can.** Stop before generating, tell the person, and say when the credits reset.`;
}
