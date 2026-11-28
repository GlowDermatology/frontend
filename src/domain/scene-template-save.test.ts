import { describe, expect, it } from "vitest";

import { templateSaveField } from "./scene";

describe("templateSaveField", () => {
  it("points a refused save at the field staff must change", () => {
    expect(templateSaveField("scene_custom_refused")).toBe("text");
    expect(templateSaveField("template_reference_product")).toBe("reference");
    expect(templateSaveField("template_reference_people")).toBe("reference");
    expect(templateSaveField("provider_unavailable")).toBe("form");
    expect(templateSaveField("")).toBe("form");
  });
});
