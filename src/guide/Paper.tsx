import { useState } from 'react'
import { ArrowUpRight, BookOpen, Check, Copy } from 'lucide-react'
import { paper, paperUrl } from '../shared/paper.ts'
import { Formula } from './Formula.tsx'

const citation = `${paper.authors.join(', ')}. “${paper.title}.” ${paper.venue}. The Eurographics Association. ${paperUrl}`

export function Paper() {
  const [status, set] = useState<'idle' | 'copied' | 'manual'>('idle')
  async function copy() {
    try {
      await navigator.clipboard.writeText(citation)
      set('copied')
    } catch {
      set('manual')
    }
  }
  return (
    <section id="paper" className="paper" aria-labelledby="paper-title">
      <div className="step">
        <BookOpen size={16} /> THE PAPER · PACIFIC GRAPHICS 2024
      </div>
      <h2 id="paper-title">{paper.title}</h2>
      <p className="authors">{paper.authors.join(' · ')}</p>
      <div className="article-links">
        <a href={paperUrl} target="_blank" rel="noopener noreferrer">
          Read the paper <ArrowUpRight size={15} />
        </a>
        <a href={paper.project} target="_blank" rel="noopener noreferrer">
          Project page <ArrowUpRight size={15} />
        </a>
        <a href={paper.code} target="_blank" rel="noopener noreferrer">
          Rust implementation <ArrowUpRight size={15} />
        </a>
        <button className="quiet" onClick={copy}>
          {status === 'copied' ? <Check size={15} /> : <Copy size={15} />}
          {status === 'copied' ? 'Citation copied' : 'Copy citation'}
        </button>
      </div>
      {status === 'manual' && (
        <textarea
          className="citation"
          readOnly
          aria-label="Citation"
          value={citation}
          onFocus={(e) => e.target.select()}
        />
      )}
      <div className="discussion">
        <section>
          <h3>Why not move the walls directly?</h3>
          <p>
            With an explicit wall graph, a new neighbor can require deleting an edge, inserting another and
            reconnecting the junctions. In the paper’s representation, distances to sites decide the
            partition. Recomputing that partition can change the graph without a separate wall-editing rule.
          </p>
          <p>
            A level set is another implicit option: the zero contour of a scalar field describes a boundary.
            Here the implicit rule is instead a nearest-site comparison. It produces explicit polygon vertices
            and edges, so we can measure wall lengths and areas without sampling the entire floor on a grid.
          </p>
        </section>
        <section>
          <h3>Where does the gradient come from?</h3>
          <p>
            A wall point x is equally far from its two sites. At a junction, a second bisector or the building
            outline supplies a second constraint. Write these together as F(x, q) = 0, where q is one site
            coordinate.
          </p>
          <Formula name="junction">
            Jₓ is the matrix of derivatives of F with respect to x. When it is invertible, solving this linear
            system gives the motion of the junction as q changes.
          </Formula>
          <p>
            This relation is local. When a contact appears or disappears, the equations can change. The
            optimizer can get stuck, and a smaller loss does not guarantee every requested connection.
          </p>
        </section>
      </div>
      <div className="distinction">
        <h3>Paper, implementation, and extensions</h3>
        <p>
          The representation and gradient-based design idea come from the paper. The diagrams, two-site
          derivation, loss formulas and 120-step runs here are teaching examples using VoronoiFP’s TypeScript
          adaptation. They are not reproduced figures or published benchmark results.
        </p>
        <p>
          VoronoiFP uses normalized weights, a local connectivity rule and a separate wall-finishing pass.
          This guide shows raw partitions. Curved finishes, furniture placement and visitor studies are editor
          extensions, not results of the 2024 paper.
        </p>
      </div>
      <p className="doi">
        The Eurographics Association · DOI: <a href={paperUrl}>{paper.doi}</a>
      </p>
    </section>
  )
}
