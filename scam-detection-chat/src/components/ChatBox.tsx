import React, { useState, useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import InputBox from './InputBox';
import { createConversation, sendMessage, getMessages, previewAnalysis, runBenchmark } from '../services/api';
import { ShieldAlert, Loader2, Sparkles } from 'lucide-react';
import { clsx } from 'clsx';

const normalizeBenchmarkData = (data: any) => {
  if (data?.prompt_only && data?.rag) return data;
  if (data?.mode) return { [data.mode]: data };
  return null;
};

const WELCOME_MSG_ID = -1;

const dedupeConsecutiveMessages = (items: any[]) => {
  return items.filter((message, index, array) => {
    if (index === 0) return true;

    const previous = array[index - 1];
    const sameRole = previous.role === message.role;
    const sameContent = previous.content === message.content;
    const sameAnalysis = JSON.stringify(previous.analysis ?? null) === JSON.stringify(message.analysis ?? null);

    return !(sameRole && sameContent && sameAnalysis);
  });
};

const ChatBox = ({
  activeView = 'chat',
  conversationIdOverride = null as number | null,
  isGuest = false,
  onConversationCreated,
}: {
  activeView?: string;
  conversationIdOverride?: number | null;
  isGuest?: boolean;
  onConversationCreated?: (conversationId: number | string) => void;
}) => {
  const [conversationId, setConversationId] = useState<number | null>(conversationIdOverride);
  const [selectedMode, setSelectedMode] = useState('auto');
  const [messages, setMessages] = useState<any[]>([
    {
      id: WELCOME_MSG_ID,
      role: 'bot',
      content: 'Xin chào! Tôi là AI Giám sát và Cảnh báo Lừa đảo. Hãy dán bất kỳ cuộc hội thoại, số điện thoại, đường link hay email nào vào đây, tôi sẽ phân tích giúp bạn.'
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [showThinkingHint, setShowThinkingHint] = useState(false);
  
  // Benchmark state
  const [benchmarkData, setBenchmarkData] = useState<any>(null);
  const [benchmarkMode, setBenchmarkMode] = useState('compare');
  const [isBenchmarkLoading, setIsBenchmarkLoading] = useState(false);
  
  const [chatError, setChatError] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sendInFlightRef = useRef(false);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  useEffect(() => {
    if (!isLoading) {
      setShowThinkingHint(false);
      return undefined;
    }
    const thinkingTimer = window.setTimeout(() => setShowThinkingHint(true), 1200);
    return () => window.clearTimeout(thinkingTimer);
  }, [isLoading]);

  // Sync conversation state on override change
  useEffect(() => {
    if (isGuest) {
      setConversationId(null);
      setMessages([{ id: WELCOME_MSG_ID, role: 'bot', content: 'Xin chào! Tôi là AI Giám sát và Cảnh báo Lừa đảo. Hãy dán bất kỳ cuộc hội thoại, số điện thoại, đường link hay email nào vào đây, tôi sẽ phân tích giúp bạn.' }]);
      return;
    }

    if (conversationIdOverride) {
      setConversationId(conversationIdOverride);
      setIsLoading(true);
      getMessages(conversationIdOverride).then((history) => {
        const welcomeMessage = messages.find(msg => msg.id === WELCOME_MSG_ID);
        const mapped = dedupeConsecutiveMessages(history.items.map(mapBackendMessageToUi));
        setMessages(welcomeMessage ? [welcomeMessage, ...mapped] : mapped);
      }).catch(err => {
         console.error(err);
         setChatError("Lỗi tải lịch sử hội thoại");
      }).finally(() => {
         setIsLoading(false);
      });
    } else {
       setConversationId(null);
       setMessages([{ id: WELCOME_MSG_ID, role: 'bot', content: 'Xin chào! Tôi là AI Giám sát và Cảnh báo Lừa đảo. Hãy dán bất kỳ cuộc hội thoại, số điện thoại, đường link hay email nào vào đây, tôi sẽ phân tích giúp bạn.' }]);
    }
  }, [conversationIdOverride, isGuest]);

  const mapBackendMessageToUi = (message: any) => ({
    id: message.id,
    role: message.senderType === 'USER' ? 'user' : 'bot',
    content: message.content,
    grounding: message.usage?.grounding,
    analysis: message.analysis
      ? {
          status:
            message.analysis.riskLevel === 'HIGH' ? 'scam'
              : message.analysis.riskLevel === 'MEDIUM' ? 'suspicious'
              : 'safe',
          riskScore: message.analysis.riskScore,
          analysisConfidence: message.analysis.analysisConfidence,
          summary: message.analysis.summary,
          confidenceNote: message.analysis.confidenceNote,
          recommendations: message.analysis.recommendations || [],
          suspiciousSigns: message.analysis.suspiciousSigns || [],
          webSources: message.usage?.grounding?.sources || [],
          evidence: message.analysis.evidence || [],
          reason:
            message.analysis.confidenceNote
              ? `Căn cứ phân tích: ${message.analysis.confidenceNote}`
              : (message.analysis.riskLevel === 'HIGH' ? 'Căn cứ phân tích cho thấy rủi ro cao.'
                : message.analysis.riskLevel === 'MEDIUM' ? 'Căn cứ phân tích cho thấy có dấu hiệu đáng ngờ.'
                : 'Căn cứ hiện tại chưa cho thấy dấu hiệu nguy hiểm rõ ràng.'),
        }
      : undefined,
  });

  const handleSendMessage = async (text: string, mode: string) => {
    if (sendInFlightRef.current) {
      return;
    }

    sendInFlightRef.current = true;
    setChatError('');
    const newUserMessage = { id: Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, newUserMessage]);
    setIsLoading(true);

    try {
      if (isGuest) {
        const preview = await previewAnalysis(text, mode);
        const guestAssistantMessage = {
          id: `guest-${Date.now()}`,
          role: 'bot',
          content: preview.analysis.summary,
          analysis: {
            status:
              preview.analysis.riskLevel === 'HIGH' ? 'scam'
                : preview.analysis.riskLevel === 'MEDIUM' ? 'suspicious' : 'safe',
            riskScore: preview.analysis.riskScore,
            analysisConfidence: preview.analysis.analysisConfidence,
            summary: preview.analysis.summary,
            confidenceNote: preview.analysis.confidenceNote,
            recommendations: preview.analysis.recommendations || [],
            suspiciousSigns: preview.analysis.suspiciousSigns || [],
            webSources: preview.usage?.grounding?.sources || [],
            evidence: preview.analysis.evidence || [],
            reason: preview.analysis.confidenceNote ? `Căn cứ phân tích: ${preview.analysis.confidenceNote}` : undefined,
          },
          grounding: preview.usage?.grounding,
        };

        setMessages(prev => [...prev, guestAssistantMessage]);
        return;
      }

      let activeConversationId = conversationId;

      if (!activeConversationId) {
        const conversation = await createConversation('Hội thoại mới');
        activeConversationId = conversation.id;
        setConversationId(conversation.id);
        onConversationCreated?.(conversation.id);
      }

      if (activeConversationId === null) throw new Error("Could not initialize conversation");

      await sendMessage(activeConversationId, text, mode);
      const history = await getMessages(activeConversationId);

      setMessages(prev => {
        const welcomeMessage = prev.find(msg => msg.id === WELCOME_MSG_ID);
        const mapped = dedupeConsecutiveMessages(history.items.map(mapBackendMessageToUi));
        return welcomeMessage ? [welcomeMessage, ...mapped] : mapped;
      });
    } catch (error) {
      console.error("Lỗi khi phân tích dữ liệu", error);
      setChatError(error instanceof Error ? error.message : 'Không thể gửi yêu cầu tới backend.');
    } finally {
      sendInFlightRef.current = false;
      setIsLoading(false);
    }
  };

  const handleRunBenchmark = async () => {
    setIsBenchmarkLoading(true);
    try {
      const result = await runBenchmark(benchmarkMode === 'compare' ? undefined : benchmarkMode);
      setBenchmarkData(normalizeBenchmarkData(result));
    } catch (error) {
      console.error('Lỗi khi chạy benchmark', error);
    } finally {
      setIsBenchmarkLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full relative">
      
      {/* Scrollable Chat Area */}
      <div className={clsx(
        "flex-1 overflow-y-auto w-full scroll-smooth",
        activeView === 'chat' ? "scroll-pt-0 pb-40" : "p-4 md:p-8" // pb-40 ensures we don't hide under the absolute InputBox
      )}>
        
        {/* BENCHMARK VIEW */}
        {activeView === 'benchmark' && (
          <div className="max-w-5xl mx-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 mt-4">
             <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between mb-6">
                <div>
                  <p className="text-base font-bold text-slate-900 dark:text-white">AI Benchmark Tool</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">So sánh hiệu năng giữa các mô hình AntiScam AI.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                   <div className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                     {[
                        { id: 'compare', label: 'Tất cả' },
                        { id: 'prompt_only', label: 'Prompt' },
                        { id: 'rag', label: 'RAG' },
                        { id: 'rag_context', label: 'Context' },
                     ].map((option) => (
                        <button
                          key={option.id}
                          onClick={() => setBenchmarkMode(option.id)}
                          className={clsx(
                            "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                            benchmarkMode === option.id
                              ? "bg-rose-600 text-white shadow-sm"
                              : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          )}
                        >
                          {option.label}
                        </button>
                     ))}
                   </div>
                   <button
                     onClick={handleRunBenchmark}
                     disabled={isBenchmarkLoading}
                     className="rounded-xl flex flex-row items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 px-4 py-2 text-sm font-semibold transition hover:bg-slate-800 dark:hover:bg-slate-200 disabled:opacity-50"
                   >
                     {isBenchmarkLoading ? <Loader2 className="w-4 h-4 animate-spin"/> : <Sparkles className="w-4 h-4"/>}
                     {isBenchmarkLoading ? 'Đang chạy...' : 'Chạy Benchmark'}
                   </button>
                </div>
             </div>
             {/* Benchmark Result rendering logic mapping omitted for brevity but keeping current state mapped */}
             {benchmarkData && (
                <div className="text-sm text-slate-500">Benchmark chạy thành công. (Giao diện chi tiết sẽ cập nhật sau)</div>
             )}
          </div>
        )}

        {/* CHAT VIEW */}
        {activeView === 'chat' && (
          <div className="w-full">
            {messages.length === 1 && messages[0].id === WELCOME_MSG_ID && (
              <div className="h-[40vh] flex flex-col items-center justify-end text-slate-400 pb-10">
                 <ShieldAlert className="w-16 h-16 mb-6 opacity-20 text-rose-500" />
                 <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-200 mb-2">AntiScam AI</h2>
                 <p className="text-sm text-center max-w-sm text-slate-500 font-medium">Bạn có thể hỏi về một số điện thoại, dán đoạn tin nhắn đáng ngờ, hoặc gửi một đường link để phân tích rủi ro lừa đảo.</p>
              </div>
            )}

            <div className="w-full flex-col">
              {messages.map((msg) => (
                <MessageBubble key={msg.id} message={msg} />
              ))}
              
              {isLoading && (
                <div className="w-full py-6 flex justify-center bg-slate-50 dark:bg-[#1f2937]/30">
                  <div className="flex w-full max-w-3xl px-4 gap-4 md:gap-6">
                    <div className="shrink-0 flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full bg-rose-600 shadow-sm shadow-rose-600/30 flex items-center justify-center">
                        <ShieldAlert className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0 pt-2 flex items-center">
                      <div className="flex space-x-1.5 items-center bg-white/50 dark:bg-slate-800/50 px-3 py-2 rounded-xl">
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce" style={{ animationDelay: '0ms' }} />
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce" style={{ animationDelay: '150ms' }} />
                        <div className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500 animate-bounce" style={{ animationDelay: '300ms' }} />
                        {showThinkingHint && <span className="ml-2 pl-2 border-l border-slate-300 dark:border-slate-600 text-xs text-slate-500 font-medium font-mono animate-pulse">Đang rà soát dữ liệu RAG...</span>}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {chatError && (
              <div className="max-w-3xl mx-auto my-6 px-4">
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 shadow-sm dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200 font-medium flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4"/>
                  {chatError}
                </div>
              </div>
            )}

            {/* Invisible div to scroll to */}
            <div ref={messagesEndRef} className="h-4 w-full" />
          </div>
        )}
      </div>

      {/* Floating Input Box Wrapper */}
      {activeView === 'chat' && (
        <InputBox
          onSendMessage={handleSendMessage}
          isLoading={isLoading}
          selectedMode={selectedMode}
          onModeChange={setSelectedMode}
        />
      )}
    </div>
  );
};

export default ChatBox;
