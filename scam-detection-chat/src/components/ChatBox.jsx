import React, { useState, useRef, useEffect } from 'react';
import MessageBubble from './MessageBubble';
import InputBox from './InputBox';
import { createConversation, sendMessage, getMessages, runBenchmark } from '../services/api';
import { ShieldAlert, Loader2 } from 'lucide-react';

const normalizeBenchmarkData = (data) => {
  if (data?.prompt_only && data?.rag) {
    return data;
  }

  if (data?.mode) {
    return {
      [data.mode]: data,
    };
  }

  return null;
};

const ChatBox = ({ activeView = 'chat' }) => {
  const [conversationId, setConversationId] = useState(null);
  const [selectedMode, setSelectedMode] = useState('rag');
  const [messages, setMessages] = useState([
    {
      id: 1,
      role: 'bot',
      content: 'Xin chào! Tôi là AI Giám sát và Cảnh báo Lừa đảo. Hãy dán bất kỳ cuộc hội thoại, số điện thoại, đường link hay email nào vào đây, tôi sẽ phân tích giúp bạn.'
    }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const [showThinkingHint, setShowThinkingHint] = useState(false);
  const [benchmarkData, setBenchmarkData] = useState(null);
  const [benchmarkMode, setBenchmarkMode] = useState('compare');
  const [isBenchmarkLoading, setIsBenchmarkLoading] = useState(false);
  const messagesEndRef = useRef(null);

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

    const thinkingTimer = window.setTimeout(() => {
      setShowThinkingHint(true);
    }, 1400);

    return () => window.clearTimeout(thinkingTimer);
  }, [isLoading]);

  const mapBackendMessageToUi = (message) => ({
    id: message.id,
    role: message.senderType === 'USER' ? 'user' : 'bot',
    content: message.content,
    analysis: message.analysis
      ? {
          status:
            message.analysis.riskLevel === 'HIGH'
              ? 'scam'
              : message.analysis.riskLevel === 'MEDIUM'
                ? 'suspicious'
                : 'safe',
          confidence: message.analysis.riskScore,
          reason:
            message.analysis.riskLevel === 'HIGH'
              ? 'Phan hoi duoc danh gia co rui ro cao.'
              : message.analysis.riskLevel === 'MEDIUM'
                ? 'Phan hoi duoc danh gia co dau hieu dang ngo.'
                : 'Phan hoi hien tai chua thay dau hieu nguy hiem ro rang.',
        }
      : undefined,
  });

  const handleSendMessage = async (text, mode) => {
    const newUserMessage = { id: Date.now(), role: 'user', content: text };
    setMessages(prev => [...prev, newUserMessage]);
    
    setIsLoading(true);

    try {
      let activeConversationId = conversationId;

      if (!activeConversationId) {
        const conversation = await createConversation('Hoi thoai frontend');
        activeConversationId = conversation.id;
        setConversationId(conversation.id);
      }

      await sendMessage(activeConversationId, text, mode);
      const history = await getMessages(activeConversationId);

      setMessages(prev => {
        const welcomeMessage = prev.find(msg => msg.id === 1);
        const mapped = history.items.map(mapBackendMessageToUi);
        return welcomeMessage ? [welcomeMessage, ...mapped] : mapped;
      });
    } catch (error) {
      console.error("Lỗi khi phân tích dữ liệu", error);
    } finally {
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
    <div className="flex flex-col h-full bg-gray-50/50 dark:bg-gray-950 w-full relative">
      <div className="flex-1 overflow-y-auto px-4 py-8 md:px-8 w-full max-w-5xl mx-auto scroll-smooth">
        {activeView === 'benchmark' && (
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Benchmark chatbot</p>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                So sánh độ chính xác giữa Prompt Only và RAG trên bộ tình huống mẫu
              </p>
              <p className="mt-1 text-xs font-medium text-blue-600 dark:text-blue-400">
                Chế độ chat hiện tại: {selectedMode === 'prompt_only' ? 'Prompt Only' : 'RAG'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
                {[
                  { id: 'compare', label: 'So sánh 2 mode' },
                  { id: 'prompt_only', label: 'Prompt Only' },
                  { id: 'rag', label: 'RAG' },
                ].map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setBenchmarkMode(option.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      benchmarkMode === option.id
                        ? 'bg-red-600 text-white'
                        : 'text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleRunBenchmark}
                disabled={isBenchmarkLoading}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isBenchmarkLoading ? 'Đang chạy benchmark...' : 'Chạy benchmark'}
              </button>
            </div>
          </div>

          {benchmarkData && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {Object.entries(benchmarkData).map(([mode, result]) => (
                <div key={mode} className="rounded-xl border border-gray-200 p-4 dark:border-gray-800">
                  <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{mode}</p>
                  <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                    Accuracy: <span className="font-semibold">{Math.round(result.accuracy * 100)}%</span>
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    Correct: {result.correct}/{result.total}
                  </p>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    TP: {result.confusionMatrix.truePositive} | FP: {result.confusionMatrix.falsePositive} | FN: {result.confusionMatrix.falseNegative}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-600 dark:text-gray-300">
                    <div className="rounded-lg bg-gray-100 px-3 py-2 dark:bg-gray-800">
                      Accuracy
                      <div className="mt-1 text-sm font-semibold">{result.accuracy}</div>
                    </div>
                    <div className="rounded-lg bg-gray-100 px-3 py-2 dark:bg-gray-800">
                      Correct
                      <div className="mt-1 text-sm font-semibold">{result.correct}/{result.total}</div>
                    </div>
                  </div>
                  <div className="mt-3 max-h-40 overflow-y-auto rounded-lg bg-gray-50 p-3 text-xs dark:bg-gray-950/50">
                    {result.results.slice(0, 5).map((item) => (
                      <div key={item.id} className="mb-2 border-b border-gray-200 pb-2 last:mb-0 last:border-b-0 dark:border-gray-800">
                        <p className="font-semibold text-gray-900 dark:text-gray-100">{item.id}</p>
                        <p className="text-gray-500 dark:text-gray-400">{item.text}</p>
                        <p className="mt-1 text-gray-600 dark:text-gray-300">
                          Expected: {item.expected} | Actual: {item.actual} | {item.correct ? 'Correct' : 'Incorrect'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {benchmarkData && (
            <div className="mt-4 rounded-xl border border-dashed border-gray-200 p-4 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
              <p className="font-semibold text-gray-700 dark:text-gray-200">Ghi chú benchmark</p>
              <p className="mt-1">
                `compare` sẽ hiển thị cả `prompt_only` và `rag`. Chọn một mode riêng nếu bạn muốn kiểm tra chi tiết từng chế độ.
              </p>
            </div>
          )}
        </div>
        )}

        {activeView === 'chat' && (messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-400">
             <ShieldAlert className="w-16 h-16 mb-4 opacity-30" />
             <p className="text-lg font-medium">Bắt đầu quá trình phân tích bằng cách gửi thông tin.</p>
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))
        ))}
        
        {activeView === 'chat' && isLoading && (
          <div className="flex justify-start w-full mb-6">
            <div className="flex max-w-[85%] md:max-w-[75%] flex-row">
              <div className="flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 z-10 shadow-sm bg-indigo-600 mr-3 text-white">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
              <div className="px-5 py-4 rounded-2xl shadow-sm border rounded-tl-sm bg-gray-100 dark:bg-gray-800 dark:border-gray-700">
                <div className="flex space-x-2">
                  <div className="w-2 h-2 rounded-full bg-gray-400 dark:bg-gray-500 animate-bounce" style={{ animationDelay: '0ms' }}></div>
                  <div className="w-2 h-2 rounded-full bg-gray-400 dark:bg-gray-500 animate-bounce" style={{ animationDelay: '150ms' }}></div>
                  <div className="w-2 h-2 rounded-full bg-gray-400 dark:bg-gray-500 animate-bounce" style={{ animationDelay: '300ms' }}></div>
                </div>
                {showThinkingHint && (
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    Đang suy nghĩ
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>
      {activeView === 'chat' && <div className="w-full">
         <InputBox
           onSendMessage={handleSendMessage}
           isLoading={isLoading}
           selectedMode={selectedMode}
           onModeChange={setSelectedMode}
         />
      </div>}
    </div>
  );
};

export default ChatBox;
