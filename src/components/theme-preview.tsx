import { Palette, Check } from "lucide-react";

export type PreviewTheme = "classic" | "industrial" | "obsidian" | "projector";

const themes: { id: PreviewTheme; name: string; description: string }[] = [
  { id: "industrial", name: "Warm Industrial Lab", description: "Graphite · amber · warm ivory" },
  { id: "obsidian", name: "Nordic Obsidian", description: "Matte ink · mint · titanium" },
  { id: "projector", name: "Clean Projector", description: "Chalk white · charcoal · blue" },
  { id: "classic", name: "Current Classic", description: "Dark navy · electric blue" },
];

export function ThemePreview({
  theme,
  onChange,
}: {
  theme: PreviewTheme;
  onChange: (theme: PreviewTheme) => void;
}) {
  return (
    <section className="theme-preview" aria-label="Homepage color previews">
      <div className="theme-preview-heading">
        <Palette size={19} aria-hidden="true" />
        <div>
          <h2>One dashboard. Four different moods.</h2>
          <p>Choose a color to preview your homepage. Your classroom data stays unchanged.</p>
        </div>
        <span className="theme-preview-tag">COLOR PREVIEW</span>
      </div>
      <div className="theme-preview-options">
        {themes.map((option) => (
          <button
            key={option.id}
            type="button"
            className="theme-preview-option"
            data-palette={option.id}
            aria-pressed={theme === option.id}
            onClick={() => onChange(option.id)}
          >
            <span className="theme-swatches" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span className="theme-option-copy">
              <strong>{option.name}</strong>
              <small>{option.description}</small>
            </span>
            {theme === option.id && (
              <Check size={16} className="theme-selected" aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <p className="theme-preview-footnote">
        Preview only · resets to Current Classic when you reload · response colors still match the
        physical buttons.
      </p>
    </section>
  );
}
