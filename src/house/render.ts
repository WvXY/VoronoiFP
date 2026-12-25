import { building } from './building.ts'
import { floorTexture } from './floor.ts'
import type { House, Section } from './model.ts'
import { focal, lift, viewAxes, type Camera } from './camera.ts'
import { software } from './software.ts'
import { positionFloats, tintFloats, vertexFloats, type Mesh } from './mesh.ts'
import type { RoofStyle } from './roof.ts'
import type { Point } from '../solver/geometry.ts'

const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec4 tint;
uniform vec3 target;
uniform vec4 axes;
uniform vec4 projection;
uniform float lensShift;
out vec4 color;
out vec3 world;
out float depth;
void main() {
  vec3 p = position - target;
  float right = dot(p.xy,axes.xy);
  float ahead = p.x*axes.y - p.y*axes.x;
  float up = ahead*axes.w + p.z*axes.z;
  depth = ahead*axes.z - p.z*axes.w + projection.z;
  gl_Position = vec4(right*projection.x,up*projection.y + lensShift*depth,depth*(1.+0.06/projection.w)-0.06,depth);
  world = position;
  color = tint;
}`
const fragment = `#version 300 es
precision highp float;
in vec4 color;
in vec3 world;
in float depth;
uniform sampler2D floorMap;
uniform vec3 atlas;
uniform float flatTop;
out vec4 pixel;
void main() {
  vec2 uv = (world.xy - atlas.xy) / atlas.z + 0.5;
  pixel = color.a == 0. ? texture(floorMap,uv) : color;
  if(world.z < -0.195) {
    pixel.rgb = mix(pixel.rgb,vec3(0.89,0.91,0.895),smoothstep(0.43,0.50,max(abs(uv.x-.5),abs(uv.y-.5))));
    pixel.rgb = mix(pixel.rgb,vec3(0.945,0.963,0.97),smoothstep(1.,4.,depth/atlas.z));
  }
  // The seam pattern belongs only on the horizontal flat-roof surface.
  if(abs(world.z - flatTop) < 0.00001 && fwidth(world.z) < 0.00001) {
    float seam = abs(fract(world.x*1.65)-.5);
    pixel.rgb *= 1. - 0.17*(1.-smoothstep(0.,0.026+fwidth(world.x),seam));
  }
}`

export function renderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true })
  const backend = gl ? gpu(canvas, gl) : software(canvas)
  return {
    ...backend,
    load(house: House, section: Section | 'Walk', furnished: boolean, roof: RoofStyle) {
      const mesh = building(house, section, furnished, roof)
      const { image, size } = floorTexture(house, section === 'Walk' ? 'Roof' : section, furnished)
      backend.load(mesh, image, size, house.center, roof === 'Flat' ? house.roof.flatTop : -1)
    },
  }
}

function gpu(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) {
  const program = gl.createProgram()!
  function shader(type: number, source: string) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, source)
    gl.compileShader(s)
    gl.attachShader(program, s)
    gl.deleteShader(s)
  }
  shader(gl.VERTEX_SHADER, vertex)
  shader(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const message = gl.getProgramInfoLog(program)
    gl.deleteProgram(program)
    throw new Error(message || 'Could not initialize the 3D renderer.')
  }
  gl.useProgram(program)
  const target = gl.getUniformLocation(program, 'target'),
    axes = gl.getUniformLocation(program, 'axes'),
    projection = gl.getUniformLocation(program, 'projection'),
    lensShift = gl.getUniformLocation(program, 'lensShift'),
    flatTop = gl.getUniformLocation(program, 'flatTop'),
    atlas = gl.getUniformLocation(program, 'atlas')
  const buffer = gl.createBuffer(),
    texture = gl.createTexture()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.enableVertexAttribArray(0)
  gl.enableVertexAttribArray(1)
  const bytes = Float32Array.BYTES_PER_ELEMENT
  const stride = vertexFloats * bytes
  gl.vertexAttribPointer(0, positionFloats, gl.FLOAT, false, stride, 0)
  gl.vertexAttribPointer(1, tintFloats, gl.FLOAT, false, stride, positionFloats * bytes)
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.enable(gl.DEPTH_TEST)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  let opaque = 0,
    panes = 0,
    far = 0
  return {
    load({ solid, glass }: Mesh, image: HTMLCanvasElement, size: number, center: Point, roofHeight: number) {
      opaque = solid.length / vertexFloats
      panes = glass.length / vertexFloats
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(solid.concat(glass)), gl.STATIC_DRAW)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.uniform3f(atlas, center.x, center.y, size)
      gl.uniform1f(flatTop, roofHeight)
      far = size * 15
    },
    draw(camera: Camera) {
      const { point, distance, height } = camera
      const dpr = Math.min(devicePixelRatio, 2)
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
        h = Math.max(1, Math.round(canvas.clientHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      gl.viewport(0, 0, w, h)
      gl.uniform3f(target, point.x, point.y, height)
      const { cosYaw, sinYaw, cosPitch, sinPitch } = viewAxes(camera)
      gl.uniform4f(axes, cosYaw, sinYaw, cosPitch, sinPitch)
      const f = focal(camera)
      gl.uniform1f(lensShift, lift(camera))
      gl.uniform4f(projection, (f * h) / w, f, distance, far + distance)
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
