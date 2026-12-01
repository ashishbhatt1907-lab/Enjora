import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { useTheme } from '../contexts/ThemeContext.jsx'
import { getMySettings, saveMySettings } from '../services/accountService.js'

const DEFAULT_SETTINGS = {
  theme: 'dark',
  notifyJoinRequests: true,
  notifyMembershipUpdates: true,
  notifyActivityUpdates: true,
}

function mapSettings(row, fallbackTheme) {
  if (!row) return { ...DEFAULT_SETTINGS, theme: fallbackTheme }
  return {
    theme: row.theme,
    notifyJoinRequests: row.notify_join_requests,
    notifyMembershipUpdates: row.notify_membership_updates,
    notifyActivityUpdates: row.notify_activity_updates,
  }
}

function SettingsPage() {
  const { user } = useAuth()
  const { theme, setTheme } = useTheme()
  const initialTheme = useRef(theme)
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saveMessage, setSaveMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const loadSettings = useCallback(async () => {
    setLoadError('')
    try {
      const savedSettings = await getMySettings(user.id)
      const nextSettings = mapSettings(savedSettings, initialTheme.current)
      setSettings(nextSettings)
      if (savedSettings?.theme) setTheme(savedSettings.theme)
    } catch (error) {
      setSettings(null)
      setLoadError(
        error instanceof Error ? error.message : 'Could not load your settings.',
      )
    } finally {
      setLoading(false)
    }
  }, [setTheme, user.id])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings, reloadKey])

  function updateSetting(name, value) {
    setSettings((current) => ({ ...current, [name]: value }))
    setSaveError('')
    setSaveMessage('')
    if (name === 'theme') setTheme(value)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)
    setSaveError('')
    setSaveMessage('')
    try {
      const saved = await saveMySettings(user.id, settings)
      setSettings(mapSettings(saved, settings.theme))
      setTheme(saved.theme)
      setSaveMessage('Your preferences were saved to your account.')
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : 'Could not save your settings.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="feature-page settings-page">
      <div className="feature-container narrow-container">
        <div className="page-heading">
          <p className="eyebrow">Your account</p>
          <h1>Settings</h1>
          <p>Choose how Enjora looks and which activity updates you receive.</p>
        </div>

        {loading ? (
          <p className="settings-status" role="status">Loading your settings…</p>
        ) : loadError ? (
          <section className="empty-state settings-error" role="alert">
            <h2>Account settings are unavailable.</h2>
            <p>{loadError}</p>
            <p>
              Review and apply the user settings and notifications migration
              before retrying.
            </p>
            <button
              className="button button-light"
              onClick={() => {
                setLoading(true)
                setReloadKey((key) => key + 1)
              }}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : settings && (
          <form className="settings-form" onSubmit={handleSubmit}>
            <section className="settings-panel">
              <p className="eyebrow">Appearance</p>
              <h2>Color theme</h2>
              <div className="settings-choice-row" role="radiogroup" aria-label="Color theme">
                {['dark', 'light'].map((option) => (
                  <label className="settings-choice" key={option}>
                    <input
                      checked={settings.theme === option}
                      name="theme"
                      onChange={() => updateSetting('theme', option)}
                      type="radio"
                      value={option}
                    />
                    <span>{option === 'dark' ? 'Dark' : 'Light'}</span>
                  </label>
                ))}
              </div>
              <p className="settings-help">Theme changes apply immediately and are saved with your account preferences.</p>
            </section>

            <section className="settings-panel">
              <p className="eyebrow">Notifications</p>
              <h2>Activity updates</h2>
              <label className="settings-toggle">
                <input
                  checked={settings.notifyJoinRequests}
                  onChange={(event) => updateSetting('notifyJoinRequests', event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>Join requests</strong>
                  <small>When someone requests to join an activity you host.</small>
                </span>
              </label>
              <label className="settings-toggle">
                <input
                  checked={settings.notifyMembershipUpdates}
                  onChange={(event) => updateSetting('notifyMembershipUpdates', event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>Membership updates</strong>
                  <small>When a request is approved or declined, or a participant leaves.</small>
                </span>
              </label>
              <label className="settings-toggle">
                <input
                  checked={settings.notifyActivityUpdates}
                  onChange={(event) => updateSetting('notifyActivityUpdates', event.target.checked)}
                  type="checkbox"
                />
                <span>
                  <strong>Activity updates</strong>
                  <small>When an activity you joined is changed or cancelled.</small>
                </span>
              </label>
            </section>

            {saveError && (
              <p className="form-feedback form-feedback-error" role="alert">{saveError}</p>
            )}
            {saveMessage && (
              <p className="form-feedback" role="status">{saveMessage}</p>
            )}

            <div className="settings-actions">
              <button className="button button-dark" disabled={saving} type="submit">
                {saving ? 'Saving…' : 'Save settings'}
              </button>
              <Link className="text-link" to="/profile">Manage profile</Link>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}

export default SettingsPage
