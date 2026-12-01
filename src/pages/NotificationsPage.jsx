import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, CheckCheck, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/accountService.js'

function NotificationsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const loadNotifications = useCallback(async () => {
    setError('')
    try {
      setNotifications(await listMyNotifications(user.id))
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load your notifications.',
      )
    } finally {
      setLoading(false)
    }
  }, [user.id])

  useEffect(() => {
    void loadNotifications()
    const refreshOnFocus = () => void loadNotifications()
    window.addEventListener('focus', refreshOnFocus)
    return () => window.removeEventListener('focus', refreshOnFocus)
  }, [loadNotifications, refreshKey])

  async function handleMarkRead(notificationId) {
    setBusy(true)
    setError('')
    try {
      const updated = await markNotificationRead(user.id, notificationId)
      if (updated) {
        setNotifications((current) =>
          current.map((notification) =>
            notification.id === notificationId
              ? { ...notification, read_at: updated.read_at }
              : notification,
          ),
        )
      } else {
        setRefreshKey((key) => key + 1)
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not mark the notification as read.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleMarkAllRead() {
    setBusy(true)
    setError('')
    try {
      const updated = await markAllNotificationsRead(user.id)
      const readIds = new Set(updated.map((notification) => notification.id))
      const readAt = new Date().toISOString()
      setNotifications((current) =>
        current.map((notification) =>
          readIds.has(notification.id)
            ? { ...notification, read_at: readAt }
            : notification,
        ),
      )
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not mark notifications as read.',
      )
    } finally {
      setBusy(false)
    }
  }

  const unreadCount = notifications.filter((notification) => !notification.read_at).length

  return (
    <main className="feature-page notifications-page">
      <div className="feature-container narrow-container">
        <div className="page-heading notifications-heading">
          <div>
            <p className="eyebrow">Your updates</p>
            <h1>Notifications</h1>
            <p>Join requests, membership changes and updates to activities you joined.</p>
          </div>
          <div className="notification-heading-actions">
            <span className="sample-count">
              {loading ? 'Loading' : error ? 'Unavailable' : `${unreadCount} unread`}
            </span>
            <button
              className="icon-action"
              disabled={loading || busy}
              onClick={() => {
                setLoading(true)
                setRefreshKey((key) => key + 1)
              }}
              type="button"
              aria-label="Refresh notifications"
              title="Refresh notifications"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {error && (
          <div className="form-feedback form-feedback-error notification-error" role="alert">
            <p>{error}</p>
            <p>
              Review and apply the user settings and notifications migration
              before retrying if this table is unavailable.
            </p>
          </div>
        )}

        {!loading && !error && unreadCount > 0 && (
          <div className="notifications-toolbar">
            <button
              className="text-button"
              disabled={busy}
              onClick={handleMarkAllRead}
              type="button"
            >
              <CheckCheck size={15} aria-hidden="true" />
              Mark all as read
            </button>
          </div>
        )}

        {loading ? (
          <p className="settings-status" role="status">Loading your notifications…</p>
        ) : !error && notifications.length === 0 ? (
          <section className="empty-state">
            <span className="empty-state-icon"><Bell size={22} aria-hidden="true" /></span>
            <h2>You’re all caught up.</h2>
            <p>Notifications about your activity requests and plans will appear here.</p>
            <Link className="button button-dark" to="/discover">Explore activities</Link>
          </section>
        ) : !error && (
          <div className="notification-list">
            {notifications.map((notification) => (
              <article
                className={`notification-item${notification.read_at ? '' : ' notification-item--unread'}`}
                key={notification.id}
              >
                <span className="notification-indicator" aria-hidden="true" />
                <div className="notification-copy">
                  <div className="notification-title-row">
                    <h2>{notification.title}</h2>
                    <time dateTime={notification.created_at}>
                      {new Intl.DateTimeFormat(undefined, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      }).format(new Date(notification.created_at))}
                    </time>
                  </div>
                  <p>{notification.body}</p>
                  <div className="notification-actions">
                    {notification.activity_id && (
                      <Link to={`/activity/${notification.activity_id}`}>View activity</Link>
                    )}
                    {!notification.read_at && (
                      <button
                        disabled={busy}
                        onClick={() => handleMarkRead(notification.id)}
                        type="button"
                      >
                        <Check size={14} aria-hidden="true" />
                        Mark as read
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  )
}

export default NotificationsPage
