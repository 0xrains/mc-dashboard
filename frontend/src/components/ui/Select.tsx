import { useEffect, useRef, useState } from "react";
import { Icon } from "../../lib/icons";

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * Dropdown bertema glass — pengganti <select> native agar konsisten
 * dengan tema dashboard (border, backdrop-blur, aksen grass).
 * Tutup otomatis saat klik di luar atau tekan Escape.
 */
export function Select({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selected = options.find((option) => option.value === value);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="focus-ring flex w-full items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/[0.14] sm:w-auto"
      >
        <span className="truncate">{selected?.label ?? "Pilih..."}</span>
        <Icon
          name="chevron-down"
          className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="animate-fade-up absolute left-0 z-30 mt-2 w-max rounded-xl border border-white/[0.08] bg-night-850/95 p-1 shadow-card backdrop-blur-md"
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  active
                    ? "bg-grass-500/10 font-semibold text-grass-300"
                    : "text-slate-300 hover:bg-white/[0.05] hover:text-slate-100"
                }`}
              >
                <span className="truncate">{option.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
