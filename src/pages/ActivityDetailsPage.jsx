import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  ImagePlus,
  MapPin,
  MessageCircle,
  UsersRound,
  X,
} from 'lucide-react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import ActivityArtwork from '../components/ActivityArtwork.jsx'
import {
  getActivityErrorMessage,
  getActivity,
  getActivityMeetingDetails,
  getPublicActivity,
  leaveActivity,
  listActivityMembers,
  removeActivityCover,
  requestActivityJoin,
  uploadActivityCover,
} from '../services/activityService.js'

function ActivityDetailsPage() {
  const { id } = useParams()
  const location = useLocation()
  const { user } = useAuth()
  const [activity, setActivity] = useState(null)
  const [loading, setLoading] = useState(true)
  const [savingMembership, setSavingMembership] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState(
    () => location.state?.coverWarning ?? '',
  )
  const [coverError, setCoverError] = useState('')
  const [uploadingCover, setUploadingCover] = useState(false)
  const [removingCover, setRemovingCover] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    async function loadActivity() {
      try {
        const result = user
          ? await getActivity(id) ?? await getPublicActivity(id)
          : await getPublicActivity(id)
        if (!result) {
          if (active) setActivity(null)
          return
        }

        const isHost = Boolean(user && result.hostId === user.id)
        if (isHost || result.myStatus === 'accepted') {
          const [meetingDetails, members] = await Promise.all([
            getActivityMeetingDetails(id),
            listActivityMembers(id),
          ])
          result.meetingDetails = meetingDetails
          result.members = members.filter((member) => member.status === 'accepted')
        }

        if (active) setActivity(result)
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load this activity.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadActivity()

    return () => {
      active = false
    }
  }, [id, user])

  async function handleMembershipChange() {
    if (!activity) return

    setSavingMembership(true)
    setFeedback('')
    setError('')
    try {
      const leaving = activity.myStatus === 'pending' || activity.myStatus === 'accepted'
      if (leaving) {
        await leaveActivity(activity.id)
      } else {
        await requestActivityJoin(activity.id)
      }

      const updatedActivity = await getActivity(activity.id)
      if (!updatedActivity) {
        throw new Error('This activity is no longer available.')
      }

      if (
        updatedActivity.hostId === user?.id ||
        updatedActivity.myStatus === 'accepted'
      ) {
        const [meetingDetails, members] = await Promise.all([
          getActivityMeetingDetails(activity.id),
          listActivityMembers(activity.id),
        ])
        updatedActivity.meetingDetails = meetingDetails
        updatedActivity.members = members.filter(
          (member) => member.status === 'accepted',
        )
      }

      setActivity(updatedActivity)
      setFeedback(
        leaving
          ? 'You are no longer participating in this activity.'
          : updatedActivity.myStatus === 'accepted'
            ? 'You’re in. The host’s private meeting details are now available.'
            : 'Your request was sent to the host.',
      )
    } catch (requestError) {
      setError(
        getActivityErrorMessage(
          requestError,
          'Your activity request could not be updated.',
        ),
      )
    } finally {
      setSavingMembership(false)
    }
  }

  async function handleCoverChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !activity) return

    setUploadingCover(true)
    setCoverError('')
    setFeedback('')
    try {
      const { cleanupWarning } = await uploadActivityCover(
        activity.id,
        file,
        activity.coverImagePath,
      )
      const updatedActivity = await getActivity(activity.id)
      if (!updatedActivity) {
        throw new Error('The activity could not be reloaded after the cover upload.')
      }
      setActivity((current) => ({
        ...current,
        coverImagePath: updatedActivity.coverImagePath,
        coverImageUrl: updatedActivity.coverImageUrl,
      }))
      setFeedback(cleanupWarning || 'Activity cover updated.')
    } catch (requestError) {
      setCoverError(
        requestError instanceof Error
          ? requestError.message
          : 'The activity cover could not be uploaded.',
      )
    } finally {
      setUploadingCover(false)
    }
  }

  async function handleCoverRemove() {
    if (!activity?.coverImagePath) return

    setRemovingCover(true)
    setCoverError('')
    setFeedback('')
    try {
      const { cleanupWarning } = await removeActivityCover(
        activity.id,
        activity.coverImagePath,
      )
      setActivity((current) => ({
        ...current,
        coverImagePath: null,
        coverImageUrl: null,
      }))
      setFeedback(cleanupWarning || 'Activity cover removed.')
    } catch (requestError) {
      setCoverError(
        requestError instanceof Error
          ? requestError.message
          : 'The activity cover could not be removed.',
      )
    } finally {
      setRemovingCover(false)
    }
  }

  if (loading) {
    return (
      <main className="feature-page">
        <div className="feature-container"><p>Loading activity…</p></div>
      </main>
    )
  }

  if (error || !activity) {
    return (
      <main className="feature-page">
        <div className="feature-container">
          <section className="empty-state">
            <h1>{error ? 'We couldn’t load this activity.' : 'That activity isn’t available.'}</h1>
            <p>{error || 'It may have been cancelled or removed by its host.'}</p>
            <Link className="button button-dark" to="/discover">
              Back to Discover
            </Link>
          </section>
        </div>
      </main>
    )
  }

  const date = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(activity.startsAt)

  return (
    <main className="feature-page activity-details-page">
      <div className="feature-container">
        <Link className="back-link" to="/discover">
          <ArrowLeft size={17} aria-hidden="true" />
          Back to Discover
        </Link>
        <div className="activity-detail-layout">
          <article className="activity-detail-main">
            <ActivityArtwork
              activity={activity}
              className="activity-detail-art"
            >
              <span className="activity-sample-label">Published activity</span>
            </ActivityArtwork>
            {activity.hostId === user?.id &&
              activity.coverImageMigrationRequired && (
                <p className="activity-cover-migration-note" role="note">
                  Cover uploads will be available after the activity cover
                  migration is reviewed and applied.
                </p>
              )}
            {activity.hostId === user?.id &&
              !activity.coverImageMigrationRequired && (
              <div className="activity-cover-controls">
                <label className="button button-light button-small">
                  <ImagePlus size={16} aria-hidden="true" />
                  {uploadingCover
                    ? 'Uploading…'
                    : activity.coverImagePath
                      ? 'Change cover'
                      : 'Add cover'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={uploadingCover || removingCover}
                    onChange={handleCoverChange}
                    aria-label="Upload or change activity cover image"
                  />
                </label>
                {activity.coverImagePath && (
                  <button
                    className="button button-light button-small"
                    disabled={uploadingCover || removingCover}
                    onClick={handleCoverRemove}
                    type="button"
                  >
                    <X size={15} aria-hidden="true" />
                    {removingCover ? 'Removing…' : 'Remove cover'}
                  </button>
                )}
                <small>JPG, PNG or WebP · up to 5 MB</small>
              </div>
            )}
            {coverError && (
              <p className="form-feedback form-feedback-error" role="alert">
                {coverError}
              </p>
            )}
            <p className="activity-category-label">{activity.category}</p>
            <h1>{activity.title}</h1>
            <p className="activity-detail-description">{activity.description}</p>
            <div className="detail-meta-list">
              <p>
                <CalendarDays size={18} aria-hidden="true" />
                <span>
                  <strong>{date}</strong>
                  {activity.startTime}
                </span>
              </p>
              <p>
                <Clock3 size={18} aria-hidden="true" />
                <span>
                  <strong>Length</strong>
                  {activity.duration}
                </span>
              </p>
              <p>
                <MapPin size={18} aria-hidden="true" />
                <span>
                  <strong>Approximate area</strong>
                  {activity.area}, {activity.city}
                </span>
              </p>
              <p>
                <UsersRound size={18} aria-hidden="true" />
                <span>
                  <strong>Group size</strong>
                  {activity.participantCount} of {activity.maxParticipants} going
                </span>
              </p>
            </div>
          </article>
          <aside className="activity-detail-aside">
            <p className="eyebrow">A plan worth sharing</p>
            <h2>{user ? 'Meet the host' : 'Activity host'}</h2>
            <div className="detail-host">
              <span className="host-avatar" aria-hidden="true">
                {activity.host.charAt(0)}
              </span>
              <span>
                <strong>{activity.host}</strong>
                <small>
                  {activity.hostUsername ? `@${activity.hostUsername}` : 'Profile not public'}
                </small>
              </span>
            </div>
            {!user ? (
              <>
                <p>Sign in to see joining options and meet the host.</p>
                <Link className="button button-dark detail-join-button" to="/login">
                  Log in to join
                </Link>
              </>
            ) : activity.hostId === user.id ? (
              <>
                <p>You’re hosting this plan. Manage requests and participants from your activities.</p>
                <Link className="button button-dark detail-join-button" to="/my-activities">
                  Manage activity
                </Link>
              </>
            ) : activity.myStatus === 'accepted' ? (
              <>
                <p className="activity-membership-state">You’re going</p>
                <button
                  className="button button-light detail-join-button"
                  disabled={savingMembership}
                  onClick={handleMembershipChange}
                  type="button"
                >
                  {savingMembership ? 'Updating…' : 'Leave activity'}
                </button>
              </>
            ) : activity.myStatus === 'pending' ? (
              <>
                <p className="activity-membership-state">Your request is waiting for host approval.</p>
                <button
                  className="button button-light detail-join-button"
                  disabled={savingMembership}
                  onClick={handleMembershipChange}
                  type="button"
                >
                  {savingMembership ? 'Updating…' : 'Cancel request'}
                </button>
              </>
            ) : (
              <>
                <p>
                  {activity.isFull
                    ? 'This activity is full.'
                    : activity.joinPolicy === 'open'
                      ? 'Join this plan and meet the group.'
                      : 'Send a request to the host to join this plan.'}
                </p>
                <button
                  className="button button-dark detail-join-button"
                  disabled={savingMembership || activity.isFull}
                  onClick={handleMembershipChange}
                  type="button"
                >
                  {savingMembership
                    ? 'Sending…'
                    : activity.joinPolicy === 'open'
                      ? 'Join activity'
                      : 'Request to join'}
                </button>
              </>
            )}
            {user &&
              (activity.hostId === user.id || activity.myStatus === 'accepted') && (
                <Link
                  className="button button-dark detail-join-button activity-chat-link"
                  to={`/activity/${activity.id}/chat`}
                >
                  <MessageCircle size={16} aria-hidden="true" />
                  Activity chat
                </Link>
              )}
            {feedback && <p className="form-feedback" role="status">{feedback}</p>}
            {error && <p className="form-feedback form-feedback-error" role="alert">{error}</p>}

            {user && (activity.hostId === user.id || activity.myStatus === 'accepted') && (
              <section className="activity-private-details">
                <h3>Private meeting details</h3>
                <p>
                  {activity.meetingDetails ||
                    'The host has not added private meeting details yet.'}
                </p>
              </section>
            )}

            {activity.myStatus === 'accepted' && activity.members?.length > 0 && (
              <section className="activity-participants">
                <h3>Going with you</h3>
                <ul>
                  {activity.members.map((member) => (
                    <li key={member.userId}>
                      <span className="host-avatar" aria-hidden="true">
                        {member.fullName.charAt(0)}
                      </span>
                      <span>
                        <strong>{member.fullName}</strong>
                        <small>@{member.username}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <p className="privacy-note">
              Only an approximate area is shown. Exact meeting details are not
              shown until the host accepts your request.
            </p>
          </aside>
        </div>
      </div>
    </main>
  )
}

export default ActivityDetailsPage
