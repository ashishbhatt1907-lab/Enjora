import { supabaseClient } from '../lib/supabaseClient.js'

const AVATAR_BUCKET = 'enjora-avatars'
const AVATAR_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

function requireSupabase() {
  if (!supabaseClient) {
    throw new Error('Supabase is not configured. Add the project URL and anon key.')
  }
  return supabaseClient
}

export async function getMyProfile(userId) {
  const client = requireSupabase()
  const [profileResult, preferencesResult] = await Promise.all([
    client
      .from('profiles')
      .select(
        'id, full_name, username, avatar_path, bio, city, approximate_area, profile_visibility',
      )
      .eq('id', userId)
      .single(),
    client
      .from('profile_preferences')
      .select(
        'interests, preferred_activities, availability, discovery_radius_miles, group_size_preference',
      )
      .eq('user_id', userId)
      .single(),
  ])

  if (profileResult.error) throw profileResult.error
  if (preferencesResult.error) throw preferencesResult.error

  const avatarUrl = profileResult.data.avatar_path
    ? await getAvatarUrl(profileResult.data.avatar_path)
    : null

  return {
    ...profileResult.data,
    ...preferencesResult.data,
    avatar_path: profileResult.data.avatar_path,
    avatar_url: avatarUrl,
  }
}

export async function getAvatarUrl(path) {
  const { data, error } = await requireSupabase()
    .storage.from(AVATAR_BUCKET)
    .createSignedUrl(path, 3600)

  if (error) throw error
  return data.signedUrl
}

export async function uploadAvatar(file, userId, previousPath) {
  const extension = AVATAR_TYPES[file?.type]
  if (!file || !extension) {
    throw new Error('Choose a JPG, PNG, or WebP image.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile images must be 5 MB or smaller.')
  }

  const client = requireSupabase()
  const path = `${userId}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await client.storage
    .from(AVATAR_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) throw uploadError

  const { data, error: profileError } = await client
    .from('profiles')
    .update({ avatar_path: path })
    .eq('id', userId)
    .select('id')
    .maybeSingle()

  if (profileError || !data) {
    const { error: cleanupError } = await client.storage
      .from(AVATAR_BUCKET)
      .remove([path])
    const reason =
      profileError?.message ?? 'Profile not found or profile update was not allowed.'
    if (cleanupError) {
      throw new Error(
        `${reason} The uploaded image could not be removed: ${cleanupError.message}`,
      )
    }
    throw new Error(reason)
  }

  try {
    const url = await getAvatarUrl(path)
    if (previousPath) {
      const { error: removalError } = await client.storage
        .from(AVATAR_BUCKET)
        .remove([previousPath])
      return {
        path,
        url,
        cleanupWarning: removalError?.message ?? '',
      }
    }
    return { path, url, cleanupWarning: '' }
  } catch (error) {
    throw new Error(
      `The image was saved, but its preview URL could not be created: ${
        error instanceof Error ? error.message : 'Unknown storage error.'
      }`,
    )
  }
}

export async function saveMyProfile(profile, { onboardingCompleted = false } = {}) {
  const { error } = await requireSupabase().rpc('save_my_profile', {
    p_full_name: profile.fullName.trim(),
    p_username: profile.username.trim(),
    p_bio: profile.bio ?? '',
    p_city: profile.city || null,
    p_approximate_area: profile.approximateArea || null,
    p_profile_visibility: Boolean(profile.profileVisibility),
    p_interests: profile.interests ?? [],
    p_preferred_activities: profile.preferredActivities ?? [],
    p_availability: profile.availability ?? [],
    p_discovery_radius_miles: Number(profile.discoveryRadiusMiles ?? 10),
    p_group_size_preference: profile.groupSizePreference ?? 'any',
    p_adult_confirmed: true,
    p_onboarding_completed: onboardingCompleted,
  })

  if (error) throw error
}
