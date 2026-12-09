import { describe, expect, it } from "vitest";
import { normalizeCopilotMarkdown, parseCopilotBlocks, parseInlineTokens } from "../src/lib/format-copilot";

describe("Admin Copilot Markdown Formatting", () => {
  it("splits inline numbered list items while preserving decimals", () => {
    const raw =
      'Maine **Acrylic Folder Display Board** mein 5 products add kar diye hain taaki customers ko recommendations dikhein: 1. **Deluxe 45 mm ADC Notice Board (Single Door)** 2. **Deluxe 45 mm ADC Notice Board (Double Door)** 3. **Eco Premium Notice Board** · frame 3.5 mm.';

    const normalized = normalizeCopilotMarkdown(raw);
    const blocks = parseCopilotBlocks(normalized);

    expect(blocks[0]).toMatchObject({ type: "paragraph" });
    expect(blocks[1]).toMatchObject({
      type: "ol",
      items: [
        "**Deluxe 45 mm ADC Notice Board (Single Door)**",
        "**Deluxe 45 mm ADC Notice Board (Double Door)**",
        "**Eco Premium Notice Board** · frame 3.5 mm."
      ]
    });
  });

  it("parses bold, italic, inline code, and safe markdown links without allowing javascript urls", () => {
    const tokens = parseInlineTokens(
      "Updated `also_bought` on **Acrylic Board** — [Open editor](/admin/products/acrylic/edit) & [Bad](javascript:alert(1))"
    );
    expect(tokens).toEqual([
      { type: "text", text: "Updated " },
      { type: "code", text: "also_bought" },
      { type: "text", text: " on " },
      { type: "bold", text: "Acrylic Board" },
      { type: "text", text: " — " },
      { type: "link", text: "Open editor", href: "/admin/products/acrylic/edit" },
      { type: "text", text: " & " },
      { type: "text", text: "Bad" }
    ]);
  });
});
