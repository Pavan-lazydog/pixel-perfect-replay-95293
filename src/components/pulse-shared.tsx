import { Activity, Frown, MessageCircle, Smile, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
export const responseIcons = [Frown, MessageCircle, Smile, RotateCcw];
export function Brand() {
  return (
    <div className="brand">
      <div className="brand-mark">
        <Activity size={24} />
      </div>
      <span>
        CLASS PULSE<span className="text-primary">.</span>
      </span>
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center gap-3">
          <h2>{title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close dialog" onClick={onClose}>
            <X />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}
