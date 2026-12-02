export function StationHud({
  label,
  stationLabel,
  onSelect,
}: {
  label: string;
  stationLabel: string;
  onSelect: () => void;
}) {
  return (
    <div
      data-station-hud
      className="pointer-events-none fixed inset-x-0 bottom-[5.75rem] z-20 px-5 sm:bottom-8 sm:left-0 sm:right-auto sm:px-8 lg:px-10"
    >
      <div className="pointer-events-auto w-[min(25rem,calc(100vw-2.5rem))] rounded-[1.7rem] border border-sky-100/20 bg-sky-950/35 p-1.5 shadow-[inset_0_1px_0_rgba(234,242,255,0.16),0_22px_70px_rgba(2,8,23,0.42),0_0_34px_rgba(96,216,255,0.14)] backdrop-blur-2xl">
        <div className="rounded-[1.25rem] border border-white/[0.07] bg-[#071527]/78 px-4 py-4 shadow-[inset_0_1px_0_rgba(234,242,255,0.11)] sm:px-5">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="size-2.5 rounded-full bg-sky-200 shadow-[0_0_16px_rgba(125,211,252,0.86)]" />
            <span className="text-[0.82rem] font-semibold uppercase leading-none tracking-[0.2em] text-sky-100/78 sm:text-[0.92rem]">
              {stationLabel}
            </span>
          </div>
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-[1.45rem] font-semibold leading-none tracking-tight text-ice sm:text-[1.7rem]">
                {label}
              </h2>
            </div>
            <button
              type="button"
              aria-label={`Open ${label}`}
              onClick={onSelect}
              className="shrink-0 rounded-full border border-sky-100/28 bg-sky-100/10 px-5 py-2.5 text-base font-semibold text-sky-50 shadow-[inset_0_1px_0_rgba(234,242,255,0.18),0_12px_28px_rgba(2,8,23,0.28)] transition-[border-color,background-color,box-shadow,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:-translate-y-0.5 hover:border-sky-100/62 hover:bg-sky-100/16 hover:shadow-[inset_0_1px_0_rgba(234,242,255,0.24),0_16px_36px_rgba(2,8,23,0.34),0_0_26px_rgba(125,211,252,0.22)] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-100/70"
            >
              Open
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
