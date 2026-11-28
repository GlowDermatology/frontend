import "server-only";

import { cache } from "react";

import type { HomeSection } from "@/domain/home-section";

import { apiListHomeSections } from "./api/home-sections";
import { mapHomeSection } from "./api/mappers";
import { requireApiToken } from "./auth";
import * as mock from "./mock/home-sections";
import { dataSource } from "./source";

/** «Bosh sahifa» read seam (contract §2.21): every landing section, in the page's order. */
export const getHomeSections = cache(async (): Promise<HomeSection[]> => {
  if ((await dataSource()) === "api") {
    const { data } = await apiListHomeSections(await requireApiToken());
    return data.results.map(mapHomeSection).filter((section) => section !== null);
  }
  return mock.getHomeSections();
});
