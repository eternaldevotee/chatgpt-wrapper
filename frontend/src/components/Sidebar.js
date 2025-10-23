import React from 'react';
import { Plus, Trash2, MessageSquare, X } from 'lucide-react';

const Sidebar = ({ 
  isOpen, 
  conversations, 
  onNewChat, 
  onSelectConversation, 
  onDeleteConversation,
  onToggle 
}) => {
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now - date);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return 'Today';
    if (diffDays === 2) return 'Yesterday';
    if (diffDays <= 7) return `${diffDays - 1} days ago`;
    return date.toLocaleDateString();
  };

  return (
    <>
      {isOpen && (
        <div className="sidebar-overlay" onClick={onToggle} />
      )}
      <div className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-header">
          <button className="new-chat-button" onClick={onNewChat}>
            <Plus size={20} />
            New Chat
          </button>
          <button className="close-sidebar" onClick={onToggle}>
            <X size={20} />
          </button>
        </div>
        
        <div className="sidebar-content">
          <div className="conversations-section">
            <h3>Recent Conversations</h3>
            <div className="conversations-list">
              {conversations.length === 0 ? (
                <p className="no-conversations">No conversations yet</p>
              ) : (
                conversations
                  .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
                  .map((conversation) => (
                    <div
                      key={conversation.id}
                      className="conversation-item"
                      onClick={() => onSelectConversation(conversation.id)}
                    >
                      <div className="conversation-content">
                        <div className="conversation-title">
                          <MessageSquare size={16} />
                          <span>{conversation.title}</span>
                        </div>
                        <div className="conversation-date">
                          {formatDate(conversation.updated_at)}
                        </div>
                      </div>
                      <button
                        className="delete-conversation"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteConversation(conversation.id);
                        }}
                        title="Delete conversation"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
