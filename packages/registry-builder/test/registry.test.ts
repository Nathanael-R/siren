import { readFileSync } from "node:fs";
import { posix } from "node:path";
import { satisfies } from "semver";
import { describe, expect, it } from "vitest";
import { registryEntries } from "../../registry/src/entries";

describe("dependency graph", () => {
  it("contains no dependency cycles", () => {
    const byName = new Map(registryEntries.map((entry) => [entry.name, entry]));
    const visit = (name: string, path: string[]) => {
      expect(path).not.toContain(name);
      for (const dependency of byName.get(name)?.registryDependencies ?? [])
        visit(dependency, [...path, name]);
    };
    registryEntries.forEach((entry) => visit(entry.name, []));
  });
});

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

describe("installed components", () => {
  const byName = new Map(registryEntries.map((entry) => [entry.name, entry]));
  const withDependencies = (name: string): typeof registryEntries => {
    const entry = byName.get(name);
    if (!entry) throw new Error(`Unknown entry: ${name}`);
    return [entry, ...entry.registryDependencies.flatMap(withDependencies)];
  };

  it.each(registryEntries.map((entry) => entry.name))(
    "%s declares everything its files import",
    (name) => {
      const closure = withDependencies(name);
      const files = new Set(
        closure.flatMap((entry) =>
          entry.files.map((file) => file.path.replace(/\.tsx?$/, "")),
        ),
      );
      const entry = byName.get(name)!;
      const packages = new Set([
        ...entry.dependencies,
        ...Object.keys(entry.peerDependencies),
      ]);
      const missing: string[] = [];
      for (const file of entry.files)
        for (const [, specifier = ""] of read(
          `registry/src/${file.path}`,
        ).matchAll(/from ["']([^"']+)/g)) {
          const found = specifier.startsWith(".")
            ? files.has(posix.join(posix.dirname(file.path), specifier))
            : packages.has(
                specifier
                  .split("/")
                  .slice(0, specifier.startsWith("@") ? 2 : 1)
                  .join("/"),
              );
          if (!found) missing.push(`${file.path} -> ${specifier}`);
        }
      expect(missing).toEqual([]);
    },
  );

  it("accepts the core version in this workspace", () => {
    const { version } = JSON.parse(read("core/package.json"));
    for (const { name, requiresCore } of registryEntries)
      if (requiresCore)
        expect(satisfies(version, requiresCore), name).toBe(true);
  });
});
