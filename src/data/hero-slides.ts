import "server-only";

import { cache } from "react";

import type { AdminHeroSlide } from "@/domain/hero-admin";
import { serverEnv } from "@/lib/env.server";

import { apiListHeroSlides } from "./api/hero-slides";
import { mapHeroSlide } from "./api/mappers";
import { requireApiToken } from "./auth";
import * as mock from "./mock/hero-slides";
import { dataSource } from "./source";

/**
 * Hero slides read seam (contract §2.22): the working list (drafts and published) in the carousel's
 * order, or the archive, newest first.
 */
export function getHeroSlides({ archived = false }: { archived?: boolean } = {}) {
  return readHeroSlides(archived);
}

/** Cached per request by the flag (an options object would never be the same argument twice). */
const readHeroSlides = cache(async (archived: boolean): Promise<AdminHeroSlide[]> => {
  if ((await dataSource()) === "api") {
    const { data } = await apiListHeroSlides(await requireApiToken(), archived);
    const hosts = serverEnv.mediaHosts();
    return data.results
      .map((slide) => mapHeroSlide(slide, hosts))
      .filter((slide) => slide !== null);
  }
  return mock.getHeroSlides(archived);
});
