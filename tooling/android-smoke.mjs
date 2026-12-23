// Installs the playground on a running emulator, plays both reply characters
// and a voice call, and fails if the app crashes or something never completes.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const app = "dev.sirenui.playground";
const [apk, tools] = process.argv.slice(2);
const sharp = createRequire(`${resolve(tools)}/`)("sharp");
mkdirSync("smoke", { recursive: true });

const adb = (...args) =>
  execFileSync("adb", args, { maxBuffer: 64 * 1024 * 1024 });
const shell = (command) => adb("shell", command).toString();

async function screenshot(name) {
  const image = adb("exec-out", "screencap", "-p");
  writeFileSync(`smoke/${name}.png`, image);
  // A small copy in the log, for reviewers who cannot download artifacts.
  const small = await sharp(image)
    .resize(360)
    .flatten()
    .jpeg({ quality: 55 })
    .toBuffer();
  console.log(`IMAGE ${name} ${small.toString("base64")}`);
}

/** Finds something on screen by its text or accessibility label. */
function find(label) {
  // A screen that never rests has no view to read, so never reuse the last one.
  const view = shell(
    "rm -f /sdcard/view.xml; uiautomator dump /sdcard/view.xml >/dev/null 2>&1; cat /sdcard/view.xml 2>/dev/null || true",
  );
  for (const [node] of view.matchAll(/<node [^>]*>/g)) {
    const names = [...node.matchAll(/(?:text|content-desc)="([^"]*)"/g)];
    if (!names.some(([, name]) => name === label)) continue;
    const [, x1, y1, x2, y2] = node
      .match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/)
      .map(Number);
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2, width: x2 - x1 };
  }
}
async function waitFor(label, seconds = 30) {
  for (let attempt = 0; attempt < seconds; attempt += 1) {
    const found = find(label);
    if (found) return found;
    await sleep(500);
  }
  await screenshot(`missing-${label.replace(/\W+/g, "-")}`);
  throw new Error(`"${label}" never appeared.`);
}

function errors() {
  return shell("logcat -d -v brief *:W")
    .split("\n")
    .filter((line) =>
      /FATAL EXCEPTION|Fatal signal|ReactNativeJS.*(Error|undefined is not)|SkSL|Reanimated\].*rror/.test(
        line,
      ),
    );
}

function open(route) {
  shell(
    `am start -W -a android.intent.action.VIEW -d siren-playground://${route} ${app}`,
  );
}

async function studio() {
  open("studio");
  const start = await waitFor("Start call", 60);
  shell(`input tap ${start.x} ${start.y}`);
  const end = await waitFor("End");
  for (let index = 1; index <= 5; index += 1) {
    await sleep(1_500);
    await screenshot(`studio-call-${index}`);
  }
  shell(`input tap ${end.x} ${end.y}`);
  await sleep(500);
  await screenshot("studio-ended");
  // The call closes itself and offers to start again.
  await waitFor("Start call");
  for (let index = 1; index <= 3; index += 1) {
    shell("input swipe 540 1900 540 700 600");
    await sleep(1_500);
    await screenshot(`studio-wall-${index}`);
  }
}

async function play(route, hold, approved) {
  open(route);
  const button = await waitFor("Play reply", 60);
  await screenshot(`${route}-0`);
  shell(`input tap ${button.x} ${button.y}`);
  for (let index = 1; index <= 8; index += 1) {
    await sleep(1_300);
    await screenshot(`${route}-${index}`);
  }
  // The phone is leaning to its right for the rest of this run.
  adb("emu", "sensor", "set", "acceleration", "-4:8.9:0");
  const target = await waitFor(hold, 40);
  await sleep(5_000);
  await screenshot(`${route}-tilted`);
  const x = Math.round(target.x - target.width / 4);
  const held = `input swipe ${x} ${Math.round(target.y)} ${x + 6} ${Math.round(target.y)}`;
  // Software rendering is slow and slows the animation down with it.
  shell(`${held} 6000`);
  await waitFor(approved, 20);
  await screenshot(`${route}-approved`);
  adb("emu", "sensor", "set", "acceleration", "0:9.8:0");
}

adb("install", "-r", apk);
shell("logcat -c");
const booked = "Booked for Friday, 7:30";
const scenes = {
  liquid: () => play("liquid", "Hold to book", booked),
  robot: () => play("robot", "Hold to book Marlow House", booked),
  studio,
};
// One broken scene must not hide what the others would show.
for (const [name, run] of Object.entries(scenes))
  try {
    await run();
    console.log(`${name}: completed`);
  } catch (error) {
    console.error(`${name}: ${error.message}`);
    process.exitCode = 1;
  }
writeFileSync("smoke/logcat.txt", adb("logcat", "-d"));
const found = errors();
if (found.length) {
  console.error(found.slice(0, 40).join("\n"));
  process.exitCode = 1;
}
if (!shell(`pidof ${app}`).trim()) throw new Error("The app is not running.");
