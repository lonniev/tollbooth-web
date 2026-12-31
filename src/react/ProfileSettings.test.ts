import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { text } from "../../test-support/drawReact.ts";
import type { ProfileSettingsProps } from "./ProfileSettings.tsx";

let draw: (props: ProfileSettingsProps) => string;
let dispose: () => void;

before(async () => {
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import { configureTollbooth } from "../config.ts";
        import ProfileSettings from "./ProfileSettings.tsx";
        configureTollbooth({ slug: "chart", appName: "ChartRemotely", mcpUrl: "/mcp" });
        export const draw = (props) => renderToStaticMarkup(createElement(ProfileSettings, props));`,
      resolveDir: fileURLToPath(new URL(".", import.meta.url)),
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  const dir = mkdtempSync(join(tmpdir(), "draw-settings-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  draw = ((await import(pathToFileURL(file).href)).default as { draw: (props: ProfileSettingsProps) => string }).draw;
  dispose = () => rmSync(dir, { recursive: true, force: true });
});
after(() => dispose());

describe("Profile settings", () => {
  it("places the existing light/dark toggle and text-size control together", () => {
    const html = draw({});
    const words = text(html);
    assert.match(words, /Appearance/);
    assert.match(html, /aria-label="Theme"/);
    assert.match(html, /aria-label="Light"/);
    assert.match(html, /aria-label="Dark"/);
    assert.doesNotMatch(html, /aria-label="System"/);
    assert.match(html, /aria-label="Text size"/);
    assert.match(html, /aria-label="Standard text"/);
    assert.match(html, /aria-label="Largest text"/);
    assert.match(html, /aria-label="Units"/);
    assert.match(html, /aria-label="Imperial"/);
    assert.match(html, /aria-label="Metric"/);
  });
});
