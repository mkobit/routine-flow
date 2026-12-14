import * as fs from 'node:fs/promises'
import * as zlib from 'node:zlib'

export interface DecodedPng {
  readonly width: number
  readonly height: number
  readonly channels: 3 | 4
  readonly pixels: Uint8Array
}

export interface CompareResult {
  readonly totalPixels: number
  readonly diffPixels: number
  readonly maxDelta: number
  readonly diffPercent: number
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const range = (n: number): ReadonlyArray<number> => Array.from({ length: n }, (_, i) => i)

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) {
    return a
  }
  if (pb <= pc) {
    return b
  }
  return c
}

function reconstructByte(
  filterType: number,
  x: number,
  a: number,
  b: number,
  c: number,
  row: number,
): number {
  switch (filterType) {
    case 0:
      return x
    case 1:
      return x + a
    case 2:
      return x + b
    case 3:
      return x + Math.floor((a + b) / 2)
    case 4:
      return x + paethPredictor(a, b, c)
    default:
      throw new Error(`Unsupported PNG filter type ${filterType} at row ${row}`)
  }
}

function unfilter(inflated: Buffer, width: number, height: number, bpp: number): Uint8Array {
  const stride = width * bpp
  const out = new Uint8Array(height * stride)
  const columnIndices = range(stride)

  for (const row of range(height)) {
    const srcOffset = row * (stride + 1)
    const filterType = inflated[srcOffset]
    if (filterType === undefined) {
      throw new Error(`Truncated PNG data at row ${row}`)
    }
    const rowStart = row * stride
    const prevRowStart = (row - 1) * stride

    for (const i of columnIndices) {
      const x = inflated[srcOffset + 1 + i]
      if (x === undefined) {
        throw new Error(`Truncated PNG data at row ${row}, byte ${i}`)
      }
      const a = i >= bpp ? (out[rowStart + i - bpp] ?? 0) : 0
      const b = row > 0 ? (out[prevRowStart + i] ?? 0) : 0
      const c = row > 0 && i >= bpp ? (out[prevRowStart + i - bpp] ?? 0) : 0
      out[rowStart + i] = reconstructByte(filterType, x, a, b, c, row) & 0xff
    }
  }
  return out
}

interface IhdrFields {
  readonly width: number
  readonly height: number
  readonly bitDepth: number
  readonly colorType: number
  readonly interlace: number
}

interface ChunkParseState {
  readonly ihdr?: IhdrFields
  readonly idatChunks: ReadonlyArray<Buffer>
  readonly done: boolean
}

function parseChunks(buf: Buffer, offset: number, state: ChunkParseState, filePath: string): ChunkParseState {
  if (state.done || offset >= buf.length) {
    return state
  }
  if (offset + 8 > buf.length) {
    throw new Error(`${filePath}: truncated PNG chunk header at offset ${offset}`)
  }
  const length = buf.readUInt32BE(offset)
  const type = buf.toString('ascii', offset + 4, offset + 8)
  const dataStart = offset + 8
  const nextOffset = dataStart + length + 4
  if (nextOffset > buf.length) {
    throw new Error(`${filePath}: truncated PNG chunk "${type}" at offset ${offset}`)
  }
  const data = buf.subarray(dataStart, dataStart + length)

  if (type === 'IHDR') {
    if (data.length < 13) {
      throw new Error(`${filePath}: invalid IHDR chunk length ${data.length}`)
    }
    return parseChunks(buf, nextOffset, {
      ...state,
      ihdr: {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data.readUInt8(8),
        colorType: data.readUInt8(9),
        interlace: data.readUInt8(12),
      },
    }, filePath)
  }
  if (type === 'IDAT') {
    return parseChunks(buf, nextOffset, {
      ...state,
      idatChunks: [...state.idatChunks, Buffer.from(data)],
    }, filePath)
  }
  if (type === 'IEND') {
    return { ...state, done: true }
  }
  return parseChunks(buf, nextOffset, state, filePath)
}

export async function decodePng(filePath: string): Promise<DecodedPng> {
  const buf = await fs.readFile(filePath)
  if (buf.length < 8 || !buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error(`${filePath}: not a PNG (bad signature)`)
  }

  const { ihdr, idatChunks, done } = parseChunks(buf, 8, { idatChunks: [], done: false }, filePath)
  if (ihdr === undefined) {
    throw new Error(`${filePath}: missing IHDR`)
  }
  if (!done) {
    throw new Error(`${filePath}: missing IEND`)
  }
  if (ihdr.bitDepth !== 8) {
    throw new Error(
      `${filePath}: unsupported bit depth ${ihdr.bitDepth} (only 8-bit PNGs are supported)`,
    )
  }
  if (ihdr.interlace !== 0) {
    throw new Error(`${filePath}: interlaced PNGs are not supported`)
  }
  if (ihdr.colorType !== 2 && ihdr.colorType !== 6) {
    throw new Error(
      `${filePath}: unsupported color type ${ihdr.colorType} (only truecolor/truecolor+alpha are supported)`,
    )
  }

  const channels: 3 | 4 = ihdr.colorType === 6 ? 4 : 3
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks))
  const pixels = unfilter(inflated, ihdr.width, ihdr.height, channels)

  return { width: ihdr.width, height: ihdr.height, channels, pixels }
}

export function comparePixels(a: DecodedPng, b: DecodedPng, threshold: number): CompareResult {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Dimension mismatch: ${a.width}x${a.height} vs ${b.width}x${b.height}`)
  }
  const totalPixels = a.width * a.height
  if (totalPixels === 0) {
    return {
      totalPixels: 0,
      diffPixels: 0,
      maxDelta: 0,
      diffPercent: 0,
    }
  }

  const channels = Math.min(a.channels, b.channels)
  const channelIndices = range(channels)
  const totals = { diffPixels: 0, maxDelta: 0 }

  for (const p of range(totalPixels)) {
    const pixelMaxDelta = channelIndices.reduce((maxSoFar, c) => {
      const av = a.pixels[p * a.channels + c] ?? 0
      const bv = b.pixels[p * b.channels + c] ?? 0
      return Math.max(maxSoFar, Math.abs(av - bv))
    }, 0)
    if (pixelMaxDelta > totals.maxDelta) {
      totals.maxDelta = pixelMaxDelta
    }
    if (pixelMaxDelta > threshold) {
      totals.diffPixels += 1
    }
  }

  return {
    totalPixels,
    diffPixels: totals.diffPixels,
    maxDelta: totals.maxDelta,
    diffPercent: (totals.diffPixels / totalPixels) * 100,
  }
}
