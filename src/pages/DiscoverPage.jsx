import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { Link } from 'react-router-dom'
import { MapPin, Search, SlidersHorizontal } from 'lucide-react'
import ActivityCard from '../components/ActivityCard.jsx'
import { activityCategories } from '../data/sampleActivities.js'
import { listActivities } from '../services/activityService.js'
import { supabaseClient } from '../lib/supabaseClient.js'

const PAGE_SIZE = 24

function isWithinSelectedDate(date, selectedRange) {
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const activityDay = new Date(date)
  activityDay.setHours(12, 0, 0, 0)
  const daysUntil = Math.round((activityDay - today) / 86400000)

  if (selectedRange === 'today') return daysUntil === 0
  if (selectedRange === 'three-days') return daysUntil >= 0 && daysUntil <= 3
  if (selectedRange === 'week') return daysUntil >= 0 && daysUntil <= 7
  if (selectedRange === 'weekend') {
    const weekday = activityDay.getDay()
    return daysUntil >= 0 && daysUntil <= 7 && (weekday === 0 || weekday === 6)
  }
  return true
}

function DiscoverPage() {
  const { user, accountAccess } = useAuth()
  const [activities, setActivities] = useState([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All activities')
  const [dateRange, setDateRange] = useState('any')
  const [location, setLocation] = useState('')
  const [sort, setSort] = useState('soonest')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [loadMoreError, setLoadMoreError] = useState('')
  const [error, setError] = useState('')

  const canDiscover = user && accountAccess.adultConfirmed && accountAccess.onboardingComplete

  useEffect(() => {
    if (!canDiscover) return undefined

    let active = true
    let refreshing = false

    async function refreshActivities() {
      if (refreshing) return
      refreshing = true
      setError('')
      setLoadMoreError('')
      try {
        const page = await listActivities({ limit: PAGE_SIZE })
        if (active) {
          setActivities(page.activities)
          setTotalCount(page.totalCount)
          setHasMore(page.hasMore)
        }
      } catch (requestError) {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load activities. Please try again.',
          )
        }
      } finally {
        refreshing = false
        if (active) setLoading(false)
      }
    }

    function refreshWhenVisible() {
      if (document.visibilityState === 'visible') void refreshActivities()
    }

    void refreshActivities()
    const channel = supabaseClient
      ?.channel('authenticated-discover-activities')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activities' },
        () => { void refreshActivities() },
      )
      .subscribe()
    const refreshInterval = window.setInterval(refreshWhenVisible, 30000)
    window.addEventListener('focus', refreshWhenVisible)

    return () => {
      active = false
      window.clearInterval(refreshInterval)
      window.removeEventListener('focus', refreshWhenVisible)
      if (channel) void supabaseClient.removeChannel(channel)
    }
  }, [canDiscover, user?.id])

  const filteredActivities = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    const normalizedLocation = location.trim().toLowerCase()

    const filtered = activities.filter((activity) => {
      const matchesQuery =
        !normalizedQuery ||
        `${activity.title} ${activity.description} ${activity.category} ${activity.area} ${activity.city}`
          .toLowerCase()
          .includes(normalizedQuery)
      const matchesCategory =
        category === 'All activities' || activity.category === category
      const matchesDate = isWithinSelectedDate(activity.startsAt, dateRange)
      const matchesLocation =
        !normalizedLocation ||
        `${activity.area} ${activity.city}`.toLowerCase().includes(normalizedLocation)

      return matchesQuery && matchesCategory && matchesDate && matchesLocation
    })

    return filtered.sort((left, right) => {
      if (sort === 'title') return left.title.localeCompare(right.title)
      const difference = left.startsAt.getTime() - right.startsAt.getTime()
      return sort === 'latest' ? -difference : difference
    })
  }, [activities, category, dateRange, location, query, sort])

  function resetFilters() {
    setQuery('')
    setCategory('All activities')
    setDateRange('any')
    setLocation('')
    setSort('soonest')
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return

    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const page = await listActivities({
        offset: activities.length,
        limit: PAGE_SIZE,
      })
      setActivities((currentActivities) => {
        const seen = new Set(currentActivities.map((activity) => activity.id))
        return [
          ...currentActivities,
          ...page.activities.filter((activity) => !seen.has(activity.id)),
        ]
      })
      setTotalCount(page.totalCount)
      setHasMore(page.hasMore)
    } catch (requestError) {
      setLoadMoreError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load more activities.',
      )
    } finally {
      setLoadingMore(false)
    }
  }

  function updateActivity(updatedActivity) {
    setActivities((currentActivities) =>
      currentActivities.map((activity) =>
        activity.id === updatedActivity.id ? updatedActivity : activity,
      ),
    )
  }

  return (
    <main className="feature-page discover-page">
      <div className="feature-container">
        <div className="discover-heading">
          <div>
            <p className="eyebrow">Good plans, good company</p>
            <h1>What sounds good?</h1>
            <p>Find a real-world plan that fits your day.</p>
          </div>
          {!loading && !error && (
            <span className="sample-count">
              {activities.length === totalCount
                ? `${totalCount} ${totalCount === 1 ? 'activity' : 'activities'}`
                : `${activities.length} of ${totalCount} loaded`}
            </span>
          )}
        </div>

        <section className="discover-controls" aria-label="Filter activities">
          <label className="search-field">
            <Search size={18} aria-hidden="true" />
            <span className="visually-hidden">Search plans</span>
            <input
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Try a title, activity, or city"
              type="search"
              value={query}
            />
          </label>
          <label className="filter-field">
            <span className="visually-hidden">Category</span>
            <SlidersHorizontal size={16} aria-hidden="true" />
            <select
              onChange={(event) => setCategory(event.target.value)}
              value={category}
            >
              <option>All activities</option>
              {activityCategories.map((activityCategory) => (
                <option key={activityCategory}>{activityCategory}</option>
              ))}
            </select>
          </label>
          <label className="filter-field">
            <span className="visually-hidden">Date</span>
            <select
              onChange={(event) => setDateRange(event.target.value)}
              value={dateRange}
            >
              <option value="any">Any date</option>
              <option value="today">Today</option>
              <option value="three-days">Next 3 days</option>
              <option value="week">Next 7 days</option>
              <option value="weekend">This weekend</option>
            </select>
          </label>
          <label className="filter-field location-field">
            <MapPin size={16} aria-hidden="true" />
            <span className="visually-hidden">City or area</span>
            <input
              onChange={(event) => setLocation(event.target.value)}
              placeholder="City or area"
              value={location}
            />
          </label>
          <label className="filter-field">
            <span className="visually-hidden">Sort activities</span>
            <select onChange={(event) => setSort(event.target.value)} value={sort}>
              <option value="soonest">Soonest first</option>
              <option value="latest">Latest first</option>
              <option value="title">Title A–Z</option>
            </select>
          </label>
        </section>

        <div className="results-heading">
          <h2>{error ? 'Activities could not be loaded' : 'Activities'}</h2>
          {!loading && !error && <span>{filteredActivities.length} shown</span>}
        </div>

        {loading ? (
          <>
            <p className="visually-hidden" role="status">Loading activities…</p>
            <div className="activity-grid activity-skeleton-grid" aria-hidden="true">
              {Array.from({ length: 6 }, (_, index) => (
                <div className="activity-card-skeleton" key={index}>
                  <span />
                  <span />
                  <span />
                </div>
              ))}
            </div>
          </>
        ) : error ? (
          <section className="empty-state" role="alert">
            <h2>There was a problem loading activities.</h2>
            <p>{error}</p>
            <button
              className="button button-light"
              onClick={() => {
                setError('')
                setLoading(true)
                void listActivities({ limit: PAGE_SIZE })
                  .then((page) => {
                    setActivities(page.activities)
                    setTotalCount(page.totalCount)
                    setHasMore(page.hasMore)
                  })
                  .catch((requestError) => {
                    setError(
                      requestError instanceof Error
                        ? requestError.message
                        : 'Could not load activities. Please try again.',
                    )
                  })
                  .finally(() => setLoading(false))
              }}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : !user ? (
          <section className="empty-state">
            <span className="empty-state-icon">
              <Search size={23} aria-hidden="true" />
            </span>
            <h2>Sign in to discover activities.</h2>
            <p>Once you’re signed in, we’ll show you plans from your area.</p>
            <Link className="button button-dark" to="/login">
              Log in
            </Link>
          </section>
        ) : !accountAccess.onboardingComplete ? (
          <section className="empty-state">
            <span className="empty-state-icon">
              <Search size={23} aria-hidden="true" />
            </span>
            <h2>Complete your onboarding to discover activities.</h2>
            <p>Tell us a little about yourself so we can show you relevant plans.</p>
            <Link className="button button-dark" to="/onboarding">
              Complete onboarding
            </Link>
          </section>
        ) : filteredActivities.length > 0 ? (
          <>
            <div className="activity-grid">
              {filteredActivities.map((activity) => (
                <ActivityCard
                  activity={activity}
                  key={activity.id}
                  onMembershipChange={updateActivity}
                />
              ))}
            </div>
            {loadMoreError && (
              <p className="form-feedback form-feedback-error" role="alert">
                {loadMoreError}
              </p>
            )}
            {hasMore && (
              <div className="discover-load-more">
                <button
                  className="button button-light"
                  disabled={loadingMore}
                  onClick={loadMore}
                  type="button"
                >
                  {loadingMore ? 'Loading…' : 'Load more activities'}
                </button>
              </div>
            )}
          </>
        ) : (
          <section className="empty-state">
            <span className="empty-state-icon">
              <Search size={23} aria-hidden="true" />
            </span>
            <h2>{activities.length ? 'No matches just yet.' : 'No activities yet.'}</h2>
            <p>
              {activities.length
                ? hasMore
                  ? 'Try widening your search, or load more activities to search beyond the current results.'
                  : 'Try widening your search or clearing the filters.'
                : 'Be the first to share a plan in your area.'}
            </p>
            {hasMore ? (
              <button
                className="button button-light"
                disabled={loadingMore}
                onClick={loadMore}
                type="button"
              >
                {loadingMore ? 'Loading…' : 'Load more activities'}
              </button>
            ) : activities.length > 0 ? (
              <button
                className="button button-light"
                onClick={resetFilters}
                type="button"
              >
                Clear filters
              </button>
            ) : null}
            {loadMoreError && <p role="alert">{loadMoreError}</p>}
          </section>
        )}
      </div>
    </main>
  )
}

export default DiscoverPage
