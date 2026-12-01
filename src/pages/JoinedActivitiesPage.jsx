import { useCallback, useEffect, useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import ActivityCard from '../components/ActivityCard.jsx'
import { listJoinedActivities } from '../services/activityService.js'

function JoinedActivitiesPage() {
  const { user } = useAuth()
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const reloadActivities = useCallback(async () => {
    setError('')
    try {
      setActivities(await listJoinedActivities(user.id))
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load your joined activities.',
      )
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    void reloadActivities()
  }, [refreshKey, reloadActivities])

  function updateActivity(updatedActivity) {
    setActivities((currentActivities) => {
      if (!['accepted', 'pending'].includes(updatedActivity.myStatus)) {
        return currentActivities.filter(
          (activity) => activity.id !== updatedActivity.id,
        )
      }
      return currentActivities.map((activity) =>
        activity.id === updatedActivity.id ? updatedActivity : activity,
      )
    })
  }

  return (
    <main className="feature-page joined-activities-page">
      <div className="feature-container">
        <div className="discover-heading">
          <div>
            <p className="eyebrow">Plans you have joined</p>
            <h1>Joined activities</h1>
            <p>Keep track of plans you are attending and requests awaiting approval.</p>
          </div>
          {!loading && !error && (
            <span className="sample-count">
              {activities.length} {activities.length === 1 ? 'activity' : 'activities'}
            </span>
          )}
        </div>

        {error && activities.length > 0 && (
          <p className="form-feedback form-feedback-error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <>
            <p className="visually-hidden" role="status">Loading joined activities…</p>
            <div className="activity-grid activity-skeleton-grid" aria-hidden="true">
              {Array.from({ length: 3 }, (_, index) => (
                <div className="activity-card-skeleton" key={index}>
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          </>
        ) : error && activities.length === 0 ? (
          <section className="empty-state" role="alert">
            <h2>Joined activities could not be loaded.</h2>
            <p>{error}</p>
            <button
              className="button button-light"
              onClick={() => {
                setLoading(true)
                setRefreshKey((key) => key + 1)
              }}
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
            <h2>No joined activities yet.</h2>
            <p>When you join a plan or request approval, it will appear here.</p>
            <Link className="button button-dark" to="/discover">
              Explore activities
            </Link>
          </section>
        ) : (
          <div className="activity-grid">
            {activities.map((activity) => (
              <div className="joined-activity-item" key={activity.id}>
                <p className="joined-activity-state">
                  {activity.membershipStatus === 'pending'
                    ? 'Request awaiting host approval'
                    : 'You are going'}
                </p>
                <ActivityCard
                  activity={activity}
                  onMembershipChange={updateActivity}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

export default JoinedActivitiesPage
