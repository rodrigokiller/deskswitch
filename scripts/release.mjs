// Publishes a version to the update feed: a GitHub release in package.json build.publish (rodrigokiller/deskswitch),
// where the installed apps look shortly after opening and every four hours.
//
//   npm run release              checks, asks, builds the installer and publishes it
//   npm run release -- --dry     only checks and says what it would do
//   npm run release -- --yes     skips the question
//
// A release reaches every installed app, so without --yes it asks first, and with no terminal to ask in it stops.
// 1. gh must be logged in and the repository must exist and be public (the updater reads releases without a token).
// 2. The version in package.json must be newer than the latest release, and CHANGELOG.md must have its notes.
// 3. Builds with electron-builder (npm run dist) into release/.
// 4. Zips the app folder with its manifest, for the update prepared beside the installed app (scripts/staged-package.mjs).
// 5. Creates the release as a draft with the installer, its blockmap, latest.yml, the zip and its manifest, then
//    publishes it, so no app ever sees a release whose files are still uploading.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { packageStaged } from "./staged-package.mjs";

const root = join(import.meta.dirname, "..");
const argv = process.argv.slice(2);
const dry = argv.includes("--dry");
const yes = argv.includes("--yes");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const { owner, repo } = pkg.build.publish;
const slug = `${owner}/${repo}`;
const tag = `v${pkg.version}`;

function die(message) {
  console.error(`\nerro: ${message}\n`);
  process.exit(1);
}
const gh = (...args) => execFileSync("gh", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const tryGh = (...args) => {
  try {
    return gh(...args);
  } catch {
    return null;
  }
};
const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, "").split(".").map(Number));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
};

if (tryGh("auth", "status") === null) die("o gh não está logado. Rode gh auth login.");
const visibility = tryGh("repo", "view", slug, "--json", "visibility", "--jq", ".visibility");
if (visibility === null) die(`o repositório ${slug} não existe ou não está acessível. Crie-o antes de publicar.`);
if (visibility !== "PUBLIC") die(`o repositório ${slug} é ${visibility.toLowerCase()}: o atualizador só lê releases de um repositório público.`);
const latest = tryGh("release", "view", "--repo", slug, "--json", "tagName", "--jq", ".tagName");
if (latest && !newer(tag, latest)) die(`a versão ${pkg.version} não é mais nova que a última publicada (${latest}). Suba a versão no package.json.`);
const changelog = readFileSync(join(root, "CHANGELOG.md"), "utf8");
const notes = changelog.split(/\r?\n\r?\n/).find((block) => block.startsWith(`**${pkg.version} `));
if (!notes) die(`o CHANGELOG.md não tem as notas da ${pkg.version}.`);

const installer = join(root, "release", `DeskSwitch-Setup-${pkg.version}.exe`);
const files = [installer, `${installer}.blockmap`, join(root, "release", "latest.yml")];
console.log(`\nDeskSwitch ${pkg.version} → ${slug} (${tag}), última publicada: ${latest ?? "nenhuma"}.`);
console.log(`Notas:\n${notes}\n`);
if (dry) process.exit(0);
if (!yes) {
  if (!process.stdin.isTTY) die("sem terminal para confirmar. Use --yes se quiser publicar sem pergunta.");
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await ask.question(`Gerar o instalador e publicar ${tag} para todos os apps instalados? (s/N) `);
  ask.close();
  if (!/^s(im)?$/i.test(answer.trim())) die("cancelado.");
}

const build = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "dist"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
if (build.status !== 0) die("o build do instalador falhou.");
for (const file of files) if (!existsSync(file)) die(`o build não gerou ${file}.`);
const staged = await packageStaged(join(root, "release", "win-unpacked"), join(root, "release"), pkg.version);
console.log(`Pacote para atualizar ao lado: ${staged.data.file}, ${(staged.data.size / 1024 / 1024).toFixed(1)} MB, ${staged.data.files} entradas.`);
files.push(staged.zip, staged.manifest);

const folder = mkdtempSync(join(tmpdir(), "deskswitch-release-"));
const notesFile = join(folder, "notes.md");
writeFileSync(notesFile, notes);
try {
  gh("release", "create", tag, ...files, "--repo", slug, "--title", `DeskSwitch ${pkg.version}`, "--notes-file", notesFile, "--draft");
  gh("release", "edit", tag, "--repo", slug, "--draft=false", "--latest");
} finally {
  rmSync(folder, { recursive: true, force: true });
}
console.log(`\nPublicada: https://github.com/${slug}/releases/tag/${tag}\n`);
