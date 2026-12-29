import type { ControllerModel } from "@lab/controller/contract";

import { dualsense } from "./dualsense";
import { dualshock4 } from "./dualshock4";
import { joyCon } from "./joy-con";
import { switchPro } from "./switch-pro";
import type { DrawnModel, SceneModel } from "./types";
import { xboxOne } from "./xbox-one";

/** Only plain data: safe to import on the server and without Three.js. */
const MODELS: Partial<Record<DrawnModel, SceneModel>> = {
  dualshock4,
  dualsense,
  "xbox-one": xboxOne,
  "switch-pro": switchPro,
  "joy-con": joyCon,
};

export const DRAWN_MODELS = Object.values(MODELS);

/** The drawing of a controller, or null when there is none. */
export const sceneModel = (model: ControllerModel): SceneModel | null =>
  model === "unknown" ? null : (MODELS[model] ?? null);

/** Whether a controller has a 3D drawing. Without one, show the readings alone. */
export const hasModel = (model: ControllerModel) => sceneModel(model) !== null;
