import { useState, useRef, useEffect } from 'react';
import FileUpload from './components/FileUpload.jsx';
import ChatMessage from './components/ChatMessage.jsx';
import ChatInput from './components/ChatInput.jsx';
import styles from './App.module.css';

export default function App() {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: '👋 Welcome to Document Chat! Upload one or more PDF documents above, then ask me anything about them.',
    },
  ]);
  const [isAsking, setIsAsking] = useState(false);
  const bottomRef = useRef(null);

  // Auto-scroll to the latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const addMessage = (role, content) => {
    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role, content },
    ]);
  };

  const handleAsk = async (question) => {
    if (!question.trim() || isAsking) return;

    addMessage('user', question);
    setIsAsking(true);

    try {
      const res = await fetch('/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
      });

      const data = await res.json();

      if (!res.ok) {
        addMessage('error', data.error || 'Something went wrong. Please try again.');
      } else {
        addMessage('assistant', data.answer);
      }
    } catch {
      addMessage('error', 'Network error — is the backend running?');
    } finally {
      setIsAsking(false);
    }
  };

  return (
    <div className={styles.layout}>
      {/* Sidebar */}
      <aside className={styles.sidebar}>
        <div className={styles.logo}>
          <span className={styles.logoIcon}>🔍</span>
          <span className={styles.logoText}>RAG Chat</span>
        </div>
        <p className={styles.sidebarDesc}>
          Upload PDF documents and ask questions powered by a local LLM.
        </p>
        <FileUpload />
      </aside>

      {/* Main chat area */}
      <main className={styles.main}>
        <div className={styles.messageList}>
          {messages.map((msg) => (
            <ChatMessage key={msg.id} role={msg.role} content={msg.content} />
          ))}
          {isAsking && (
            <ChatMessage role="assistant" content="" isLoading />
          )}
          <div ref={bottomRef} />
        </div>

        <ChatInput onSubmit={handleAsk} disabled={isAsking} />
      </main>
    </div>
  );
}
