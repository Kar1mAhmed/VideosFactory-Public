// MCP tools of the rules registry, for the weekly rule watcher (docs/platforms/FRAMEWORK.md, part 2):
// read the rules with their sources, propose a change (never active until a person approves it on
// the Rules page), and confirm rules found unchanged. Listed in mcp/registry.ts.
import { RULE_KINDS, RULE_LEVELS, RULE_PLATFORMS, RULE_STATUSES } from "../../../../shared/domain/platform-rules";
import { json } from "../../mcp/format";
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { confirmRules, listRules, proposeRuleChange } from "./platform-rules.service";
import { platformRuleView } from "./platform-rules.view";

const oneOf = (values: readonly string[], description: string) => ({ type: "string", enum: values, description });

export const platformRuleTools: Tool[] = [
  {
    name: "list_platform_rules",
    description:
      "The platform rules the video gate applies (the rules registry): per rule its id (YT-M2), platform, level, params, message, the official source_url and the exact source_quote to look for there, when it was last verified and whether that is stale (over 45 days). By default the active rules and the open proposals. The weekly rule watcher starts here.",
    inputSchema: obj({
      platform: oneOf(RULE_PLATFORMS, "Only this platform's rules"),
      status: oneOf([...RULE_STATUSES, "all"], "Only rows with this status. Default: active and proposed"),
    }),
    run: async (env, a) => {
      const at = new Date();
      const rows = (await listRules(env)).filter(
        (r) =>
          (!a.platform || r.platform === a.platform) &&
          (a.status === "all" ? true : a.status ? r.status === a.status : r.status === "active" || r.status === "proposed"),
      );
      return json(
        rows.map((r) => {
          const v = platformRuleView(r, at);
          return {
            id: v.id,
            uid: v.uid,
            status: v.status,
            platform: v.platform,
            kind: v.kind,
            level: v.level,
            title: v.title,
            params: v.params,
            message: v.message,
            source_url: v.sourceUrl,
            source_quote: v.sourceQuote,
            verified_at: v.verifiedAt,
            stale: v.stale,
            ...(v.status === "proposed" ? { reason: v.reason, retire: v.retire, proposed_by: v.createdBy } : {}),
          };
        }),
      );
    },
  },
  {
    name: "propose_rule_change",
    description:
      "Propose a change to a platform rule, or a new rule, after reading the platform's official page. It is stored as a proposal with your source and reason and changes nothing until a person approves it on the Rules page (Publishing > Rules); this tool never activates a rule. For an existing rule give rule_id and only the fields that change (level, params, message...); set retire to propose switching it off. For a new rule also give platform, kind, level and message. Always give source_url, source_quote (the exact sentence, short) and reason (what changed and what it means for our videos).",
    inputSchema: obj(
      {
        rule_id: S("The rule id, e.g. YT-M2 (see list_platform_rules). A new rule: a new id with the platform prefix YT, TT, IG, FB or ALL"),
        source_url: S("The official page the change comes from (https)"),
        source_quote: S("The exact sentence on that page the change rests on, short"),
        reason: S("What changed on the platform, and what it means for our videos"),
        level: oneOf(RULE_LEVELS, "fail skips the platform, warn needs a reviewer's OK, info is context"),
        params: {
          type: "object",
          description: 'The numbers the check reads, e.g. {"maxSeconds": 90}. Only the names the rule already has',
          additionalProperties: { type: "number" },
        },
        message: S("What the reviewer reads when the rule applies. {name} is filled with a param or measured value"),
        title: S("A short name for the Rules page"),
        platform: oneOf(RULE_PLATFORMS, "A new rule's platform"),
        kind: oneOf(RULE_KINDS, "A new rule's kind"),
        retire: { type: "boolean", description: "Propose switching the rule off (the platform dropped it)" },
      },
      ["rule_id", "source_url", "source_quote", "reason"],
    ),
    run: async (env, a, actor) => {
      const row = await proposeRuleChange(env, a, actor);
      return `Proposed ${row.retire ? "retiring" : "a change to"} ${row.id} (proposal ${row.uid}). It is waiting for a person to approve it on the Rules page; the gate keeps using the current rule until then.`;
    },
  },
  {
    name: "mark_rules_verified",
    description:
      "Record that you opened the source pages of these active rules and found each source_quote unchanged: their verified date moves to today. Changes nothing else. For a rule that did change, use propose_rule_change instead.",
    inputSchema: obj(
      { rule_ids: { type: "array", items: { type: "string" }, description: 'Ids of active rules confirmed unchanged, e.g. ["YT-M2", "TT-M1"]' } },
      ["rule_ids"],
    ),
    run: async (env, a, actor) => {
      const n = await confirmRules(env, a.rule_ids, actor);
      return `Confirmed ${n} active rule${n === 1 ? "" : "s"} as verified today.`;
    },
  },
];
