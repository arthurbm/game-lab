import { describe, expect, test } from "bun:test";

import { CONTROLLER_MODELS } from "@lab/controller/contract";

import { DRAWN_MODELS, hasModel } from ".";

const file = (name: string) =>
  Bun.file(`${import.meta.dir}/../../../public/models/${name}`);

/** The JSON at the start of a GLB lists its nodes. */
const nodeNames = async (id: string) => {
  const bytes = await file(`${id}.glb`).arrayBuffer();
  const length = new DataView(bytes).getUint32(12, true);
  const { nodes } = JSON.parse(
    new TextDecoder().decode(bytes.slice(20, 20 + length))
  ) as { nodes: { name: string }[] };
  return new Set(nodes.map(({ name }) => name));
};

describe("scene models", () => {
  test("every known controller has a drawing, an unknown one does not", () => {
    expect(CONTROLLER_MODELS.filter((model) => !hasModel(model))).toEqual([
      "unknown",
    ]);
  });

  for (const { camera, id, nodes } of DRAWN_MODELS) {
    test(`${id}: the files match the description and stay light`, async () => {
      const names = await nodeNames(id);
      expect(Object.keys(nodes).filter((name) => !names.has(name))).toEqual([]);
      expect(file(`${id}.glb`).size).toBeLessThan(1.25 * 1024 * 1024);
      expect(file(`${id}.svg`).size).toBeLessThan(50 * 1024);
    });

    test(`${id}: the camera knows every part it can be asked for`, () => {
      const parts = Object.values(nodes).flatMap(({ part, inner }) =>
        [part, inner].filter((name) => name !== undefined)
      );
      expect(parts.filter((part) => !camera.parts[part])).toEqual([]);
    });
  }
});
