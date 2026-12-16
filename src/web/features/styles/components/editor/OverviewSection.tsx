// The style's name and summary (shown on its card) and its identity tokens.
import { STYLE_GROUPS, type StyleTokens } from "../../../../../../shared/domain/style";
import { Field, Input, Textarea } from "../../../../ui";
import { TokenFields } from "./TokenFields";

export interface OverviewSectionProps {
  name: string;
  summary: string;
  onChange: (patch: { name?: string; summary?: string }) => void;
  tokens: StyleTokens;
  onToken: (path: string, value: unknown) => void;
}

const IDENTITY = STYLE_GROUPS.find((g) => g.id === "identity")?.fields ?? [];

export function OverviewSection({ name, summary, onChange, tokens, onToken }: OverviewSectionProps) {
  return (
    <div className="form">
      <div className="form-grid">
        <Field label="Style name">
          <Input value={name} onChange={(e) => onChange({ name: e.target.value })} />
        </Field>
        <Field label="Summary" help="One or two sentences shown on the style card." className="wide">
          <Textarea className="styles-short-text" value={summary} onChange={(e) => onChange({ summary: e.target.value })} />
        </Field>
      </div>
      <TokenFields fields={IDENTITY} tokens={tokens} onToken={onToken} />
    </div>
  );
}
