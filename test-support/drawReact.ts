/**
 * Render a package component to HTML in a node test, for real: esbuild
 * bundles the `.tsx` with React and the package's i18n, and
 * `react-dom/server` draws it. Shared by the component tests under src/react.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

export interface Drawer<P> {
  draw: (props: P) => string;
  /** Removes the bundle written for the test. */
  dispose: () => void;
}

/** `component` is the module's path from src/react, e.g. "./ProofStep.tsx"; its default export is drawn. */
export async function drawer<P>(component: string): Promise<Drawer<P>> {
  const out = await build({
    stdin: {
      contents: `import { createElement } from "react";
        import { renderToStaticMarkup } from "react-dom/server";
        import Component from ${JSON.stringify(component)};
        export const draw = (props) => renderToStaticMarkup(createElement(Component, props));`,
      resolveDir: fileURLToPath(new URL("../src/react/", import.meta.url)),
      loader: "tsx",
    },
    bundle: true, format: "cjs", platform: "node", jsx: "automatic", write: false, logLevel: "silent",
  });
  const dir = mkdtempSync(join(tmpdir(), "draw-react-"));
  const file = join(dir, "draw.cjs");
  writeFileSync(file, out.outputFiles[0].text);
  const { draw } = (await import(pathToFileURL(file).href)).default as { draw: (props: P) => string };
  return { draw, dispose: () => rmSync(dir, { recursive: true, force: true }) };
}

/** The words a person reads in drawn HTML. */
export const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
