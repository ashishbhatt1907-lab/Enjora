import { useState } from 'react'
import { Camera } from 'lucide-react'

export default function ActivityArtwork({
  activity,
  className = '',
  children,
  compact = false,
}) {
  const [failedCoverUrl, setFailedCoverUrl] = useState('')
  const image = activity.coverImageUrl === failedCoverUrl
    ? null
    : activity.coverImageUrl
  const photoUnavailable = Boolean(
    (activity.coverImagePath && !activity.coverImageUrl) ||
      (activity.coverImageUrl && activity.coverImageUrl === failedCoverUrl),
  )

  return (
    <div
      className={[
        className,
        'activity-artwork',
        compact ? 'activity-artwork--compact' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {image ? (
        <img
          className="activity-artwork-image"
          src={image}
          alt={`User-uploaded venue photo for ${activity.title}`}
          loading="lazy"
          decoding="async"
          onError={() => setFailedCoverUrl(image)}
        />
      ) : (
        <div className="activity-artwork-placeholder">
          <Camera size={compact ? 17 : 25} aria-hidden="true" />
          <span className={compact ? 'visually-hidden' : ''}>
            {photoUnavailable ? 'Venue photo unavailable' : 'Venue photo not added'}
          </span>
        </div>
      )}
      {children}
    </div>
  )
}
