import { requireStaff } from "@/data/auth";
import { getHeroSlides } from "@/data/hero-slides";

import { HeroSlidesView } from "./hero-slides-view";

/**
 * Data boundary of /admin/home/slides (contract §2.22): the working list in the carousel's order and
 * the archive, newest first.
 */
export async function HeroSlidesContent() {
  await requireStaff();
  const [slides, archived] = await Promise.all([
    getHeroSlides(),
    getHeroSlides({ archived: true }),
  ]);
  return <HeroSlidesView slides={slides} archived={archived} homeHref="/admin/home" siteHref="/" />;
}
