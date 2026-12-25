import { items, type Placement } from '../../layout/furniture.ts'

export function Footprint({
  piece,
  gap,
  rear = gap,
  room,
}: {
  piece: Placement
  gap: number
  rear?: number
  room: string
}) {
  const { item, center, w, h, cos, sin } = piece
  return (
    <g
      transform={`translate(${center.x} ${center.y}) rotate(${(Math.atan2(sin, cos) * 180) / Math.PI}) translate(${-w / 2} ${-h / 2})`}
      fill="none"
      stroke="#364d4c"
      strokeWidth=".026"
      strokeLinejoin="round"
    >
      <title>{`${room} · ${items[item].name} · ${w} × ${h} m`}</title>
      {gap > 0 && (
        <rect
          x={-gap}
          y={-rear}
          width={w + 2 * gap}
          height={h + gap + rear}
          rx=".04"
          strokeDasharray=".07 .07"
          strokeOpacity=".55"
        />
      )}
      <rect width={w} height={h} rx=".055" fill="white" fillOpacity=".88" />
      {item === 'bed' && <path d="M0 .55H1.6M.1 .1h.64v.34H.1ZM.86 .1h.64v.34H.86ZM0 .75h1.6" />}
      {item === 'sofa' && <path d="M.18 .9V.2h1.74v.7M1.05 .2V.9" />}
      {item === 'armchair' && <path d="M.13 .85V.15H.72V.85" />}
      {item === 'chair' && <path d="M0 .1H.46M.06 .16V.4H.4V.16" />}
      {item === 'bath' && <rect x=".1" y=".1" width="1.5" height=".55" rx=".22" />}
      {item === 'desk' && <path d="M.34 .12h.72M.44 .28h.52v.19H.44Z" />}
      {item === 'cooking' && <path d="M.13 .13h.58v.59H.13ZM1.1 .1v.65" />}
      {item === 'counter' && <path d="M.14 .12h.6v.4h-.6ZM1.67 .1h.59v.45h-.59Z" />}
      {item === 'sink' && <ellipse cx=".425" cy=".28" rx=".3" ry=".16" />}
      {item === 'toilet' && <path d="M0 .2H.42M.06 .2v.23a.15 .2 0 0 0 .3 0V.2" />}
      {item === 'fridge' && <path d="M0 0L.8 .75M.8 0L0 .75" />}
      {item === 'washer' && <circle cx=".325" cy=".325" r=".22" />}
      {item === 'nightstand' && <circle cx=".225" cy=".225" r=".12" />}
      {item === 'wardrobe' && <path d="M0 .6L.4 0L.8 .6L1.2 0L1.6 .6M.8 0V.6" />}
      {item === 'shelf' && <path d="M.3 0V.32M.6 0V.32M.9 0V.32" />}
      {item === 'display' && <path d="M0 .5H2.4M.6 0V1M1.2 0V1M1.8 0V1" strokeWidth=".055" />}
      {item === 'meetingTable' && <path d="M.94 .48h.52v.14H.94Z" />}
      {item === 'serviceDesk' && <path d="M0 .14H2M.68 .29h.64v.09H.68ZM.77 .5h.46v.18H.77Z" />}
      {item === 'careBed' && <path d="M.13 .13h.74v.35H.13ZM.09 .65h.82v1.34H.09ZM0 .89H1" />}
      {item === 'bench' && <path d="M0 .11H1.8M.6 .11V.62M1.2 .11V.62" />}
      {item === 'coffee' && <circle cx=".75" cy=".28" r=".12" />}
      {item === 'utensils' && <path d="M.28 .12h.4M1.12 .12h.4M.28 .78h.4M1.12 .78h.4" strokeWidth=".075" />}
    </g>
  )
}
