import { useState } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  Camera,
  Clapperboard,
  Coffee,
  Compass,
  Dumbbell,
  MapPin,
  Music2,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import ActivityArtwork from './ActivityArtwork.jsx'
import {
  getActivityErrorMessage,
  getActivity,
  leaveActivity,
  requestActivityJoin,
} from '../services/activityService.js'

const categoryIcons = {
  Coffee,
  Sports: Dumbbell,
  Study: BookOpen,
  Movies: Clapperboard,
  Music: Music2,
  Photography: Camera,
  Food: Sparkles,
  Exploring: Compass,
  'Other hobbies': Sparkles,
}

function ActivityCard({ activity, onMembershipChange }) {
  const { user } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const CategoryIcon = categoryIcons[activity.category] ?? Sparkles
  const formattedDate = new Intl.DateTimeFormat('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(activity.startsAt)
  const availableSlots = Math.max(
    activity.maxParticipants - activity.participantCount,
    0,
  )
  const isHost = activity.hostId === user?.id
  const isMember = activity.myStatus === 'accepted'
  const hasPendingRequest = activity.myStatus === 'pending'

  async function handleMembershipChange() {
    setSubmitting(true)
    setError('')
    try {
      if (isMember || hasPendingRequest) {
        await leaveActivity(activity.id)
      } else {
        await requestActivityJoin(activity.id)
      }

      const updatedActivity = await getActivity(activity.id)
      if (updatedActivity) onMembershipChange?.(updatedActivity)
    } catch (requestError) {
      setError(
        getActivityErrorMessage(
          requestError,
          'Your activity request could not be updated.',
        ),
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <article className="activity-card">
      <ActivityArtwork
        activity={activity}
        className="activity-card-art"
      >
        <span className="activity-category-icon">
          <CategoryIcon size={20} aria-hidden="true" />
        </span>
        <span className="activity-sample-label">Published plan</span>
        <span className="activity-art-word">{activity.category}</span>
      </ActivityArtwork>
      <div className="activity-card-content">
        <div className="activity-card-title-row">
          <div>
            <p className="activity-category-label">{activity.category}</p>
            <h2>{activity.title}</h2>
          </div>
          <span className="activity-open-tag">
            {availableSlots > 0 ? `${availableSlots} spots` : 'Full'}
          </span>
        </div>
        <p className="activity-summary">{activity.description}</p>
        <div className="activity-meta">
          <span>{formattedDate} · {activity.startTime}</span>
          <span>
            <MapPin size={14} aria-hidden="true" />
            {activity.area}, {activity.city}
          </span>
          <span>
            <UsersRound size={14} aria-hidden="true" />
            {activity.participantCount} of {activity.maxParticipants} going
          </span>
        </div>
        <div className="activity-card-footer">
          <span className="activity-host">
            <span className="host-avatar" aria-hidden="true">
              {activity.host.charAt(0)}
            </span>
            <span>
              <small>Host</small>
              <strong>{activity.host}</strong>
            </span>
          </span>
          <div className="activity-card-actions">
            <Link
              className="activity-detail-link"
              to={`/activity/${activity.id}`}
              aria-label={`View details for ${activity.title}`}
            >
              <ArrowUpRight size={17} aria-hidden="true" />
            </Link>
            <button
              className="button button-dark button-small"
              aria-label={
                isHost
                  ? 'You are hosting this activity'
                  : isMember
                    ? 'Leave activity'
                    : hasPendingRequest
                      ? 'Cancel join request'
                      : activity.joinPolicy === 'open'
                        ? 'Join activity'
                        : 'Request to join activity'
              }
              disabled={
                submitting ||
                isHost ||
                (!isMember && !hasPendingRequest && activity.isFull)
              }
              onClick={handleMembershipChange}
              type="button"
            >
              {submitting
                ? 'Please wait…'
                : isHost
                  ? 'Hosting'
                  : isMember
                    ? 'Leave'
                    : hasPendingRequest
                      ? 'Cancel request'
                      : activity.isFull
                        ? 'Full'
                        : activity.joinPolicy === 'open'
                          ? 'Join'
                          : 'Request'}
            </button>
          </div>
        </div>
        {error && (
          <p className="form-feedback form-feedback-error activity-card-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </article>
  )
}

export default ActivityCard
