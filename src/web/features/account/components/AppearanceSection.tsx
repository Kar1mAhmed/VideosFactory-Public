// Account → Appearance: Light, Dark or Match system, each with a small preview of the theme.
// A radio group: arrows move and choose, as with any set of radio buttons.
import { THEME_PREFERENCES, useTheme, type ThemePreference } from "../../../lib/theme";
import { Icon, RadioGroup } from "../../../ui";
import { ThemePreview } from "./ThemePreview";

const LABELS: Record<ThemePreference, string> = { light: "Light", dark: "Dark", system: "Match system" };

export function AppearanceSection() {
  const { preference, resolved, setPreference } = useTheme();
  return (
    <section className="appearance" aria-labelledby="appearance-title">
      <div>
        <h2 className="h2" id="appearance-title">
          Appearance
        </h2>
        <p className="muted small">
          {preference === "system"
            ? `Follows each device, now ${resolved} here. Saved on your account.`
            : "Saved on your account, so it follows you to every device."}
        </p>
      </div>
      <RadioGroup
        labelledBy="appearance-title"
        className="appearance-options"
        optionClassName="appearance-option"
        value={preference}
        onChange={setPreference}
        options={THEME_PREFERENCES.map((p) => ({
          value: p,
          label: LABELS[p],
          children: (
            <>
              <ThemePreview theme={p} />
              <span className="appearance-label">
                {LABELS[p]}
                <span className="appearance-check" aria-hidden="true">
                  {p === preference ? <Icon name="check" size={12} strokeWidth={3} /> : null}
                </span>
              </span>
            </>
          ),
        }))}
      />
    </section>
  );
}
