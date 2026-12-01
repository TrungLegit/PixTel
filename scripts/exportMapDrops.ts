import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { MAP_ENEMY_DROP_TABLES } from "../src/data/lootTables";
import { MAP_CATALOG } from "../src/data/maps";

const outputDirectory = join(process.cwd(), "public", "data");
const outputPath = join(outputDirectory, "map-drops.json");

await mkdir(outputDirectory, { recursive: true });
await writeFile(
  outputPath,
  `${JSON.stringify({ version: 1, registry: MAP_CATALOG, maps: MAP_ENEMY_DROP_TABLES }, null, 2)}\n`,
  "utf8"
);
console.log(`Exported map drop tables to ${outputPath}`);
