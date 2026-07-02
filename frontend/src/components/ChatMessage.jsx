import styles from './ChatMessage.module.css';

export default function ChatMessage({ role, content, isLoading = false }) {
  const isUser      = role === 'user';
  const isError     = role === 'error';
  const isAssistant = role === 'assistant';

  return (
    <div className={`${styles.wrapper} ${isUser ? styles.userWrapper : styles.assistantWrapper}`}>
      {/* Avatar */}
      <div className={`${styles.avatar} ${isUser ? styles.userAvatar : isError ? styles.errorAvatar : styles.assistantAvatar}`}
           aria-hidden="true">
        {isUser ? '👤' : isError ? '⚠️' : '🤖'}
      </div>

      {/* Bubble */}
      <div className={`${styles.bubble} ${isUser ? styles.userBubble : isError ? styles.errorBubble : styles.assistantBubble}`}>
        {isLoading ? (
          <span className={styles.typingIndicator} aria-label="Thinking…">
            <span /><span /><span />
          </span>
        ) : (
          <p className={styles.content}>{content}</p>
        )}
      </div>
    </div>
  );
}
