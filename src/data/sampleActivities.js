const sampleActivities = [
  {
    id: 'coffee-walk',
    title: 'Coffee, then a wander',
    description:
      'Grab a good cup, then take the long way through the neighborhood. Easy pace, no agenda.',
    category: 'Coffee',
    city: 'Portland',
    area: 'Central Eastside',
    dayOffset: 1,
    startTime: '10:30 AM',
    duration: '90 minutes',
    host: 'Maya R.',
    participants: 2,
    maxParticipants: 4,
    skillLevel: 'All levels',
    icon: 'coffee',
  },
  {
    id: 'badminton-doubles',
    title: 'A few relaxed badminton games',
    description:
      'Casual doubles for anyone who wants to move around and laugh at their serves.',
    category: 'Sports',
    city: 'Portland',
    area: 'Laurelhurst',
    dayOffset: 3,
    startTime: '5:30 PM',
    duration: '2 hours',
    host: 'Jordan K.',
    participants: 2,
    maxParticipants: 4,
    skillLevel: 'Beginner friendly',
    icon: 'sports',
  },
  {
    id: 'quiet-study-hour',
    title: 'A quiet study hour, together',
    description:
      'Bring whatever you are working on. We will take a short coffee break halfway through.',
    category: 'Study',
    city: 'Portland',
    area: 'Downtown',
    dayOffset: 4,
    startTime: '2:00 PM',
    duration: '90 minutes',
    host: 'Sam T.',
    participants: 1,
    maxParticipants: 3,
    skillLevel: 'All levels',
    icon: 'study',
  },
  {
    id: 'movie-night',
    title: 'Indie film and a post-movie chat',
    description:
      'Catch a thoughtful film, then compare notes over a snack nearby.',
    category: 'Movies',
    city: 'Portland',
    area: 'Northwest District',
    dayOffset: 5,
    startTime: '7:00 PM',
    duration: '2.5 hours',
    host: 'Alex P.',
    participants: 3,
    maxParticipants: 5,
    skillLevel: 'All levels',
    icon: 'movies',
  },
  {
    id: 'photo-walk',
    title: 'Golden-hour photo walk',
    description:
      'A slow walk to notice good light and interesting little details. Any camera—or phone—is welcome.',
    category: 'Photography',
    city: 'Portland',
    area: 'Waterfront',
    dayOffset: 6,
    startTime: '5:00 PM',
    duration: '75 minutes',
    host: 'Riley W.',
    participants: 2,
    maxParticipants: 4,
    skillLevel: 'All levels',
    icon: 'photography',
  },
  {
    id: 'live-music',
    title: 'Find a little live music',
    description:
      'Check out a local set and see where the evening takes us. Meet-up details stay approximate in this preview.',
    category: 'Music',
    city: 'Portland',
    area: 'Central Portland',
    dayOffset: 7,
    startTime: '8:00 PM',
    duration: '2 hours',
    host: 'Taylor N.',
    participants: 2,
    maxParticipants: 5,
    skillLevel: 'All levels',
    icon: 'music',
  },
]

export const activityCategories = [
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

export function getSampleActivityDate(dayOffset) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + dayOffset)
  return date
}

export function getSampleActivity(id) {
  return sampleActivities.find((activity) => activity.id === id)
}

export default sampleActivities
