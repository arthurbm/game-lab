import {
  DepthTexture,
  GLSL3,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  UnsignedIntType,
  Vector2,
  WebGLRenderTarget,
} from "three";
import type { PerspectiveCamera, WebGLRenderer } from "three";

import { LINE_ID } from "./surface-material";
import type { SharedUniforms } from "./surface-material";

/* glsl */
const fullscreen = `
  out vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

/* glsl */
const haloShader = `
  in vec2 vUv;
  out vec4 outColor;
  uniform sampler2D uSource;
  uniform vec2 uStep;
  uniform bool uExtract;

  vec4 fetch(vec2 uv) {
    vec4 c = texture(uSource, uv);
    return uExtract ? vec4(c.rgb * c.a, c.a) : c;
  }

  void main() {
    vec4 sum = fetch(vUv) * 0.1964;
    sum += (fetch(vUv + uStep * 1.411) + fetch(vUv - uStep * 1.411)) * 0.2969;
    sum += (fetch(vUv + uStep * 3.294) + fetch(vUv - uStep * 3.294)) * 0.0945;
    sum += (fetch(vUv + uStep * 5.176) + fetch(vUv - uStep * 5.176)) * 0.0104;
    outColor = sum;
  }
`;

/* glsl */
const inkShader = `
  in vec2 vUv;
  out vec4 outColor;

  uniform sampler2D uColor, uData, uDepth, uHalo;
  uniform vec2 uTexel;     // one target sample
  uniform vec2 uPixel;     // one screen pixel
  uniform float uThin;     // reach of the thin stroke, in samples
  uniform float uBold;     // reach of the outer outline
  uniform float uNear, uFar;
  uniform vec2 uSlope;     // tangent of the half angle, per axis
  uniform vec3 uInk, uPaper, uFault;
  uniform float uSuspicion;

  float viewZ(float depth) {
    return (uNear * uFar) / ((uFar - uNear) * depth - uFar);
  }

  vec3 viewPosition(vec2 uv, float depth) {
    float z = viewZ(depth);
    return vec3((uv * 2.0 - 1.0) * uSlope * -z, z);
  }

  vec3 decode(vec2 xy) {
    return vec3(xy, sqrt(max(0.0, 1.0 - dot(xy, xy))));
  }

  // The part number carries fading below 0.5 and suspicion above it.
  float fadeOf(float part) {
    float f = fract(part);
    return f < 0.45 ? f / 0.4 : 0.0;
  }

  float suspicionOf(float part) {
    float f = fract(part);
    return f > 0.45 ? (f - 0.5) / 0.4 : 0.0;
  }

  // Ring around the suspects, on both sides of their border.
  float suspectEdge(vec2 uv, float part) {
    float own = suspicionOf(part);
    float ring = 0.0;
    float strength = own;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.5235988;
      float other = suspicionOf(texture(uData, uv + vec2(cos(a), sin(a)) * uTexel * uBold * 2.2).z);
      strength = max(strength, other);
      if ((other > 0.0) != (own > 0.0)) ring += 0.34;
    }
    return min(1.0, ring) * strength;
  }

  // x: silhouette outline, y: border between parts, z: edge within a part.
  vec3 edgesAt(vec2 uv, vec4 data, float depth, inout float fade) {
    bool empty = depth >= 1.0;
    vec3 edges = vec3(0.0);

    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      vec2 at = uv + vec2(cos(a), sin(a)) * uTexel * uBold;
      bool otherEmpty = texture(uDepth, at).r >= 1.0;
      if (otherEmpty == empty) continue;
      // An assembly line is not a part: it gets no outline.
      if (empty && texture(uData, at).z == ${LINE_ID.toFixed(1)}) continue;
      edges.x += 0.4;
      if (empty) fade = max(fade, fadeOf(texture(uData, at).z));
    }
    // The closer to the border, the more neighbours differ: hence the soft edge.
    edges.x = min(1.0, edges.x);
    if (empty) return edges;
    if (data.z == ${LINE_ID.toFixed(1)} || data.w > 1.5) return vec3(0.0);

    vec3 p = viewPosition(uv, depth);
    vec3 n = decode(data.xy);
    vec2 offsets[4] = vec2[](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0));
    for (int i = 0; i < 4; i++) {
      vec2 at = uv + offsets[i] * uTexel * uThin;
      vec4 d = texture(uData, at);
      float z = texture(uDepth, at).r;
      if (z >= 1.0 || d.z == ${LINE_ID.toFixed(1)}) continue;
      if (d.z != data.z) {
        edges.y += 0.7;
        continue;
      }
      vec3 q = viewPosition(at, z);
      vec3 m = decode(d.xy);
      float gap = min(abs(dot(n, q - p)), abs(dot(m, q - p)));
      edges.y = max(edges.y, smoothstep(0.010, 0.018, gap));
      edges.z = max(edges.z, smoothstep(0.02, 0.09, (1.0 - dot(n, m)) * data.w));
    }
    return min(edges, vec3(1.0));
  }

  void main() {
    vec4 total = vec4(0.0);
    for (int i = 0; i < 4; i++) {
      vec2 corner = vec2(i % 2 == 0 ? -0.25 : 0.25, i < 2 ? -0.25 : 0.25);
      vec2 uv = vUv + corner * uPixel;
      vec4 data = texture(uData, uv);
      float depth = texture(uDepth, uv).r;
      vec4 surface = depth < 1.0 ? vec4(texture(uColor, uv).rgb, 1.0) : vec4(0.0);
      float fade = fadeOf(data.z);
      vec3 edges = edgesAt(uv, data, depth, fade);
      float ink = max(edges.x, max(edges.y * 0.92, edges.z * 0.62));
      vec4 inked = mix(surface, vec4(mix(uInk, uPaper, fade * 0.62), 1.0), ink);
      if (uSuspicion > 0.0) {
        inked = mix(inked, vec4(uFault, 1.0), suspectEdge(uv, data.z));
      }
      total += inked;
    }
    total *= 0.25;

    // The glow is a colour wash: it works on light paper and on blueprint.
    vec4 halo = texture(uHalo, vUv);
    float strength = min(1.0, halo.a * 1.15) * 0.62;
    vec3 wash = halo.rgb / max(halo.a, 1e-4);
    outColor = vec4(mix(total.rgb, wash, strength), total.a + (1.0 - total.a) * strength);
  }
`;

const halo = () =>
  new WebGLRenderTarget(1, 1, {
    type: UnsignedByteType,
    format: RGBAFormat,
    minFilter: LinearFilter,
    magFilter: LinearFilter,
    depthBuffer: false,
  });

/** Draws the scene as data (colour, normal, part), then inks it. */
export class InkPipeline {
  readonly bufferSize = new Vector2(1, 1);
  private readonly data: WebGLRenderTarget;
  private readonly haloA = halo();
  private readonly haloB = halo();
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly quad = new Mesh(this.geometry);
  private readonly stage = new Scene();
  private readonly ink: ShaderMaterial;
  private readonly blur: ShaderMaterial;
  private readonly screen = new Vector2();

  constructor(shared: SharedUniforms) {
    this.data = new WebGLRenderTarget(1, 1, {
      count: 2,
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthTexture: new DepthTexture(1, 1, UnsignedIntType),
    });
    // Part and normal need a sign and values above 1.
    this.data.textures[1].type = HalfFloatType;
    const common = {
      glslVersion: GLSL3,
      vertexShader: fullscreen,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    };
    this.blur = new ShaderMaterial({
      ...common,
      fragmentShader: haloShader,
      uniforms: {
        uSource: { value: null },
        uStep: { value: new Vector2() },
        uExtract: { value: true },
      },
    });
    this.ink = new ShaderMaterial({
      ...common,
      fragmentShader: inkShader,
      uniforms: {
        uInk: shared.uInk,
        uPaper: shared.uPaper,
        uFault: shared.uFault,
        uSuspicion: shared.uSuspicion,
        uColor: { value: this.data.textures[0] },
        uData: { value: this.data.textures[1] },
        uDepth: { value: this.data.depthTexture },
        uHalo: { value: this.haloB.texture },
        uTexel: { value: new Vector2() },
        uPixel: { value: new Vector2() },
        uThin: { value: 1 },
        uBold: { value: 2 },
        uNear: { value: 0.1 },
        uFar: { value: 10 },
        uSlope: { value: new Vector2() },
      },
    });
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
  }

  /** `samples` is the target's density relative to the device pixel. */
  resize(gl: WebGLRenderer, samples: number) {
    gl.getDrawingBufferSize(this.screen);
    const width = Math.max(1, Math.round(this.screen.x * samples));
    const height = Math.max(1, Math.round(this.screen.y * samples));
    if (this.bufferSize.x === width && this.bufferSize.y === height) {
      return;
    }
    this.bufferSize.set(width, height);
    this.data.setSize(width, height);
    // The glow is measured in CSS pixels to have the same radius on any screen.
    const css = gl.getPixelRatio() * 4;
    for (const target of [this.haloA, this.haloB]) {
      target.setSize(
        Math.max(1, Math.round(this.screen.x / css)),
        Math.max(1, Math.round(this.screen.y / css))
      );
    }
    const reach = (width / this.screen.x) * gl.getPixelRatio();
    this.ink.uniforms.uTexel.value.set(1 / width, 1 / height);
    this.ink.uniforms.uPixel.value.set(1 / this.screen.x, 1 / this.screen.y);
    this.ink.uniforms.uThin.value = Math.max(1, reach * 0.4);
    this.ink.uniforms.uBold.value = Math.max(1, reach * 0.85);
  }

  render(gl: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) {
    const { autoClear } = gl;
    gl.autoClear = true;
    gl.setClearColor(0x00_00_00, 0);
    gl.setRenderTarget(this.data);
    gl.render(scene, camera);

    const blur = this.blur.uniforms;
    this.quad.material = this.blur;
    const { width, height } = this.haloA;
    const passes: [
      WebGLRenderTarget,
      WebGLRenderTarget["texture"],
      number,
      number,
    ][] = [
      [this.haloA, this.data.textures[0], 1, 0],
      [this.haloB, this.haloA.texture, 0, 1],
      [this.haloA, this.haloB.texture, 2, 0],
      [this.haloB, this.haloA.texture, 0, 2],
    ];
    for (const [i, [target, source, x, y]] of passes.entries()) {
      blur.uSource.value = source;
      blur.uExtract.value = i === 0;
      blur.uStep.value.set(x / width, y / height);
      gl.setRenderTarget(target);
      gl.render(this.stage, this.camera);
    }

    const slope = Math.tan((camera.fov * Math.PI) / 360);
    const ink = this.ink.uniforms;
    ink.uNear.value = camera.near;
    ink.uFar.value = camera.far;
    ink.uSlope.value.set(slope * camera.aspect, slope);
    this.quad.material = this.ink;
    gl.setRenderTarget(null);
    gl.render(this.stage, this.camera);
    gl.autoClear = autoClear;
  }

  dispose() {
    this.data.depthTexture?.dispose();
    this.data.dispose();
    this.haloA.dispose();
    this.haloB.dispose();
    this.geometry.dispose();
    this.ink.dispose();
    this.blur.dispose();
  }
}
