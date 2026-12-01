import { supabaseClient } from '../lib/supabaseClient.js'

const SETTINGS_COLUMNS =
  'user_id, theme, notify_join_requests, notify_membership_updates, notify_activity_updates'
const NOTIFICATION_COLUMNS =
  'id, type, title, body, activity_id, read_at, created_at'

function requireSupabase() {
  if (!supabaseClient) {
    throw new Error(
      'Supabase is not configured. Add the project URL and publishable key.',
    )
  }
  return supabaseClient
}

export async function getMySettings(userId) {
  const { data, error } = await requireSupabase()
    .from('user_settings')
    .select(SETTINGS_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle()

  if (error) {
    console.error('[getMySettings] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load your settings.')
  }
  return data
}

export async function saveMySettings(userId, settings) {
  const { data, error } = await requireSupabase()
    .from('user_settings')
    .upsert(
      {
        user_id: userId,
        theme: settings.theme,
        notify_join_requests: settings.notifyJoinRequests,
        notify_membership_updates: settings.notifyMembershipUpdates,
        notify_activity_updates: settings.notifyActivityUpdates,
      },
      { onConflict: 'user_id' },
    )
    .select(SETTINGS_COLUMNS)
    .single()

  if (error) {
    console.error('[saveMySettings] Supabase error:', error)
    throw new Error(error.message ?? 'Could not save your settings.')
  }
  return data
}

export async function listMyNotifications(userId) {
  const { data, error } = await requireSupabase()
    .from('user_notifications')
    .select(NOTIFICATION_COLUMNS)
    .eq('recipient_id', userId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('[listMyNotifications] Supabase error:', error)
    throw new Error(error.message ?? 'Could not load your notifications.')
  }
  return data ?? []
}

export async function markNotificationRead(userId, notificationId) {
  const { data, error } = await requireSupabase()
    .from('user_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('recipient_id', userId)
    .is('read_at', null)
    .select('id, read_at')
    .maybeSingle()

  if (error) {
    console.error('[markNotificationRead] Supabase error:', error)
    throw new Error(error.message ?? 'Could not mark the notification as read.')
  }
  return data
}

export async function markAllNotificationsRead(userId) {
  const { data, error } = await requireSupabase()
    .from('user_notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .is('read_at', null)
    .select('id')

  if (error) {
    console.error('[markAllNotificationsRead] Supabase error:', error)
    throw new Error(error.message ?? 'Could not mark notifications as read.')
  }
  return data ?? []
}
