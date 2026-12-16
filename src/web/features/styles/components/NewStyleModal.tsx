// New style: a style is designed in a chat with Claude. This dialog gathers the idea and the closest
// existing style and gives the ready prompt.
import { useState } from "react";
import { Link } from "react-router-dom";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { Button, Field, Modal, PromptBox, Select, Textarea } from "../../../ui";
import { newStylePrompt } from "../prompts";

export interface NewStyleModalProps {
  styles: StyleListItem[];
  onClose: () => void;
}

export function NewStyleModal({ styles, onClose }: NewStyleModalProps) {
  const [idea, setIdea] = useState("");
  const [closest, setClosest] = useState("");
  return (
    <Modal title="New style" size="lg" onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <p className="prose">
        A new style is designed in a chat with Claude: it proposes the look, shows you sample frames, and saves the style here once you approve. You then
        fine-tune it on this page like any other style.
      </p>
      <ol className="steps">
        <li>Describe the style below. A sentence or two is enough.</li>
        <li>
          Open a Claude session that is connected to this dashboard. If none is set up yet, see <Link to="/claude">Claude</Link>.
        </li>
        <li>Paste the prompt and review the proposal and frames with Claude until you are happy.</li>
        <li>When Claude says it is saved, come back here. The style appears in the library.</li>
      </ol>
      <div className="form-grid">
        <Field label="What should it look like?" className="wide">
          <Textarea
            className="styles-idea"
            placeholder="e.g. Hand-drawn chalk on a blackboard, for short maths explainers. Friendly, a little messy, one stick-figure teacher."
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
          />
        </Field>
        <Field label="Closest existing style (optional)" help="Gives Claude a reference for the level of detail.">
          <Select
            value={closest}
            onChange={(e) => setClosest(e.target.value)}
            options={[{ value: "", label: "None" }, ...styles.map((s) => ({ value: s.name, label: s.name }))]}
          />
        </Field>
      </div>
      <PromptBox prompt={newStylePrompt(idea, closest)} />
    </Modal>
  );
}
