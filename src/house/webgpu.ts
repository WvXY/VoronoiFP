import type { Camera } from './camera.ts'
import type { LightField } from './lamps.ts'
import { frameUniforms, lighting, renderSize, type FrameSize, type Look } from './lighting.ts'
import { positionFloats, vertexFloats, type Mesh } from './mesh.ts'
import { pack, stride, uvOffset } from './upload.ts'
import { shader } from './shader.ts'
import type { Point } from '../solver/geometry.ts'

// TypeScript's DOM library provides GPU interfaces but not the flag namespaces.
declare const GPUBufferUsage: Record<'COPY_DST' | 'UNIFORM' | 'VERTEX', number>
declare const GPUTextureUsage: Record<'COPY_DST' | 'TEXTURE_BINDING' | 'RENDER_ATTACHMENT', number>
declare const GPUShaderStage: Record<'VERTEX' | 'FRAGMENT', number>

const samples = 4
const depthFormat = 'depth24plus'
const vertices: GPUVertexBufferLayout = {
  arrayStride: stride,
  attributes: [
    { shaderLocation: 0, format: 'float32x3', offset: 0 },
    { shaderLocation: 1, format: 'float32x4', offset: positionFloats * 4 },
    { shaderLocation: 2, format: 'unorm8x4', offset: vertexFloats * 4 },
    { shaderLocation: 3, format: 'float32x2', offset: uvOffset },
  ],
}

async function pipelines(device: GPUDevice, format: GPUTextureFormat) {
  const module = device.createShaderModule({ label: 'Building and sun', code: shader })
  const fragment = GPUShaderStage.FRAGMENT
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.VERTEX | fragment, buffer: {} },
      { binding: 1, visibility: fragment, texture: {} },
      { binding: 2, visibility: fragment, sampler: {} },
      { binding: 3, visibility: fragment, texture: { sampleType: 'depth' } },
      { binding: 4, visibility: fragment, sampler: { type: 'comparison' } },
      { binding: 5, visibility: fragment, texture: {} },
      { binding: 6, visibility: fragment, texture: {} },
    ],
  })
  const shared = device.createPipelineLayout({ bindGroupLayouts: [layout] })
  function surface(glass: boolean) {
    const blend: GPUBlendState | undefined = glass
      ? {
          color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' },
          alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' },
        }
      : undefined
    return device.createRenderPipelineAsync({
      label: glass ? 'Glazing' : 'Building',
      layout: shared,
      vertex: { module, entryPoint: 'project', buffers: [vertices] },
      fragment: { module, entryPoint: 'shade', targets: [{ format, blend }] },
      depthStencil: { format: depthFormat, depthWriteEnabled: !glass, depthCompare: 'less' },
      multisample: { count: samples },
    })
  }
  const [solid, glass, sun, mip] = await Promise.all([
    surface(false),
    surface(true),
    device.createRenderPipelineAsync({
      label: 'Directional shadow',
      layout: 'auto',
      vertex: { module, entryPoint: 'shadowVertex', buffers: [vertices] },
      fragment: { module, entryPoint: 'shadowMask', targets: [] },
      depthStencil: {
        format: depthFormat,
        depthWriteEnabled: true,
        depthCompare: 'less',
        depthBias: 2,
        depthBiasSlopeScale: 1.5,
      },
    }),
    device.createRenderPipelineAsync({
      label: 'Floor mipmap',
      layout: 'auto',
      vertex: { module, entryPoint: 'floorVertex' },
      fragment: { module, entryPoint: 'floorMip', targets: [{ format: 'rgba8unorm' }] },
    }),
  ])
  return { solid, glass, sun, mip, layout }
}

export async function webgpu(
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  fail: (error: unknown) => void,
  baking: Promise<HTMLCanvasElement | null>,
) {
  const gpu = navigator.gpu
  const adapter = await gpu?.requestAdapter({ powerPreference: 'high-performance' })
  if (!adapter) throw new Error('No WebGPU adapter available.')
  signal.throwIfAborted()
  const device = await adapter.requestDevice()
  let context: GPUCanvasContext | null = null
  let disposed = false
  function lost(event: GPUUncapturedErrorEvent) {
    if (!disposed) fail(event.error)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    signal.removeEventListener('abort', dispose)
    device.removeEventListener('uncapturederror', lost)
    context?.unconfigure()
    device.destroy()
  }
  try {
    signal.throwIfAborted()
    signal.addEventListener('abort', dispose, { once: true })
    device.lost.then((info) => {
      if (!disposed) fail(new Error(info.message || 'WebGPU device lost.'))
    })
    device.addEventListener('uncapturederror', lost)
    const format = gpu.getPreferredCanvasFormat()
    const [passes, materials] = await Promise.all([pipelines(device, format), baking])
    signal.throwIfAborted()
    context = canvas.getContext('webgpu') as GPUCanvasContext | null
    if (!context) throw new Error('WebGPU canvas unavailable.')
    context.configure({ device, format, alphaMode: 'premultiplied' })
    return { ...sceneRenderer(device, context, canvas, format, passes, materials), dispose }
  } catch (error) {
    dispose()
    throw error
  }
}

function sceneRenderer(
  device: GPUDevice,
  context: GPUCanvasContext,
  canvas: HTMLCanvasElement,
  format: GPUTextureFormat,
  passes: Awaited<ReturnType<typeof pipelines>>,
  materials: HTMLCanvasElement | null,
) {
  const cameraData = frameUniforms()
  const uniform = device.createBuffer({
    size: cameraData.data.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  })
  let lightMap: GPUTexture
  let ceiling = 0
  const render = GPUTextureUsage.RENDER_ATTACHMENT
  const shadow = device
    .createTexture({
      size: [2048, 2048],
      format: depthFormat,
      usage: render | GPUTextureUsage.TEXTURE_BINDING,
    })
    .createView()
  let sunGroup: GPUBindGroup
  const sunFilter = device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' })
  const floorFilter = device.createSampler({
    minFilter: 'linear',
    magFilter: 'linear',
    mipmapFilter: 'linear',
  })
  function atlas(image: HTMLCanvasElement, levels: number) {
    return device.createTexture({
      size: [image.width, image.height],
      mipLevelCount: levels,
      format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | render,
    })
  }
  // Stop at 16 px per material to keep the atlas cells isolated.
  const finishes = materials ? atlas(materials, 6) : null
  if (finishes && materials) uploadImage(finishes, materials)
  let buffer: GPUBuffer, floor: GPUTexture, group: GPUBindGroup
  let color: GPUTexture, depth: GPUTexture, colorView: GPUTextureView, depthView: GPUTextureView
  let opaque = 0,
    panes = 0,
    shadowLook: Look | undefined

  function load(
    mesh: Mesh,
    image: HTMLCanvasElement | null,
    size: number,
    center: Point,
    roofHeight: number,
    field: LightField | null,
  ) {
    const resizeLight = field && lightMap?.width !== field.resolution
    if (field) {
      const { resolution } = field
      if (resizeLight) {
        lightMap?.destroy()
        lightMap = device.createTexture({
          size: [resolution, resolution],
          format: 'rgba8unorm',
          usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
        })
      }
      ceiling = field.ceiling
      device.queue.writeTexture({ texture: lightMap }, field.pixels, { bytesPerRow: 4 * resolution }, [
        resolution,
        resolution,
      ])
    }
    const upload = pack(mesh, !!finishes)
    opaque = upload.opaque
    panes = upload.panes
    if (!buffer || buffer.size < upload.bytes.byteLength) {
      buffer?.destroy()
      buffer = device.createBuffer({
        size: upload.bytes.byteLength,
        usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
      })
    }
    device.queue.writeBuffer(buffer, 0, upload.bytes)
    cameraData.atlas(center, size, roofHeight)
    shadowLook = undefined
    if (!image) return
    if (resizeLight || !floor || floor.width !== image.width || floor.height !== image.height) {
      floor?.destroy()
      const mipLevelCount = 1 + Math.floor(Math.log2(Math.max(image.width, image.height)))
      floor = atlas(image, mipLevelCount)
      const surfaces = (finishes ?? floor).createView()
      sunGroup = device.createBindGroup({
        layout: passes.sun.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 2, resource: floorFilter },
          { binding: 5, resource: surfaces },
        ],
      })
      group = device.createBindGroup({
        layout: passes.layout,
        entries: [
          { binding: 0, resource: { buffer: uniform } },
          { binding: 1, resource: floor.createView() },
          { binding: 2, resource: floorFilter },
          { binding: 3, resource: shadow },
          { binding: 4, resource: sunFilter },
          { binding: 5, resource: surfaces },
          { binding: 6, resource: lightMap.createView() },
        ],
      })
    }
    uploadImage(floor, image)
  }

  function uploadImage(texture: GPUTexture, image: HTMLCanvasElement) {
    device.queue.copyExternalImageToTexture({ source: image }, { texture }, [image.width, image.height])
    // The atlas is square and power-of-two. Downsample on the GPU once per
    // new texture to avoid shimmering planks and thin tile seams in orbit.
    const commands = device.createCommandEncoder()
    let source = texture.createView({ baseMipLevel: 0, mipLevelCount: 1 })
    for (let level = 1; level < texture.mipLevelCount; level++) {
      const view = texture.createView({ baseMipLevel: level, mipLevelCount: 1 })
      const mip = commands.beginRenderPass({
        colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }],
      })
      mip.setPipeline(passes.mip)
      mip.setBindGroup(
        0,
        device.createBindGroup({
          layout: passes.mip.getBindGroupLayout(0),
          entries: [
            { binding: 1, resource: source },
            { binding: 2, resource: floorFilter },
          ],
        }),
      )
      mip.draw(3)
      mip.end()
      source = view
    }
    device.queue.submit([commands.finish()])
  }

  function draw(camera: Camera, look: Look, target?: FrameSize, lights = true) {
    const { width, height } = renderSize(canvas, device.limits.maxTextureDimension2D, target)
    if (!color || color.width !== width || color.height !== height) {
      color?.destroy()
      depth?.destroy()
      canvas.width = width
      canvas.height = height
      const attachment = { size: { width, height }, sampleCount: samples, usage: render }
      color = device.createTexture({ ...attachment, format })
      depth = device.createTexture({ ...attachment, format: depthFormat })
      colorView = color.createView()
      depthView = depth.createView()
    }
    device.queue.writeBuffer(uniform, 0, cameraData.frame(camera, width / height, look, lights ? ceiling : 0))
    const commands = device.createCommandEncoder()
    // Navigation does not change the light-space depth map. Never redraw it
    // for movement, camera reset, zoom, or canvas resizing.
    if (lighting[look].shadow && shadowLook !== look) {
      const sun = commands.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: shadow,
          depthLoadOp: 'clear',
          depthClearValue: 1,
          depthStoreOp: 'store',
        },
      })
      sun.setPipeline(passes.sun)
      sun.setBindGroup(0, sunGroup)
      sun.setVertexBuffer(0, buffer)
      sun.draw(opaque)
      sun.end()
      shadowLook = look
    }
    const pass = commands.beginRenderPass({
      colorAttachments: [
        {
          view: colorView,
          resolveTarget: context.getCurrentTexture().createView(),
          loadOp: 'clear',
          clearValue: [0, 0, 0, 0],
          storeOp: 'discard',
        },
      ],
      depthStencilAttachment: {
        view: depthView,
        depthLoadOp: 'clear',
        depthClearValue: 1,
        depthStoreOp: 'discard',
      },
    })
    pass.setPipeline(passes.solid)
    pass.setBindGroup(0, group)
    pass.setVertexBuffer(0, buffer)
    pass.draw(opaque)
    if (panes) {
      pass.setPipeline(passes.glass)
      pass.draw(panes, 1, opaque)
    }
    pass.end()
    device.queue.submit([commands.finish()])
  }
  return { load, draw }
}
