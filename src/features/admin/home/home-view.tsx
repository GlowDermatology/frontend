"use client";

import type { Route } from "next";

import { buttonStyles } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { HomeSection } from "@/domain/home-section";
import { useCopy } from "@/lib/i18n/admin-context";

import { PageHeader } from "../shared/page-header";
import { homeSectionsCopy } from "./copy";
import { SectionCard } from "./section-card";

/** /admin/home: the landing's sections in the page's order, each automatic or filled by hand. */
export function HomeView({ sections, siteHref }: { sections: HomeSection[]; siteHref: Route }) {
  const t = useCopy(homeSectionsCopy).page;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={t.eyebrow}
        title={t.title}
        actions={
          <a
            href={siteHref}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonStyles({ variant: "outline", size: "sm" })}
          >
            <Icon name="globe" size={16} />
            {t.open}
          </a>
        }
      />
      <p className="m-0 max-w-[760px] text-body text-ink-muted">{t.lead}</p>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-[repeat(2,minmax(0,1fr))]">
        {sections.map((section) => (
          <SectionCard key={section.key} section={section} />
        ))}
      </div>
    </div>
  );
}
