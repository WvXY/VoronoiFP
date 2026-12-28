import { ArrowUpRight } from 'lucide-react'
import { Modal } from '../shared/ui/overlays.tsx'
import { paper, paperUrl } from '../shared/paper.ts'

export function ResearchLinks() {
  return (
    <nav className="research-links" aria-label="Research">
      <a href={paper.project} target="_blank" rel="noopener noreferrer">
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
        <a href="#learn" onClick={close} aria-haspopup="dialog">
          Learn the algorithm in seven interactive chapters
        </a>
        <p>
          <b>Start from scratch.</b> Open the plan name → New plan. Choose a building type. Size a rectangle,
          draw and close a boundary, or import a coordinate file. Set rooms and areas, click pairs in the
          graph to request shared walls, then preview the starting layout and choose Create &amp; optimize.
        </p>
        <p>
          <b>Shape a room.</b> In Rooms, switch between Current, Target and Difference. A positive difference
          means the room is larger than its target. Click a room to change its target area, name or color.
          Drag a room or shared wall to move its sites. Lock sites to keep them in place.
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
          <b>Optimize doors.</b> Open Doors and choose an entrance. Heatmap shows traffic, Gradient shows
          distance to the entrance and Detour shows extra walking caused by walls. Use Layers to show routes
          or the navigation mesh. Run FlowPortals, inspect individual trials and compare both plans. Apply
          optimized plan saves the best openings on this frame without moving rooms.
        </p>
        <p>
          <b>Optimize.</b> Space plays or pauses. Use the timeline or arrow keys to inspect iterations. Drag
          across the loss chart to revisit recorded steps without losing the rest of the curve. The Modern
          House example opens partway through a run. Editing a layout or weight starts a new history from that
          frame.
        </p>
        <p>
          <b>Merge nearby sites.</b> Enable this in Parameters to combine neighboring sites within the chosen
          distance in the same unlocked room. Watch them merge with the site tool (S). Rewind to restore the
          starting sites.
        </p>
        <p>
          <b>Wall finish.</b> Expand Wall finish in Parameters. Choose 90° for right angles, Nearest wall to
          line partitions up with the closest outer wall, Mixed to pick the best direction for every wall,
          Angled for simplified partitions in any direction, or Curved for smooth bends. Increase smoothing to
          remove smaller zigzags. Choose On pause to compare finishes on the same frame, At end for the final
          layout, or Off to see the raw Voronoi walls.
        </p>
        <p>
          <b>Navigate.</b> Pinch to zoom or slide two fingers to pan in any tool. Use the wheel or + and − to
          zoom, H to pan, V to select and 0 to fit. On desktop, use the arrows in the top left of the canvas
          to hide or restore both side panels. Selecting a room brings the panels back.
        </p>
        <p>
          <b>Save and reuse.</b> Ctrl/⌘+S keeps a named copy under Saved plans, separate from autosave. Export
          an editable project for backup, a boundary for a new plan, or a room area table for a spreadsheet.
        </p>
        <p>
          <b>Set preferences.</b> Open the plan name → Preferences to change theme, playback speed or whether
          optimization loops when you enter 3D. Choose Layers → Remember layers separately in Floor plan and
          Doors. These choices stay in this browser, not in the editable project.
        </p>
        <p>
          <b>Explore in 3D.</b> Open the 3D tab after Floor plan or Doors. Exterior lets you compare clay,
          slate and flat roofs. Drag to orbit and scroll or pinch to zoom. Choose Walls or Cutaway to see
          inside, change the furniture style or shuffle the arrangement. Use the tree button to show or hide
          the landscape and street. Use − on the FPS badge to minimize it and the gauge icon to restore it. In
          Walk, move with WASD or the on-screen arrows. Drag to look around, or jump to a room on the map.
          Escape leaves Walk, then returns to the previous tab.
        </p>
        <p>
          <b>Experimental.</b> Drag rooms, walls, sites or furniture on a copy. Choose Customize to tune the
          search, then Optimize to replay it. From Studies, use Edit layout to adjust the input. Only Apply
          layout changes your project. These tools are not part of the 2024 paper.
        </p>
        <small>
          Based on{' '}
          <a href={paperUrl} target="_blank" rel="noopener noreferrer">
            {paper.title}
          </a>{' '}
          by {paper.authors.join(', ')} ({paper.venue}). Conceptual layouts only.
          <span className="citation-links">
            <a href={paper.project} target="_blank" rel="noopener noreferrer">
              Project page
            </a>
            <a href={paper.pdf} target="_blank" rel="noopener noreferrer">
              Paper PDF
            </a>
            <a href={paper.code} target="_blank" rel="noopener noreferrer">
              Original Rust code
            </a>
          </span>
        </small>
      </div>
    </Modal>
  )
}
