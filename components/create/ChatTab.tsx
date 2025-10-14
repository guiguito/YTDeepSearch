'use client';

import { useState, useRef, useEffect } from 'react';
import { ModelId } from '@/lib/context/AppContext';
import { ChatMessage as ChatMessageType, SelectedVideo } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send, MessageSquare, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import ReactMarkdown from 'react-markdown';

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

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  // Load icebreakers when component mounts
  useEffect(() => {
    if (selectedVideos.length > 0 && topic && messages.length === 0) {
      loadIcebreakers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideos.length, topic]);

  const loadIcebreakers = async () => {
    setIsLoadingIcebreakers(true);
    try {
      const response = await fetch('/api/icebreakers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, videos: selectedVideos }),
      });
      const data = await response.json();
      if (data.success) {
        setIcebreakers(data.data);
      }
    } catch (error) {
      console.error('Error loading icebreakers:', error);
    } finally {
      setIsLoadingIcebreakers(false);
    }
  };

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

    try {
      const response = await fetch('/api/chat', {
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
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error?.message || 'Failed to send message');
      }

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: data.data.message,
        timestamp: new Date(),
        sources: data.data.sources,
      };

      setMessages(prev => [...prev, assistantMessage]);
    } catch (err) {
      console.error('Chat error:', err);
      const errorMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error. Please try again.',
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, errorMessage]);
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
            <MessageSquare className="w-16 h-16 mx-auto text-muted-foreground" />
            <div>
              <h3 className="text-lg font-semibold mb-2">Start a Conversation</h3>
              <p className="text-muted-foreground text-sm">
                Ask questions about: {topic}
              </p>
            </div>
            
            {/* Icebreaker Questions */}
            {isLoadingIcebreakers ? (
              <div className="flex items-center justify-center gap-2">
                <Sparkles className="w-4 h-4 animate-pulse text-yellow-500" />
                <span className="text-sm text-muted-foreground">Generating conversation starters...</span>
              </div>
            ) : icebreakers.length > 0 && (
              <div className="max-w-2xl mx-auto space-y-3">
                <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <Sparkles className="w-4 h-4 text-yellow-500" />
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
                    <div className="markdown-content text-sm">
                      <ReactMarkdown>{message.content}</ReactMarkdown>
                    </div>
                  )}
                </Card>
              </div>
            ))}
            {isSending && (
              <div className="flex justify-start px-4">
                <Card className="max-w-[80%] p-4 bg-white dark:bg-slate-800">
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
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
            <Send className="w-4 h-4" />
          </Button>
        </form>
      </div>
    </div>
  );
}
