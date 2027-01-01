import type { RankedDay } from "../api";

export type Category = "full" | "reduced" | "unplayable";

export function categoryOf(day: RankedDay): Category {
  if (day.strength === null) return "unplayable";
  return day.unavailable.length === 0 ? "full" : "reduced";
}

export const categoryStyles: Record<Category, string> = {
  full: "bg-surface-variant text-primary",
  reduced: "bg-surface-container-high text-on-surface",
  unplayable: "bg-error-container text-on-error-container",
};
