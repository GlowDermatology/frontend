import { getAssistantStatus } from "@/data/assistant";
import { requireStaff } from "@/data/auth";
import { getHeroSlides } from "@/data/hero-slides";
import { getSceneSetup } from "@/data/scenes";

import { HeroSlidesView } from "./hero-slides-view";

/**
 * Data boundary of /admin/home/slides (contract §2.22): the working list in the carousel's order, the
 * archive (newest first), and what the AI may do in the editor: the assistant's switch («AI bilan
 * yozish») and the scenes' switches with the AI templates («AI bilan yaratish»).
 */
export async function HeroSlidesContent() {
  await requireStaff();
  const [slides, archived, assistant, scenes] = await Promise.all([
    getHeroSlides(),
    getHeroSlides({ archived: true }),
    getAssistantStatus(),
    getSceneSetup(),
  ]);
  return (
    <HeroSlidesView
      slides={slides}
      archived={archived}
      homeHref="/admin/home"
      siteHref="/"
      ai={{
        texts: assistant.enabled,
        pictures: scenes.status.enabled && scenes.status.aiEnabled,
        templates: scenes.templates.filter((template) => template.kind === "ai_scene"),
      }}
    />
  );
}
