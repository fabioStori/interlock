// The last touch on a finished painting: varnish spreads over it, closes the seams, and the paint stirs once before it rests.
import { GlProgram, Mesh, MeshGeometry, Shader, Texture, UniformGroup, type MeshOptions } from 'pixi.js';

const vertex = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}`;

// Distances are in cells, so every board behaves alike.
const fragment = `
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec2 uCells;
uniform vec2 uFrom;
uniform float uFront;
uniform float uTime;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float light(vec2 at) { return dot(texture(uTexture, at / uCells).rgb, vec3(0.3, 0.59, 0.11)); }
vec2 slope(vec2 at, float d) {
  return vec2(light(at + vec2(d, 0.0)) - light(at - vec2(d, 0.0)), light(at + vec2(0.0, d)) - light(at - vec2(0.0, d)));
}

void main() {
  vec2 at = vUV * uCells, away = at - uFrom;
  float far = length(away) + (noise(at * 0.9) - 0.5) * 0.9 + (noise(at * 3.1) - 0.5) * 0.25;
  float since = uFront - far; // how far the varnish has gone past this spot
  float shown = smoothstep(0.0, 1.1, since);
  if (shown <= 0.0) { finalColor = vec4(0.0); return; }

  // The paint flows along its own strokes, and comes to rest.
  float wet = smoothstep(0.0, 1.0, since) * (1.0 - smoothstep(1.4, 5.0, since));
  vec2 s = slope(at, 0.11) + 0.5 * slope(at, 0.22);
  vec2 along = vec2(-s.y, s.x) / (length(s) + 0.22);
  float turn = noise(at * 0.8 + 7.0) * 6.2832;
  vec2 drift = along * 0.8 + vec2(cos(turn), sin(turn)) * 0.45;
  vec2 moved = at + drift * sin(uTime * 2.6 + turn) * 0.065 * wet;
  vec3 color = texture(uTexture, moved / uCells).rgb;

  // Raking light: the strokes stand out where the wet edge passes.
  float edge = exp(-pow((since - 1.0) / 0.85, 2.0));
  vec2 ray = away / max(length(away), 0.001);
  float relief = clamp(dot(slope(moved, 0.018), ray) * 1.5, -0.5, 0.5);
  color += relief * edge * 0.55 + vec3(1.0, 0.95, 0.84) * edge * 0.09 * (0.6 + 0.4 * noise(at * 2.0));
  finalColor = vec4(clamp(color, 0.0, 1.0), 1.0) * shown;
}`;

/** How far past the farthest corner the varnish runs before all the paint rests, in cells. */
const REST = 5.2;

export class Varnish {
  readonly mesh: Mesh<MeshGeometry, Shader>;
  private readonly paint: UniformGroup;
  private readonly reach: number;
  private readonly seconds: number;
  private time = 0;

  /** Covers `cols` × `rows` cells of `size` each, starting at (x, y) in cells. */
  constructor(texture: Texture, cols: number, rows: number, size: number, x: number, y: number) {
    const w = cols * size, h = rows * size;
    this.reach = Math.hypot(Math.max(x, cols - x), Math.max(y, rows - y)) + 0.6 + REST;
    this.seconds = 0.85 + this.reach * 0.045;
    this.paint = new UniformGroup({
      uCells: { value: [cols, rows], type: 'vec2<f32>' }, uFrom: { value: [x, y], type: 'vec2<f32>' },
      uFront: { value: 0, type: 'f32' }, uTime: { value: 0, type: 'f32' },
    });
    const shader = new Shader({ glProgram: GlProgram.from({ vertex, fragment, name: 'varnish', preferredFragmentPrecision: 'highp' }), resources: { uTexture: texture.source, paint: this.paint } });
    const geometry = new MeshGeometry({ positions: new Float32Array([0, 0, w, 0, w, h, 0, h]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    this.mesh = new Mesh({ geometry, shader } as MeshOptions<MeshGeometry, Shader>);
  }

  /** True once everything is still. */
  update(dt: number): boolean {
    this.time += dt;
    const t = Math.min(1, this.time / this.seconds), u = this.paint.uniforms as { uFront: number; uTime: number };
    u.uFront = 0.35 + (this.reach - 0.35) * t * (0.8 + 0.2 * t); // gathers a little speed
    u.uTime = this.time;
    return t >= 1;
  }

  destroy(): void { this.mesh.destroy(); }
}
