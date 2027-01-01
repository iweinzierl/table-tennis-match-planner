type IconProps = {
  /** URL of an SVG file whose shape is filled with the current text color. */
  src: string;
  className?: string;
};

/** Decorative icon. Put the meaning into visible text next to it. */
export function Icon({ src, className = "size-5" }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 bg-current ${className}`}
      style={{ mask: `url("${src}") center / contain no-repeat` }}
    />
  );
}
