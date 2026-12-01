import { useEffect, useState } from 'react'
import { Camera, Check, UserRound } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import { activityCategories } from '../data/sampleActivities.js'
import {
  getMyProfile,
  saveMyProfile,
  uploadAvatar,
} from '../services/profileService.js'

const initialProfile = {
  fullName: '',
  username: '',
  bio: '',
  city: '',
  approximateArea: '',
  profileVisibility: false,
  interests: [],
  preferredActivities: [],
  availability: [],
  discoveryRadiusMiles: 10,
  groupSizePreference: 'any',
}

const availabilityOptions = [
  'Weekday mornings',
  'Weekday evenings',
  'Weekends',
  'Flexible',
]

function mapProfile(profile) {
  return {
    fullName: profile.full_name ?? '',
    username: profile.username ?? '',
    bio: profile.bio ?? '',
    city: profile.city ?? '',
    approximateArea: profile.approximate_area ?? '',
    profileVisibility: profile.profile_visibility ?? false,
    avatarPath: profile.avatar_path ?? '',
    interests: profile.interests ?? [],
    preferredActivities: profile.preferred_activities ?? [],
    availability: profile.availability ?? [],
    discoveryRadiusMiles: profile.discovery_radius_miles ?? 10,
    groupSizePreference: profile.group_size_preference ?? 'any',
  }
}

function ProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState(initialProfile)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    getMyProfile(user.id)
      .then((result) => {
        if (active) setProfile(mapProfile(result))
        if (active) setAvatarUrl(result.avatar_url ?? '')
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load your profile.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [user.id])

  function updateField(event) {
    const { name, value, checked, type } = event.target
    setProfile((currentProfile) => ({
      ...currentProfile,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  function toggleListValue(fieldName, value) {
    setProfile((currentProfile) => {
      const currentValues = currentProfile[fieldName]
      return {
        ...currentProfile,
        [fieldName]: currentValues.includes(value)
          ? currentValues.filter((item) => item !== value)
          : [...currentValues, value],
      }
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setFeedback('')
    setSaving(true)

    try {
      await saveMyProfile(profile)
      setFeedback('Your profile was saved.')
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Your profile could not be saved.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleAvatarUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return

    setError('')
    setFeedback('')
    setUploadingAvatar(true)
    try {
      const avatar = await uploadAvatar(file, user.id, profile.avatarPath)
      setProfile((currentProfile) => ({
        ...currentProfile,
        avatarPath: avatar.path,
      }))
      setAvatarUrl(avatar.url)
      setFeedback(
        avatar.cleanupWarning
          ? `New photo uploaded, but the previous photo could not be removed: ${avatar.cleanupWarning}`
          : 'Your profile photo was uploaded.',
      )
    } catch (uploadError) {
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : 'Your profile photo could not be uploaded.',
      )
    } finally {
      setUploadingAvatar(false)
      event.target.value = ''
    }
  }

  return (
    <main className="feature-page profile-page">
      <div className="feature-container">
        <div className="page-heading profile-heading">
          <p className="eyebrow">A little about you</p>
          <h1>Your profile</h1>
          <p>Share what helps others find a good plan to make together.</p>
        </div>

        {error && (
          <p className="form-feedback form-feedback-error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <p className="loading-message" role="status">Loading your profile…</p>
        ) : !error ? (
          <div className="profile-layout">
            <aside className="profile-preview-card">
              <span className="profile-avatar">
                {avatarUrl ? (
                  <img alt="" src={avatarUrl} />
                ) : (
                  <UserRound size={42} strokeWidth={1.4} aria-hidden="true" />
                )}
              </span>
              <span className="profile-preview-label">Profile preview</span>
              <h2>{profile.fullName}</h2>
              <p className="profile-username">@{profile.username}</p>
              <p className="profile-bio-preview">
                {profile.bio || 'Add a short bio.'}
              </p>
              <div className="profile-preview-meta">
                <span>
                  {profile.city || 'Add a city'}
                  {profile.approximateArea ? ` · ${profile.approximateArea}` : ''}
                </span>
                <span>
                  {profile.availability.length
                    ? `Often free ${profile.availability.join(', ').toLowerCase()}`
                    : 'Add when you are often free'}
                </span>
              </div>
              <div className="profile-interest-preview">
                {profile.interests.map((interest) => (
                  <span key={interest}>{interest}</span>
                ))}
              </div>
            </aside>

            <form className="profile-form form-stack" onSubmit={handleSubmit}>
              <section className="profile-form-section">
                <div className="profile-form-heading">
                  <span className="profile-section-icon">
                    <UserRound size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2>Basics</h2>
                    <p>Keep it friendly and recognizably you.</p>
                  </div>
                </div>
                <div className="profile-photo-row">
                  <span className="profile-avatar profile-avatar-small">
                    {avatarUrl ? (
                      <img alt="" src={avatarUrl} />
                    ) : (
                      <UserRound size={29} strokeWidth={1.4} aria-hidden="true" />
                    )}
                  </span>
                  <div>
                    <strong>Profile photo</strong>
                    <p>JPG, PNG, or WebP up to 5 MB.</p>
                  </div>
                  <label className="button button-light photo-upload-button">
                    <Camera size={16} aria-hidden="true" />
                    {uploadingAvatar ? 'Uploading…' : 'Upload'}
                    <input
                      accept="image/jpeg,image/png,image/webp"
                      className="visually-hidden"
                      disabled={uploadingAvatar}
                      onChange={handleAvatarUpload}
                      type="file"
                    />
                  </label>
                </div>
                <div className="field-grid-two">
                  <label className="form-field">
                    <span>Full name</span>
                    <input
                      autoComplete="name"
                      maxLength={80}
                      name="fullName"
                      onChange={updateField}
                      required
                      value={profile.fullName}
                    />
                  </label>
                  <label className="form-field">
                    <span>Username</span>
                    <input
                      autoComplete="username"
                      maxLength={24}
                      minLength={3}
                      name="username"
                      onChange={updateField}
                      pattern="[A-Za-z0-9_]+"
                      required
                      value={profile.username}
                    />
                  </label>
                </div>
                <label className="form-field">
                  <span>Short bio</span>
                  <textarea
                    maxLength={180}
                    name="bio"
                    onChange={updateField}
                    rows={3}
                    value={profile.bio}
                  />
                  <small>Keep it about the activities you enjoy, not contact details.</small>
                </label>
              </section>

              <section className="profile-form-section">
                <div className="profile-form-heading">
                  <span className="profile-section-icon">
                    <Check size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2>Interests and availability</h2>
                    <p>These help shape your activity recommendations.</p>
                  </div>
                </div>
                <fieldset className="interest-fieldset">
                  <legend>Your interests</legend>
                  <div className="interest-options compact-options">
                    {activityCategories.map((interest) => (
                      <label
                        className={`interest-option${profile.interests.includes(interest) ? ' is-selected' : ''}`}
                        key={interest}
                      >
                        <input
                          checked={profile.interests.includes(interest)}
                          onChange={() => toggleListValue('interests', interest)}
                          type="checkbox"
                        />
                        <span>{interest}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="interest-fieldset">
                  <legend>Preferred activities</legend>
                  <div className="interest-options compact-options">
                    {activityCategories.map((activity) => (
                      <label
                        className={`interest-option${profile.preferredActivities.includes(activity) ? ' is-selected' : ''}`}
                        key={activity}
                      >
                        <input
                          checked={profile.preferredActivities.includes(activity)}
                          onChange={() =>
                            toggleListValue('preferredActivities', activity)
                          }
                          type="checkbox"
                        />
                        <span>{activity}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="availability-fieldset">
                  <legend>When are you often free?</legend>
                  <div className="check-options">
                    {availabilityOptions.map((time) => (
                      <label className="check-field" key={time}>
                        <input
                          checked={profile.availability.includes(time)}
                          onChange={() => toggleListValue('availability', time)}
                          type="checkbox"
                        />
                        <span>{time}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="field-grid-two">
                  <label className="form-field">
                    <span>Discovery distance</span>
                    <select
                      name="discoveryRadiusMiles"
                      onChange={updateField}
                      value={profile.discoveryRadiusMiles}
                    >
                      <option value="5">About 5 miles</option>
                      <option value="10">About 10 miles</option>
                      <option value="25">About 25 miles</option>
                      <option value="100">Anywhere in my city</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Group size preference</span>
                    <select
                      name="groupSizePreference"
                      onChange={updateField}
                      value={profile.groupSizePreference}
                    >
                      <option value="any">No preference</option>
                      <option value="small">One or two people</option>
                      <option value="group">Small group</option>
                    </select>
                  </label>
                </div>
              </section>

              <section className="profile-form-section">
                <div className="profile-form-heading">
                  <span className="profile-section-icon">
                    <UserRound size={18} aria-hidden="true" />
                  </span>
                  <div>
                    <h2>Location and visibility</h2>
                    <p>Use an approximate area. Never share a home address.</p>
                  </div>
                </div>
                <div className="field-grid-two">
                  <label className="form-field">
                    <span>City (optional)</span>
                    <input
                      autoComplete="address-level2"
                      maxLength={80}
                      name="city"
                      onChange={updateField}
                      value={profile.city}
                    />
                  </label>
                  <label className="form-field">
                    <span>Approximate area (optional)</span>
                    <input
                      maxLength={100}
                      name="approximateArea"
                      onChange={updateField}
                      value={profile.approximateArea}
                    />
                  </label>
                </div>
                <label className="check-field visibility-setting">
                  <input
                    checked={profile.profileVisibility}
                    name="profileVisibility"
                    onChange={updateField}
                    type="checkbox"
                  />
                  <span>Show my profile to people exploring activities.</span>
                </label>
              </section>

              {feedback && (
                <p className="form-feedback" role="status">
                  {feedback}
                </p>
              )}
              <div className="form-actions">
                <button className="button button-dark" disabled={saving} type="submit">
                  {saving ? 'Saving…' : 'Save profile'}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <button
            className="button button-light"
            onClick={() => window.location.reload()}
            type="button"
          >
            Try again
          </button>
        )}
      </div>
    </main>
  )
}

export default ProfilePage
