"use client";

import { useEffect, useRef, useState } from "react";

import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  HERO_LANGUAGES,
  previewSlide,
  type AdminHeroContent,
  type AdminHeroSlide,
  type HeroLanguage,
} from "@/domain/hero-admin";
import { useAdminLocale, useCopy } from "@/lib/i18n/admin-context";

import { heroSlidesCopy, type PreviewDevice } from "./copy";
import {
  HERO_PREVIEW_PATH,
  PREVIEW_THEMES,
  isPreviewReport,
  type PreviewState,
  type PreviewTheme,
} from "./preview-protocol";

/**
 * The devices the preview stands for. The frame is this wide in CSS pixels, so the storefront's own
 * viewport rules decide the slide's shape: 5:4 where the carousel stands beside the headline on a
 * computer (`--gd-hero-aspect`), 3:2 in one column on a tablet, and on a phone the page as it is at
 * 390 px (the picture on top, the content under it, the page's gutter around).
 */
const DEVICES: Record<
  PreviewDevice,
  { width: number; height: number; aspect: string | null; gutter: boolean }
> = {
  desktop: { width: 696, height: Math.round((696 * 4) / 5), aspect: "5 / 4", gutter: false },
  tablet: { width: 760, height: Math.round((760 * 2) / 3), aspect: null, gutter: false },
  phone: { width: 390, height: 760, aspect: null, gutter: true },
};
const DEVICE_ORDER: ReadonlyArray<PreviewDevice> = ["desktop", "tablet", "phone"];
const DEBOUNCE_MS = 150;

type Copy = "draft" | "live";

/**
 * The live preview: the storefront's real slide in an `<iframe>` of the bare preview page, drawn at
 * the device's true width and scaled down to fit the column. The state goes to the frame with
 * `postMessage` (same origin only; see `preview-protocol.ts`), debounced, on every change of the form
 * or of the controls: device, language, the website's theme, and the draft or the live copy.
 */
export function SlidePreview({
  slide,
  draft,
}: {
  slide: AdminHeroSlide;
  /** The draft as the form has it now, unsaved changes included. */
  draft: AdminHeroContent;
}) {
  const t = useCopy(heroSlidesCopy).preview;
  const adminLocale = useAdminLocale();
  const [device, setDevice] = useState<PreviewDevice>("desktop");
  const [language, setLanguage] = useState<HeroLanguage>(adminLocale);
  const [theme, setTheme] = useState<PreviewTheme>("light");
  const [copy, setCopy] = useState<Copy>("draft");
  const [reported, setReported] = useState<{ device: PreviewDevice; height: number } | null>(null);
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const ready = useRef(false);
  const latest = useRef<PreviewState | null>(null);

  const shownCopy: Copy = copy === "live" && slide.live ? "live" : "draft";
  const content = shownCopy === "live" && slide.live ? slide.live : draft;
  const spec = DEVICES[device];
  const state: PreviewState = {
    type: "gd-hero-preview:state",
    slide: previewSlide(slide, content, language),
    locale: language,
    aspect: spec.aspect,
    theme,
    gutter: spec.gutter,
  };
  const serialised = JSON.stringify(state);

  // The device a size report is for (reports arrive outside React's render).
  const deviceRef = useRef(device);
  useEffect(() => {
    deviceRef.current = device;
  }, [device]);

  // The frame says when it listens; from then on every change is posted, debounced.
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const target = frame.current?.contentWindow;
      if (event.origin !== window.location.origin || !target || event.source !== target) return;
      if (!isPreviewReport(event.data)) return;
      if (event.data.type === "gd-hero-preview:ready") {
        ready.current = true;
        if (latest.current) target.postMessage(latest.current, window.location.origin);
        return;
      }
      const height = event.data.height;
      if (height > 0) setReported({ device: deviceRef.current, height });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    const next = JSON.parse(serialised) as PreviewState;
    latest.current = next;
    if (!ready.current) return;
    const timer = window.setTimeout(() => {
      frame.current?.contentWindow?.postMessage(next, window.location.origin);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [serialised]);

  // The room the frame may take: the column's width and what the window leaves it in height.
  useEffect(() => {
    const node = column.current;
    if (!node) return;
    const measure = () =>
      setRoom({
        width: node.clientWidth,
        // What is left of the window under the dialog's heading and the controls, above its buttons.
        height: Math.max(320, window.innerHeight - 440),
      });
    measure();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(measure) : null;
    observer?.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  // A phone slide is as tall as its content (the frame reports it); the others have a fixed shape.
  const height = device === "phone" && reported?.device === "phone" ? reported.height : spec.height;
  const scale = room ? Math.min(1, room.width / spec.width, room.height / height) : 1;

  return (
    <section
      aria-labelledby="hero-preview-title"
      className="flex min-w-0 flex-col gap-3"
      data-slide-preview=""
      data-device={device}
      data-copy={shownCopy}
    >
      <div className="flex flex-col gap-0.5">
        <h3 id="hero-preview-title" className="m-0 text-subheading text-ink">
          {t.title}
        </h3>
        <p className="m-0 text-body-sm text-ink-muted">
          {shownCopy === "live" ? t.liveNote : t.draftNote}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SegmentedControl<PreviewDevice>
          label={t.device}
          size="sm"
          value={device}
          onChange={setDevice}
          options={DEVICE_ORDER.map((value) => ({ value, label: t.devices[value] }))}
        />
        <SegmentedControl<HeroLanguage>
          label={t.language}
          size="sm"
          value={language}
          onChange={setLanguage}
          options={HERO_LANGUAGES.map((value) => ({ value, label: t.languageNames[value] }))}
        />
        <SegmentedControl<PreviewTheme>
          label={t.theme}
          size="sm"
          value={theme}
          onChange={setTheme}
          options={PREVIEW_THEMES.map((value) => ({ value, label: t.themes[value] }))}
        />
        {slide.live ? (
          <SegmentedControl<Copy>
            label={t.copy}
            size="sm"
            value={shownCopy}
            onChange={setCopy}
            options={[
              { value: "draft", label: t.copies.draft },
              { value: "live", label: t.copies.live },
            ]}
          />
        ) : null}
      </div>
      <div ref={column} className="min-w-0">
        <div
          className="mx-auto overflow-hidden rounded-lg border border-line bg-surface"
          style={{ width: spec.width * scale + 2, height: height * scale + 2 }}
        >
          <iframe
            ref={frame}
            src={HERO_PREVIEW_PATH}
            title={t.frame}
            tabIndex={-1}
            data-slide-preview-frame=""
            className="block origin-top-left border-0"
            style={{ width: spec.width, height, transform: `scale(${scale})` }}
          />
        </div>
      </div>
    </section>
  );
}
