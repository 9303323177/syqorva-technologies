import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const outDir = path.join(rootDir, "mobile-www");

const FILES_TO_COPY = [
  "index.html",
  "404.html",
  "manifest.webmanifest",
];

const DIRS_TO_COPY = [
  "assets",
  "services",
  "portfolio",
  "client",
  "admin",
];

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

for (const file of FILES_TO_COPY) {
  const src = path.join(rootDir, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
  }
}

for (const dir of DIRS_TO_COPY) {
  const src = path.join(rootDir, dir);
  if (fs.existsSync(src)) {
    fs.cpSync(src, path.join(outDir, dir), { recursive: true });
  }
}

// Ensure Three.js vendor files exist inside mobile-www/assets/vendor even on fresh CI clones
const threeBuildDir = path.join(rootDir, "node_modules", "three", "build");
const vendorOutDir = path.join(outDir, "assets", "vendor");
fs.mkdirSync(vendorOutDir, { recursive: true });
if (fs.existsSync(threeBuildDir)) {
  for (const name of fs.readdirSync(threeBuildDir)) {
    if (name.startsWith("three") && name.endsWith(".js")) {
      fs.copyFileSync(path.join(threeBuildDir, name), path.join(vendorOutDir, name));
    }
  }
}

console.log("Built mobile-www bundle cleanly.");
