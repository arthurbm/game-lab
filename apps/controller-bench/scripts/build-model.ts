/**
 * Builds the drawing of one controller from its OBJ files: a GLB with one node
 * per part and the static SVG that stands in for it while it loads.
 *
 *   bun scripts/build-model.ts <model> <folder with the .obj files> [output folder]
 *
 * public/models/ATTRIBUTION.txt says where the files of each model come from.
 * Their textures are not used: they carried trademarks and were blurry up
 * close. Instead, the symbols and markings are drawn here in an atlas of our
 * own and projected onto the mesh.
 */
import { NodeIO } from "@gltf-transform/core";
import { KHRMeshQuantization } from "@gltf-transform/extensions";

import { DRAWN_MODELS } from "../src/scene/models";
import { assemble } from "./model/assemble";
import { dualsense } from "./model/controllers/dualsense";
import { dualshock4 } from "./model/controllers/dualshock4";
import { joyCon } from "./model/controllers/joy-con";
import { switchPro } from "./model/controllers/switch-pro";
import { xboxOne } from "./model/controllers/xbox-one";
import { drawStill } from "./model/still";
import type { ControllerBuild } from "./model/types";

const BUILDS: Record<string, ControllerBuild> = {
  dualshock4,
  dualsense,
  "xbox-one": xboxOne,
  "switch-pro": switchPro,
  "joy-con": joyCon,
};

const [model = "", source, output = "public/models"] = process.argv.slice(2);
const build = BUILDS[model];
const spec = DRAWN_MODELS.find(({ id }) => id === model);
if (!build || !spec || !source) {
  console.error(
    `Usage: bun scripts/build-model.ts <${Object.keys(BUILDS).join("|")}> <folder with the .obj files> [output folder]`
  );
  process.exit(1);
}

const { atlas, document, pieces } = await assemble(model, source, build);
const missing = Object.keys(spec.nodes).filter(
  (name) => !pieces.some((piece) => piece.name === name)
);
if (missing.length > 0 || pieces.length !== Object.keys(spec.nodes).length) {
  throw new Error(
    `The mesh and src/scene/models/${model}.ts disagree on the parts: ${missing.join(", ")}`
  );
}

const glb = `${output}/${model}.glb`;
const svg = `${output}/${model}.svg`;
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
await io.write(glb, document);
await Bun.write(svg, await drawStill(pieces, spec, atlas));

const kilobytes = (path: string) => Math.round(Bun.file(path).size / 1024);
const triangles = pieces.reduce(
  (total, { surface }) => total + surface.indices.length / 3,
  0
);
console.log(`${glb}: ${kilobytes(glb)} KB, ${triangles} triangles`);
console.log(`${svg}: ${kilobytes(svg)} KB`);
