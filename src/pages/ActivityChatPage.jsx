import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, MessageCircle, Send } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  getActivityChatContext,
  listActivityChatMessages,
  sendActivityChatMessage,
  subscribeToActivityChat,
} from '../services/activityService.js'

const MAX_MESSAGE_LENGTH = 2000

function mergeMessages(current, incoming) {
  const messages = new Map(current.map((message) => [message.id, message]))
  for (const message of incoming) messages.set(message.id, message)
  return [...messages.values()].sort(
    (left, right) =>
      new Date(left.created_at).getTime() - new Date(right.created_at).getTime(),
  )
}

function formatMessageTime(value) {
  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function ActivityChatPage() {
  const { id } = useParams()
  const { user } = useAuth()
  return (
    <ActivityChatSession
      id={id}
      key={`${id}:${user?.id ?? ''}`}
      user={user}
    />
  )
}

function ActivityChatSession({ id, user }) {
  const [context, setContext] = useState(null)
  const [messages, setMessages] = useState([])
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [accessRevoked, setAccessRevoked] = useState(false)
  const [realtimeError, setRealtimeError] = useState('')
  const messageListRef = useRef(null)

  useEffect(() => {
    let active = true
    let accessWasRevoked = false
    let unsubscribe
    const stopSubscriptions = () => {
      if (!unsubscribe) return
      unsubscribe()
      unsubscribe = null
    }

    unsubscribe = subscribeToActivityChat(id, {
      onMessage: (newMessage) => {
        if (active && !accessWasRevoked) {
          setMessages((current) => mergeMessages(current, [newMessage]))
        }
      },
      onMembershipChange: (membership) => {
        if (
          active &&
          membership.user_id === user?.id &&
          membership.status !== 'accepted'
        ) {
          accessWasRevoked = true
          stopSubscriptions()
          setContext(null)
          setMessages([])
          setAccessRevoked(true)
        }
      },
      onStatus: (status, channelError) => {
        if (
          active &&
          (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')
        ) {
          setRealtimeError(
            channelError?.message ??
              'Live updates are unavailable. Try reloading the chat.',
          )
        } else if (active && status === 'SUBSCRIBED') {
          setRealtimeError('')
        }
      },
    })

    async function loadChat() {
      try {
        const chatContext = await getActivityChatContext(id)
        if (!active || accessWasRevoked) return
        setContext(chatContext)

        const chatMessages = await listActivityChatMessages(id)
        if (active && !accessWasRevoked) {
          setMessages((current) => mergeMessages(current, chatMessages))
        }
      } catch (requestError) {
        if (active && !accessWasRevoked) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : 'Could not load this activity chat.',
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadChat()
    return () => {
      active = false
      stopSubscriptions()
    }
  }, [id, user?.id])

  useEffect(() => {
    const messageList = messageListRef.current
    if (messageList) messageList.scrollTop = messageList.scrollHeight
  }, [messages])

  async function handleSubmit(event) {
    event.preventDefault()
    const trimmedMessage = message.trim()
    if (!trimmedMessage || trimmedMessage.length > MAX_MESSAGE_LENGTH || sending) {
      return
    }

    setSending(true)
    setError('')
    try {
      const newMessage = await sendActivityChatMessage(id, trimmedMessage)
      setMessages((current) => mergeMessages(current, [newMessage]))
      setMessage('')
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not send this message.',
      )
    } finally {
      setSending(false)
    }
  }

  const participantNames = new Map(
    (context?.participants ?? []).map((participant) => [
      participant.id,
      participant.name,
    ]),
  )

  return (
    <main className="feature-page activity-chat-page">
      <div className="feature-container">
        <Link className="back-link" to={`/activity/${id}`}>
          <ArrowLeft size={17} aria-hidden="true" />
          Back to activity
        </Link>

        <section className="activity-chat-card" aria-label="Activity group chat">
          <header className="activity-chat-header">
            <span className="activity-chat-icon" aria-hidden="true">
              <MessageCircle size={20} />
            </span>
            <div>
              <p className="eyebrow">Activity group chat</p>
              <h1>{context?.title ?? (loading ? 'Loading chat…' : 'Activity chat')}</h1>
              {context && (
                <p>
                  Hosted by {context.hostName} · {context.participants.length}{' '}
                  {context.participants.length === 1 ? 'member' : 'members'}
                </p>
              )}
            </div>
          </header>

          {loading ? (
            <div className="activity-chat-loading" role="status">
              Loading messages…
            </div>
          ) : accessRevoked ? (
            <section className="activity-chat-state" role="alert">
              <h2>Chat access has ended</h2>
              <p>You need accepted membership to read or send messages here.</p>
              <Link className="button button-light" to={`/activity/${id}`}>
                Return to activity
              </Link>
            </section>
          ) : error && !context ? (
            <section className="activity-chat-state" role="alert">
              <h2>This chat is unavailable</h2>
              <p>{error}</p>
              <Link className="button button-light" to={`/activity/${id}`}>
                Return to activity
              </Link>
            </section>
          ) : (
            <>
              {realtimeError && (
                <p className="form-feedback form-feedback-error" role="alert">
                  {realtimeError}
                </p>
              )}
              <div
                className="activity-chat-messages"
                ref={messageListRef}
                aria-live="polite"
                aria-label="Chat messages"
              >
                {messages.length === 0 ? (
                  <div className="activity-chat-empty">
                    <MessageCircle size={25} aria-hidden="true" />
                    <h2>No messages yet</h2>
                    <p>Start the conversation with your activity group.</p>
                  </div>
                ) : (
                  messages.map((chatMessage) => (
                    <article
                      className={[
                        'activity-chat-message',
                        chatMessage.sender_id === user?.id
                          ? 'activity-chat-message--own'
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      key={chatMessage.id}
                    >
                      <div className="activity-chat-message-heading">
                        <strong>
                          {chatMessage.sender_id === context.hostId
                            ? `${context.hostName} · Host`
                            : participantNames.get(chatMessage.sender_id) ??
                              'Activity member'}
                        </strong>
                        <time dateTime={chatMessage.created_at}>
                          {formatMessageTime(chatMessage.created_at)}
                        </time>
                      </div>
                      <p>{chatMessage.message}</p>
                    </article>
                  ))
                )}
              </div>

              {error && (
                <p className="form-feedback form-feedback-error" role="alert">
                  {error}
                </p>
              )}
              <form className="activity-chat-form" onSubmit={handleSubmit}>
                <label className="visually-hidden" htmlFor="activity-chat-message">
                  Write a message
                </label>
                <textarea
                  id="activity-chat-message"
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={(event) => setMessage(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      event.currentTarget.form?.requestSubmit()
                    }
                  }}
                  placeholder="Write a message…"
                  rows={2}
                  value={message}
                />
                <div className="activity-chat-form-footer">
                  <small>{message.length}/{MAX_MESSAGE_LENGTH}</small>
                  <button
                    className="button button-dark"
                    disabled={sending || !message.trim()}
                    type="submit"
                  >
                    <Send size={15} aria-hidden="true" />
                    {sending ? 'Sending…' : 'Send'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

export default ActivityChatPage
