import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { getMyProfile, saveMyProfile } from '../services/profileService.js'

const interestOptions = [
  'Coffee',
  'Sports',
  'Study',
  'Movies',
  'Music',
  'Photography',
  'Food',
  'Exploring',
  'Other hobbies',
]

function OnboardingPage() {
  const navigate = useNavigate()
  const { user, accountAccess, refreshAccountAccess } = useAuth()
  const [step, setStep] = useState(1)
  const [fullName, setFullName] = useState(
    user.user_metadata?.full_name ?? user.user_metadata?.name ?? '',
  )
  const [username, setUsername] = useState(user.user_metadata?.username ?? '')
  const [bio, setBio] = useState('')
  const [isAdult, setIsAdult] = useState(accountAccess.adultConfirmed)
  const [interests, setInterests] = useState([])
  const [preferredActivities, setPreferredActivities] = useState([])
  const [city, setCity] = useState('')
  const [area, setArea] = useState('')
  const [radius, setRadius] = useState('10')
  const [groupSize, setGroupSize] = useState('any')
  const [profileVisibility, setProfileVisibility] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    getMyProfile(user.id)
      .then((profile) => {
        if (!active) return
        setFullName(profile.full_name)
        setUsername(profile.username)
        setBio(profile.bio)
        setIsAdult(accountAccess.adultConfirmed)
        setInterests(profile.interests)
        setPreferredActivities(profile.preferred_activities)
        setCity(profile.city ?? '')
        setArea(profile.approximate_area ?? '')
        setRadius(
          profile.discovery_radius_miles >= 100
            ? 'any'
            : String(profile.discovery_radius_miles),
        )
        setGroupSize(profile.group_size_preference)
        setProfileVisibility(profile.profile_visibility)
      })
      .catch((requestError) => {
        if (active) {
          setLoadError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load your profile for onboarding.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [accountAccess.adultConfirmed, user.id])

  function toggleInterest(interest) {
    setInterests((selected) =>
      selected.includes(interest)
        ? selected.filter((item) => item !== interest)
        : [...selected, interest],
    )
  }

  function togglePreferredActivity(activity) {
    setPreferredActivities((selected) =>
      selected.includes(activity)
        ? selected.filter((item) => item !== activity)
        : [...selected, activity],
    )
  }

  async function continueOnboarding(event) {
    event.preventDefault()
    setError('')
    if (step === 1 && !isAdult) {
      setError('Please confirm that you are 18 or older to continue.')
      return
    }
    if (
      step === 2 &&
      (interests.length === 0 || preferredActivities.length === 0)
    ) {
      setError('Choose at least one interest and one preferred activity.')
      return
    }
    if (step < 3) {
      setStep((currentStep) => currentStep + 1)
      return
    }

    setSaving(true)
    try {
      await saveMyProfile(
        {
          fullName,
          username,
          bio,
          city,
          approximateArea: area,
          profileVisibility,
          interests,
          preferredActivities,
          availability: [],
          discoveryRadiusMiles: radius === 'any' ? 100 : Number(radius),
          groupSizePreference: groupSize,
        },
        { onboardingCompleted: true },
      )
      await refreshAccountAccess()
      navigate('/discover', { replace: true })
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Your onboarding details could not be saved.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="feature-page onboarding-page">
      <div className="feature-container">
        {loading ? (
          <p className="loading-message" role="status">Loading your onboarding details…</p>
        ) : loadError ? (
          <section className="empty-state" role="alert">
            <h2>We couldn’t load your profile.</h2>
            <p>{loadError}</p>
            <button
              className="button button-light"
              onClick={() => window.location.reload()}
              type="button"
            >
              Try again
            </button>
          </section>
        ) : (
          <section className="onboarding-card">
            <div className="onboarding-heading">
              <p className="eyebrow">A few things about you</p>
              <h1>Let’s make Enjora feel like yours.</h1>
              <p>Just the essentials. You can change these anytime.</p>
            </div>
            <div className="onboarding-progress" aria-label={`Step ${step} of 3`}>
              {[1, 2, 3].map((stepNumber) => (
                <span
                  className={stepNumber <= step ? 'is-complete' : ''}
                  key={stepNumber}
                />
              ))}
            </div>

            <form className="form-stack" onSubmit={continueOnboarding}>
              {step === 1 && (
                <>
                  <div className="field-grid-two">
                    <label className="form-field">
                      <span>Full name</span>
                      <input
                        autoComplete="name"
                        maxLength={80}
                        onChange={(event) => setFullName(event.target.value)}
                        placeholder="Your name"
                        required
                        value={fullName}
                      />
                    </label>
                    <label className="form-field">
                      <span>Username</span>
                      <input
                        autoComplete="username"
                        maxLength={24}
                        minLength={3}
                        onChange={(event) => setUsername(event.target.value)}
                        pattern="[A-Za-z0-9_]+"
                        placeholder="pick-a-name"
                        required
                        value={username}
                      />
                    </label>
                  </div>
                  <p className="form-helper">
                    Your username is how people can find and recognize you.
                  </p>
                  <label className="check-field">
                    <input
                      checked={isAdult}
                      onChange={(event) => setIsAdult(event.target.checked)}
                      required
                      type="checkbox"
                    />
                    <span>I confirm that I am 18 years of age or older.</span>
                  </label>
                </>
              )}

              {step === 2 && (
                <>
                  <fieldset className="interest-fieldset">
                    <legend>What do you enjoy—or want to try?</legend>
                    <p>Select any that sound good.</p>
                    <div className="interest-options">
                      {interestOptions.map((interest) => (
                        <label
                          className={`interest-option${interests.includes(interest) ? ' is-selected' : ''}`}
                          key={interest}
                        >
                          <input
                            checked={interests.includes(interest)}
                            onChange={() => toggleInterest(interest)}
                            type="checkbox"
                          />
                          <span>{interest}</span>
                          {interests.includes(interest) && (
                            <Check size={15} aria-hidden="true" />
                          )}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <fieldset className="interest-fieldset">
                    <legend>Which activities would you like to find?</legend>
                    <p>These are used to shape your Discover page.</p>
                    <div className="interest-options">
                      {interestOptions.map((activity) => (
                        <label
                          className={`interest-option${preferredActivities.includes(activity) ? ' is-selected' : ''}`}
                          key={activity}
                        >
                          <input
                            checked={preferredActivities.includes(activity)}
                            onChange={() => togglePreferredActivity(activity)}
                            type="checkbox"
                          />
                          <span>{activity}</span>
                          {preferredActivities.includes(activity) && (
                            <Check size={15} aria-hidden="true" />
                          )}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </>
              )}

              {step === 3 && (
                <>
                  <div>
                    <h2 className="form-section-title">Where should we look?</h2>
                    <p className="form-helper">
                      City and area are optional. An exact location is never
                      needed.
                    </p>
                  </div>
                  <div className="field-grid-two">
                    <label className="form-field">
                      <span>City (optional)</span>
                      <input
                        autoComplete="address-level2"
                        maxLength={80}
                        onChange={(event) => setCity(event.target.value)}
                        placeholder="e.g. Portland"
                        value={city}
                      />
                    </label>
                    <label className="form-field">
                      <span>Approximate area (optional)</span>
                      <input
                        maxLength={100}
                        onChange={(event) => setArea(event.target.value)}
                        placeholder="e.g. Downtown"
                        value={area}
                      />
                    </label>
                  </div>
                  <label className="form-field">
                    <span>How far are you happy to go?</span>
                    <select
                      onChange={(event) => setRadius(event.target.value)}
                      value={radius}
                    >
                      <option value="5">About 5 miles</option>
                      <option value="10">About 10 miles</option>
                      <option value="25">About 25 miles</option>
                      <option value="any">Anywhere in my city</option>
                    </select>
                  </label>
                  <label className="form-field">
                    <span>Group size preference</span>
                    <select
                      onChange={(event) => setGroupSize(event.target.value)}
                      value={groupSize}
                    >
                      <option value="any">No preference</option>
                      <option value="small">One or two people</option>
                      <option value="group">Small group</option>
                    </select>
                  </label>
                  <p className="form-helper">
                    Your discovery preferences: {city || 'any city'}
                    {area ? ` · near ${area}` : ''} ·{' '}
                    {radius === 'any' ? 'any distance' : `about ${radius} miles`}
                    {' · '}
                    {groupSize === 'any' ? 'any group size' : `${groupSize} groups`}
                  </p>
                </>
              )}

              {error && (
                <p className="form-feedback form-feedback-error" role="alert">
                  {error}
                </p>
              )}
              <div className="onboarding-actions">
                {step > 1 && (
                  <button
                    className="button button-light"
                    onClick={() => {
                      setError('')
                      setStep((currentStep) => currentStep - 1)
                    }}
                    type="button"
                  >
                    <ArrowLeft size={17} aria-hidden="true" />
                    Back
                  </button>
                )}
                <button className="button button-dark" type="submit">
                  {saving ? 'Saving…' : step === 3 ? 'Finish setup' : 'Continue'}
                  {!saving && step < 3 && <ArrowRight size={17} aria-hidden="true" />}
                </button>
              </div>
            </form>
            <p className="step-caption">STEP {step} OF 3</p>
          </section>
        )}
      </div>
    </main>
  )
}

export default OnboardingPage
