import { cn } from "@/lib/cn";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";
type Size = "md" | "lg" | "sm";

const variants: Record<Variant, string> = {
  primary: "bg-primaria text-inverso hover:bg-[#0c3f4d] disabled:bg-primaria/50",
  secondary:
    "bg-cartao text-primaria border border-borda-forte hover:bg-sutil disabled:text-texto-3",
  danger: "bg-cancelado-bg text-cancelado hover:bg-[#f6dada] disabled:opacity-50",
  ghost: "text-primaria hover:bg-primaria-suave disabled:text-texto-3",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm gap-1.5",
  md: "h-11 px-4 text-[15px] gap-2",
  lg: "h-14 px-5 text-base gap-2",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: ReactNode;
  full?: boolean;
}

export function buttonClass(variant: Variant = "primary", size: Size = "md", full?: boolean, className?: string) {
  return cn(
    "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primaria disabled:cursor-not-allowed",
    variants[variant],
    sizes[size],
    full && "w-full",
    className,
  );
}

/** Link com aparência de botão (evita <a><button> aninhados). */
export function ButtonLink({
  href,
  variant,
  size,
  icon,
  children,
  className,
}: {
  href: string;
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link href={href} className={buttonClass(variant, size, false, className)}>
      {icon}
      {children}
    </Link>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  icon,
  full,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={buttonClass(variant, size, full, className)}
      {...rest}
    >
      {loading ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  );
}
