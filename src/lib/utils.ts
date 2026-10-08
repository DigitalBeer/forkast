import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Meal ids are UUIDs everywhere: `meals.id` is a uuid column in the live
// database (the early migrations say bigint, but production drifted -- see
// REMEDIATION-PLAN-2.md DB-1), and signed-out meals in localStorage use
// crypto.randomUUID().
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidMealId(id: unknown): id is string {
  return typeof id === "string" && UUID_REGEX.test(id);
}

/** True only for absolute http(s) URLs -- blocks `javascript:` and friends in hrefs. */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
