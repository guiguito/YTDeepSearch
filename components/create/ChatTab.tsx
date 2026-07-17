'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { ModelId, useApp } from '@/lib/context/AppContext';
import { ChatMessage as ChatMessageType, SelectedVideo } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send, MessageSquare, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useChatHistory } from '@/hooks/useChatHistory';
import { useUserPreferences } from '@/hooks/useUserPreferences';

interface Icebreaker {
  question: string;
  category: string;
}

interface ChatTabProps {
  selectedVideos: SelectedVideo[];
  topic: string;
  modelId: ModelId;
}

export function ChatTab({ selectedVideos, topic, modelId }: ChatTabProps) {
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [icebreakers, setIcebreakers] = useState<Icebreaker[]>([]);
  const [isLoadingIcebreakers, setIsLoadingIcebreakers] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasLoadedIcebreakers = useRef(false);
  
  // Chat history persistence
  const {
    currentConversation,
    messages: savedMessages,
    conversations,
    addMessage,
    getOrCreateConversationByProjectId,
    updateConversationIcebreakers,
  } = useChatHistory();
  
  // Get current project ID from AppContext
  const { currentProjectId } = useApp();
  
  // User preferences for personalization
  const { preferences } = useUserPreferences();

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Create/load conversation when component mounts with videos and projectId
  useEffect(() => {
    const initConversation = async () => {
      console.log('ChatTab initConversation check:', {
        hasConversation: !!currentConversation,
        videosLength: selectedVideos.length,
        topic,
        projectId: currentProjectId,
      });
      
      if (!currentConversation && selectedVideos.length > 0 && topic && currentProjectId) {
        console.log('Initializing conversation for project:', currentProjectId);
        // Use project-based conversation - will restore existing or create new
        const conversationId = await getOrCreateConversationByProjectId(currentProjectId, {
          title: `Chat about ${topic}`,
          topic,
          videoIds: selectedVideos.map(v => v.id),
        });
        console.log('Conversation initialized:', conversationId);
      }
    };
    initConversation();
  }, [currentConversation, selectedVideos, topic, currentProjectId, getOrCreateConversationByProjectId]);

  // Load saved messages when they change
  useEffect(() => {
    if (savedMessages.length > 0) {
      // Check if saved messages are different from current messages
      const needsUpdate = messages.length !== savedMessages.length || 
        savedMessages.some((saved, idx) => 
          !messages[idx] || messages[idx].id !== saved.id || messages[idx].content !== saved.content
        );
      
      if (needsUpdate) {
        // Convert saved messages to chat messages
        const convertedMessages: ChatMessageType[] = savedMessages.map(msg => ({
          id: msg.id,
          role: msg.role,
          content: msg.content,
          timestamp: new Date(msg.timestamp),
          sources: msg.sources,
        }));
        setMessages(convertedMessages);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedMessages]);

  const loadIcebreakers = useCallback(async () => {
    setIsLoadingIcebreakers(true);
    try {
      const response = await fetch('/api/icebreakers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, videos: selectedVideos }),
      });
      const data = await response.json();
      if (data.success) {
        console.log('Generated new icebreakers:', data.data);
        setIcebreakers(data.data);
        hasLoadedIcebreakers.current = true;
        
        // Save icebreakers to conversation if we have one
        if (currentConversation) {
          console.log('Saving icebreakers to conversation:', currentConversation);
          await updateConversationIcebreakers(currentConversation, data.data);
        }
      }
    } catch (error) {
      console.error('Error loading icebreakers:', error);
    } finally {
      setIsLoadingIcebreakers(false);
    }
  }, [currentConversation, selectedVideos, topic, updateConversationIcebreakers]);

  // Unified effect to load or generate icebreakers
  useEffect(() => {
    // Skip if already loaded
    if (hasLoadedIcebreakers.current) {
      return;
    }

    // Need conversation, videos, and topic to proceed
    if (!currentConversation || !selectedVideos.length || !topic) {
      return;
    }

    // Only show icebreakers when there are no messages
    if (messages.length > 0) {
      return;
    }

    // Check if conversation has icebreakers
    const conversation = conversations.find(c => c.id === currentConversation);
    
    console.log('Icebreaker check:', {
      conversationId: currentConversation,
      hasConversation: !!conversation,
      hasIcebreakers: !!conversation?.icebreakers,
      icebreakerCount: conversation?.icebreakers?.length || 0,
      conversationsLoaded: conversations.length,
    });

    if (conversation?.icebreakers && conversation.icebreakers.length > 0) {
      // Load persisted icebreakers
      console.log('✓ Loading persisted icebreakers:', conversation.icebreakers);
      setIcebreakers(conversation.icebreakers);
      hasLoadedIcebreakers.current = true;
    } else if (conversations.length > 0) {
      // Conversations are loaded but this one has no icebreakers - generate them
      const timer = setTimeout(() => {
        if (!hasLoadedIcebreakers.current) {
          console.log('✗ No icebreakers found, generating new ones');
          loadIcebreakers();
        }
      }, 200);
      return () => clearTimeout(timer);
    }
    // If conversations.length === 0, wait for next render when they're loaded
  }, [currentConversation, conversations, loadIcebreakers, selectedVideos.length, topic, messages.length]);

  const handleIcebreakerClick = (question: string) => {
    setInputMessage(question);
    // Automatically send the message
    sendMessageWithText(question);
  };

  const sendMessageWithText = async (text: string) => {
    if (!text.trim() || isSending || selectedVideos.length === 0) return;

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: text,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    setInputMessage('');
    setIsSending(true);
    
    // Save user message to Firestore
    if (currentConversation) {
      await addMessage(currentConversation, {
        role: 'user',
        content: text,
      }).catch(err => console.error('Error saving user message:', err));
    }

    // Create placeholder for streaming response
    const assistantMessageId = (Date.now() + 1).toString();
    const assistantMessage: ChatMessageType = {
      id: assistantMessageId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
    };
    setMessages(prev => [...prev, assistantMessage]);

    try {
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          context: {
            videos: selectedVideos,
            transcripts: [],
            topic,
          },
          history: messages.slice(-5),
          modelId,
          personalization: preferences?.identity || preferences?.writingStyle ? {
            identity: preferences.identity,
            writingStyle: preferences.writingStyle,
          } : undefined,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to send message');
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let accumulatedContent = '';

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n').filter(line => line.trim());

          for (const line of lines) {
            try {
              const data = JSON.parse(line);
              
              if (data.type === 'chunk') {
                accumulatedContent += data.content;
                // Update the message in place
                setMessages(prev => 
                  prev.map(msg => 
                    msg.id === assistantMessageId 
                      ? { ...msg, content: accumulatedContent }
                      : msg
                  )
                );
              } else if (data.type === 'error') {
                throw new Error(data.message);
              } else if (data.type === 'done') {
                // Streaming complete - save assistant message to Firestore
                if (currentConversation && accumulatedContent) {
                  await addMessage(currentConversation, {
                    role: 'assistant',
                    content: accumulatedContent,
                  }).catch(err => console.error('Error saving assistant message:', err));
                }
                break;
              }
            } catch (parseError) {
              console.error('Error parsing stream chunk:', parseError);
            }
          }
        }
      }
    } catch (err) {
      console.error('Chat error:', err);
      // Update the placeholder message with error
      setMessages(prev => 
        prev.map(msg => 
          msg.id === assistantMessageId 
            ? { ...msg, content: 'Sorry, I encountered an error. Please try again.' }
            : msg
        )
      );
    } finally {
      setIsSending(false);
    }
  };

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendMessageWithText(inputMessage);
  };

  return (
    <div className="flex flex-col h-full">
      <ScrollArea className="flex-1 py-6" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="text-center py-12 space-y-6">
            <MessageSquare className="w-16 h-16 mx-auto text-muted-foreground" strokeWidth={1.5} />
            <div>
              <h3 className="text-xl font-semibold tracking-tight mb-2">Start a Conversation</h3>
              <p className="text-muted-foreground text-sm">
                Ask questions about: {topic}
              </p>
            </div>
            
            {/* Icebreaker Questions */}
            {isLoadingIcebreakers ? (
              <div className="flex items-center justify-center gap-2">
                <Sparkles className="w-4 h-4 animate-pulse text-yellow-500" strokeWidth={1.5} />
                <span className="text-sm text-muted-foreground">Generating conversation starters...</span>
              </div>
            ) : icebreakers.length > 0 && (
              <div className="max-w-2xl mx-auto space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Sparkles className="w-4 h-4 text-yellow-500" strokeWidth={1.5} />
                  <span>Suggested questions to get started:</span>
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {icebreakers.map((icebreaker, index) => (
                    <Button
                      key={index}
                      variant="outline"
                      className="text-left justify-start h-auto py-3 px-4 hover:bg-primary/10"
                      onClick={() => handleIcebreakerClick(icebreaker.question)}
                    >
                      <div className="flex items-start gap-3 w-full">
                        <Badge variant="secondary" className="mt-0.5 shrink-0">
                          {icebreaker.category}
                        </Badge>
                        <span className="flex-1 text-sm">{icebreaker.question}</span>
                      </div>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 px-4">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <Card
                  className={`max-w-[80%] p-4 ${
                    message.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-white dark:bg-slate-800'
                  }`}
                >
                  {message.role === 'user' ? (
                    <p className="whitespace-pre-wrap">{message.content}</p>
                  ) : (
                    <div className="markdown-content text-sm prose prose-slate max-w-none
                      prose-p:my-2 prose-p:text-sm
                      prose-ul:my-2 prose-ul:text-sm
                      prose-ol:my-2 prose-ol:text-sm
                      prose-li:my-0.5
                      prose-table:text-sm prose-table:my-4 prose-table:border prose-table:border-slate-300 dark:prose-table:border-slate-600
                      prose-th:px-3 prose-th:py-1.5 prose-th:bg-slate-100 dark:prose-th:bg-slate-800 prose-th:border prose-th:border-slate-400 dark:prose-th:border-slate-500
                      prose-td:px-3 prose-td:py-1.5 prose-td:border prose-td:border-slate-300 dark:prose-td:border-slate-600
                      prose-thead:border-b-2 prose-thead:border-slate-400 dark:prose-thead:border-slate-500
                      prose-code:text-xs prose-code:bg-slate-100 dark:prose-code:bg-slate-800">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
                      {isSending && message.content && messages[messages.length - 1]?.id === message.id && (
                        <span className="inline-block w-1.5 h-3 ml-0.5 bg-primary animate-pulse" />
                      )}
                    </div>
                  )}
                </Card>
              </div>
            ))}
            {isSending && (
              <div className="flex justify-start px-4">
                <Card className="max-w-[80%] p-4 bg-white dark:bg-slate-800">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                    <span className="text-sm text-muted-foreground">Thinking...</span>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}
      </ScrollArea>

      <div className="py-4 px-4 border-t bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm">
        <form onSubmit={sendMessage} className="flex gap-2">
          <Input
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder="Ask a question..."
            disabled={isSending}
            className="flex-1"
          />
          <Button type="submit" disabled={!inputMessage.trim() || isSending} size="icon">
            <Send className="w-4 h-4" strokeWidth={1.5} />
          </Button>
        </form>
      </div>
    </div>
  );
}
