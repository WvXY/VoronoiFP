// WGSL uses a 0..1 clip depth, unlike the WebGL -1..1 projection. Both
// projections put the near plane at 3 cm for the eye-level camera.
export const shader = /* wgsl */ `
struct Frame {
  aim: vec4f,
  axes: vec4f,
  lens: vec4f,
  atlas: vec4f,
  sun: vec4f,
  ground: vec4f,
  horizon: vec4f,
}
@group(0) @binding(0) var<uniform> scene: Frame;
@group(0) @binding(1) var floorMap: texture_2d<f32>;
@group(0) @binding(2) var floorFilter: sampler;
@group(0) @binding(3) var sunMap: texture_depth_2d;
@group(0) @binding(4) var sunFilter: sampler_comparison;
@group(0) @binding(5) var finishes: texture_2d<f32>;
@group(0) @binding(6) var lightMap: texture_2d<f32>;

fn tileUV(tile: f32, coord: vec2f) -> vec2f {
  let row = floor(tile * 0.25);
  let local = select(fract(coord), clamp(coord, vec2f(0.0), vec2f(1.0)), tile >= 11.0);
  return (vec2f(tile - row * 4.0, row) + (vec2f(8.0) + local * 496.0) / 512.0) * 0.25;
}

// Filter one mip at a time, covering the entire destination with one triangle.
@vertex fn floorVertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let x = select(-1.0, 3.0, index == 1u);
  let y = select(-1.0, 3.0, index == 2u);
  return vec4f(x, y, 0.0, 1.0);
}
@fragment fn floorMip(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let uv = pos.xy * 2.0 / vec2f(textureDimensions(floorMap));
  return textureSampleLevel(floorMap, floorFilter, uv, 0.0);
}

// Orthographic light-space fit is independent of the visitor and orbit camera.
fn lightPosition(world: vec3f) -> vec3f {
  let light = normalize(scene.sun.xyz);
  let horizontal = normalize(vec3f(-light.y, light.x, 0.0));
  let vertical = cross(light, horizontal);
  let p = (world - vec3f(scene.atlas.xy, 0.0)) / scene.atlas.z;
  return vec3f(dot(p, horizontal) * 1.25, dot(p, vertical) * 1.25, 0.5 - dot(p, light) * 0.52);
}
struct SunPoint {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) @interpolate(flat) tile: f32,
}
@vertex fn shadowVertex(@location(0) world: vec3f, @location(2) edges: vec4f, @location(3) uv: vec2f) -> SunPoint {
  return SunPoint(vec4f(lightPosition(world), 1.0), uv, round(edges.w * 255.0));
}
@fragment fn shadowMask(s: SunPoint) {
  if (s.tile >= 11.0 && textureSampleLevel(finishes, floorFilter, tileUV(s.tile, s.uv), 1.0).a < 0.42) { discard; }
}

struct Surface {
  @builtin(position) clip: vec4f,
  @location(0) tint: vec4f,
  @location(1) world: vec3f,
  @location(2) @interpolate(linear) edges: vec3f,
  @location(3) light: vec3f,
  @location(4) uv: vec2f,
  @location(5) @interpolate(flat) tile: f32,
  @location(6) @interpolate(flat) opacity: f32,
}
@vertex fn project(@location(0) world: vec3f, @location(1) tint: vec4f, @location(2) edges: vec4f, @location(3) uv: vec2f) -> Surface {
  let p = world - scene.aim.xyz;
  let axes = scene.axes;
  let right = dot(p.xy, axes.xy);
  let ahead = p.x * axes.y - p.y * axes.x;
  let up = ahead * axes.w + p.z * axes.z;
  let depth = ahead * axes.z - p.z * axes.w + scene.lens.z;
  let clip = vec4f(right * scene.lens.x, up * scene.lens.y + scene.aim.w * depth,
    depth * (1.0 + 0.03 / scene.lens.w) - 0.03, depth);
  return Surface(clip, tint, world, edges.xyz, lightPosition(world), uv, round(edges.w * 255.0), tint.a);
}

@fragment fn shade(s: Surface) -> @location(0) vec4f {
  let uv = (s.world.xy - scene.atlas.xy) / scene.atlas.z + vec2f(0.5);
  let dx = dpdx(s.world);
  let dy = dpdy(s.world);
  let normal = normalize(cross(dx, dy));
  let pixel = abs(dx) + abs(dy);
  let edge = s.edges / max(fwidth(s.edges), vec3f(0.0001));
  let mode = scene.sun.w;
  let outside = s.opacity == 0.0 && s.world.z < -0.195;
  let plant = s.tile >= 11.0;
  let gx = dpdx(s.uv) * (496.0 / 2048.0);
  let gy = dpdy(s.uv) * (496.0 / 2048.0);
  let glazing = s.opacity > 0.0 && s.opacity < 1.0;
  var color = vec4f(s.tint.rgb, min(1.0, s.opacity));
  if (s.opacity == 0.0) {
    color = textureSampleGrad(floorMap, floorFilter, uv, dx.xy / scene.atlas.z, dy.xy / scene.atlas.z);
  }
  if (s.tile == 1.0) {
    let fade = smoothstep(0.43, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
    color = vec4f(mix(color.rgb, vec3f(0.569, 0.647, 0.42), fade), color.a);
  }
  if (s.tile > 0.0) {
    let sampleColor = textureSampleGrad(finishes, floorFilter, tileUV(s.tile, s.uv), gx, gy);
    if (plant && sampleColor.a < 0.42) { discard; }
    let detail = select(sampleColor.rgb * 1.25, sampleColor.rgb, plant);
    color = vec4f(color.rgb * detail, color.a);
  }
  let luma = dot(color.rgb, vec3f(0.2126, 0.7152, 0.0722));
  let facing = max(0.0, dot(normal, normalize(scene.sun.xyz)));
  if (mode == 3.0) {
    let grid = abs(fract(s.world.xy + vec2f(0.5)) - vec2f(0.5)) / max(pixel.xy, vec2f(0.0001));
    let ruling = (1.0 - smoothstep(0.25, 1.0, min(grid.x, grid.y))) * (1.0 - smoothstep(0.04, 0.3, max(pixel.x, pixel.y)));
    let ink = 1.0 - smoothstep(0.35, 1.3, min(edge.x, min(edge.y, edge.z)));
    var paper = vec3f(0.025, 0.09, 0.16) + vec3f(0.095, 0.24, 0.33) * (0.8 * luma + 0.2 * facing);
    if (s.opacity == 0.0) {
      paper = scene.ground.rgb * (0.42 + 0.65 * luma) + vec3f(0.06, 0.11, 0.14) * ruling;
    }
    return vec4f(mix(paper, vec3f(0.64, 0.91, 1.0), ink * 0.91), color.a);
  }
  let shadowUV = s.light.xy * vec2f(0.5, -0.5) + vec2f(0.5);
  var lit = 1.0;
  if (all(abs(s.light.xy) < vec2f(1.0))) {
    let p = vec2f(0.00032, 0.00014);
    let q = vec2f(-p.y, p.x);
    let z = s.light.z - 0.00032;
    lit = 0.25 * (textureSampleCompareLevel(sunMap, sunFilter, shadowUV + p, z)
                + textureSampleCompareLevel(sunMap, sunFilter, shadowUV - p, z)
                + textureSampleCompareLevel(sunMap, sunFilter, shadowUV + q, z)
                + textureSampleCompareLevel(sunMap, sunFilter, shadowUV - q, z));
  }
  // Skylight still reaches plaster and limestone in the sun's shadow.
  let wall = s.tile == 3.0 || s.tile == 5.0;
  let shadow = scene.ground.w * select(1.0, 0.52, wall && mode <= 1.0);
  let ambient = 1.0 - shadow * (1.0 - lit);
  var rgb = color.rgb * (0.91 + 0.16 * facing);
  if (mode == 1.0) {
    rgb = color.rgb * mix(vec3f(0.85, 0.71, 0.78), vec3f(1.34, 1.01, 0.67), facing * lit) + vec3f(0.065, 0.025, 0.008);
  } else if (mode == 4.0) {
    rgb = color.rgb * vec3f(0.24,0.315,0.48) * (0.84 + 0.28 * facing);
  } else if (mode == 2.0) {
    let plaster = 0.52 + 0.28 * luma + 0.22 * facing;
    rgb = vec3f(1.0, 0.976, 0.94) * plaster;
  }
  if (outside && s.tile == 1.0) {
    let haze = select(vec3f(0.59,0.63,0.41), scene.horizon.rgb, mode >= 2.0);
    rgb = mix(rgb, haze, smoothstep(1.2, 5.0, 1.0 / (s.clip.w * scene.atlas.z)));
  } else if (outside) {
    let fade = smoothstep(0.4, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)));
    rgb = scene.ground.rgb * mix(min(luma / 0.9, 1.0), 1.0, fade);
    rgb = mix(rgb, scene.horizon.rgb, smoothstep(1.0, 4.0, 1.0 / (s.clip.w * scene.atlas.z)));
  } else if (glazing) {
    let eye = scene.aim.xyz - scene.lens.z * vec3f(scene.axes.y * scene.axes.z, -scene.axes.x * scene.axes.z, -scene.axes.w);
    let ray = normalize(s.world - eye);
    let reflected = reflect(ray, normal);
    let fresnel = pow(max(0.0, 1.0 - abs(dot(ray, normal))), 3.0);
    let sheen = smoothstep(-0.42, 0.2, reflected.z + 0.14 * s.world.z);
    let sky = mix(vec3f(0.13, 0.26, 0.24), scene.horizon.rgb, sheen);
    let glint = pow(max(0.0, dot(reflected, normalize(scene.sun.xyz))), 48.0);
    rgb = mix(rgb, sky, 0.52 + 0.35 * fresnel) + vec3f(glint * 0.65);
    color.a += 0.32 * fresnel;
  } else if (abs(s.world.z - scene.atlas.w) < 0.00001 && pixel.z < 0.00001) {
    let seam = abs(fract(s.world.x * 1.65) - 0.5);
    rgb *= 1.0 - 0.17 * (1.0 - smoothstep(0.0, 0.026 + pixel.x, seam));
  }
  rgb *= ambient;
  // The four channels sample the same lamp field at successive heights.
  // Sun shadows do not dim artificial light or the luminous diffusers.
  let ceiling = scene.horizon.w;
  if (ceiling > 0.0 && s.world.z <= ceiling + 0.001 && all(uv >= vec2f(0.0)) && all(uv < vec2f(1.0))) {
    let bands = textureSampleLevel(lightMap, floorFilter, uv, 0.0);
    let level = clamp(3.0 * s.world.z / ceiling, 0.0, 3.0);
    let i = min(2u, u32(level));
    let gain = select(select(0.16, 0.46, mode == 1.0), 1.0, mode == 4.0);
    let lamp = 1.5 * mix(bands[i], bands[i+1u], level - f32(i));
    if (s.opacity > 1.0) {
      rgb = vec3f(1.0, 0.91, 0.68);
    } else if (glazing && mode == 4.0) {
      rgb = mix(rgb, vec3f(1.0, 0.69, 0.32), clamp(0.28 + lamp, 0.0, 0.88));
    } else {
      rgb += lamp * gain * (color.rgb * vec3f(0.88, 0.61, 0.30) + vec3f(0.10, 0.059, 0.024));
    }
  }
  return vec4f(rgb, color.a);
}`
