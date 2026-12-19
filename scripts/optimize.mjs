#!/usr/bin/env node
/**
 * Zero-dependency build & SEO validator for MijiaLAN-site (uses npx esbuild).
 * - Minifies styles.css and inlines it into index.html and en/index.html (<style id="site-styles">)
 *   to eliminate all render-blocking stylesheet requests.
 * - Validates and compacts JSON-LD (<script type="application/ld+json">) and Speculation Rules JSON.
 * - Minifies downloads.js -> downloads.min.js and analytics.js -> analytics.min.js.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function minify(relPath) {
  return execFileSync("npx", ["-y", "esbuild", resolve(root, relPath), "--minify", "--charset=utf8"], {
    encoding: "utf8",
  }).trim();
}

const cssMin = minify("styles.css");
const downloadsMin = minify("downloads.js");
const analyticsMin = minify("analytics.js");

writeFileSync(resolve(root, "downloads.min.js"), `${downloadsMin}\n`);
writeFileSync(resolve(root, "analytics.min.js"), `${analyticsMin}\n`);

for (const [htmlPath, prefix] of [
  ["index.html", "."],
  ["en/index.html", ".."],
]) {
  const fullPath = resolve(root, htmlPath);
  let html = readFileSync(fullPath, "utf8");

  const inlineStyleTag = `<style id="site-styles">${cssMin}</style>`;
  if (/<style id="site-styles">[\s\S]*?<\/style>/.test(html)) {
    html = html.replace(/<style id="site-styles">[\s\S]*?<\/style>/, () => inlineStyleTag);
  } else {
    html = html.replace(
      /<link\s+rel="stylesheet"\s+href="[^"]*styles\.css[^"]*"\s*\/>/,
      () => inlineStyleTag,
    );
  }

  // Validate and compact JSON-LD & speculationrules blocks
  for (const scriptType of ["application/ld+json", "speculationrules"]) {
    html = html.replace(
      new RegExp(`(<script type="${scriptType}">)([\\s\\S]*?)(<\\/script>)`, "g"),
      (_, open, body, close) => {
        const parsed = JSON.parse(body);
        return `${open}${JSON.stringify(parsed)}${close}`;
      },
    );
  }

  html = html
    .replace(
      /src="[^"]*downloads(?:\.min)?\.js[^"]*"/,
      `src="${prefix}/downloads.min.js?v=rs-0.5.4-b20"`,
    )
    .replace(
      /src="[^"]*analytics(?:\.min)?\.js[^"]*"/,
      `src="${prefix}/analytics.min.js?v=0.5.3-perf"`,
    );

  writeFileSync(fullPath, html);
  console.log(`Updated & validated ${htmlPath}`);
}

console.log(
  `Done: inline CSS=${cssMin.length}B, downloads.min.js=${downloadsMin.length}B, analytics.min.js=${analyticsMin.length}B`,
);
