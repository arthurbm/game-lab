import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { CameraRig, FIELD_OF_VIEW } from "./camera-rig";
import type { ControllerSceneProps } from "./contract";
import { readPalette } from "./palette";
import { SceneLoop } from "./scene-loop";

const MODEL_URL = "/models/dualshock4.glb";

type StageProps = Omit<ControllerSceneProps, "className"> & {
  rig: CameraRig;
  reducedMotion: boolean;
};

const Stage = (props: StageProps) => {
  const gltf = useLoader(GLTFLoader, MODEL_URL);
  const get = useThree((state) => state.get);
  const palette = useMemo(() => readPalette(props.palette), [props.palette]);
  const loop = useRef<SceneLoop | null>(null);
  // A drawing that starts open does not play the opening.
  const explodeAtStart = useRef(props.explode ?? 0);

  useEffect(() => {
    const made = new SceneLoop(gltf.scene, explodeAtStart.current);
    loop.current = made;
    const { scene } = get();
    scene.add(made.model.group);
    return () => {
      loop.current = null;
      scene.remove(made.model.group);
      made.dispose();
    };
  }, [gltf, get]);

  useFrame((state, delta) => {
    loop.current?.frame(state, delta, { ...props, palette });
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

export default function SceneCanvas(props: ControllerSceneProps) {
  const { view } = props;
  const rig = useMemo(() => new CameraRig(), []);
  const reducedMotion = useReducedMotion();
  const { ref, onScreen } = useOnScreen();
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const orbit = view === "live";

  useEffect(() => {
    if (!orbit) {
      pointers.current.clear();
      rig.endDrag();
      rig.reset();
    }
  }, [orbit, rig]);

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        inset: 0,
        touchAction: orbit ? "none" : "auto",
        cursor: orbit ? "grab" : "default",
      }}
      onPointerDown={(e) => {
        if (!orbit) {
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) => {
        const last = pointers.current.get(e.pointerId);
        if (!last) {
          return;
        }
        const others = [...pointers.current].filter(
          ([id]) => id !== e.pointerId
        );
        if (others.length === 0) {
          rig.drag(e.clientX - last.x, e.clientY - last.y);
        } else {
          const [[, other]] = others;
          const before = Math.hypot(last.x - other.x, last.y - other.y);
          const after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
          if (after > 0) {
            rig.zoom(before / after);
          }
        }
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size === 0) {
          rig.endDrag();
        }
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        rig.endDrag();
      }}
      onDoubleClick={() => rig.reset()}
    >
      <Canvas
        flat
        linear
        dpr={[1, 2]}
        frameloop={onScreen ? "always" : "never"}
        camera={{ fov: FIELD_OF_VIEW, position: [0, 6, 4] }}
        gl={{ antialias: false, alpha: true, stencil: false, depth: false }}
      >
        <Suspense fallback={null}>
          <Stage {...props} rig={rig} reducedMotion={reducedMotion} />
        </Suspense>
      </Canvas>
    </div>
  );
}
