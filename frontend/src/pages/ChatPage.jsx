import { useEffect, useState } from 'react';
import { api, pollJob } from '../api/client';
import { useAuth } from '../context/AuthContext';

const QUICK_PROMPTS = [
  'Build my warm-up sets',
  'Suggest a high-protein meal',
  'Adjust workout for my goals',
];

export default function ChatPage() {
  const { profile } = useAuth();
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const formatMsgContent = (content) => {
    if (typeof content === 'string') return content;
    if (content && typeof content === 'object') {
      return content.text || JSON.stringify(content, null, 2);
    }
    return String(content ?? '');
  };

  const selectConversation = (conv) => {
    setActiveConvId(conv.id);
    setMessages(
      (conv.messages || []).map((m) => ({
        role: m.role,
        content: formatMsgContent(m.content),
      }))
    );
  };

  const loadConversations = async () => {
    try {
      const list = await api.getConversations();
      setConversations(list);
      if (!activeConvId && list.length > 0) {
        selectConversation(list[0]);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadConversations();
  }, []);

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setError('');
    setStatus('');
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;

    setError('');
    setSending(true);
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', content: text }]);
    setStatus('Queueing AI request...');

    try {
      const queued = await api.sendChat(text, activeConvId);
      if (queued.conversation_id) {
        setActiveConvId(queued.conversation_id);
      }

      const job = await pollJob(queued.job_id, (j) => {
        setStatus(`AI status: ${j.status}...`);
      });

      if (job.status === 'failed') {
        setStatus('');
        setError(job.error || 'AI chat failed.');
      } else {
        const reply = formatMsgContent(job.result);
        setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
        setStatus('');
        await loadConversations();
      }
    } catch (err) {
      setStatus('');
      setError(err.message || 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const profileLine = [
    profile?.age ? `${profile.age} yrs` : null,
    profile?.weight_kg ? `${profile.weight_kg} kg` : null,
    profile?.dietary_preference || null,
    profile?.injuries?.length ? `Injuries: ${profile.injuries.join(', ')}` : 'No injuries',
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-page-margin py-8 sm:py-section flex flex-col gap-gutter-md sm:gap-gutter-lg">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            AI Fitness Chat
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-1">
            Chat with Gymmind AI for training plans, recovery, and personalized nutrition advice.
          </p>
        </div>
        <button
          type="button"
          onClick={startNewChat}
          className="inline-flex items-center gap-gutter-sm px-4 py-2.5 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 self-start sm:self-auto"
        >
          <span className="material-symbols-outlined text-title-md" aria-hidden="true">add</span>
          <span>New Chat</span>
        </button>
      </div>

      {error && (
        <div className="rounded-md bg-error-container/70 border border-error/40 px-4 py-3 font-body text-body-sm text-on-error-container">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Left: Conversations List */}
        <aside className="lg:col-span-4 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between px-2 py-1">
            <h2 className="font-title text-title-md text-on-surface">Conversations</h2>
            <span className="font-metric text-label-md text-on-surface-variant tabular-nums">
              {conversations.length}
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm max-h-36 lg:max-h-[340px] overflow-y-auto dark-scroll">
            {conversations.length === 0 ? (
              <p className="px-2 font-body text-body-sm text-on-surface-variant">
                No conversations yet. Start chatting on the right.
              </p>
            ) : (
              conversations.map((c) => {
                const firstMsg = c.messages?.[0]?.content;
                const preview = typeof firstMsg === 'string' ? firstMsg : 'Conversation';
                const active = activeConvId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectConversation(c)}
                    className={`text-left p-3 rounded-md border flex flex-col gap-1 transition-colors duration-state-change ${
                      active
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-surface-container border-outline-variant hover:border-outline text-on-surface'
                    }`}
                  >
                    <span className="font-label text-label-lg truncate">{preview}</span>
                    <span
                      className={`font-body text-body-sm ${
                        active ? 'text-on-primary/85' : 'text-on-surface-variant'
                      }`}
                    >
                      {(c.messages || []).length} messages
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="mt-auto pt-4 border-t border-outline-variant px-2">
            <span className="font-label text-label-md uppercase text-on-surface-variant block mb-1">
              Athlete Context Loaded
            </span>
            <p className="font-body text-body-sm text-on-surface-variant">
              {profileLine || 'Profile synced'}
            </p>
          </div>
        </aside>

        {/* Right: Chat Transcript & Input Bar */}
        <section className="lg:col-span-8 bg-surface-container-low border border-outline-variant rounded-lg flex flex-col min-h-[420px] sm:min-h-[540px]">
          <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">Gymmind AI Coach</h2>
            </div>
            <span className="font-body text-body-sm text-on-surface-variant">
              {profile?.fitness_goals?.[0] ? `Goal: ${profile.fitness_goals[0]}` : 'Profile Synced'}
            </span>
          </div>

          <div className="flex-1 p-4 sm:p-gutter-lg flex flex-col gap-gutter-md overflow-y-auto max-h-[52vh] sm:max-h-[440px] dark-scroll">
            {messages.length === 0 ? (
              <div className="self-start max-w-2xl bg-surface-container border border-outline-variant rounded-lg p-gutter-md">
                <p className="font-body text-body-md text-on-surface">
                  Hi! Ask me anything about workouts, progressive overload, recovery, or nutrition. My answers are tailored to your weight, goals, health problems, and limitations.
                </p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={
                    m.role === 'user'
                      ? 'self-end max-w-lg bg-primary-container border border-primary/40 text-on-primary-container rounded-lg px-4 py-3'
                      : 'self-start max-w-2xl bg-surface-container border border-outline-variant rounded-lg px-4 py-3 text-on-surface'
                  }
                >
                  <p className="font-body text-body-md whitespace-pre-wrap leading-relaxed">{m.content}</p>
                </div>
              ))
            )}
          </div>

          {/* Quick Prompts + Dark Input Bar */}
          <div className="p-gutter-md border-t border-outline-variant flex flex-col gap-gutter-sm bg-surface-container-lowest rounded-b-lg">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              {QUICK_PROMPTS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setInput(chip)}
                  className="px-3 py-1 rounded-full bg-surface-container border border-outline-variant font-label text-label-md text-on-surface-variant hover:text-on-surface transition-colors"
                >
                  {chip}
                </button>
              ))}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-gutter-sm">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Gymmind AI about workouts, form, or nutrition..."
                required
                className="min-w-0 flex-1 rounded bg-surface-container border border-outline-variant px-3.5 sm:px-4 py-2.5 sm:py-3 text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending}
                className="px-5 py-3 rounded bg-primary text-on-primary font-label text-label-lg hover:opacity-90 disabled:opacity-60 shrink-0"
              >
                {sending ? 'Sending...' : 'Send'}
              </button>
            </form>
            {status && <div className="font-body text-body-sm text-on-surface-variant">{status}</div>}
          </div>
        </section>
      </div>
    </main>
  );
}
