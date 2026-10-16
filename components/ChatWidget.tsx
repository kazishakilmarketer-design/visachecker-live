import React, { useState, useEffect, useRef } from 'react';
import { MessageSquare, Send, X, User as UserIcon, Shield } from 'lucide-react';
import { ChatMessage, ChatSession, UserRole } from '../types';
import { chatService } from '../services/chatService';

interface ChatWidgetProps {
  currentUser: { id: string; email: string; role: UserRole };
  targetSessionId?: string; // For admin to target a specific user
}

const ChatWidget: React.FC<ChatWidgetProps> = ({ currentUser, targetSessionId }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatService.connect(currentUser.id, currentUser.email, currentUser.role);

    const unsubscribeSession = chatService.onSession((session) => {
      if (currentUser.role === UserRole.USER || session.id === targetSessionId) {
        setMessages(session.messages);
      }
    });

    const unsubscribeMessage = chatService.onMessage((msg) => {
      if (currentUser.role === UserRole.USER || msg.senderId === targetSessionId || msg.id === targetSessionId) {
        setMessages(prev => [...prev, msg]);
        if (!isOpen && msg.senderRole !== currentUser.role) {
          setUnreadCount(prev => prev + 1);
        }
      }
    });

    return () => {
      unsubscribeSession();
      unsubscribeMessage();
    };
  }, [currentUser, targetSessionId, isOpen]);

  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0);
      if (targetSessionId || currentUser.role === UserRole.USER) {
          chatService.markRead(targetSessionId || currentUser.id, currentUser.role);
      }
    }
    scrollToBottom();
  }, [isOpen, messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const newMessage: ChatMessage = {
      id: targetSessionId || currentUser.id,
      senderId: currentUser.id,
      senderEmail: currentUser.email,
      senderRole: currentUser.role,
      text: inputText,
      timestamp: Date.now(),
      isRead: false
    };

    chatService.sendMessage(newMessage);
    setInputText('');
  };

  if (!isOpen && currentUser.role === UserRole.USER) {
    return (
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 bg-amber-500 text-slate-900 p-4 rounded-full shadow-2xl hover:bg-amber-400 transition-all z-[100] active:scale-95 group"
      >
        <MessageSquare className="w-6 h-6" />
        {unreadCount > 0 && (
          <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-bold border-2 border-white animate-bounce">
            {unreadCount}
          </span>
        )}
        <span className="absolute right-full mr-4 bg-slate-900 text-white text-xs px-3 py-1.5 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          সাপোর্ট চ্যাট
        </span>
      </button>
    );
  }

  return (
    <div className={`${currentUser.role === UserRole.USER ? 'fixed bottom-6 right-6 w-80 md:w-96 h-[500px] z-[100]' : 'w-full h-full'} bg-white text-slate-900 rounded-3xl shadow-2xl border border-slate-100 flex flex-col overflow-hidden animate-in slide-in-from-bottom-4 duration-300`}>
      {/* Header */}
      <div className="bg-slate-900 p-4 text-white flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="bg-amber-500 p-2 rounded-xl">
            <MessageSquare className="w-4 h-4 text-slate-900" />
          </div>
          <div>
            <h3 className="text-sm font-bold">সাপোর্ট চ্যাট</h3>
            <p className="text-[10px] text-slate-400 uppercase tracking-widest">অনলাইন</p>
          </div>
        </div>
        {currentUser.role === UserRole.USER && (
          <button onClick={() => setIsOpen(false)} className="text-slate-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar bg-slate-50 text-slate-900">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
            <MessageSquare className="w-12 h-12 mb-4" />
            <p className="text-xs font-bold uppercase tracking-widest">আপনার প্রশ্ন এখানে লিখুন</p>
            <p className="text-[11px] font-semibold mt-2 normal-case tracking-normal">কাগজ, পেমেন্ট বা রিপোর্ট নিয়ে যেকোনো প্রশ্ন — আমাদের টিম নিজে উত্তর দেবে।</p>
          </div>
        )}
        {messages.map((msg, idx) => {
          const isMe = msg.senderId === currentUser.id;
          return (
            <div key={idx} className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] p-3 rounded-2xl text-sm ${
                isMe ? 'bg-slate-900 text-white rounded-tr-none' : 'bg-white text-slate-900 border border-slate-100 rounded-tl-none'
              }`}>
                <div className="flex items-center gap-2 mb-1 opacity-60">
                   {msg.senderRole === UserRole.ADMIN ? <Shield className="w-3 h-3" /> : <UserIcon className="w-3 h-3" />}
                   <span className="text-[9px] font-bold uppercase">{msg.senderRole === UserRole.ADMIN ? 'Support' : 'You'}</span>
                </div>
                <p className="leading-relaxed">{msg.text}</p>
                <p className={`text-[8px] mt-1 text-right ${isMe ? 'text-slate-400' : 'text-slate-500'}`}>
                  {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSend} className="p-4 bg-white border-t border-slate-100 flex gap-2 text-slate-900">
        <input 
          type="text" 
          placeholder="মেসেজ লিখুন..." 
          className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-amber-500 transition-all"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
        />
        <button 
          type="submit"
          disabled={!inputText.trim()}
          className="bg-slate-900 text-white p-2 rounded-xl hover:bg-slate-800 transition-all disabled:opacity-50"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
};

export default ChatWidget;
