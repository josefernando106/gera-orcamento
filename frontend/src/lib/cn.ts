import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Junta classes resolvendo conflitos do Tailwind (a última vence: `text-texto` + `text-primaria`). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
