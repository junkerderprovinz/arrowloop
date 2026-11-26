import { useId, useState, type InputHTMLAttributes, type Ref } from "react";
import { fieldWidthClass, type FieldWidth } from "../field.ts";
import { fieldErrorView, fieldNoteView } from "../fieldError.ts";
import { MARKS } from "../marks.ts";
import { FieldErrorLine } from "./fieldErrorLine.tsx";
import { useFieldName } from "./fieldName.ts";
import { IconTipButton } from "./IconTipButton.tsx";

// A field for a secret with the reveal eye inside it ("The reveal eye" in the
// design language). The props are a native <input>'s, so a call site swaps
// `<input type="password"` for `<PasswordField` and keeps its own onChange.
// Inside a FieldRow the row names it.

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "width"> {
  width?: FieldWidth;
  /** Attributes for the eye, such as a data hook. */
  eyeAttrs?: Record<string, string>;
  /** The eye's name and bubble while the secret is hidden, and once it shows. */
  text?: { show: string; hide: string };
  /** Why the value cannot stand, as a line under the field until it is fixed. */
  error?: string;
  /** A line under the field that only informs, in place of an error while none stands. */
  note?: string;
  /** Classes for the wrapper, which carries the field's width. */
  className?: string;
  ref?: Ref<HTMLInputElement>;
}

export function PasswordField({ width, eyeAttrs, text = { show: "Show", hide: "Hide" }, error, note, className, ref, disabled, "aria-label": ariaLabel, "aria-describedby": describedBy, ...rest }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  const name = useFieldName(ariaLabel);
  const own = useId();
  const id = rest.id ?? own;
  const quiet = fieldNoteView(note, error, id, describedBy);
  const err = fieldErrorView(error, id, quiet.describedBy);
  return (
    <>
      <span data-glim="PasswordField" className={["glim-secret", fieldWidthClass(width), className].filter(Boolean).join(" ")}>
        <input
          autoComplete="current-password"
          spellCheck={false}
          {...rest}
          aria-label={name}
          aria-invalid={err.invalid}
          aria-describedby={err.describedBy}
          ref={ref}
          disabled={disabled}
          type={shown ? "text" : "password"}
          className="glim-input"
        />
        <IconTipButton {...eyeAttrs} tip={shown ? text.hide : text.show} className="glim-secret-eye" disabled={disabled} onClick={() => setShown(!shown)}>
          <RevealEye struck={shown} />
        </IconTipButton>
      </span>
      <FieldErrorLine id={err.errorId} error={error} />
      {quiet.noteId && (
        <span id={quiet.noteId} className="glim-field-note">
          {note}
        </span>
      )}
    </>
  );
}

/** The eye, with a stroke that draws itself through it once the secret shows.
 *  The stroke cuts a gap into the eye behind it, so it reads on the filled glyph. */
function RevealEye({ struck }: { struck: boolean }) {
  const cut = useId();
  const slash = { pathLength: 1, strokeDasharray: 1, strokeDashoffset: struck ? 0 : 1, strokeLinecap: "round" as const, fill: "none", className: "glim-secret-slash" };
  return (
    <svg width="16" height="16" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true" data-struck={struck ? "" : undefined} className="glim-mark">
      <mask id={cut} maskUnits="userSpaceOnUse" x="0" y="0" width="14" height="14">
        <rect width="14" height="14" fill="white" />
        <path d="M1.6 1.6 12.4 12.4" stroke="black" strokeWidth="3.4" {...slash} />
      </mask>
      <g mask={`url(#${cut})`} dangerouslySetInnerHTML={{ __html: MARKS.eye.body }} />
      <path d="M1.6 1.6 12.4 12.4" stroke="currentColor" strokeWidth="1.5" {...slash} />
    </svg>
  );
}
