import {
  Color,
  DoubleSide,
  FrontSide,
  GLSL3,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from "three"
import type { IUniform, Texture } from "three"

import { FINGERS, TRAIL_LENGTH } from "./live-input"
import { KIND, PAD } from "./parts"

/**
 * Primeira passada: cor chapada em um alvo e normal + número da peça no
 * outro. Os contornos saem da segunda passada (ink-pipeline.ts), comparando
 * vizinhos desses dados.
 */

export const LINE_ID = 200

/** Tinta acumulada sobre a peça: cor pré-multiplicada e opacidade. */
export class Tint {
  readonly value = new Vector4(0, 0, 0, 0)

  clear() {
    this.value.set(0, 0, 0, 0)
  }

  layer(color: Color, amount: number) {
    const v = this.value
    const keep = 1 - amount
    v.set(
      v.x * keep + color.r * amount,
      v.y * keep + color.g * amount,
      v.z * keep + color.b * amount,
      v.w * keep + amount
    )
  }
}

export interface SharedUniforms {
  uPaper: IUniform<Color>
  uInk: IUniform<Color>
  uBody: IUniform<Color>
  uShade: IUniform<Color>
  uPart: IUniform<Color>
  uActive: IUniform<Color>
  [name: string]: IUniform
}

export function createSharedUniforms(): SharedUniforms {
  return {
    uPaper: { value: new Color() },
    uInk: { value: new Color() },
    uBody: { value: new Color() },
    uShade: { value: new Color() },
    uPart: { value: new Color() },
    uActive: { value: new Color() },
  }
}

const vertexShader = /* glsl */ `
  out vec3 vNormalView;
  out vec3 vLocal;
  out vec3 vHatch;
  out vec2 vMapUv;

  void main() {
    vNormalView = normalMatrix * normal;
    vLocal = position;
    vMapUv = uv;
    vHatch = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  layout(location = 0) out vec4 outColor;
  layout(location = 1) out vec4 outData;

  in vec3 vNormalView;
  in vec3 vLocal;
  in vec3 vHatch;
  in vec2 vMapUv;

  uniform vec3 uPaper, uInk, uBody, uShade, uPart, uActive;
  uniform float uId;
  uniform int uKind;
  uniform vec4 uTint, uInnerTint;
  uniform float uGlow, uInnerGlow;
  uniform vec3 uPivot;
  uniform vec3 uLean;
  uniform vec2 uFill;
  uniform sampler2D uPrint;
  uniform bool uIsPrint;
  uniform vec3 uTrail[${TRAIL_LENGTH * FINGERS}];
  uniform vec4 uFingers[${FINGERS}];

  // Traço de largura constante na tela, em amostras do alvo.
  float stroke(float distance, float halfWidth) {
    float px = max(fwidth(distance), 1e-6);
    return 1.0 - smoothstep(halfWidth - 0.5, halfWidth + 0.5, abs(distance) / px);
  }

  float segment(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
    return length(p - a - ab * t);
  }

  void main() {
    vec3 n = normalize(vNormalView);
    bool inside = !gl_FrontFacing;
    if (inside) n = -n;

    if (uIsPrint) {
      // De raspão as letras viram farelo sobre o contorno.
      if (n.z < 0.2 || texture(uPrint, vMapUv).r < 0.45) discard;
      // Sobre a tecla acesa, a marca troca de cor assim que a outra ler melhor.
      vec3 under = uPart * (1.0 - uTint.a) + uTint.rgb;
      const vec3 luma = vec3(0.3, 0.59, 0.11);
      float gain = abs(dot(uPaper - under, luma)) - abs(dot(uInk - under, luma));
      outColor = vec4(mix(uInk, uPaper, smoothstep(-0.02, 0.06, gain)), 0.0);
      outData = vec4(n.xy, uId, uKind == ${KIND.shell} ? 0.4 : 1.0);
      return;
    }

    // Três tons chapados, com a luz presa ao papel e não ao modelo.
    float light = dot(n, normalize(vec3(-0.42, 0.62, 0.72)));
    vec3 lit = uKind == ${KIND.shell} ? uBody : uPart;
    float soft = fwidth(light) + 0.005;
    float mid = 1.0 - smoothstep(0.52 - soft, 0.52 + soft, light);
    float dark = 1.0 - smoothstep(0.16 - soft, 0.16 + soft, light);
    vec3 base = mix(lit, uShade, mid * 0.45 + dark * 0.4);
    if (inside) base = mix(uShade, uInk, 0.05);

    vec4 tint = uTint;
    float glow = uGlow;

    if (uKind == ${KIND.stick}) {
      float r = length(vLocal.xz);
      bool cap = vLocal.y > 0.15;
      if (cap && r < 0.078) {
        tint = uInnerTint;
        glow = uInnerGlow;
      } else if (cap) {
        // A borda acende para o lado em que o analógico está inclinado.
        float side = dot(normalize(vLocal.xz + 1e-5), uLean.xy);
        float wedge = smoothstep(0.55, 0.8, side) * uLean.z;
        tint = mix(tint, vec4(uActive, 1.0), wedge);
        glow = max(glow, wedge);
      } else {
        tint *= 0.35;
        glow = 0.0;
      }
      // A cavidade onde o dedo encaixa é rasa demais para virar aresta.
      if (cap) base = mix(base, uInk, max(stroke(r - 0.078, 0.7) * 0.75, stroke(r - 0.093, 0.6) * 0.35));
    } else if (uKind == ${KIND.trigger}) {
      // Régua de preenchimento: a tinta sobe com o curso do gatilho.
      float level = (vLocal.y - uFill.x) / (uFill.y - uFill.x);
      float filled = step(1.0 - uInnerTint.a, 1.0 - level) * step(0.004, uInnerTint.a);
      tint = mix(tint, vec4(uActive, 1.0), filled * 0.82);
      glow = max(glow, filled * uInnerTint.a * 0.8);
    } else if (uKind == ${KIND.touchpad}) {
      vec2 p = vLocal.xz + uPivot.xz;
      vec2 center = vec2(0.0, ${((PAD.top + PAD.bottom) / 2).toFixed(4)});
      vec2 halfSize = vec2(${PAD.halfWidth.toFixed(4)}, ${((PAD.bottom - PAD.top) / 2).toFixed(4)});
      vec2 q = abs(p - center) - halfSize + vec2(0.035);
      float edge = max(q.x, q.y);
      bool up = vLocal.y > 0.0;
      if (up && edge < 0.0) {
        tint = uInnerTint + uTint * (1.0 - uInnerTint.a);
        glow = max(uGlow, uInnerGlow);
      }
      if (up) {
        // Retícula do touchpad, que some quando fica fina demais para ler.
        vec2 grid = p / 0.0165;
        float density = max(fwidth(grid.x), fwidth(grid.y));
        float d = length(fract(grid) - 0.5);
        float dots = step(edge, 0.02) * (1.0 - smoothstep(0.13, 0.13 + density, d)) * (1.0 - smoothstep(0.25, 0.6, density));
        base = mix(base, uInk, dots * 0.38);
        base = mix(base, uInk, stroke(edge, 0.8) * 0.4);

        float mark = 0.0;
        for (int f = 0; f < ${FINGERS}; f++) {
          float strength = uFingers[f].z;
          if (strength < 0.01) continue;
          vec2 finger = uFingers[f].xy;
          for (int i = 0; i < ${TRAIL_LENGTH - 1}; i++) {
            vec3 a = uTrail[f * ${TRAIL_LENGTH} + i];
            vec3 b = uTrail[f * ${TRAIL_LENGTH} + i + 1];
            if (b.z <= 0.0) break;
            float width = 0.011 * a.z;
            mark = max(mark, (1.0 - smoothstep(width, width + 0.0025, segment(p, a.xy, b.xy))) * a.z * strength);
          }
          float r = length(p - finger);
          mark = max(mark, (1.0 - smoothstep(0.014, 0.0165, r)) * strength);
          mark = max(mark, (1.0 - smoothstep(0.0035, 0.006, abs(r - 0.034))) * strength);
          float cross = max(stroke(p.x - finger.x, 1.0), stroke(p.y - finger.y, 1.0));
          mark = max(mark, cross * step(0.034, r) * step(edge, 0.0) * 0.7 * strength);
        }
        tint = mix(tint, vec4(uActive, 1.0), mark);
        glow = max(glow * (1.0 - mark), mark * 0.55);
      }
    }

    vec3 color = base * (1.0 - tint.a) + tint.rgb;

    // Hachura presa ao objeto: acompanha a peça quando ela se move.
    float spread = dot(vHatch, vec3(1.0, 1.0, -1.0)) / 0.019;
    float px = fwidth(spread);
    float hatch = 1.0 - smoothstep(0.7, 1.5, abs(fract(spread) - 0.5) / max(px, 1e-5));
    float shadow = (inside ? 0.6 : dark) * (1.0 - glow * 0.85);
    color = mix(color, uInk, hatch * shadow * 0.32 * (1.0 - smoothstep(0.16, 0.4, px)));

    outColor = vec4(color, glow);
    // A carcaça é toda curva: só dobra forte vira aresta nela.
    // 2.0 marca luz: fina demais para dividir espaço com o próprio contorno.
    outData = vec4(n.xy, uId, uKind == ${KIND.shell} ? 0.4 : uKind == ${KIND.light} ? 2.0 : 1.0);
  }
`

export function createSurfaceMaterial(
  shared: SharedUniforms,
  options: {
    id: number
    kind: number
    pivot: Vector3
    tint: Tint
    innerTint: Tint
    fill?: Vector2
    print?: Texture | null
  }
) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader,
    fragmentShader,
    side: options.print ? FrontSide : DoubleSide,
    polygonOffset: Boolean(options.print),
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    uniforms: {
      ...shared,
      uId: { value: options.id },
      uKind: { value: options.kind },
      uPivot: { value: options.pivot },
      uTint: options.tint,
      uInnerTint: options.innerTint,
      uGlow: { value: 0 },
      uInnerGlow: { value: 0 },
      uLean: { value: new Vector3() },
      uFill: { value: options.fill ?? new Vector2(0, 1) },
      uPrint: { value: options.print ?? null },
      uIsPrint: { value: Boolean(options.print) },
      uTrail: {
        value: Array.from(
          { length: TRAIL_LENGTH * FINGERS },
          () => new Vector3()
        ),
      },
      uFingers: {
        value: Array.from({ length: FINGERS }, () => new Vector4()),
      },
    },
  })
}

/** Linhas de montagem da vista explodida, em traço e ponto. */
export function createAssemblyMaterial(shared: SharedUniforms) {
  return new ShaderMaterial({
    glslVersion: GLSL3,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      in vec3 offset;
      in vec2 corner;
      uniform float uExplode;
      uniform vec2 uViewport;
      uniform float uWidth;
      out float vAlong;

      void main() {
        vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vec4 b = projectionMatrix * modelViewMatrix * vec4(position + offset * uExplode, 1.0);
        vec2 direction = (b.xy / b.w - a.xy / a.w) * uViewport;
        vec2 side = normalize(vec2(-direction.y, direction.x) + 1e-6);
        vec4 p = corner.x > 0.5 ? b : a;
        p.xy += side * corner.y * uWidth / uViewport * p.w;
        vAlong = corner.x * length(offset) * uExplode;
        gl_Position = p;
      }
    `,
    fragmentShader: /* glsl */ `
      layout(location = 0) out vec4 outColor;
      layout(location = 1) out vec4 outData;
      in float vAlong;
      uniform vec3 uInk;

      void main() {
        float t = fract(vAlong / 0.052);
        if ((t > 0.6 && t < 0.73) || t > 0.87) discard;
        outColor = vec4(uInk, 0.0);
        outData = vec4(0.0, 0.0, ${LINE_ID.toFixed(1)}, 1.0);
      }
    `,
    uniforms: {
      ...shared,
      uExplode: { value: 0 },
      uViewport: { value: new Vector2(1, 1) },
      uWidth: { value: 2 },
    },
  })
}
