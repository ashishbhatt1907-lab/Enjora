import { supabaseClient } from '../lib/supabaseClient.js'

const ACTIVITY_COLUMNS = `
  id, host_id, title, description, category, starts_at, duration_minutes,
  city, approximate_area, max_participants, activity_format, join_policy,
  skill_level, status, created_at, updated_at,
  host:profiles!activities_host_id_fkey!inner(full_name, username, avatar_path, profile_visibility)
`

const ACTIVITY_COVER_BUCKET = 'enjora-activity-covers'
const ACTIVITY_COVER_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const activityIcons = {
  Coffee: 'coffee',
  Sports: 'sports',
  Study: 'study',
  Movies: 'movies',
  Music: 'music',
  Photography: 'photography',
  Food: 'coffee',
  Exploring: 'photography',
  'Other hobbies': 'study',
}

function requireSupabase() {
  if (!supabaseClient) {
    throw new Error(
      'Supabase is not configured. Add the project URL and publishable key.',
    )
  }
  return supabaseClient
}

export function getActivityErrorMessage(error, fallback) {
  let message = ''
  let code = ''

  if (error instanceof Error) {
    message = error.message
    code = typeof error.code === 'string' ? error.code : ''
  } else if (error && typeof error === 'object') {
    message = typeof error.message === 'string' ? error.message : ''
    code = typeof error.code === 'string' ? error.code : ''
  }

  if (!message) return fallback
  return code && !message.includes(code) ? `${message} [${code}]` : message
}

function throwActivityError(error, fallback, operation) {
  console.error(`[${operation}] Supabase error:`, error)
  throw new Error(getActivityErrorMessage(error, fallback))
}

function mapActivity(row) {
  const startsAt = new Date(row.starts_at)
  const formattedTime = new Intl.DateTimeFormat('en', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(startsAt)

  return {
    id: row.id,
    hostId: row.host_id,
    title: row.title,
    description: row.description,
    category: row.category,
    startsAt,
    startTime: formattedTime,
    durationMinutes: row.duration_minutes,
    duration: `${row.duration_minutes} minutes`,
    city: row.city,
    area: row.approximate_area,
    maxParticipants: row.max_participants,
    format: row.activity_format,
    joinPolicy: row.join_policy,
    skillLevel: row.skill_level,
    status: row.status,
    coverImagePath: row.cover_image_path ?? null,
    createdAt: row.created_at,
    host: row.host?.full_name ?? 'Enjora member',
    hostUsername: row.host?.username ?? null,
    hostAvatarPath: row.host?.avatar_path ?? null,
    icon: activityIcons[row.category] ?? 'study',
  }
}

function isMissingCoverColumn(error) {
  return (
    ['42703', 'PGRST204'].includes(error.code) &&
    error.message?.toLowerCase().includes('cover_image_path')
  )
}

export async function getActivityCoverAvailability() {
  const { error } = await requireSupabase()
    .from('activities')
    .select('cover_image_path')
    .limit(0)

  if (error && isMissingCoverColumn(error)) return false
  if (error) throw error
  return true
}

export function validateActivityCoverFile(file) {
  if (!file || !ACTIVITY_COVER_TYPES[file.type]) {
    throw new Error('Choose a JPG, PNG, or WebP photograph.')
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Activity cover photographs must be 5 MB or smaller.')
  }
}

async function addActivityCoverPaths(activities) {
  if (activities.length === 0) return activities

  const { data, error } = await requireSupabase()
    .from('activities')
    .select('id, cover_image_path')
    .in('id', activities.map((activity) => activity.id))

  if (error) {
    if (isMissingCoverColumn(error)) {
      console.warn(
        '[activityService] Activity cover migration is not applied; showing the photo placeholder.',
      )
      return activities.map((activity) => ({
        ...activity,
        coverImageMigrationRequired: true,
      }))
    }
    throwActivityError(error, 'Could not load activity cover references.', 'addActivityCoverPaths')
  }

  const paths = new Map(
    (data ?? []).map((row) => [row.id, row.cover_image_path]),
  )
  return activities.map((activity) => ({
    ...activity,
    coverImagePath: paths.get(activity.id) ?? null,
    coverImageMigrationRequired: false,
  }))
}

async function addActivityCoverUrls(activities) {
  const paths = [...new Set(
    activities.map((activity) => activity.coverImagePath).filter(Boolean),
  )]
  if (paths.length === 0) return activities

  const { data, error } = await requireSupabase()
    .storage.from(ACTIVITY_COVER_BUCKET)
    .createSignedUrls(paths, 3600)

  if (error) {
    console.error('[activityService] Cover image signing failed:', error)
    return activities.map((activity) => ({ ...activity, coverImageUrl: null }))
  }

  const urls = new Map(
    (data ?? []).map((item) => [item.path, item.signedUrl]),
  )
  return activities.map((activity) => ({
    ...activity,
    coverImageUrl: urls.get(activity.coverImagePath) ?? null,
  }))
}

async function addActivitySummaries(activities) {
  if (activities.length === 0) return activities

  const { data, error } = await requireSupabase().rpc('get_activity_summary', {
    p_activity_ids: activities.map((activity) => activity.id),
  })

  if (error) {
    throwActivityError(error, 'Could not load activity membership status.', 'get_activity_summary')
  }

  const summaries = new Map(
    data.map((summary) => [summary.activity_id, summary]),
  )

  return activities.map((activity) => {
    const summary = summaries.get(activity.id)
    return {
      ...activity,
      participantCount: summary?.participant_count ?? 1,
      myStatus: summary?.my_status ?? null,
      isFull: summary?.is_full ?? false,
    }
  })
}

function mapPublicActivity(row) {
  const startsAt = new Date(row.starts_at)
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    startsAt,
    startTime: new Intl.DateTimeFormat('en', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(startsAt),
    durationMinutes: row.duration_minutes,
    duration: `${row.duration_minutes} minutes`,
    city: row.city,
    area: row.approximate_area,
    maxParticipants: row.max_participants,
    participantCount: row.participant_count,
    isFull: row.participant_count >= row.max_participants,
    coverImagePath: row.cover_image_path ?? null,
    status: 'published',
    hostId: null,
    host: 'Enjora member',
    hostUsername: null,
    hostAvatarPath: null,
    icon: activityIcons[row.category] ?? 'study',
  }
}

export async function listPublicActivities({ limit = 24, offset = 0 } = {}) {
  const { data, error } = await requireSupabase().rpc('list_public_activities', {
    p_limit: limit,
    p_offset: offset,
  })

  if (error) {
    console.error('[listPublicActivities] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load public activities.')
  }

  return addActivityCoverUrls((data ?? []).map(mapPublicActivity))
}

export async function getPublicActivity(activityId) {
  const { data, error } = await requireSupabase().rpc('list_public_activities', {
    p_limit: 1,
    p_offset: 0,
    p_activity_id: activityId,
  })

  if (error) {
    console.error('[getPublicActivity] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load this activity.')
  }

  if (!data?.[0]) return null
  const [activity] = await addActivityCoverUrls([mapPublicActivity(data[0])])
  return activity
}

export async function listActivities({ offset = 0, limit = 24 } = {}) {
  const client = requireSupabase()
  let request = client
    .from('activities')
    .select(ACTIVITY_COLUMNS, { count: 'exact' })
    .eq('status', 'published')
    .gte('starts_at', new Date().toISOString())
    .eq('host.profile_visibility', true)
    .order('starts_at', { ascending: true })
    .range(offset, offset + limit - 1)

  const { data, error, count } = await request
  if (error) {
    console.error('[listActivities] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load activities.')
  }

  const activities = await addActivityCoverUrls(
    await addActivitySummaries(
      await addActivityCoverPaths((data ?? []).map(mapActivity)),
    ),
  )
  const totalCount = count ?? offset + activities.length

  return {
    activities,
    totalCount,
    hasMore: offset + activities.length < totalCount,
  }
}

export async function getActivity(activityId) {
  const { data, error } = await requireSupabase()
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .eq('id', activityId)
    .maybeSingle()

  if (error) {
    throwActivityError(error, 'Could not load this activity.', 'getActivity')
  }
  if (!data) return null

  const [activity] = await addActivityCoverUrls(
    await addActivitySummaries(
      await addActivityCoverPaths([mapActivity(data)]),
    ),
  )
  return activity
}

export async function listMyActivities(userId) {
  const { data, error } = await requireSupabase()
    .from('activities')
    .select(ACTIVITY_COLUMNS)
    .eq('host_id', userId)
    .order('starts_at', { ascending: false })
    .limit(100)

  if (error) {
    console.error('[listMyActivities] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load your activities.')
  }
  return addActivityCoverUrls(
    await addActivitySummaries(
      await addActivityCoverPaths(data.map(mapActivity)),
    ),
  )
}

export async function listJoinedActivities(userId) {
  const { data, error } = await requireSupabase()
    .from('activity_members')
    .select(`status, created_at, activity:activities!inner(${ACTIVITY_COLUMNS})`)
    .eq('user_id', userId)
    .in('status', ['pending', 'accepted'])
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    console.error('[listJoinedActivities] Supabase error:', error)
    if (
      error.code === 'PGRST205' &&
      error.message?.includes('activity_members')
    ) {
      throw new Error(
        `${error.message}. Review and apply the activity membership migrations before loading joined activities.`,
      )
    }
    throw new Error(error.message ?? 'Could not load your joined activities.')
  }

  const memberships = (data ?? []).filter((membership) => membership.activity)
  const activities = await addActivityCoverUrls(
    await addActivitySummaries(
      await addActivityCoverPaths(
        memberships.map((membership) => mapActivity(membership.activity)),
      ),
    ),
  )

  return activities.map((activity, index) => ({
    ...activity,
    membershipStatus: memberships[index].status,
    membershipCreatedAt: memberships[index].created_at,
  }))
}

function toActivityRow(input) {
  return {
    title: input.title.trim(),
    description: input.description.trim(),
    category: input.category,
    starts_at: new Date(`${input.date}T${input.time}`).toISOString(),
    duration_minutes: Number(input.durationMinutes),
    meeting_details: input.meetingDetails?.trim() || null,
    city: input.city.trim(),
    approximate_area: input.approximateArea.trim(),
    max_participants: Number(input.maxParticipants),
    activity_format: input.format,
    join_policy: input.joinPolicy,
    skill_level: input.skillLevel || null,
    status: 'published',
  }
}

export async function createActivity(input, hostId) {
  const { data, error } = await requireSupabase()
    .from('activities')
    .insert({ ...toActivityRow(input), host_id: hostId })
    .select(ACTIVITY_COLUMNS)
    .single()

  if (error) {
    // Surface the real Supabase error message so it reaches the UI
    console.error('[createActivity] Supabase error:', error)
    throw new Error(error.message ?? 'The activity could not be saved.')
  }
  return mapActivity(data)
}

export async function updateActivity(activityId, input) {
  const { data, error } = await requireSupabase()
    .from('activities')
    .update(toActivityRow(input))
    .eq('id', activityId)
    .select(ACTIVITY_COLUMNS)
    .single()

  if (error) {
    console.error('[updateActivity] Supabase error:', error)
    throw new Error(error.message ?? 'The activity could not be updated.')
  }
  return mapActivity(data)
}

export async function uploadActivityCover(activityId, file, previousPath) {
  validateActivityCoverFile(file)
  const extension = ACTIVITY_COVER_TYPES[file.type]

  const client = requireSupabase()
  const path = `${activityId}/${crypto.randomUUID()}.${extension}`
  const { error: uploadError } = await client.storage
    .from(ACTIVITY_COVER_BUCKET)
    .upload(path, file, {
      cacheControl: '3600',
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) throw uploadError

  const { data, error: updateError } = await client
    .from('activities')
    .update({ cover_image_path: path })
    .eq('id', activityId)
    .select('id')
    .maybeSingle()

  if (updateError || !data) {
    const { error: cleanupError } = await client.storage
      .from(ACTIVITY_COVER_BUCKET)
      .remove([path])
    const reason =
      updateError?.message ?? 'Activity not found or cover update was not allowed.'
    if (cleanupError) {
      throw new Error(
        `${reason} The uploaded image could not be removed: ${cleanupError.message}`,
      )
    }
    throw new Error(reason)
  }

  let cleanupWarning = ''
  if (previousPath && previousPath !== path) {
    const { error: cleanupError } = await client.storage
      .from(ACTIVITY_COVER_BUCKET)
      .remove([previousPath])
    if (cleanupError) {
      console.error('[uploadActivityCover] Previous cover cleanup failed:', cleanupError)
      cleanupWarning = `The new cover is saved, but the previous file could not be removed: ${cleanupError.message}`
    }
  }

  return { path, cleanupWarning }
}

export async function removeActivityCover(activityId, previousPath) {
  if (!previousPath) return { cleanupWarning: '' }

  const client = requireSupabase()
  const { data, error } = await client
    .from('activities')
    .update({ cover_image_path: null })
    .eq('id', activityId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Activity not found or cover removal was not allowed.')

  const { error: deleteError } = await client.storage
    .from(ACTIVITY_COVER_BUCKET)
    .remove([previousPath])

  if (deleteError) {
    console.error('[removeActivityCover] Storage cleanup failed:', deleteError)
    return {
      cleanupWarning: `The cover was removed from the activity, but its stored file could not be deleted: ${deleteError.message}`,
    }
  }
  return { cleanupWarning: '' }
}

export async function cancelActivity(activityId) {
  const { data, error } = await requireSupabase()
    .from('activities')
    .update({ status: 'cancelled' })
    .eq('id', activityId)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Activity not found or you are not its host.')
}

export async function getActivityMeetingDetails(activityId) {
  const { data, error } = await requireSupabase().rpc(
    'get_activity_meeting_details',
    { p_activity_id: activityId },
  )

  if (error) {
    throwActivityError(error, 'Could not load private meeting details.', 'get_activity_meeting_details')
  }
  return data
}

export async function listActivityMembers(activityId) {
  const { data, error } = await requireSupabase().rpc('list_activity_members', {
    p_activity_id: activityId,
  })

  if (error) {
    throwActivityError(error, 'Could not load activity members.', 'list_activity_members')
  }
  return data.map((member) => ({
    userId: member.user_id,
    fullName: member.full_name,
    username: member.username,
    avatarPath: member.avatar_path,
    status: member.status,
    requestedAt: member.requested_at,
    respondedAt: member.responded_at,
  }))
}

export async function getActivityChatContext(activityId) {
  const { data, error } = await requireSupabase().rpc(
    'get_activity_chat_context',
    { p_activity_id: activityId },
  )

  if (error) {
    throwActivityError(
      error,
      'Could not verify access to this activity chat.',
      'get_activity_chat_context',
    )
  }
  if (!data?.length) throw new Error('This activity chat is not available.')

  const first = data[0]
  return {
    id: first.activity_id,
    title: first.activity_title,
    hostId: first.host_id,
    hostName: first.host_name,
    participants: data.map((member) => ({
      id: member.participant_id,
      name: member.participant_name,
    })),
  }
}

export async function listActivityChatMessages(activityId) {
  const { data, error } = await requireSupabase()
    .from('activity_chat_messages')
    .select('id, activity_id, sender_id, message, created_at')
    .eq('activity_id', activityId)
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    throwActivityError(
      error,
      'Could not load activity chat messages.',
      'listActivityChatMessages',
    )
  }
  return (data ?? []).reverse()
}

export async function sendActivityChatMessage(activityId, message) {
  const client = requireSupabase()
  await getActivityChatContext(activityId)

  const { data, error } = await client
    .from('activity_chat_messages')
    .insert({ activity_id: activityId, message })
    .select('id, activity_id, sender_id, message, created_at')
    .single()

  if (error) {
    throwActivityError(
      error,
      'Could not send this message.',
      'sendActivityChatMessage',
    )
  }
  return data
}

export function subscribeToActivityChat(
  activityId,
  { onMessage, onMembershipChange, onStatus },
) {
  const chatChannel = requireSupabase()
    .channel(`activity-chat-${activityId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'activity_chat_messages',
        filter: `activity_id=eq.${activityId}`,
      },
      (payload) => onMessage(payload.new),
    )
    .subscribe(onStatus)

  const membershipChannel = requireSupabase()
    .channel(`activity-chat-membership-${activityId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'activity_members',
        filter: `activity_id=eq.${activityId}`,
      },
      (payload) => onMembershipChange(payload.new),
    )
    .subscribe()

  return () => {
    void requireSupabase().removeChannel(chatChannel)
    void requireSupabase().removeChannel(membershipChannel)
  }
}

export async function requestActivityJoin(activityId) {
  const { data, error } = await requireSupabase().rpc('request_activity_join', {
    p_activity_id: activityId,
  })

  if (error) {
    throwActivityError(error, 'Your activity request could not be sent.', 'request_activity_join')
  }
  return data
}

export async function leaveActivity(activityId) {
  const { error } = await requireSupabase().rpc('leave_activity', {
    p_activity_id: activityId,
  })

  if (error) {
    throwActivityError(error, 'Your activity membership could not be updated.', 'leave_activity')
  }
}

export async function respondToActivityRequest(activityId, userId, approve) {
  const { data, error } = await requireSupabase().rpc(
    'respond_to_activity_request',
    {
      p_activity_id: activityId,
      p_user_id: userId,
      p_approve: approve,
    },
  )

  if (error) {
    throwActivityError(error, 'The join request could not be updated.', 'respond_to_activity_request')
  }
  return data
}
