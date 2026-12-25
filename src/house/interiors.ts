// Shared by the furniture mesh, rug patterns and swatches in the viewer.
export const interiors = {
  Nordic: {
    wood: 0xdfb783,
    frame: 0xaf784e,
    fabric: 0x407873,
    cushion: 0x83ada0,
    accent: 0xdb8153,
    trim: 0xcf9747,
    stone: 0xfff9ed,
    rug: '#fff6df',
    stripe: '#72968b',
  },
  'Mid-century': {
    wood: 0xab673b,
    frame: 0x603927,
    fabric: 0x204e63,
    cushion: 0x42748a,
    accent: 0xf2ac39,
    trim: 0xd7a353,
    stone: 0xf2dfc0,
    rug: '#d07951',
    stripe: '#ffdc9c',
  },
  Loft: {
    wood: 0xa67754,
    frame: 0x2e3941,
    fabric: 0x82442d,
    cushion: 0xc77847,
    accent: 0x394f60,
    trim: 0x64747b,
    stone: 0xbac2c2,
    rug: '#53616a',
    stripe: '#c0c6bd',
  },
  Japandi: {
    wood: 0xc09668,
    frame: 0x775338,
    fabric: 0xb29f86,
    cushion: 0xf3e6cf,
    accent: 0x8a674f,
    trim: 0x57453d,
    stone: 0xebe3cf,
    rug: '#e6d5b6',
    stripe: '#ad9066',
  },
}
export type Interior = keyof typeof interiors
export const interiorNames = Object.keys(interiors) as Interior[]
export const defaultInterior: Interior = 'Nordic'
