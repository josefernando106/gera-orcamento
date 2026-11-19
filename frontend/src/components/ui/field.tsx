import { cn } from "@/lib/cn";
import { ChevronDown, Search } from "lucide-react";
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";

export const controlClass =
  "w-full rounded-[10px] border border-borda-forte bg-cartao px-[14px] text-[15px] text-texto placeholder:text-texto-3 outline-none transition focus:border-primaria focus:ring-2 focus:ring-primaria/15 disabled:bg-sutil disabled:text-texto-2";

export function Label({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-texto">
      {children}
    </label>
  );
}

interface FieldShell {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  className?: string;
}

export const TextField = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & FieldShell>(
  function TextField({ label, hint, error, className, id, ...rest }, ref) {
    const auto = useId();
    const fid = id ?? auto;
    return (
      <div className={className}>
        {label && <Label htmlFor={fid}>{label}</Label>}
        <input
          ref={ref}
          id={fid}
          className={cn(controlClass, "h-12", error && "border-cancelado")}
          aria-invalid={Boolean(error)}
          {...rest}
        />
        {error ? (
          <p className="mt-1 text-xs text-cancelado">{error}</p>
        ) : hint ? (
          <p className="mt-1 text-xs text-texto-2">{hint}</p>
        ) : null}
      </div>
    );
  },
);

export function SelectField({
  label,
  className,
  id,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & FieldShell) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={className}>
      {label && <Label htmlFor={fid}>{label}</Label>}
      <div className="relative">
        <select id={fid} className={cn(controlClass, "h-12 appearance-none pr-10")} {...rest}>
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-4 top-1/2 size-[18px] -translate-y-1/2 text-texto"
          aria-hidden
        />
      </div>
    </div>
  );
}

export function TextAreaField({
  label,
  className,
  id,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldShell) {
  const auto = useId();
  const fid = id ?? auto;
  return (
    <div className={className}>
      {label && <Label htmlFor={fid}>{label}</Label>}
      <textarea id={fid} className={cn(controlClass, "min-h-16 py-3")} {...rest} />
    </div>
  );
}

export function SearchInput({
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-texto-3"
        aria-hidden
      />
      <input type="search" className={cn(controlClass, "h-12 border-borda pl-11")} {...rest} />
    </div>
  );
}
