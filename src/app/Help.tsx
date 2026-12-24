import { ArrowUpRight } from 'lucide-react'
import { Modal } from '../common.tsx'

const projectUrl = 'https://cgenglab.github.io/en/publication/pg24_floorplan/'
const paperUrl = 'https://doi.org/10.2312/pg.20241296'

export function ResearchLinks() {
  return (
    <nav className="research-links" aria-label="Research">
      <a href={projectUrl} target="_blank" rel="noopener noreferrer">
        Project page <ArrowUpRight size={14} aria-hidden="true" />
      </a>
      <a href={paperUrl} target="_blank" rel="noopener noreferrer">
        Paper <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </nav>
  )
}

export function Help({ close }: { close: () => void }) {
  return (
    <Modal title="Using VoronoiFP" close={close}>
      <div className="help-text">
        <p>
          <b>Shape a room.</b> Click a room to change its target area, name, or color. Drag the room or a
          shared wall to move its generating sites. Lock sites to keep them in place.
        </p>
        <p>
          <b>Edit geometry.</b> Choose the boundary tool (B) to drag corners or click edges to add corners.
          The sites tool (S) lets you add or move Voronoi points. Double-click to remove a corner or point.
        </p>
        <p>
          <b>Set constraints.</b> Select two rooms in Connections to toggle a shared wall. The sliders control
          the influence of each constraint.
        </p>
        <p>
          <b>Optimize.</b> Space plays or pauses. Use the timeline or arrow keys to inspect iterations. The
          Modern House example opens partway through a run. Editing a layout or weight starts a new history
          from that frame.
        </p>
        <p>
          <b>Merge nearby sites.</b> Enable this in Parameters to combine neighboring sites within the chosen
          distance in the same unlocked room. Watch them merge with the site tool (S). Rewind to restore the
          starting sites.
        </p>
        <p>
          <b>Wall finish.</b> Choose 90° for right angles, Angled for simplified partitions in any direction,
          or Curved for smooth bends. Increase smoothing to remove smaller zigzags. Choose On pause to compare
          finishes on the same frame, At end for the final layout, or Off to see the raw Voronoi walls.
        </p>
        <p>
          <b>Navigate.</b> Scroll to zoom, H to pan, V to select, 0 to fit. Your latest plan is kept in this
          browser. Use Export → Editable project for a backup or to move it to another device.
        </p>
        <p>
          <b>Experimental.</b> Compare alternative layouts on a copy. Only Apply layout changes your project.
          These checks and search methods are not part of the 2024 paper.
        </p>
        <small>
          Based on{' '}
          <a href={paperUrl} target="_blank" rel="noopener noreferrer">
            Free-form Floor Plan Design using Differentiable Voronoi Diagram
          </a>{' '}
          by Xuanyu Wu, Kenji Tojo and Nobuyuki Umetani (Pacific Graphics 2024). Conceptual layouts only.
          <span className="citation-links">
            <a href={projectUrl} target="_blank" rel="noopener noreferrer">
              Project page
            </a>
            <a
              href="https://www.dropbox.com/scl/fi/culi7j1v14r9ax98rfmd6/2024_pg24_floorplan.pdf?rlkey=s5xwncuybrtsj5vyphhn61u0h&amp;dl=0"
              target="_blank"
              rel="noopener noreferrer"
            >
              Paper PDF
            </a>
            <a href="https://github.com/nobuyuki83/floor_plan" target="_blank" rel="noopener noreferrer">
              Original Rust code
            </a>
          </span>
        </small>
      </div>
    </Modal>
  )
}
