import type { ComponentProps } from "react";
import { Icon } from "./Icon";

const variants = {
  primary: "bg-primary text-on-primary hover:bg-primary-container",
  secondary:
    "border border-outline-variant text-primary hover:bg-surface-container-low",
};

type Variant = keyof typeof variants;

/** Also for links that look like a button. */
export const buttonStyle = (variant: Variant) =>
  `inline-flex min-h-11 items-center justify-center gap-gutter-sm rounded-full px-gutter-lg text-label-lg transition-colors disabled:opacity-60 ${variants[variant]}`;

type ButtonProps = ComponentProps<"button"> & {
  variant?: Variant;
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={`${buttonStyle(variant)} ${className}`}
      {...props}
    />
  );
}

type IconButtonProps = Omit<ComponentProps<"button">, "children"> & {
  icon: string;
  label: string;
};

export function IconButton({ icon, label, ...props }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-30"
      {...props}
    >
      <Icon src={icon} />
    </button>
  );
}
