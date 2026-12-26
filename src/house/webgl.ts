import type { Point } from '../solver/geometry.ts'
import type { Camera } from './camera.ts'
import type { LightField } from './lamps.ts'
import { frameUniforms, lighting, renderSize, type FrameSize, type Look } from './lighting.ts'
import { positionFloats, tintFloats, vertexFloats, type Mesh } from './mesh.ts'
import { pack, stride, uvOffset } from './upload.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec4 tint;
layout(location=2) in vec4 lines;
layout(location=3) in vec2 textureUV;
out vec2 coord;
flat out float tile;
// Interpolated 1.0 can round down, making opaque roofs look like glass.
flat out float opacity;
uniform vec4 frame[7];
out vec4 color;
out vec3 world;
out vec3 edges;
out float depth;
out vec3 sunSpace;
uniform bool shadowPass;
void main() {
  vec4 aim = frame[0], axes = frame[1], projection = frame[2];
  vec3 p = position - aim.xyz;
  float right = dot(p.xy,axes.xy);
  float ahead = p.x*axes.y - p.y*axes.x;
  float up = ahead*axes.w + p.z*axes.z;
  depth = ahead*axes.z - p.z*axes.w + projection.z;
  gl_Position = vec4(right*projection.x,up*projection.y + aim.w*depth,depth*(1.+0.06/projection.w)-0.06,depth);
  vec3 light = normalize(frame[4].xyz);
  vec3 across = normalize(vec3(-light.y, light.x, 0.));
  vec3 local = (position - vec3(frame[3].xy, 0.)) / frame[3].z;
  sunSpace = vec3(dot(local,across)*1.25, dot(local,cross(light,across))*1.25, .5-dot(local,light)*.52);
  if (shadowPass) gl_Position = vec4(sunSpace.xy, 2.*sunSpace.z-1., 1.);
  world = position;
  color = tint;
  edges = lines.xyz;
  tile = round(lines.w * 255.);
  opacity = tint.a;
  coord = textureUV;
}`
const fragment = `#version 300 es
precision highp float;
in vec4 color;
in vec3 world;
in vec3 edges;
in float depth;
uniform sampler2D floorMap;
uniform sampler2D finishes;
uniform sampler2D lightMap;
uniform highp sampler2D sunMap;
uniform bool shadowPass;
in vec3 sunSpace;
in vec2 coord;
flat in float tile;
flat in float opacity;
uniform vec4 frame[7];
out vec4 pixel;
void main() {
  vec4 atlas = frame[3], sun = frame[4];
  if (shadowPass) {
    if (tile >= 11.) {
      vec2 cell = vec2(mod(tile,4.), floor(tile/4.));
      if (textureLod(finishes,(cell+(8.+496.*coord)/512.)*.25,1.).a < .42) discard;
    }
    pixel = vec4(1.);
    return;
  }
  vec2 uv = (world.xy - atlas.xy) / atlas.z + 0.5;
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec3 footprint = abs(dx) + abs(dy);
  vec3 edge = edges / max(fwidth(edges), vec3(.0001));
  pixel = opacity == 0. ? textureGrad(floorMap,uv,dx.xy/atlas.z,dy.xy/atlas.z) : vec4(color.rgb,min(1.,opacity));
  vec2 gx = dFdx(coord) * (496./2048.), gy = dFdy(coord) * (496./2048.);
  if (tile == 1.) {
    float fade = smoothstep(.43,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    pixel.rgb = mix(pixel.rgb, vec3(.569,.647,.42),fade);
  }
  if (tile > 0.) {
    bool plant = tile >= 11.;
    vec2 cell = vec2(mod(tile,4.), floor(tile/4.));
    vec2 local = plant ? clamp(coord,0.,1.) : fract(coord);
    vec4 detail = textureGrad(finishes,(cell+(8.+496.*local)/512.)*.25,gx,gy);
    if (plant && detail.a < .42) discard;
    pixel.rgb *= detail.rgb * (plant ? 1. : 1.25);
  }
  vec3 albedo = pixel.rgb;
  float luma = dot(pixel.rgb, vec3(.2126,.7152,.0722));
  vec3 normal = normalize(cross(dy,dx));
  float facing = max(0., dot(normal, normalize(sun.xyz)));
  if (sun.w == 3.) {
    vec2 grid = abs(fract(world.xy + .5) - .5) / max(footprint.xy, vec2(.0001));
    float ruling = (1.-smoothstep(.25,1.,min(grid.x,grid.y))) * (1.-smoothstep(.04,.3,max(footprint.x,footprint.y)));
    float ink = 1.-smoothstep(.35,1.3,min(edge.x,min(edge.y,edge.z)));
    vec3 paper = vec3(.025,.09,.16) + vec3(.095,.24,.33)*(.8*luma+.2*facing);
    if (opacity == 0.) paper = frame[5].rgb*(.42+.65*luma) + vec3(.06,.11,.14)*ruling;
    pixel.rgb = mix(paper,vec3(.64,.91,1.),ink*.91);
    return;
  }
  float lit = 1.;
  if (all(lessThan(abs(sunSpace.xy),vec2(1.)))) {
    vec2 uvSun = sunSpace.xy*.5+.5;
    float z = sunSpace.z-.00032;
    lit = 0.;
    for (int x=-1;x<=1;++x) for (int y=-1;y<=1;++y)
      lit += step(z,textureLod(sunMap,uvSun+vec2(float(x),float(y))/2048.,0.).r)/9.;
  }
  if (sun.w == 1.) pixel.rgb = pixel.rgb*mix(vec3(.85,.71,.78),vec3(1.34,1.01,.67),facing*lit)+vec3(.065,.025,.008);
  else if (sun.w == 4.) pixel.rgb *= vec3(.24,.315,.48)*(.84+.28*facing);
  else if (sun.w == 2.) pixel.rgb = vec3(1.,.976,.94)*(.52+.28*luma+.22*facing);
  else pixel.rgb *= .91+.16*facing;
  if (tile == 1.) {
    vec3 haze = sun.w >= 2. ? frame[6].rgb : vec3(.59,.63,.41);
    pixel.rgb = mix(pixel.rgb, haze, smoothstep(1.2,5.,depth/atlas.z));
  } else if (opacity == 0. && world.z < -0.195) {
    float fade = smoothstep(.4,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    pixel.rgb = frame[5].rgb * mix(min(luma/.9,1.),1.,fade);
    pixel.rgb = mix(pixel.rgb,frame[6].rgb,smoothstep(1.,4.,depth/atlas.z));
  } else if (opacity > 0. && opacity < 1.) {
    vec4 axes = frame[1];
    vec3 eye = frame[0].xyz - frame[2].z * vec3(axes.y*axes.z,-axes.x*axes.z,-axes.w);
    vec3 ray = normalize(world-eye), reflected = reflect(ray,normal);
    float fresnel = pow(max(0.,1.-abs(dot(ray,normal))),3.);
    vec3 sky = mix(vec3(.13,.26,.24),frame[6].rgb,smoothstep(-.42,.2,reflected.z+.14*world.z));
    pixel.rgb = mix(pixel.rgb,sky,.52+.35*fresnel) + .65*pow(max(0.,dot(reflected,normalize(sun.xyz))),48.);
    pixel.a += .32*fresnel;
  } else if (abs(world.z-atlas.w)<.00001 && footprint.z<.00001) {
    float seam = abs(fract(world.x*1.65)-.5);
    pixel.rgb *= 1.-.17*(1.-smoothstep(0.,.026+footprint.x,seam));
  }
  bool wall = tile == 3. || tile == 5.;
  float shadow = frame[5].w * (wall && sun.w <= 1. ? .52 : 1.);
  pixel.rgb *= 1.-shadow*(1.-lit);
  float ceiling = frame[6].w;
  if (ceiling > 0. && world.z <= ceiling+.001 && all(greaterThanEqual(uv,vec2(0.))) && all(lessThan(uv,vec2(1.)))) {
    vec4 bands = textureLod(lightMap,uv,0.);
    float level = clamp(3.*world.z/ceiling,0.,3.);
    int i = min(2,int(level));
    float gain = sun.w == 4. ? 1. : sun.w == 1. ? .46 : .16;
    float lamp = 1.5 * mix(bands[i],bands[i+1],level-float(i));
    if (opacity > 1.) pixel.rgb = vec3(1.,.91,.68);
    else if (opacity > 0. && opacity < 1. && sun.w == 4.)
      pixel.rgb = mix(pixel.rgb,vec3(1.,.69,.32),clamp(.28+lamp,0.,.88));
    else pixel.rgb += lamp*gain*(albedo*vec3(.88,.61,.30)+vec3(.10,.059,.024));
  }
}`

export function webgl(canvas: HTMLCanvasElement, materials: HTMLCanvasElement | null = null) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true })
  if (!gl) throw new Error('WebGL 2 unavailable.')
  const program = gl.createProgram()!
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(program, s)
    gl.deleteShader(s)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(message || 'Could not initialize the 3D renderer.')
  }
  gl.useProgram(program)
  const cameraData = frameUniforms()
  const frame = gl.getUniformLocation(program, 'frame[0]')
  const maxSize = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
  const buffer = gl.createBuffer(),
    texture = gl.createTexture()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(0, positionFloats, gl.FLOAT, false, stride, 0)
  gl.vertexAttribPointer(1, tintFloats, gl.FLOAT, false, stride, positionFloats * 4)
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, stride, vertexFloats * 4)
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, uvOffset)
  const lightMap = gl.createTexture()
  let ceiling = 0
  gl.activeTexture(gl.TEXTURE3)
  gl.bindTexture(gl.TEXTURE_2D, lightMap)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.uniform1i(gl.getUniformLocation(program, 'lightMap'), 3)
  gl.activeTexture(gl.TEXTURE0)
  const finishes = materials ? gl.createTexture() : null
  if (materials && finishes) {
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, finishes)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 5)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, materials)
    gl.generateMipmap(gl.TEXTURE_2D)
    gl.uniform1i(gl.getUniformLocation(program, 'finishes'), 1)
    gl.activeTexture(gl.TEXTURE0)
  }
  // A depth-only target, updated when the sun or the model changes. Both
  // passes use the same foliage mask, so trees don't cast rectangular shadows.
  const sun = gl.createTexture(),
    target = gl.createFramebuffer()
  const shadowPass = gl.getUniformLocation(program, 'shadowPass')
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, sun)
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.DEPTH_COMPONENT24,
    2048,
    2048,
    0,
    gl.DEPTH_COMPONENT,
    gl.UNSIGNED_INT,
    null,
  )
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const sunMap = gl.getUniformLocation(program, 'sunMap')
  gl.uniform1i(sunMap, 2)
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, sun, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.activeTexture(gl.TEXTURE0)
  let shadowLook: Look | undefined
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.enable(gl.DEPTH_TEST)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let opaque = 0,
    panes = 0
  return {
    load(
      mesh: Mesh,
      image: HTMLCanvasElement | null,
      size: number,
      center: Point,
      roofHeight: number,
      field: LightField | null,
    ) {
      if (field) {
        ceiling = field.ceiling
        gl.activeTexture(gl.TEXTURE3)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          field.resolution,
          field.resolution,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          field.pixels,
        )
        gl.activeTexture(gl.TEXTURE0)
      }
      const upload = pack(mesh, !!finishes)
      opaque = upload.opaque
      panes = upload.panes
      gl.bufferData(gl.ARRAY_BUFFER, upload.bytes, gl.STATIC_DRAW)
      if (image) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      shadowLook = undefined
      cameraData.atlas(center, size, roofHeight)
    },
    draw(camera: Camera, look: Look, frameSize?: FrameSize, lights = true) {
      const { width: w, height: h } = renderSize(canvas, maxSize, frameSize)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.uniform4fv(frame, cameraData.frame(camera, w / h, look, lights ? ceiling : 0))
      if (lighting[look].shadow && shadowLook !== look) {
        gl.uniform1i(sunMap, 0)
        gl.bindFramebuffer(gl.FRAMEBUFFER, target)
        gl.viewport(0, 0, 2048, 2048)
        gl.clear(gl.DEPTH_BUFFER_BIT)
        gl.uniform1i(shadowPass, 1)
        gl.enable(gl.POLYGON_OFFSET_FILL)
        gl.polygonOffset(1.5, 2)
        gl.drawArrays(gl.TRIANGLES, 0, opaque)
        gl.disable(gl.POLYGON_OFFSET_FILL)
        gl.uniform1i(shadowPass, 0)
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.uniform1i(sunMap, 2)
        shadowLook = look
      }
      gl.viewport(0, 0, w, h)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, opaque)
      gl.enable(gl.BLEND)
      gl.depthMask(false)
      gl.drawArrays(gl.TRIANGLES, opaque, panes)
      gl.depthMask(true)
      gl.disable(gl.BLEND)
    },
    dispose() {
      gl.deleteBuffer(buffer)
      gl.deleteTexture(texture)
      gl.deleteTexture(finishes)
      gl.deleteTexture(lightMap)
      gl.deleteFramebuffer(target)
      gl.deleteTexture(sun)
      gl.deleteProgram(program)
    },
  }
}
