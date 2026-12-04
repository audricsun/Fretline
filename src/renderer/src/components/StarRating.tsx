import { Star } from 'lucide-react'
import type { DifficultyStars } from '../../../shared/difficulty'

interface StarRatingProps {
  stars?: DifficultyStars
  size?: number
  className?: string
}

export function StarRating({
  stars,
  size = 11,
  className
}: StarRatingProps): React.JSX.Element | null {
  if (!stars) return null

  return (
    <span
      className={`star-rating${className ? ` ${className}` : ''}`}
      role="img"
      aria-label={`Difficulty: ${stars} out of 5`}
      title={`Difficulty: ${stars} of 5`}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          size={size}
          strokeWidth={1.9}
          className={index < stars ? 'is-filled' : ''}
          aria-hidden="true"
        />
      ))}
    </span>
  )
}
