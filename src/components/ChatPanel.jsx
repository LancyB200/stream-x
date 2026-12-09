import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArrowDown, Ban, Hourglass, Pin, PinOff, Send, Settings2, Smile, Timer, Trash2,
} from "lucide-react";
import { CHAT_MAX_LENGTH } from "../lib/constants";
import { formatClock } from "../lib/format";

const QUICK_EMOJI = ["😂", "❤️", "🔥", "👏", "😮", "😢", "🎉", "👍", "💯", "🙌", "😎", "🤔"];
const SLOW_OPTIONS = [0, 5, 10, 30, 60];


function hueFor(name = "") {
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash % 360;
}


// Splits text so @mentions can be highlighted.
function renderText(text, me) {
  return text.split(/(@[A-Za-z0-9_]{3,30})/g).map((part, i) => {
    if (!part.startsWith("@")) return part;
    const isMe = me && part.slice(1).toLowerCase() === me.toLowerCase();
    return <span key={i} className={isMe ? "mention me" : "mention"}>{part}</span>;
  });
}


/**
 * Live chat shared by the viewer page and the studio.
 * onSend(text) and onModerate(event, payload) return promises resolving to { ok, message }.
 */
function ChatPanel({
  messages,
  onSend,
  disabled = false,
  canChat = true,
  subtitle,
  chatName,
  pinnedMessage = null,
  slowMode = 0,
  canModerate = false,
  onModerate,
  className = "",
}) {

  const location = useLocation();

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [stickToBottom, setStickToBottom] = useState(true);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const listRef = useRef(null);
  const inputRef = useRef(null);


  useEffect(() => {
    const list = listRef.current;
    if (list && stickToBottom) list.scrollTop = list.scrollHeight;
  }, [messages, stickToBottom]);


  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);


  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(""), 4000);
    return () => clearTimeout(timer);
  }, [error]);


  const handleScroll = () => {
    const list = listRef.current;
    if (!list) return;
    setStickToBottom(list.scrollHeight - list.scrollTop - list.clientHeight < 40);
  };


  const handleSubmit = async (e) => {

    e.preventDefault();

    const value = text.trim();

    if (!value || sending || disabled || cooldown > 0) return;

    setSending(true);
    setError("");

    const result = await onSend(value);

    setSending(false);

    if (result?.ok) {
      setText("");
      setStickToBottom(true);
      setShowEmoji(false);
      if (slowMode > 0 && !canModerate) setCooldown(slowMode);
    } else {
      setError(result?.message || "Message could not be sent.");
      if (result?.retryAfter) setCooldown(result.retryAfter);
    }

    inputRef.current?.focus();

  };


  const moderate = async (event, payload) => {
    if (!onModerate) return;
    const result = await onModerate(event, payload);
    if (!result?.ok) setError(result?.message || "Action failed.");
  };


  const addEmoji = (emoji) => {
    setText((t) => (t + emoji).slice(0, CHAT_MAX_LENGTH));
    inputRef.current?.focus();
  };


  const mentionUser = (name) => {
    setText((t) => `${t}${t && !t.endsWith(" ") ? " " : ""}@${name} `.slice(0, CHAT_MAX_LENGTH));
    inputRef.current?.focus();
  };


  return (
    <aside className={`chat ${className}`}>

      <div className="chat-head">
        <div>
          <h2>Live chat</h2>
          {subtitle && <span>{subtitle}</span>}
        </div>
        <div className="chat-head-tools">
          {slowMode > 0 && (
            <span className="chip chip-warn" title="Slow mode">
              <Hourglass size={12} /> {slowMode}s
            </span>
          )}
          {canModerate && (
            <button
              type="button"
              className={`icon-btn ${showSettings ? "active" : ""}`}
              onClick={() => setShowSettings(!showSettings)}
              aria-label="Chat settings"
              title="Chat settings"
            >
              <Settings2 size={17} />
            </button>
          )}
        </div>
      </div>


      {canModerate && showSettings && (
        <div className="chat-settings">
          <label>
            Slow mode
            <select
              value={slowMode}
              onChange={(e) => moderate("mod:slow", { seconds: Number(e.target.value) })}
            >
              {SLOW_OPTIONS.map((s) => (
                <option key={s} value={s}>{s === 0 ? "Off" : `${s} seconds`}</option>
              ))}
            </select>
          </label>
          <small>Hover a message to delete it, pin it, or time out / ban its author.</small>
        </div>
      )}


      {pinnedMessage && (
        <div className="chat-pinned">
          <Pin size={14} />
          <p>{pinnedMessage}</p>
          {canModerate && (
            <button
              type="button"
              className="icon-btn"
              onClick={() => moderate("mod:pin", { text: null })}
              aria-label="Unpin message"
              title="Unpin"
            >
              <PinOff size={14} />
            </button>
          )}
        </div>
      )}


      <div className="chat-list" ref={listRef} onScroll={handleScroll} aria-live="polite">

        {messages.length === 0 && (
          <p className="chat-empty">Welcome to the chat! Say hello 👋</p>
        )}

        {messages.map((msg) => {

          if (msg.type === "notice") {
            return <div key={msg.id} className="chat-notice">{msg.text}</div>;
          }

          const isMine = chatName && msg.user === chatName;
          const mentionsMe = chatName && !isMine &&
            msg.text.toLowerCase().includes(`@${chatName.toLowerCase()}`);
          const canActOnUser = canModerate && !msg.isCreator && msg.userId;

          return (
            <div key={msg.id} className={`chat-msg ${mentionsMe ? "mentioned" : ""}`}>

              <time>{formatClock(msg.createdAt)}</time>

              <span className="chat-msg-body">
                {msg.isCreator && <span className="role-badge" title="Creator">HOST</span>}
                <button
                  type="button"
                  className="chat-user"
                  style={{ color: msg.isCreator ? undefined : `hsl(${hueFor(msg.user)} 85% 70%)` }}
                  onClick={() => canChat && !isMine && mentionUser(msg.user)}
                  title={canChat && !isMine ? `Mention ${msg.user}` : msg.user}
                >
                  {msg.user}
                </button>
                <span className="chat-colon">:</span> {renderText(msg.text, chatName)}
              </span>

              {canModerate && typeof msg.id === "number" && (
                <span className="chat-msg-actions">
                  <button type="button" onClick={() => moderate("mod:pin", { text: `${msg.user}: ${msg.text}` })} title="Pin message">
                    <Pin size={13} />
                  </button>
                  <button type="button" onClick={() => moderate("mod:delete", { messageId: msg.id })} title="Delete message">
                    <Trash2 size={13} />
                  </button>
                  {canActOnUser && (
                    <>
                      <button type="button" onClick={() => moderate("mod:timeout", { userId: msg.userId, minutes: 10 })} title="Time out 10 minutes">
                        <Timer size={13} />
                      </button>
                      <button type="button" className="danger" onClick={() => moderate("mod:ban", { userId: msg.userId })} title="Ban from chat">
                        <Ban size={13} />
                      </button>
                    </>
                  )}
                </span>
              )}

            </div>
          );

        })}

      </div>


      {!stickToBottom && (
        <button type="button" className="chat-jump" onClick={() => setStickToBottom(true)}>
          <ArrowDown size={13} /> New messages
        </button>
      )}


      {error && <div className="chat-error" role="alert">{error}</div>}


      {canChat ? (
        <form className="chat-compose" onSubmit={handleSubmit}>

          {showEmoji && (
            <div className="emoji-pop" role="listbox" aria-label="Emoji">
              {QUICK_EMOJI.map((emoji) => (
                <button type="button" key={emoji} onClick={() => addEmoji(emoji)}>{emoji}</button>
              ))}
            </div>
          )}

          <div className="chat-input">
            <input
              ref={inputRef}
              type="text"
              placeholder={
                disabled ? "Chat is unavailable"
                  : cooldown > 0 ? `Slow mode — wait ${cooldown}s`
                    : "Send a message"
              }
              value={text}
              maxLength={CHAT_MAX_LENGTH}
              disabled={disabled}
              onChange={(e) => setText(e.target.value)}
              aria-label="Chat message"
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowEmoji(!showEmoji)}
              disabled={disabled}
              aria-label="Emoji"
            >
              <Smile size={18} />
            </button>
          </div>

          <div className="chat-compose-foot">
            <small>
              {chatName ? <>Chatting as <strong>{chatName}</strong></> : ""}
              {text.length > CHAT_MAX_LENGTH - 50 && <> · {CHAT_MAX_LENGTH - text.length} left</>}
            </small>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={disabled || sending || !text.trim() || cooldown > 0}
            >
              {cooldown > 0 ? `${cooldown}s` : <><Send size={14} /> Chat</>}
            </button>
          </div>

        </form>
      ) : (
        <div className="chat-login">
          <p>Join the conversation</p>
          <Link
            to="/login"
            state={{ from: location.pathname }}
            className="btn btn-primary btn-block"
          >
            Log in to chat
          </Link>
        </div>
      )}

    </aside>
  );

}

export default ChatPanel;
