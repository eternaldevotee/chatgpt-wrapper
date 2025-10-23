import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { Send, Plus, Trash2, MessageSquare } from 'lucide-react';
import MessageComponent from './components/MessageComponent';
import Sidebar from './components/Sidebar';
import './App.css';

const API_BASE_URL = process.env.REACT_APP_API_URL || '/api';

function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [conversations, setConversations] = useState([]);
  const [currentConversationId, setCurrentConversationId] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/conversations`);
      setConversations(response.data);
    } catch (error) {
      console.error('Error loading conversations:', error);
    }
  };

  const startNewConversation = () => {
    setMessages([]);
    setCurrentConversationId(null);
    setInput('');
    inputRef.current?.focus();
  };

  const loadConversation = async (conversationId) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/conversations/${conversationId}`);
      setMessages(response.data.messages);
      setCurrentConversationId(conversationId);
      setSidebarOpen(false);
    } catch (error) {
      console.error('Error loading conversation:', error);
    }
  };

  const deleteConversation = async (conversationId) => {
    try {
      await axios.delete(`${API_BASE_URL}/conversations/${conversationId}`);
      loadConversations();
      if (currentConversationId === conversationId) {
        startNewConversation();
      }
    } catch (error) {
      console.error('Error deleting conversation:', error);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = { role: 'user', content: input };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await axios.post(`${API_BASE_URL}/chat/stream`, {
        message: input,
        conversation_id: currentConversationId,
        model: 'gpt-3.5-turbo'
      }, {
        responseType: 'stream'
      });

      let assistantMessage = '';
      const reader = response.data.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.content) {
                assistantMessage += data.content;
                setMessages([...newMessages, { role: 'assistant', content: assistantMessage }]);
              }
              if (data.conversation_id) {
                setCurrentConversationId(data.conversation_id);
              }
            } catch (e) {
              // Ignore parsing errors
            }
          }
        }
      }

      loadConversations();
    } catch (error) {
      console.error('Error sending message:', error);
      setMessages([...newMessages, { 
        role: 'assistant', 
        content: 'Sorry, I encountered an error. Please try again.' 
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="app">
      <Sidebar
        isOpen={sidebarOpen}
        conversations={conversations}
        onNewChat={startNewConversation}
        onSelectConversation={loadConversation}
        onDeleteConversation={deleteConversation}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
      />
      
      <div className="main-content">
        <div className="chat-header">
          <button 
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            <MessageSquare size={20} />
          </button>
          <h1>ChatGPT Wrapper</h1>
          <button 
            className="new-chat-btn"
            onClick={startNewConversation}
            title="New Chat"
          >
            <Plus size={20} />
          </button>
        </div>

        <div className="chat-container">
          {messages.length === 0 ? (
            <div className="welcome-screen">
              <h2>Welcome to ChatGPT Wrapper</h2>
              <p>Start a conversation by typing a message below.</p>
              <div className="example-prompts">
                <button 
                  className="example-prompt"
                  onClick={() => setInput("Explain quantum computing in simple terms")}
                >
                  Explain quantum computing in simple terms
                </button>
                <button 
                  className="example-prompt"
                  onClick={() => setInput("Write a Python function to sort a list")}
                >
                  Write a Python function to sort a list
                </button>
                <button 
                  className="example-prompt"
                  onClick={() => setInput("What are the benefits of renewable energy?")}
                >
                  What are the benefits of renewable energy?
                </button>
              </div>
            </div>
          ) : (
            <div className="messages">
              {messages.map((message, index) => (
                <MessageComponent key={index} message={message} />
              ))}
              {isLoading && (
                <div className="message assistant-message">
                  <div className="message-content">
                    <div className="typing-indicator">
                      <span>●</span>
                      <span>●</span>
                      <span>●</span>
                    </div>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="input-container">
          <div className="input-wrapper">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Message ChatGPT..."
              rows="1"
              disabled={isLoading}
            />
            <button 
              className="send-button"
              onClick={sendMessage}
              disabled={!input.trim() || isLoading}
            >
              <Send size={20} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
