import { useEffect, useRef, useState } from 'react'
import { supabaseClient } from '../lib/supabaseClient.js'
import { listPublicActivities } from '../services/activityService.js'

const PAGE_SIZE = 24

function toLandingActivity(activity) {
  return {
    id: activity.id,
    title: activity.title,
    description: activity.description,
    category: activity.category,
    starts_at: activity.startsAt.toISOString(),
    duration_minutes: activity.durationMinutes,
    city: activity.city,
    approximate_area: activity.area,
    max_participants: activity.maxParticipants,
    participant_count: activity.participantCount,
    cover_image_url: activity.coverImageUrl,
  }
}

export default function PublicActivities({ frame }) {
  const [activities, setActivities] = useState([])
  const [loading, setLoading] = useState(Boolean(supabaseClient))
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [error, setError] = useState(
    supabaseClient ? '' : 'Supabase is not configured.',
  )
  const activitiesRef = useRef([])
  const loadingRef = useRef(false)

  useEffect(() => {
    activitiesRef.current = activities
  }, [activities])

  useEffect(() => {
    if (!frame) return undefined

    const sendFeed = () => {
      frame.contentWindow?.postMessage(
        {
          type: 'enjora:public-activities-feed',
          status: error ? 'error' : loading && activities.length === 0 ? 'loading' : 'ready',
          error,
          activities: activities.map(toLandingActivity),
          hasMore,
          loadingMore,
        },
        window.location.origin,
      )
    }

    function handleFrameMessage(event) {
      if (
        event.origin !== window.location.origin ||
        event.source !== frame.contentWindow
      ) {
        return
      }

      if (event.data?.type === 'enjora:public-activities-ready') {
        sendFeed()
        return
      }

      if (
        event.data?.type !== 'enjora:public-activities-load-more' ||
        loadingRef.current ||
        !hasMore
      ) return

      loadingRef.current = true
      setLoadingMore(true)
      setError('')
      listPublicActivities({ limit: PAGE_SIZE, offset: activitiesRef.current.length })
        .then((page) => {
          setActivities((current) => [...current, ...page])
          setHasMore(page.length === PAGE_SIZE)
        })
        .catch((requestError) => {
          console.error('[PublicActivities] Load more failed:', requestError)
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load more activities.',
          )
        })
        .finally(() => {
          loadingRef.current = false
          setLoadingMore(false)
        })
    }

    window.addEventListener('message', handleFrameMessage)
    sendFeed()
    return () => window.removeEventListener('message', handleFrameMessage)
  }, [activities, error, frame, hasMore, loading, loadingMore])

  useEffect(() => {
    if (!supabaseClient) {
      return undefined
    }

    let active = true
    let refreshing = false

    async function refreshFeed() {
      if (refreshing) return
      refreshing = true
      try {
        const page = await listPublicActivities({ limit: PAGE_SIZE, offset: 0 })
        if (active) {
          setActivities(page)
          setHasMore(page.length === PAGE_SIZE)
          setError('')
        }
      } catch (requestError) {
        console.error('[PublicActivities] Feed refresh failed:', requestError)
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load public activities.',
          )
        }
      } finally {
        refreshing = false
        if (active) setLoading(false)
      }
    }

    function handleFeedRefresh(event) {
      if (
        event.origin === window.location.origin &&
        event.source === frame?.contentWindow &&
        event.data?.type === 'enjora:public-activities-refresh'
      ) {
        void refreshFeed()
      }
    }

    void refreshFeed()
    const channel = supabaseClient
      .channel('public-activities-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'activities' },
        () => { void refreshFeed() },
      )
      .subscribe()
    const refreshInterval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshFeed()
    }, 30000)
    window.addEventListener('focus', refreshFeed)
    window.addEventListener('message', handleFeedRefresh)

    return () => {
      active = false
      window.clearInterval(refreshInterval)
      window.removeEventListener('focus', refreshFeed)
      window.removeEventListener('message', handleFeedRefresh)
      void supabaseClient.removeChannel(channel)
    }
  }, [frame])

  return null
}
