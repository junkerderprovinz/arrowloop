import { useId, type ReactNode } from "react";
import { InfoBubble } from "./InfoBubble.tsx";

/**
 * A titled group inside a card or a window, filled with cards and lying on
 * the card without them. It takes the place of a fold-out, so nothing hides
 * behind a click.
 */
export function SubCard({
  title,
  hint,
  end,
  children,
}: {
  /** The group's name, a title above its content. */
  title?: string;
  /** One line on what the group does, drawn as an "(i)" beside the title. */
  hint?: string;
  /** What belongs to the whole group, such as a switch, at the end of the
   *  title's line. */
  end?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section data-glim="SubCard" data-glim-title={title} className={`glim-subcard${title ? " glim-subcard--titled" : ""}`} aria-labelledby={title ? titleId : undefined}>
      {/* The id is on the words alone, or the bubble's text would join the
          group's name. */}
      {(title || end) && (
        <div className="glim-subcard-head">
          {title && (
            <h3 className="glim-subcard-title">
              <span id={titleId}>{title}</span>
              {hint && <InfoBubble tip={hint} />}
            </h3>
          )}
          {end && <div className="glim-subcard-end">{end}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
