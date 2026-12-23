import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { add, diff, init, list, update } from "./commands";

export const usage =
  "Usage: siren-ui <init|list|add <component...>|diff <component>|update <component>> [--cwd path]\n";

export async function run(argv: string[]): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      cwd: { type: "string", default: "." },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  const [command = "help", ...names] = positionals;
  if (values.help || command === "help") {
    process.stdout.write(usage);
    return;
  }
  const root = resolve(values.cwd);
  if (command === "init") return init(root);
  if (command === "list") return list(root);
  if (command !== "add" && command !== "diff" && command !== "update")
    throw new Error(`Unknown command: ${command}\n${usage}`);
  const [name] = names;
  if (!name) throw new Error(`${command} needs a component name.\n${usage}`);
  if (command === "add") return add(root, names);
  if (names.length > 1)
    throw new Error(`${command} takes one component at a time.\n${usage}`);
  return command === "diff" ? diff(root, name) : update(root, name);
}
