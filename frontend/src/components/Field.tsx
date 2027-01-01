import { type ComponentProps, type ReactNode, useId } from "react";

const controlStyle =
  "min-h-11 w-full min-w-0 rounded-md border border-outline-variant bg-surface-container-lowest px-gutter-md text-body-lg text-on-surface";

type TextFieldProps = Omit<ComponentProps<"input">, "id"> & { label: string };

export function TextField({ label, ...input }: TextFieldProps) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-gutter-xs">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input id={id} className={controlStyle} maxLength={100} {...input} />
    </div>
  );
}

type SelectFieldProps = Omit<ComponentProps<"select">, "id"> & {
  label: string;
  hint?: string;
};

export function SelectField({ label, hint, ...select }: SelectFieldProps) {
  const id = useId();
  const hintId = useId();
  return (
    <div className="flex min-w-0 flex-col gap-gutter-xs">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        aria-describedby={hint ? hintId : undefined}
        className={controlStyle}
        {...select}
      />
      {hint && (
        <p id={hintId} className="text-body-md text-on-surface-variant">
          {hint}
        </p>
      )}
    </div>
  );
}

type FieldLabelProps = { htmlFor: string; children: ReactNode };

function FieldLabel({ htmlFor, children }: FieldLabelProps) {
  return (
    <label htmlFor={htmlFor} className="text-label-lg text-on-surface-variant">
      {children}
    </label>
  );
}
