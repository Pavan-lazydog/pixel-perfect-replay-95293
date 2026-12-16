import { Palette, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type PreviewTheme =
  "classic" | "industrial" | "obsidian" | "projector" | "monochrome" | "paper" | "compiler";

const themes: { id: PreviewTheme; name: string; description: string }[] = [
  {
    id: "monochrome",
    name: "Monochrome Signal",
    description: "Black & white · colored class buttons",
  },
  { id: "paper", name: "Signal Paper", description: "White & black · colored class buttons" },
  { id: "compiler", name: "Compiler Dark", description: "Code-editor charcoal · pink run accent" },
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
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Choose theme" title="Choose theme">
          <Palette size={20} aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={12}
        className="theme-menu"
        data-theme={theme}
        aria-label="Dashboard themes"
      >
        <div className="theme-preview-heading">
          <Palette size={19} aria-hidden="true" />
          <div>
            <h2>Make it your classroom.</h2>
            <p>Choose your dashboard palette.</p>
          </div>
        </div>
        <div className="theme-preview-options">
          {themes.map((option) => (
            <button
              key={option.id}
              type="button"
              className="theme-preview-option"
              data-palette={option.id}
              data-theme={option.id}
              aria-pressed={theme === option.id}
              onClick={() => onChange(option.id)}
            >
              <span className="theme-swatches" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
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
      </PopoverContent>
    </Popover>
  );
}
