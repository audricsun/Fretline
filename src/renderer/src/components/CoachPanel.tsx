import { Sparkles } from 'lucide-react'
import type { LibraryEntry } from '../../../shared/types'
import type { Score } from '../lib/score'
import { formatTime } from '../lib/format'
import { StarRating } from './StarRating'

interface CoachPanelProps {
  entry: LibraryEntry | null
  score: Score | null
}

export function CoachPanel({ entry, score }: CoachPanelProps): React.JSX.Element {
  return (
    <div className="coach-rail">
      <section className="coach-card about-card">
        <div className="card-heading card-heading--tight">
          <div>
            <span className="eyebrow">The study</span>
            <h3>{entry?.title ?? 'No piece selected'}</h3>
          </div>
          <Sparkles size={15} className="card-mark" />
        </div>
        <p className="about-copy">
          {entry?.description ?? 'Pick a piece from the library to begin.'}
        </p>
        <div className="about-stats">
          <div>
            <span className="mini-label">Level</span>
            <span className="level-rating">
              <StarRating stars={entry?.difficultyStars} size={10} />
              <span>{entry?.difficultyStars ? `${entry.difficultyStars}/5` : '—'}</span>
            </span>
          </div>
          <div>
            <span className="mini-label">Notes</span>
            <span>{score?.noteCount ?? '—'}</span>
          </div>
          <div>
            <span className="mini-label">Length</span>
            <span>{score ? formatTime(score.duration) : '—'}</span>
          </div>
          <div>
            <span className="mini-label">Key</span>
            <span>{score?.key.label ?? entry?.key ?? '—'}</span>
          </div>
        </div>
        <p className="sample-credit">
          Recorded instruments: Salamander Grand Piano &amp; acoustic/electric guitar samples ·{' '}
          <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">
            CC-BY 3.0
          </a>
        </p>
      </section>
    </div>
  )
}
