import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"
import { fileURLToPath } from "node:url"

test("memoizes active area list before consumers use it as an effect dependency", async () => {
  const source = await readFile(fileURLToPath(new URL("./use-apar-area-configs.ts", import.meta.url)), "utf8")

  assert.match(source, /React\.useMemo\(\(\) => configs\.filter\(\(config\) => config\.active\)\.map\(\(config\) => config\.area\), \[configs\]\)/)
})
