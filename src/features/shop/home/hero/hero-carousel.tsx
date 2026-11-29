"use client";

import {
  Children,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

import type { HeroTone } from "@/domain/hero";
import { cn } from "@/lib/cn";

/**
 * The hero carousel: one slide at a time, cross-faded. The slides are rendered on the server and passed
 * as children; this component only decides which one shows.
 *
 * - Arrows, dots (each a button), ← / → on the keyboard and a swipe on touch screens.
 * - It moves on by itself: the active dot fills for `INTERVAL` and its `animationend` shows the next
 *   slide, so there is no timer to keep in step. The fill is paused in CSS while the pointer is over the
 *   stage, while a control has keyboard focus and after «pause» (WCAG 2.2.2); under reduced motion it
 *   does not run, so nothing moves on its own.
 * - Slides that are not shown are `inert` (no focus, not read) and their pictures are not downloaded
 *   until they are about to show (`useHeroMedia`).
 */

const INTERVAL_SECONDS = 7;
const SWIPE_MIN = 44;

export interface HeroCarouselLabels {
  label: string;
  previous: string;
  next: string;
  pause: string;
  play: string;
  /** Per slide, in order (plain strings: the labels come from a server component). */
  slides: ReadonlyArray<string>;
  goTo: ReadonlyArray<string>;
  counters: ReadonlyArray<string>;
}

const MediaContext = createContext<ReadonlySet<number> | null>(null);

/** Whether slide `index` may download its pictures; always true outside a carousel (the admin preview). */
export function useHeroMedia(index: number): boolean {
  const ready = useContext(MediaContext);
  return ready === null || ready.has(index);
}

function Arrow({
  side,
  label,
  onClick,
}: {
  side: "previous" | "next";
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        // Beside the dots up to 72rem; from there on the stage's edges, at its middle.
        "gd-hero-arrow flex size-9 shrink-0 items-center justify-center rounded-full",
        "nav:absolute nav:top-[calc((100%-36px)/2)] nav:z-[4] nav:size-11 nav:-translate-y-1/2",
        side === "previous" ? "nav:-left-[22px]" : "nav:-right-[22px]",
      )}
    >
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={side === "previous" ? "M14.5 6 8.5 12l6 6" : "M9.5 6l6 6-6 6"} />
      </svg>
    </button>
  );
}

export function HeroCarousel({
  labels,
  tones,
  children,
}: {
  labels: HeroCarouselLabels;
  /** Each slide's tone, in order: the counter and the pause button sit on the active slide's picture. */
  tones: ReadonlyArray<HeroTone>;
  children: ReactNode;
}) {
  const slides = Children.toArray(children);
  const count = slides.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  // Set by the first change: the content's entrance animation is for changes, not for the first paint.
  const [moved, setMoved] = useState(false);
  // Slides whose pictures may load: the first one from the server, then each slide before it shows.
  const [ready, setReady] = useState<ReadonlySet<number>>(() => new Set([0]));
  const swipe = useRef<{ x: number; y: number } | null>(null);

  const allow = useCallback(
    (around: number) =>
      setReady((current) => {
        const wanted = [around, (around + 1) % count].filter((slide) => !current.has(slide));
        return wanted.length ? new Set([...current, ...wanted]) : current;
      }),
    [count],
  );

  const go = useCallback(
    (to: number) => {
      const next = ((to % count) + count) % count;
      allow(next);
      setIndex(next);
      setMoved(true);
    },
    [allow, count],
  );

  // Once the page is idle, fetch the second slide's picture so the first change is not a blank frame.
  useEffect(() => {
    if (count < 2) return;
    const timer = window.setTimeout(() => allow(0), 1500);
    return () => window.clearTimeout(timer);
  }, [allow, count]);

  if (count === 0) return null;
  const animated = count > 1;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!animated || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowRight") go(index + 1);
    else if (event.key === "ArrowLeft") go(index - 1);
    else return;
    event.preventDefault();
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    swipe.current = event.pointerType === "mouse" ? null : { x: event.clientX, y: event.clientY };
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || !animated) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    go(dx < 0 ? index + 1 : index - 1);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label={labels.label}
      data-hero=""
      data-tone={tones[index] ?? "espresso"}
      data-autoplay={animated ? "" : undefined}
      data-paused={paused ? "" : undefined}
      data-moved={moved ? "" : undefined}
      style={{ "--gd-hero-interval": `${INTERVAL_SECONDS}s` } as CSSProperties}
      onKeyDown={onKeyDown}
      className="gd-hero relative min-w-0"
    >
      <div
        className="gd-hero-stage relative touch-pan-y overflow-hidden rounded-lg shadow-lg"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        <MediaContext.Provider value={ready}>
          <div aria-live={paused || !animated ? "polite" : "off"} className="gd-hero-list grid">
            {slides.map((slide, position) => {
              const active = position === index;
              return (
                <div
                  key={position}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={labels.slides[position]}
                  aria-hidden={active ? undefined : true}
                  inert={!active}
                  data-active={active ? "" : undefined}
                  className="gd-hero-item min-w-0 [grid-area:1/1]"
                >
                  {slide}
                </div>
              );
            })}
          </div>
        </MediaContext.Provider>

        {animated ? (
          <div className="gd-hero-meta absolute top-3.5 right-3.5 z-[4] flex items-center gap-2 rounded-full py-1 pr-1 pl-3 motion-reduce:pr-3 sm:top-[18px] sm:right-[18px]">
            <span className="text-caption font-bold tracking-[0.1em] tabular-nums">
              {labels.counters[index]}
            </span>
            <button
              type="button"
              aria-pressed={paused}
              aria-label={paused ? labels.play : labels.pause}
              title={paused ? labels.play : labels.pause}
              onClick={() => setPaused((value) => !value)}
              className="gd-hero-pause flex size-7 items-center justify-center rounded-full motion-reduce:hidden"
            >
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24">
                {paused ? (
                  <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
                ) : (
                  <path
                    d="M9 6v12M15 6v12"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </button>
          </div>
        ) : null}
      </div>

      {animated ? (
        <div className="mt-3 flex h-9 items-center justify-center gap-2 nav:h-6 nav:gap-0">
          <Arrow side="previous" label={labels.previous} onClick={() => go(index - 1)} />
          <div className="flex items-center">
            {slides.map((_, position) => {
              const active = position === index;
              return (
                <button
                  key={position}
                  type="button"
                  aria-label={labels.goTo[position]}
                  aria-current={active ? "true" : undefined}
                  onClick={() => go(position)}
                  className="gd-hero-dot group flex h-6 min-w-6 items-center justify-center px-1"
                >
                  <span
                    className={cn(
                      "relative block h-1.5 overflow-hidden rounded-full transition-[width,background-color] duration-300",
                      active ? "w-7 bg-ink/20" : "w-1.5 bg-ink/30 group-hover:bg-ink/60",
                    )}
                  >
                    {active ? (
                      <span
                        key={index}
                        onAnimationEnd={() => go(index + 1)}
                        className="gd-hero-progress absolute inset-0 origin-left rounded-full bg-gold-ink"
                      />
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
          <Arrow side="next" label={labels.next} onClick={() => go(index + 1)} />
        </div>
      ) : null}
    </section>
  );
}
