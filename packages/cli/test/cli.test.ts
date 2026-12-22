import { access, mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { add, init, update } from "../src/commands";
import { run } from "../src/run";

let fixture: string;
beforeEach(async () => {
  fixture = await mkdtemp(join(tmpdir(), "siren-cli-test-"));
  await writeFile(
    join(fixture, "package.json"),
    JSON.stringify({ dependencies: { expo: "57.0.11" } }),
  );
});

describe("CLI fixtures", () => {
  it("initializes and resolves registry dependencies", async () => {
    await init(fixture);
    await add(fixture, ["waveform-scrubber"]);
    expect(
      await readFile(join(fixture, "siren/components/waveform.tsx"), "utf8"),
    ).toContain("export const Waveform");
    expect(
      await readFile(join(fixture, ".siren/installed.json"), "utf8"),
    ).toContain("waveform-scrubber");
  });

  it("never overwrites local modifications during update", async () => {
    await init(fixture);
    await add(fixture, ["waveform"]);
    const target = join(fixture, "siren/components/waveform.tsx");
    await writeFile(target, "// local change\n");
    await update(fixture, "waveform");
    expect(await readFile(target, "utf8")).toBe("// local change\n");
    expect(await readFile(`${target}.siren-update`, "utf8")).toContain(
      "export const Waveform",
    );
  });

  it("adds nothing when any target would be overwritten", async () => {
    const target = join(fixture, "siren/components/waveform-scrubber.tsx");
    await mkdir(join(fixture, "siren/components"), { recursive: true });
    await writeFile(target, "// mine\n");
    await expect(add(fixture, ["waveform-scrubber"])).rejects.toThrow(
      "siren/components/waveform-scrubber.tsx",
    );
    expect(await readFile(target, "utf8")).toBe("// mine\n");
    await expect(
      access(join(fixture, "siren/components/waveform.tsx")),
    ).rejects.toThrow();
    await expect(
      access(join(fixture, ".siren/installed.json")),
    ).rejects.toThrow();
  });

  it("does not report a shared file updated by another component as edited", async () => {
    await add(fixture, ["live-waveform", "agent-visualizer"]);
    const state = join(fixture, ".siren/installed.json");
    const installed = JSON.parse(await readFile(state, "utf8"));
    installed.components["agent-visualizer"].files["siren/motion.ts"] =
      "hash-from-an-older-release";
    await writeFile(state, JSON.stringify(installed));
    await update(fixture, "agent-visualizer");
    await expect(
      access(join(fixture, "siren/motion.ts.siren-update")),
    ).rejects.toThrow();
  });
});

describe("CLI arguments", () => {
  const cwd = process.cwd();
  afterEach(() => {
    process.chdir(cwd);
    process.exitCode = undefined;
  });
  const installed = async () =>
    Object.keys(
      JSON.parse(await readFile(join(fixture, ".siren/installed.json"), "utf8"))
        .components,
    );

  it("adds every named component from the current directory", async () => {
    process.chdir(fixture);
    await run(["add", "waveform", "recording-timer"]);
    expect(await installed()).toEqual(["waveform", "recording-timer"]);
    await run(["diff", "waveform"]);
    await run(["update", "waveform"]);
  });

  it.each([
    [["--cwd", "ROOT", "add", "waveform"]],
    [["add", "--cwd=ROOT", "waveform"]],
    [["add", "waveform", "--cwd", "ROOT"]],
  ])("accepts --cwd in any position: %j", async (argv) => {
    await run(argv.map((value) => value.replace("ROOT", fixture)));
    expect(await installed()).toEqual(["waveform"]);
  });

  it.each([[["add"]], [["remove", "waveform"]], [["add", "waveform", "--x"]]])(
    "rejects invalid input: %j",
    async (argv) => {
      await expect(run([...argv, "--cwd", fixture])).rejects.toThrow();
    },
  );
});
