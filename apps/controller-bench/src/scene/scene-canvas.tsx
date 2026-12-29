import { useControllerStore } from "@lab/controller/store";
import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { MathUtils, PerspectiveCamera, Quaternion } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { CameraRig, FIELD_OF_VIEW } from "./camera-rig";
import type { Anchors, ControllerSceneProps } from "./contract";
import { ControllerModel } from "./controller-model";
import { InkPipeline } from "./ink-pipeline";
import { motionFusion } from "./motion-fusion";
import { readPalette } from "./palette";

const MODEL_URL = "/models/dualshock4.glb";
/** Amostras do alvo por pixel do dispositivo, da melhor para a mais leve. */
const QUALITY = [2, 1.5, 1];
const MAX_BUFFER_PIXELS = 7_000_000;

type StageProps = Omit<ControllerSceneProps, "className"> & {
  rig: CameraRig;
  reducedMotion: boolean;
};

const Stage = (props: StageProps) => {
  const gltf = useLoader(GLTFLoader, MODEL_URL);
  const get = useThree((state) => state.get);
  const palette = useMemo(() => readPalette(props.palette), [props.palette]);
  const [stage, setStage] = useState<{
    model: ControllerModel;
    ink: InkPipeline;
  } | null>(null);

  useEffect(() => {
    const model = new ControllerModel(gltf.scene);
    const ink = new InkPipeline(model.shared);
    const { scene } = get();
    scene.add(model.group);
    setStage({ model, ink });
    return () => {
      scene.remove(model.group);
      model.dispose();
      ink.dispose();
    };
  }, [gltf, get]);

  const anchors = useRef<Anchors>({});
  const memory = useRef({
    explode: props.explode ?? 0,
    power: 0,
    clock: 0,
    drawn: new Array<number>(),
    next: new Array<number>(),
    quality: 0,
    slow: 0,
    counted: 0,
    turn: new Quaternion(),
  });

  useFrame(({ gl, scene, camera, size }, rawDelta) => {
    if (!stage || !(camera instanceof PerspectiveCamera)) {
      return;
    }
    const { model, ink } = stage;
    const m = memory.current;
    // Depois de a aba dormir, o primeiro intervalo é enorme.
    const dt = Math.min(rawDelta, 0.05);
    const { view, target = null, reducedMotion, rig } = props;
    const { frame, connection } = useControllerStore.getState();
    m.clock += dt;

    model.input.update(view === "static" ? null : frame, dt);
    // No laudo a luz fica apagada: a cor dela se confundiria com um veredito.
    const connected = view !== "static" && connection.status === "connected";
    m.power = MathUtils.damp(m.power, connected ? 1 : 0, 6, dt);
    if (Math.abs(m.power - (connected ? 1 : 0)) < 0.002) {
      m.power = connected ? 1 : 0;
    }

    const explode = MathUtils.clamp(props.explode ?? 0, 0, 1);
    m.explode = reducedMotion
      ? explode
      : MathUtils.damp(m.explode, explode, 7, dt);
    if (Math.abs(m.explode - explode) < 0.0005) {
      m.explode = explode;
    }

    motionFusion.update(frame);
    if (view === "live" && props.followMotion) {
      motionFusion.read(m.turn);
    } else {
      m.turn.identity();
    }
    model.group.quaternion.slerp(m.turn, 1 - Math.exp(-dt * 22));
    if (model.group.quaternion.angleTo(m.turn) < 0.0005) {
      model.group.quaternion.copy(m.turn);
    }

    model.update({
      palette,
      target,
      pulse: reducedMotion ? 0.8 : 0.5 - 0.5 * Math.cos(m.clock * 5.2),
      verdicts: props.verdicts ?? {},
      explode: m.explode,
      power: m.power,
    });
    rig.update(camera, {
      guided: view === "guided",
      target,
      explode: m.explode,
      aspect: size.width / Math.max(1, size.height),
      instant: reducedMotion,
      dt,
    });
    scene.updateMatrixWorld();

    if (props.onAnchors) {
      model.projectAnchors(anchors.current, camera, size.width, size.height);
      props.onAnchors(anchors.current);
    }

    // Nada mudou desde o último desenho: a tela já está certa.
    const { next } = m;
    next.length = 0;
    model.signature(next);
    next.push(
      ...camera.matrixWorld.elements,
      camera.projectionMatrix.elements[0]
    );
    next.push(size.width, size.height, gl.getPixelRatio(), m.quality);
    for (const color of [palette.paper, palette.ink, palette.body]) {
      next.push(color.r, color.g, color.b);
    }
    const same =
      next.length === m.drawn.length &&
      next.every((v, i) => Math.abs(v - m.drawn[i]) < 1e-4);
    if (same) {
      m.counted = 0;
      return;
    }
    [m.drawn, m.next] = [m.next, m.drawn];

    // Reduz a densidade se a placa não sustenta o ritmo da tela.
    m.counted += 1;
    if (rawDelta > 0.024 && rawDelta < 0.2) {
      m.slow += 1;
    }
    if (m.counted >= 90) {
      if (m.slow > 45 && m.quality < QUALITY.length - 1) {
        m.quality += 1;
      }
      m.counted = 0;
      m.slow = 0;
    }
    const ratio = gl.getPixelRatio();
    const pixels = size.width * size.height * ratio * ratio;
    const samples = Math.min(
      QUALITY[m.quality] / Math.min(ratio, 1.6),
      Math.sqrt(MAX_BUFFER_PIXELS / pixels)
    );
    ink.resize(gl, samples);
    model.assembly.uniforms.uViewport.value.copy(ink.bufferSize);
    model.assembly.uniforms.uWidth.value = samples * ratio * 1.1;
    ink.render(gl, scene, camera);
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

/** Desenha só com a aba à vista e a cena dentro da janela. */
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
          const [, other] = others[0];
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
