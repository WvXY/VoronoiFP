import type { Point } from '../solver/geometry.ts'
import type { Camera } from './camera.ts'
import { frameUniforms, renderSize, type Look } from './lighting.ts'
import { positionFloats, tintFloats, vertexFloats, type Mesh } from './mesh.ts'
import { pack, stride } from './upload.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec4 tint;
layout(location=2) in vec4 lines;
uniform vec4 frame[7];
out vec4 color;
out vec3 world;
out vec3 edges;
out float depth;
void main() {
  vec4 aim = frame[0], axes = frame[1], projection = frame[2];
  vec3 p = position - aim.xyz;
  float right = dot(p.xy,axes.xy);
  float ahead = p.x*axes.y - p.y*axes.x;
  float up = ahead*axes.w + p.z*axes.z;
  depth = ahead*axes.z - p.z*axes.w + projection.z;
  gl_Position = vec4(right*projection.x,up*projection.y + aim.w*depth,depth*(1.+0.06/projection.w)-0.06,depth);
  world = position;
  color = tint;
  edges = lines.xyz;
}`
const fragment = `#version 300 es
precision highp float;
in vec4 color;
in vec3 world;
in vec3 edges;
in float depth;
uniform sampler2D floorMap;
uniform vec4 frame[7];
out vec4 pixel;
void main() {
  vec4 atlas = frame[3], sun = frame[4];
  vec2 uv = (world.xy - atlas.xy) / atlas.z + 0.5;
  vec3 dx = dFdx(world), dy = dFdy(world);
  vec3 footprint = abs(dx) + abs(dy);
  vec3 edge = edges / max(fwidth(edges), vec3(.0001));
  pixel = color.a == 0. ? textureGrad(floorMap,uv,dx.xy/atlas.z,dy.xy/atlas.z) : color;
  float luma = dot(pixel.rgb, vec3(.2126,.7152,.0722));
  float facing = max(0., dot(normalize(cross(dy,dx)), normalize(sun.xyz)));
  if (sun.w == 3.) {
    vec2 grid = abs(fract(world.xy + .5) - .5) / max(footprint.xy, vec2(.0001));
    float ruling = (1.-smoothstep(.25,1.,min(grid.x,grid.y))) * (1.-smoothstep(.04,.3,max(footprint.x,footprint.y)));
    float ink = 1.-smoothstep(.35,1.3,min(edge.x,min(edge.y,edge.z)));
    vec3 paper = vec3(.025,.09,.16) + vec3(.095,.24,.33)*(.8*luma+.2*facing);
    if (color.a == 0.) paper = frame[5].rgb*(.42+.65*luma) + vec3(.06,.11,.14)*ruling;
    pixel.rgb = mix(paper,vec3(.64,.91,1.),ink*.91);
    return;
  }
  if (sun.w == 1.) pixel.rgb = pixel.rgb*mix(vec3(.85,.71,.78),vec3(1.34,1.01,.67),facing)+vec3(.065,.025,.008);
  else if (sun.w == 2.) pixel.rgb = vec3(1.,.976,.94)*(.52+.28*luma+.22*facing);
  else pixel.rgb *= .91+.16*facing;
  if (world.z < -0.195) {
    float fade = smoothstep(.4,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    pixel.rgb = frame[5].rgb * mix(min(luma/.9,1.),1.,fade);
    pixel.rgb = mix(pixel.rgb,frame[6].rgb,smoothstep(1.,4.,depth/atlas.z));
  } else if (color.a > 0. && color.a < 1.) {
    pixel.rgb = mix(pixel.rgb,frame[6].rgb,.38*smoothstep(.4,2.8,world.z));
  } else if (abs(world.z-atlas.w)<.00001 && footprint.z<.00001) {
    float seam = abs(fract(world.x*1.65)-.5);
    pixel.rgb *= 1.-.17*(1.-smoothstep(0.,.026+footprint.x,seam));
  }
}`

export function webgl(canvas: HTMLCanvasElement) {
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
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(0, positionFloats, gl.FLOAT, false, stride, 0)
  gl.vertexAttribPointer(1, tintFloats, gl.FLOAT, false, stride, positionFloats * 4)
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, stride, vertexFloats * 4)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.enable(gl.DEPTH_TEST)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let opaque = 0,
    panes = 0
  return {
    load(mesh: Mesh, image: HTMLCanvasElement | null, size: number, center: Point, roofHeight: number) {
      const upload = pack(mesh)
      opaque = upload.opaque
      panes = upload.panes
      gl.bufferData(gl.ARRAY_BUFFER, upload.bytes, gl.STATIC_DRAW)
      if (image) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
      cameraData.atlas(center, size, roofHeight)
    },
    draw(camera: Camera, look: Look) {
      const { width: w, height: h } = renderSize(canvas, maxSize)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.uniform4fv(frame, cameraData.frame(camera, w / h, look))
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
      gl.deleteProgram(program)
    },
  }
}
