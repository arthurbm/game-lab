import { useControllerStore } from "@lab/controller/store";
import {
  Canvas,
  invalidate,
  useFrame,
  useLoader,
  useThree,
} from "@react-three/fiber";
import type { RootState } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { CameraRig, FIELD_OF_VIEW } from "./camera-rig";
import type { ControllerSceneProps, PartId, SceneGestures } from "./contract";
import type { SceneModel } from "./models/types";
import { OrbitGestures } from "./orbit-gestures";
import { readPalette } from "./palette";
import { PartGestures } from "./part-gestures";
import { SceneLoop, pixelsPerUnit } from "./scene-loop";

/** Callouts move with the page too: idle anchors are still sent this often. */
const ANCHOR_HEARTBEAT_MS = 250;
/** Drag that tilts a stick all the way, in units of the model. */
const STICK_REACH = 0.15;
/** Below this a finger could not choose the tilt. */
const MIN_STICK_REACH = 26;

/** The running loop and the canvas it draws on. */
interface Running {
  loop: SceneLoop;
  root: () => RootState;
}

type StageProps = Omit<SceneCanvasProps, "spec"> & {
  spec: SceneModel;
  rig: CameraRig;
  reducedMotion: boolean;
  hovered: PartId | null;
  connect: (running: Running | null) => void;
};

const Stage = (props: StageProps) => {
  const { connect, onReady, spec } = props;
  const gltf = useLoader(GLTFLoader, `/models/${spec.id}.glb`);
  const get = useThree((state) => state.get);
  const palette = useMemo(() => readPalette(props.palette), [props.palette]);
  const running = useRef<SceneLoop | null>(null);
  const announced = useRef(false);
  const heartbeat = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A drawing that starts open does not play the opening.
  const explodeAtStart = useRef(props.explode ?? 0);

  useEffect(() => {
    const loop = new SceneLoop(gltf.scene, spec, explodeAtStart.current);
    running.current = loop;
    connect({ loop, root: get });
    const { gl, scene } = get();
    scene.add(loop.model.group);
    const redraw = () => {
      loop.forget();
      invalidate();
    };
    gl.domElement.addEventListener("webglcontextrestored", redraw);
    invalidate();
    return () => {
      running.current = null;
      connect(null);
      gl.domElement.removeEventListener("webglcontextrestored", redraw);
      scene.remove(loop.model.group);
      loop.dispose();
    };
  }, [gltf, get, connect, spec]);

  // The canvas draws on demand. What asks for a frame: a new render of this
  // component, the controller, and movement that has not ended yet.
  useEffect(() => {
    invalidate();
  });
  useEffect(() => {
    const unsubscribe = useControllerStore.subscribe(() => invalidate());
    return () => {
      unsubscribe();
      clearTimeout(heartbeat.current);
    };
  }, []);

  useFrame((state, delta) => {
    const moving = running.current?.frame(state, delta, { ...props, palette });
    clearTimeout(heartbeat.current);
    if (moving) {
      invalidate();
      if (!announced.current) {
        announced.current = true;
        onReady?.();
      }
    } else if (props.onAnchors) {
      heartbeat.current = setTimeout(invalidate, ANCHOR_HEARTBEAT_MS);
    }
  }, 1);

  return null;
};

const useReducedMotion = () => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return reduced;
};

/** Draws only with the tab in sight and the scene inside the window. */
const useOnScreen = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    let inView = true;
    const update = () => setOnScreen(inView && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    if (ref.current) {
      observer.observe(ref.current);
    }
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return { ref, onScreen };
};

type SceneCanvasProps = Omit<ControllerSceneProps, "className" | "model"> & {
  spec: SceneModel;
  /** Called once, when the drawing first reaches the screen. */
  onReady?: () => void;
};

/** Reports presses and stick movement while `active`. */
const usePartGestures = (
  element: RefObject<HTMLElement | null>,
  running: RefObject<Running | null>,
  rig: CameraRig,
  active: boolean,
  props: SceneCanvasProps
) => {
  const [hovered, setHovered] = useState<PartId | null>(null);
  const callbacks = useRef<SceneGestures>(props);

  useEffect(() => {
    callbacks.current = props;
  }, [props]);

  useEffect(() => {
    if (!active || !element.current) {
      return;
    }
    const target = element.current;
    const made = new PartGestures(target, {
      callbacks: () => callbacks.current,
      onHover: setHovered,
      pick: (x, y, slop) => {
        if (!running.current) {
          return null;
        }
        const { loop, root } = running.current;
        const box = target.getBoundingClientRect();
        return loop.pick(root(), x - box.x, y - box.y, slop);
      },
      stickReach: () => {
        const unit = running.current
          ? pixelsPerUnit(running.current.root(), rig)
          : 0;
        return Math.max(MIN_STICK_REACH, unit * STICK_REACH);
      },
      toController: (dx, dy) => rig.toController(dx, dy),
    });
    return () => made.dispose();
  }, [active, element, running, rig]);

  return hovered;
};

/**
 * One canvas for as long as the component lives: changing the view, the focus
 * or the theme keeps it.
 */
export default function SceneCanvas(props: SceneCanvasProps) {
  const { view, focus, onPartPress, onStickMove, onTriggerMove } = props;
  const rig = useMemo(() => new CameraRig(), []);
  const reducedMotion = useReducedMotion();
  const { ref, onScreen } = useOnScreen();
  const running = useRef<Running | null>(null);
  const connect = useCallback((next: Running | null) => {
    running.current = next;
  }, []);
  const interactive = Boolean(onPartPress ?? onStickMove ?? onTriggerMove);
  const orbit = view === "live" && !interactive && !focus;
  const hovered = usePartGestures(ref, running, rig, interactive, props);

  useEffect(() => {
    if (!orbit || !ref.current) {
      return;
    }
    const gestures = new OrbitGestures(ref.current, rig, invalidate);
    return () => gestures.dispose();
  }, [orbit, ref, rig]);

  return (
    <div
      ref={ref}
      style={{
        inset: 0,
        position: "absolute",
        // In interactive mode the page scrolls from anywhere but the sticks,
        // which PartGestures holds on its own.
        touchAction: orbit ? "none" : "auto",
        userSelect: interactive ? "none" : undefined,
      }}
    >
      <Canvas
        flat
        linear
        dpr={[1, 2]}
        frameloop={onScreen ? "demand" : "never"}
        camera={{ fov: FIELD_OF_VIEW, position: [0, 6, 4] }}
        gl={{ alpha: true, antialias: false, depth: false, stencil: false }}
      >
        <Suspense fallback={null}>
          <Stage
            {...props}
            connect={connect}
            hovered={hovered}
            rig={rig}
            reducedMotion={reducedMotion}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}
