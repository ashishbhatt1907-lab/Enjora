import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  MapPin,
  Plus,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import ActivityArtwork from '../components/ActivityArtwork.jsx'
import {
  cancelActivity,
  listActivityMembers,
  listMyActivities,
  respondToActivityRequest,
} from '../services/activityService.js'

function MyActivitiesPage() {
  const { user } = useAuth()
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [confirmingId, setConfirmingId] = useState('')
  const [cancellingId, setCancellingId] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [managingActivityId, setManagingActivityId] = useState('')
  const [membersByActivity, setMembersByActivity] = useState({})
  const [loadingMembersId, setLoadingMembersId] = useState('')
  const [memberError, setMemberError] = useState('')
  const [respondingTo, setRespondingTo] = useState('')

  const reloadActivities = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const results = await listMyActivities(user.id)
      setActivities(results)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load your activities.',
      )
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    void reloadActivities()
  }, [refreshKey, reloadActivities])

  async function handleCancel(activityId) {
    setCancellingId(activityId)
    setError('')
    try {
      await cancelActivity(activityId)
      setConfirmingId('')
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'The activity could not be cancelled.',
      )
    } finally {
      setCancellingId('')
    }
  }

  async function toggleMembers(activityId) {
    if (managingActivityId === activityId) {
      setManagingActivityId('')
      setMemberError('')
      return
    }

    setManagingActivityId(activityId)
    setLoadingMembersId(activityId)
    setMemberError('')
    try {
      const members = await listActivityMembers(activityId)
      setMembersByActivity((currentMembers) => ({
        ...currentMembers,
        [activityId]: members,
      }))
    } catch (requestError) {
      setMemberError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load requests and participants.',
      )
    } finally {
      setLoadingMembersId('')
    }
  }

  async function handleRequestResponse(activityId, userId, approve) {
    const responseKey = `${activityId}:${userId}`
    setRespondingTo(responseKey)
    setMemberError('')
    try {
      await respondToActivityRequest(activityId, userId, approve)
      const members = await listActivityMembers(activityId)
      setMembersByActivity((currentMembers) => ({
        ...currentMembers,
        [activityId]: members,
      }))
      setRefreshKey((key) => key + 1)
    } catch (requestError) {
      setMemberError(
        requestError instanceof Error
          ? requestError.message
          : 'The join request could not be updated.',
      )
    } finally {
      setRespondingTo('')
    }
  }

  return (
    <main className="feature-page my-activities-page">
      <div className="feature-container">
        <div className="discover-heading">
          <div>
            <p className="eyebrow">Plans you are hosting</p>
            <h1>My activities</h1>
            <p>Manage the plans you have created.</p>
          </div>
          <Link className="button button-dark" to="/create">
            <Plus size={17} aria-hidden="true" />
            Create an activity
          </Link>
        </div>

        {error && activities.length > 0 && (
          <p className="form-feedback form-feedback-error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <>
            <p className="visually-hidden" role="status">Loading your activities…</p>
            <div className="my-activity-list" aria-hidden="true">
              {Array.from({ length: 3 }, (_, index) => (
                <div className="my-activity-skeleton" key={index}>
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          </>
        ) : error && activities.length === 0 ? (
          <section className="empty-state" role="alert">
            <h2>Your activities couldn’t be loaded.</h2>
            <p>{error}</p>
            <button
              className="button button-light"
              onClick={() => setRefreshKey((key) => key + 1)}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : activities.length === 0 ? (
          <section className="empty-state">
            <span className="empty-state-icon">
              <CalendarDays size={23} aria-hidden="true" />
            </span>
            <h2>You haven’t created a plan yet.</h2>
            <p>Start with something you would enjoy doing with others.</p>
            <Link className="button button-dark" to="/create">
              Create an activity <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </section>
        ) : (
          <div className="my-activity-list">
            {activities.map((activity) => {
              const isPast = activity.startsAt <= new Date()
              return (
                <article className="my-activity-card" key={activity.id}>
                  <ActivityArtwork
                    activity={activity}
                    className="my-activity-icon"
                    compact
                  >
                    <CalendarDays size={21} aria-hidden="true" />
                  </ActivityArtwork>
                  <div className="my-activity-info">
                    <div className="my-activity-title">
                      <p className="activity-category-label">{activity.category}</p>
                      <h2>
                        <Link to={`/activity/${activity.id}`}>{activity.title}</Link>
                      </h2>
                    </div>
                    <div className="my-activity-meta">
                      <span>
                        <CalendarDays size={14} aria-hidden="true" />
                        {new Intl.DateTimeFormat('en', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        }).format(activity.startsAt)}{' '}
                        · {activity.startTime}
                      </span>
                      <span>
                        <MapPin size={14} aria-hidden="true" />
                        {activity.area}, {activity.city}
                      </span>
                      <span>
                        <UsersRound size={14} aria-hidden="true" />
                        {activity.participantCount} of {activity.maxParticipants} going
                      </span>
                    </div>
                  </div>
                  <span className={`activity-status status-${activity.status}`}>
                    {activity.status === 'cancelled'
                      ? 'Cancelled'
                      : isPast
                        ? 'Past'
                        : 'Published'}
                  </span>
                  <div className="my-activity-actions">
                    {activity.status === 'published' && (
                      <button
                        className="button button-light button-small"
                        disabled={loadingMembersId === activity.id}
                        onClick={() => toggleMembers(activity.id)}
                        type="button"
                      >
                        {loadingMembersId === activity.id
                          ? 'Loading…'
                          : managingActivityId === activity.id
                            ? 'Hide members'
                            : 'Requests & members'}
                      </button>
                    )}
                    {activity.status === 'published' && !isPast && (
                      <Link
                        className="button button-light button-small"
                        to={`/activity/${activity.id}/edit`}
                      >
                        Edit
                      </Link>
                    )}
                    {activity.status === 'published' && (
                      <button
                        className="cancel-activity-button"
                        onClick={() =>
                          setConfirmingId(
                            confirmingId === activity.id ? '' : activity.id,
                          )
                        }
                        type="button"
                      >
                        Cancel activity
                      </button>
                    )}
                  </div>
                  {confirmingId === activity.id && (
                    <div className="cancel-confirmation" role="alert">
                      <p>Cancel this activity? It will no longer appear in Discover.</p>
                      <button
                        className="button button-light button-small"
                        onClick={() => setConfirmingId('')}
                        type="button"
                      >
                        Keep activity
                      </button>
                      <button
                        className="button button-dark button-small"
                        disabled={cancellingId === activity.id}
                        onClick={() => handleCancel(activity.id)}
                        type="button"
                      >
                        {cancellingId === activity.id ? 'Cancelling…' : 'Confirm cancel'}
                      </button>
                    </div>
                  )}
                  {managingActivityId === activity.id && (
                    <section
                      className="activity-member-panel"
                      aria-label={`Requests and participants for ${activity.title}`}
                    >
                      <h3>Requests & participants</h3>
                      {memberError ? (
                        <p className="form-feedback form-feedback-error" role="alert">
                          {memberError}
                        </p>
                      ) : loadingMembersId === activity.id ? (
                        <p className="loading-message" role="status">Loading members…</p>
                      ) : (membersByActivity[activity.id] ?? []).length === 0 ? (
                        <p className="empty-member-message">
                          No pending requests or accepted participants yet.
                        </p>
                      ) : (
                        <ul>
                          {(membersByActivity[activity.id] ?? []).map((member) => (
                            <li key={member.userId}>
                              <span className="host-avatar" aria-hidden="true">
                                {member.fullName.charAt(0)}
                              </span>
                              <span className="activity-member-name">
                                <strong>{member.fullName}</strong>
                                <small>@{member.username}</small>
                              </span>
                              <span className={`activity-status member-status-${member.status}`}>
                                {member.status === 'pending' ? 'Request pending' : 'Accepted'}
                              </span>
                              {member.status === 'pending' && (
                                <span className="member-request-actions">
                                  <button
                                    className="button button-light button-small"
                                    disabled={respondingTo === `${activity.id}:${member.userId}`}
                                    onClick={() =>
                                      handleRequestResponse(
                                        activity.id,
                                        member.userId,
                                        false,
                                      )
                                    }
                                    type="button"
                                  >
                                    Decline
                                  </button>
                                  <button
                                    className="button button-dark button-small"
                                    disabled={respondingTo === `${activity.id}:${member.userId}`}
                                    onClick={() =>
                                      handleRequestResponse(
                                        activity.id,
                                        member.userId,
                                        true,
                                      )
                                    }
                                    type="button"
                                  >
                                    {respondingTo === `${activity.id}:${member.userId}`
                                      ? 'Saving…'
                                      : 'Accept'}
                                  </button>
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>
    </main>
  )
}

export default MyActivitiesPage
