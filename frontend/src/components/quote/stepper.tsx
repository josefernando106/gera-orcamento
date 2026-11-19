import { clsx } from "clsx";
import { CircleCheck } from "lucide-react";

const STEPS = ["Indústria e cliente", "Itens", "Revisão e fechamento"] as const;

export function Stepper({
  step,
  maxStep,
  onGo,
}: {
  step: 1 | 2 | 3;
  maxStep: 1 | 2 | 3;
  onGo: (s: 1 | 2 | 3) => void;
}) {
  return (
    <ol className="grid grid-cols-3 gap-2 sm:gap-4">
      {STEPS.map((label, idx) => {
        const n = (idx + 1) as 1 | 2 | 3;
        const current = n === step;
        const done = n < step;
        const clickable = n !== step && n <= maxStep;
        return (
          <li key={label}>
            <button
              type="button"
              disabled={!clickable}
              onClick={() => onGo(n)}
              aria-current={current ? "step" : undefined}
              className={clsx(
                "flex h-[52px] w-full items-center gap-2.5 rounded-xl border bg-cartao px-3 text-left text-[15px] transition sm:px-4",
                current ? "border-2 border-primaria font-semibold text-primaria" : "border-borda",
                done && "font-semibold text-destaque",
                !current && !done && "font-medium text-texto-2",
                clickable && "hover:bg-sutil",
              )}
            >
              {done ? (
                <CircleCheck className="size-6 shrink-0 fill-destaque text-cartao" aria-hidden />
              ) : (
                <span
                  className={clsx(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    current ? "bg-primaria text-inverso" : "bg-sutil text-texto-2",
                  )}
                >
                  {n}
                </span>
              )}
              <span className="hidden truncate sm:inline">{label}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
