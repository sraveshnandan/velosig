import { cn } from "@/lib/utils";

/**
 * Shared marketing-stage primitives. The luminous arc is Velosig's signal horizon:
 * a single brand accent, no stock glow or multicolor gradient.
 */
export function SignalHorizon({ className, subtle = false }: { className?: string; subtle?: boolean }) {
  return (
    <div aria-hidden className={cn("signal-horizon", subtle && "signal-horizon--subtle", className)}>
      <span className="signal-horizon__beam" />
      <span className="signal-horizon__arc" />
    </div>
  );
}

export function StageSection({
  id,
  children,
  className,
  horizon = false,
}: {
  id?: string;
  children: React.ReactNode;
  className?: string;
  horizon?: boolean;
}) {
  return (
    <section id={id} data-reveal className={cn("stage-section", className)}>
      {horizon && <SignalHorizon subtle />}
      <div className="stage-container">{children}</div>
    </section>
  );
}

export function StageHeading({
  eyebrow,
  title,
  description,
  align = "center",
  className,
}: {
  eyebrow?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  align?: "center" | "left";
  className?: string;
}) {
  return (
    <div className={cn("stage-heading", align === "left" && "stage-heading--left", className)}>
      {eyebrow && <p className="stage-eyebrow">{eyebrow}</p>}
      <h2>{title}</h2>
      {description && <p className="stage-description">{description}</p>}
    </div>
  );
}
