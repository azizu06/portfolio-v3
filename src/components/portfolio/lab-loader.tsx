import { useEffect, useState } from "react";
import CountUp from "@/components/CountUp";
import { Button } from "@/components/ui/button";

export function LabLoader({
  ready,
  failed,
  onRetry,
}: {
  ready: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  const [isMounted, setIsMounted] = useState(true);

  useEffect(() => {
    if (!ready) return;

    const timeout = window.setTimeout(() => setIsMounted(false), 350);
    return () => window.clearTimeout(timeout);
  }, [ready]);

  if (!isMounted) return null;

  return (
    <div
      data-lab-loader
      className={[
        "absolute inset-0 z-30 grid place-items-center bg-[#061427] text-ice transition-[opacity,filter] duration-[350ms] ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none",
        ready
          ? "pointer-events-none opacity-0 blur-sm"
          : "opacity-100 blur-0",
      ].join(" ")}
    >
      <div className="relative flex flex-col items-center gap-8 px-6">
        <div className="absolute -inset-24 -z-10 rounded-full bg-[radial-gradient(circle,rgba(96,216,255,0.2),transparent_64%)] blur-3xl" />
        <div className="lab-loader-flask relative h-72 w-64 sm:h-80 sm:w-72">
          <span className="lab-loader-air-bubble left-[54%] top-0 size-3.5" />
          <span className="lab-loader-air-bubble left-[47%] top-9 size-2.5 [animation-delay:0.28s]" />
          <span className="lab-loader-air-bubble left-[59%] top-16 size-2 [animation-delay:0.55s]" />
          <div className="absolute left-1/2 top-12 h-20 w-16 -translate-x-1/2 rounded-t-[1.4rem] border border-sky-100/38 bg-sky-100/[0.1] shadow-[inset_0_1px_0_rgba(234,242,255,0.42),0_0_24px_rgba(186,230,253,0.16)] backdrop-blur-sm" />
          <div className="absolute left-1/2 top-[7.1rem] h-3 w-24 -translate-x-1/2 rounded-full bg-sky-100/38 shadow-[inset_0_1px_0_rgba(255,255,255,0.44),0_0_22px_rgba(186,230,253,0.28)]" />
          <div className="lab-loader-glass absolute left-1/2 top-28 h-40 w-52 -translate-x-1/2 overflow-hidden border border-sky-100/40 bg-sky-100/[0.09] shadow-[inset_0_1px_0_rgba(234,242,255,0.34),inset_0_-20px_42px_rgba(96,216,255,0.1),0_0_58px_rgba(96,216,255,0.2)] backdrop-blur-md sm:h-44 sm:w-60">
            <div
              className="lab-loader-liquid absolute inset-x-4 bottom-4 h-[5.85rem] overflow-hidden rounded-b-[4.2rem] bg-gradient-to-br from-[#afff5d] via-[#28e32f] to-[#10d85e] shadow-[inset_0_18px_26px_rgba(255,255,255,0.18),0_0_42px_rgba(40,227,47,0.46)] sm:h-[6.65rem]"
              style={{
                background:
                  "linear-gradient(135deg, #afff5d 0%, #28e32f 48%, #10d85e 100%)",
                boxShadow:
                  "inset 0 18px 26px rgba(255,255,255,0.18), 0 0 42px rgba(40,227,47,0.46)",
              }}
            >
              <div className="lab-loader-wave absolute -left-10 -top-5 h-12 w-72 rounded-[50%] bg-white/18" />
              <span className="lab-loader-bubble absolute left-8 top-10 size-3 rounded-full bg-white/56" />
              <span className="lab-loader-bubble absolute left-20 top-14 size-2 rounded-full bg-white/44 [animation-delay:0.35s]" />
              <span className="lab-loader-bubble absolute right-8 top-8 size-4 rounded-full bg-white/38 [animation-delay:0.7s]" />
              <span className="lab-loader-bubble absolute right-20 top-16 size-1.5 rounded-full bg-white/45 [animation-delay:1s]" />
            </div>
            <div className="absolute left-10 top-5 h-24 w-3 rounded-full bg-white/26 blur-[1px]" />
            <div className="absolute right-11 top-10 h-16 w-1.5 rounded-full bg-sky-100/22" />
          </div>
        </div>
        {failed ? (
          <div className="text-center">
            <p className="text-lg font-medium text-sky-50" role="status">
              The lab couldn’t load
            </p>
            <Button
              type="button"
              variant="outline"
              className="mt-4 rounded-full border-sky-100/30 bg-sky-100/10 px-5 text-sky-50 hover:bg-sky-100/20 hover:text-white focus-visible:ring-sky-200/70"
              onClick={onRetry}
            >
              Retry lab
            </Button>
          </div>
        ) : (
          <div className="text-center" role="status">
            <div aria-hidden="true" className="font-mono text-5xl font-semibold leading-none tracking-tight text-sky-50 sm:text-6xl">
              {ready ? (
                <span className="tabular-nums">100</span>
              ) : (
                <CountUp to={100} duration={2.6} className="tabular-nums" />
              )}
              <span className="ml-1.5 text-sky-50">%</span>
            </div>
            <p className="mt-4 text-base font-semibold uppercase tracking-[0.3em] text-sky-100/88 sm:text-lg">
              Loading lab environment
            </p>
          </div>
        )}
        <style jsx>{`
          .lab-loader-flask {
            animation: flask-mix 1.7s cubic-bezier(0.32, 0.72, 0, 1)
              infinite;
            transform-origin: 50% 34%;
          }

          .lab-loader-glass {
            clip-path: polygon(
              32% 0,
              68% 0,
              89% 70%,
              84% 92%,
              73% 100%,
              27% 100%,
              16% 92%,
              11% 70%
            );
          }

          .lab-loader-air-bubble {
            position: absolute;
            border-radius: 9999px;
            background: #35ea47;
            box-shadow: 0 0 20px rgba(53, 234, 71, 0.72);
            animation: air-bubble-rise 1.85s cubic-bezier(0.32, 0.72, 0, 1)
              infinite;
          }

          .lab-loader-liquid {
            animation: liquid-pulse 1.7s cubic-bezier(0.32, 0.72, 0, 1)
              infinite;
            border-radius: 54% 46% 38% 42% / 24% 28% 62% 64%;
          }

          .lab-loader-wave {
            animation: liquid-wave 1.18s cubic-bezier(0.32, 0.72, 0, 1)
              infinite;
          }

          .lab-loader-bubble {
            animation: bubble-rise 1.38s cubic-bezier(0.32, 0.72, 0, 1)
              infinite;
          }

          @keyframes flask-mix {
            0%,
            100% {
              transform: rotate(-3deg) translate3d(0, 0, 0);
            }
            35% {
              transform: rotate(4deg) translate3d(6px, -2px, 0);
            }
            68% {
              transform: rotate(-1.5deg) translate3d(-5px, 2px, 0);
            }
          }

          @keyframes air-bubble-rise {
            0% {
              opacity: 0;
              transform: translate3d(0, 28px, 0) scale(0.55);
            }
            22% {
              opacity: 0.95;
            }
            100% {
              opacity: 0;
              transform: translate3d(5px, -22px, 0) scale(1.16);
            }
          }

          @keyframes liquid-pulse {
            0%,
            100% {
              transform: translate3d(0, 0, 0) rotate(-1deg) scaleY(1);
            }
            45% {
              transform: translate3d(0, -7px, 0) rotate(2deg) scaleY(1.07);
            }
          }

          @keyframes liquid-wave {
            0% {
              transform: translate3d(-24px, 0, 0) rotate(-2deg);
            }
            100% {
              transform: translate3d(24px, 3px, 0) rotate(8deg);
            }
          }

          @keyframes bubble-rise {
            0% {
              opacity: 0;
              transform: translate3d(0, 18px, 0) scale(0.75);
            }
            30% {
              opacity: 0.95;
            }
            100% {
              opacity: 0;
              transform: translate3d(4px, -26px, 0) scale(1.1);
            }
          }
        `}</style>
      </div>
    </div>
  );
}
