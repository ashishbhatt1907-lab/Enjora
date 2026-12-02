import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  Camera,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import ActivityArtwork from '../components/ActivityArtwork.jsx'
import { activityCategories } from '../data/sampleActivities.js'
import {
  createActivity,
  getActivityCoverAvailability,
  getActivity,
  getActivityMeetingDetails,
  removeActivityCover,
  updateActivity,
  uploadActivityCover,
  validateActivityCoverFile,
} from '../services/activityService.js'
import { supabaseClient } from '../lib/supabaseClient.js'

const initialForm = {
  title: '',
  description: '',
  meetingDetails: '',
  category: '',
  format: 'group',
  date: '',
  time: '',
  durationMinutes: '60',
  maxParticipants: '4',
  city: '',
  approximateArea: '',
  joinPolicy: 'approval',
  skillLevel: '',
}

function getLocalDateInputValue(date = new Date()) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return localDate.toISOString().slice(0, 10)
}

function getFormValues(activity) {
  const startsAt = new Date(activity.startsAt)
  const localStartsAt = new Date(
    startsAt.getTime() - startsAt.getTimezoneOffset() * 60000,
  )
  return {
    title: activity.title,
    description: activity.description,
    meetingDetails: '',
    category: activity.category,
    format: activity.format,
    date: localStartsAt.toISOString().slice(0, 10),
    time: localStartsAt.toISOString().slice(11, 16),
    durationMinutes: String(activity.durationMinutes),
    maxParticipants:
      activity.format === 'one_to_one'
        ? '2'
        : String(activity.maxParticipants),
    city: activity.city,
    approximateArea: activity.area,
    joinPolicy: activity.joinPolicy,
    skillLevel: activity.skillLevel ?? '',
  }
}

/** Run get_my_account_state RPC to verify the user can create activities. */
async function checkAccountState() {
  if (!supabaseClient) return null
  const { data, error } = await supabaseClient.rpc('get_my_account_state')
  if (error) {
    console.warn('[CreateActivityPage] get_my_account_state error:', error)
    return null
  }
  console.log('[CreateActivityPage] account state:', data)
  return data
}

function CreateActivityPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isEditing = Boolean(id)
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(isEditing)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [accountWarning, setAccountWarning] = useState('')
  const [coverFeatureAvailable, setCoverFeatureAvailable] = useState(null)
  const [coverChecking, setCoverChecking] = useState(false)
  const [coverImagePath, setCoverImagePath] = useState(null)
  const [coverImageUrl, setCoverImageUrl] = useState(null)
  const [selectedCoverFile, setSelectedCoverFile] = useState(null)
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('')
  const [removeCover, setRemoveCover] = useState(false)
  const [coverError, setCoverError] = useState('')
  const [createdActivityId, setCreatedActivityId] = useState('')
  const submissionLock = useRef(false)

  useEffect(() => {
    if (isEditing) return undefined

    let active = true
    getActivityCoverAvailability()
      .then((available) => {
        if (active) setCoverFeatureAvailable(available)
      })
      .catch((requestError) => {
        if (active) {
          setCoverFeatureAvailable(false)
          setCoverError(
            requestError instanceof Error
              ? requestError.message
              : 'Photo upload availability could not be checked.',
          )
        }
      })

    return () => { active = false }
  }, [isEditing])

  useEffect(() => {
    if (!coverPreviewUrl.startsWith('blob:')) return undefined
    return () => URL.revokeObjectURL(coverPreviewUrl)
  }, [coverPreviewUrl])

  // On mount, verify account state via RPC (shows real diagnostic info)
  useEffect(() => {
    checkAccountState().then((state) => {
      if (!state) return
      if (!state.has_profile) {
        setAccountWarning(
          'Your profile row is missing. Try logging out and back in, or contact support.',
        )
      } else if (!state.adult_confirmed || !state.onboarding_complete) {
        setAccountWarning(
          'Your account setup is incomplete. Creating activities requires completing onboarding first.',
        )
      }
    })
  }, [])

  useEffect(() => {
    if (!id) return undefined

    let active = true
    setLoading(true)
    setError('')

    async function loadActivity() {
      try {
        const activity = await getActivity(id)
        if (!active) return
        if (!activity || activity.hostId !== user.id) {
          setError('This activity is not available for editing.')
          return
        }
        const meetingDetails = await getActivityMeetingDetails(id)
        if (active) {
          setForm({ ...getFormValues(activity), meetingDetails: meetingDetails ?? '' })
          setCoverImagePath(activity.coverImagePath)
          setCoverImageUrl(activity.coverImageUrl)
          setCoverFeatureAvailable(!activity.coverImageMigrationRequired)
          if (activity.coverImageMigrationRequired) {
            setCoverError(
              'Photo uploads need the activity cover migration to be reviewed and applied.',
            )
          }
        }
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
    return () => { active = false }
  }, [id, user.id])

  function updateField(event) {
    const { name, value } = event.target
    setForm((currentForm) => {
      const nextForm = { ...currentForm, [name]: value }

      if (name === 'format' && value === 'one_to_one') {
        nextForm.maxParticipants = '2'
      } else if (
        name === 'format' &&
        value === 'group' &&
        currentForm.format === 'one_to_one' &&
        currentForm.maxParticipants === '2'
      ) {
        nextForm.maxParticipants = '4'
      } else if (
        name === 'maxParticipants' &&
        currentForm.format === 'one_to_one'
      ) {
        nextForm.maxParticipants = '2'
      }

      return nextForm
    })
  }

  function handleCoverSelect(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    try {
      validateActivityCoverFile(file)
      setCoverPreviewUrl(URL.createObjectURL(file))
      setSelectedCoverFile(file)
      setRemoveCover(false)
      setCoverError('')
      setError('')
    } catch (validationError) {
      setCoverError(
        validationError instanceof Error
          ? validationError.message
          : 'This photograph cannot be uploaded.',
      )
    }
  }

  function handleRemoveCover() {
    setSelectedCoverFile(null)
    setCoverPreviewUrl('')
    setRemoveCover(Boolean(coverImagePath))
    setCoverError('')
  }

  function handleUndoRemoveCover() {
    setRemoveCover(false)
    setCoverError('')
  }

  async function handleRecheckCoverSetup() {
    setCoverChecking(true)
    setCoverError('')
    try {
      const available = await getActivityCoverAvailability()
      setCoverFeatureAvailable(available)
    } catch (requestError) {
      setCoverFeatureAvailable(false)
      setCoverError(
        requestError instanceof Error
          ? requestError.message
          : 'Photo upload availability could not be checked.',
      )
    } finally {
      setCoverChecking(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submissionLock.current) return
    setError('')

    if (
      form.format === 'one_to_one' &&
      Number(form.maxParticipants) !== 2
    ) {
      setError('One-to-one activities must have exactly 2 participants.')
      return
    }

    const startsAt = new Date(`${form.date}T${form.time}`)
    if (!Number.isFinite(startsAt.getTime()) || startsAt <= new Date()) {
      setError('Choose a start time in the future.')
      return
    }

    submissionLock.current = true
    setSaving(true)
    let activitySaved = false
    let savedActivityId = ''
    try {
      if (isEditing || createdActivityId) {
        savedActivityId = id || createdActivityId
        await updateActivity(savedActivityId, form)
      } else {
        const savedActivity = await createActivity(form, user.id)
        savedActivityId = savedActivity.id
        if (!isEditing) setCreatedActivityId(savedActivityId)
      }
      activitySaved = true

      let coverWarning = ''
      if (selectedCoverFile && !coverFeatureAvailable) {
        coverWarning = 'The activity was saved without a photo because photo uploads are not configured yet.'
      } else if (selectedCoverFile) {
        const result = await uploadActivityCover(
          savedActivityId,
          selectedCoverFile,
          coverImagePath,
        )
        setCoverImagePath(result.path)
        coverWarning = result.cleanupWarning
      } else if (removeCover && coverImagePath) {
        const result = await removeActivityCover(savedActivityId, coverImagePath)
        setCoverImagePath(null)
        setCoverImageUrl(null)
        setRemoveCover(false)
        coverWarning = result.cleanupWarning
      }

      navigate(`/activity/${savedActivityId}`, {
        replace: true,
        state: coverWarning ? { coverWarning } : undefined,
      })
    } catch (requestError) {
      const msg = requestError instanceof Error ? requestError.message : String(requestError)
      console.error('[CreateActivityPage] save error:', msg)
      setError(
        activitySaved
          ? `The activity was saved, but its photo update failed: ${msg}`
          : msg || 'The activity could not be saved. Check the browser console for details.',
      )
    } finally {
      submissionLock.current = false
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <main className="feature-page">
        <div className="feature-container">
          <p className="loading-message" role="status">Loading activity…</p>
        </div>
      </main>
    )
  }

  return (
    <main className="feature-page create-page">
      <div className="feature-container narrow-container">
        <Link className="back-link" to="/my-activities">
          <ArrowLeft size={17} aria-hidden="true" />
          Back to my activities
        </Link>
        <div className="page-heading">
          <p className="eyebrow">{isEditing ? 'Update your plan' : 'Make a plan'}</p>
          <h1>{isEditing ? 'Edit activity' : 'What would you like to do?'}</h1>
          <p>Share just enough detail for the right people to join in.</p>
        </div>

        {accountWarning && (
          <div
            className="form-feedback form-feedback-error"
            role="alert"
            style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}
          >
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
            <span>{accountWarning}</span>
          </div>
        )}

        {error && (
          <p className="form-feedback form-feedback-error" role="alert">
            {error}
          </p>
        )}

        {(!isEditing || Boolean(form.title)) && (
          <form className="activity-form form-stack" onSubmit={handleSubmit}>
            <label className="form-field">
              <span>Activity title</span>
              <input
                autoComplete="off"
                maxLength={80}
                minLength={5}
                name="title"
                onChange={updateField}
                placeholder="e.g. Coffee and a long walk"
                required
                value={form.title}
              />
            </label>
            <label className="form-field">
              <span>Description</span>
              <textarea
                maxLength={600}
                minLength={20}
                name="description"
                onChange={updateField}
                placeholder="What are you thinking? Who might enjoy joining?"
                required
                rows={4}
                aria-describedby="activity-description-help"
                value={form.description}
              />
              <small id="activity-description-help">Keep personal contact details and exact addresses out of the description.</small>
            </label>

            <section className="activity-cover-editor" aria-labelledby="activity-cover-title">
              <div>
                <h2 id="activity-cover-title">Venue photo <span>(optional)</span></h2>
                <p>
                  Upload your own photograph of the actual venue or activity
                  location. Enjora never substitutes stock or generated images.
                </p>
              </div>
              <ActivityArtwork
                activity={{
                  title: form.title || 'Activity',
                  coverImageUrl: coverPreviewUrl || (removeCover ? null : coverImageUrl),
                }}
                className="activity-cover-preview"
              />
              <div className="activity-cover-actions">
                <label
                  className={`button button-light button-small${coverFeatureAvailable === true && !saving ? '' : ' is-disabled'}`}
                >
                  <Camera size={16} aria-hidden="true" />
                  {selectedCoverFile || coverImagePath ? 'Change photo' : 'Choose a photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={saving || coverFeatureAvailable !== true}
                    onChange={handleCoverSelect}
                    aria-label="Choose your activity venue photograph"
                  />
                </label>
                {(selectedCoverFile || coverImagePath) && !removeCover && (
                  <button
                    className="button button-light button-small"
                    disabled={saving}
                    onClick={handleRemoveCover}
                    type="button"
                  >
                    <X size={15} aria-hidden="true" />
                    Remove photo
                  </button>
                )}
                {removeCover && (
                  <button
                    className="button button-light button-small"
                    disabled={saving}
                    onClick={handleUndoRemoveCover}
                    type="button"
                  >
                    Keep current photo
                  </button>
                )}
                <small>JPG, PNG or WebP · up to 5 MB</small>
              </div>
              {coverFeatureAvailable === false && (
                <div className="activity-cover-migration-help" role="note">
                  <p className="activity-cover-migration-note">
                    Supabase is missing the activity cover setup. Review and apply
                    <code>20261205000000_activity_cover_images.sql</code> after
                    membership migrations 03–04, then apply
                    <code>20261207000000_restrict_inactive_activity_covers.sql</code>.
                    Click below to recheck without losing this form.
                  </p>
                  <button
                    className="button button-light button-small"
                    disabled={coverChecking}
                    onClick={handleRecheckCoverSetup}
                    type="button"
                  >
                    {coverChecking ? 'Checking…' : 'Check setup again'}
                  </button>
                </div>
              )}
              {coverError && (
                <p className="form-feedback form-feedback-error" role="alert">
                  {coverError}
                </p>
              )}
            </section>

            <label className="form-field">
              <span>Private meeting details (optional)</span>
              <textarea
                maxLength={1000}
                name="meetingDetails"
                onChange={updateField}
                placeholder="Share the exact meeting point with accepted participants."
                rows={3}
                aria-describedby="meeting-details-help"
                value={form.meetingDetails}
              />
              <small id="meeting-details-help">Only you and accepted participants can see this. The Supabase meeting_details migration must be applied before saving private details.</small>
            </label>

            <div className="field-grid-two">
              <label className="form-field">
                <span>Category</span>
                <select name="category" onChange={updateField} required value={form.category}>
                  <option disabled value="">Choose a category</option>
                  {activityCategories.map((category) => (
                    <option key={category}>{category}</option>
                  ))}
                </select>
              </label>
              <label className="form-field">
                <span>Activity format</span>
                <select name="format" onChange={updateField} required value={form.format}>
                  <option value="group">Small group</option>
                  <option value="one_to_one">One-to-one</option>
                </select>
              </label>
            </div>

            <div className="field-grid-two">
              <label className="form-field">
                <span>Date</span>
                <input
                  min={getLocalDateInputValue()}
                  name="date"
                  onChange={updateField}
                  required
                  type="date"
                  value={form.date}
                />
              </label>
              <label className="form-field">
                <span>Starting time</span>
                <input
                  name="time"
                  onChange={updateField}
                  required
                  type="time"
                  value={form.time}
                />
              </label>
            </div>

            <div className="field-grid-two">
              <label className="form-field">
                <span>Duration</span>
                <select name="durationMinutes" onChange={updateField} required value={form.durationMinutes}>
                  <option value="30">About 30 minutes</option>
                  <option value="60">About 1 hour</option>
                  <option value="90">About 90 minutes</option>
                  <option value="120">About 2 hours</option>
                  <option value="180">3 hours or more</option>
                </select>
              </label>
              <label className="form-field">
                <span>Maximum participants</span>
                <input
                  disabled={form.format === 'one_to_one'}
                  max={form.format === 'one_to_one' ? 2 : 20}
                  min={2}
                  name="maxParticipants"
                  onChange={updateField}
                  required
                  type="number"
                  value={form.maxParticipants}
                />
                <small>
                  {form.format === 'one_to_one'
                    ? 'One-to-one activities have exactly 2 participants.'
                    : 'Including you. Choose between 2 and 20.'}
                </small>
              </label>
            </div>

            <div className="form-section-divider">
              <h2>Where and how to join</h2>
              <p>Use a city and broad area only. Share exact details privately later.</p>
            </div>

            <div className="field-grid-two">
              <label className="form-field">
                <span>City</span>
                <input
                  autoComplete="address-level2"
                  maxLength={80}
                  name="city"
                  onChange={updateField}
                  placeholder="City"
                  required
                  value={form.city}
                />
              </label>
              <label className="form-field">
                <span>Approximate area</span>
                <input
                  maxLength={100}
                  name="approximateArea"
                  onChange={updateField}
                  placeholder="e.g. Downtown"
                  required
                  value={form.approximateArea}
                />
              </label>
            </div>

            <div className="field-grid-two">
              <label className="form-field">
                <span>Who can join?</span>
                <select name="joinPolicy" onChange={updateField} required value={form.joinPolicy}>
                  <option value="approval">Approve requests</option>
                  <option value="open">Open joining</option>
                </select>
              </label>
              <label className="form-field">
                <span>Skill level (optional)</span>
                <select name="skillLevel" onChange={updateField} value={form.skillLevel}>
                  <option value="">No preference</option>
                  <option>Beginner friendly</option>
                  <option>Some experience</option>
                  <option>Experienced</option>
                </select>
              </label>
            </div>

            <div className="form-actions">
              <Link className="button button-light" to="/my-activities">Cancel</Link>
              <button className="button button-dark" disabled={saving} type="submit">
                {saving
                  ? 'Saving…'
                  : createdActivityId && selectedCoverFile
                    ? 'Retry photo upload'
                    : isEditing
                      ? 'Save changes'
                      : 'Create activity'}
                {!saving && <ArrowRight size={17} aria-hidden="true" />}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  )
}

export default CreateActivityPage
