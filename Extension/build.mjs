#!/usr/bin/env node
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const buildDir = path.join(root, "build");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
const manifest = JSON.parse(readFileSync(path.join(root, "manifest.chromium.json"), "utf8"));

delete manifest.$schema;
manifest.version = pkg.version;
manifest.description = pkg.description;

rmSync(buildDir, { recursive: true, force: true });
mkdirSync(path.join(buildDir, "popup"), { recursive: true });

writeFileSync(path.join(buildDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
cpSync(path.join(root, "contentscript.js"), path.join(buildDir, "contentscript.js"));
cpSync(path.join(root, "popup", "popup.chromium.html"), path.join(buildDir, "popup", "popup.html"));
cpSync(path.join(root, "popup", "popup.chromium.js"), path.join(buildDir, "popup", "popup.js"));
cpSync(path.join(root, "popup", "popup.chromium.css"), path.join(buildDir, "popup", "popup.css"));
cpSync(path.join(root, "assets", "icons"), path.join(buildDir, "icons"), { recursive: true });

console.log(`Built Discord Token Login v${pkg.version} -> ${buildDir}`);
