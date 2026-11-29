import { requireStaff } from "@/data/auth";
import { getHomeSections } from "@/data/home-sections";

import { HomeView } from "./home-view";

/** Data boundary of /admin/home (contract §2.21): every landing section, in the page's order. */
export async function HomeContent() {
  await requireStaff();
  const sections = await getHomeSections();
  return <HomeView sections={sections} siteHref="/" slidesHref="/admin/home/slides" />;
}
