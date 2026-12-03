import { execFileSync, execSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

export async function buildBaseline(args: string[]) {
  const { values } = parseArgs({
    args,
    options: {
      ref: { type: "string" },
      build: { type: "string" },
      output: { type: "string" },
      dest: { type: "string" },
    },
  });
  const { ref, build, output, dest } = values;
  if (!ref || !output || !dest)
    throw new Error(
      "baseline requires --ref REV --output BUILD_DIR --dest NEW_DIR [--build COMMAND]",
    );
  const commit = execFileSync(
    "git",
    ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
    { encoding: "utf8" },
  ).trim();
  const temp = await mkdtemp(join(tmpdir(), "extension-baseline-"));
  const tree = join(temp, "source");
  let attached = false;
  try {
    execFileSync("git", ["worktree", "add", "--detach", tree, commit], {
      stdio: "inherit",
    });
    attached = true;
    if (build) execSync(build, { cwd: tree, stdio: "inherit" });
    const source = await realpath(resolve(tree, output));
    const subpath = relative(await realpath(tree), source);
    if (
      isAbsolute(output) ||
      isAbsolute(subpath) ||
      subpath === ".." ||
      subpath.startsWith(`..${sep}`)
    )
      throw new Error(
        "--output must refer to a build inside the historical checkout.",
      );
    const manifest = JSON.parse(
      await readFile(join(source, "manifest.json"), "utf8"),
    );
    if (!manifest.name || !manifest.version)
      throw new Error("Historical build has no valid manifest.");
    const destination = resolve(dest);
    await mkdir(dirname(destination), { recursive: true });
    await mkdir(destination); // Reserve a new directory; never overwrite a previous baseline.
    try {
      await cp(source, destination, {
        recursive: true,
        dereference: true,
        filter: (path) => path !== join(tree, ".git"),
      });
    } catch (error) {
      await rm(destination, { recursive: true, force: true });
      throw error;
    }
    console.log(
      `Baseline ${manifest.name} ${manifest.version} (${commit}): ${destination}`,
    );
  } finally {
    try {
      if (attached)
        execFileSync("git", ["worktree", "remove", "--force", tree]);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
}
