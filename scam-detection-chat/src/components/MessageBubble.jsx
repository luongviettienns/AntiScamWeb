import React from 'react';
import { Bot, User, AlertTriangle, ShieldCheck, ShieldAlert } from 'lucide-react';
import clsx from 'clsx';
import { twMerge } from 'tailwind-merge';

const formatMessageText = (text) => {
  const urlRegex = /(https?:\/\/[^\s]+|www\.[^\s]+)/g;
  const parts = text.split(urlRegex);
  
  return parts.map((part, i) => {
    if (part.match(urlRegex)) {
      const href = part.startsWith('http') ? part : `http://${part}`;
      return (
        <a 
          key={i} 
          href={href} 
          target="_blank" 
          rel="noopener noreferrer"
          className="text-blue-600 dark:text-blue-400 underline decoration-blue-300 dark:decoration-blue-600 underline-offset-2 hover:decoration-blue-600 dark:hover:decoration-blue-400 transition-colors"
        >
          {part}
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
};

const MessageBubble = ({ message }) => {
  const isUser = message.role === 'user';
  const analysis = message.analysis?.status && message.analysis.status !== 'safe' ? message.analysis : undefined;
  
  let layoutColorClasses = "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200 border-gray-200 dark:border-gray-700";
  let Icon = Bot;
  
  if (analysis) {
    if (analysis.status === 'scam') {
      layoutColorClasses = "bg-scam-50 text-scam-900 border-scam-200 dark:bg-scam-900/30 dark:text-scam-100 dark:border-scam-800/50";
    } else if (analysis.status === 'suspicious') {
      layoutColorClasses = "bg-suspicious-50 text-suspicious-900 border-suspicious-200 dark:bg-suspicious-900/30 dark:text-suspicious-100 dark:border-suspicious-800/50";
    } else if (analysis.status === 'safe') {
      layoutColorClasses = "bg-safe-50 text-safe-900 border-safe-200 dark:bg-safe-900/30 dark:text-safe-100 dark:border-safe-800/50";
    }
  }

  return (
    <div className={clsx("flex w-full mb-6", isUser ? "justify-end" : "justify-start")}>
      <div className={clsx("flex max-w-[85%] md:max-w-[75%]", isUser ? "flex-row-reverse" : "flex-row")}>
        
        {/* Avatar */}
        <div className={clsx(
          "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center mt-1 z-10 shadow-sm",
          isUser 
            ? "bg-blue-600 text-white ml-3" 
            : twMerge(
                "mr-3 text-white", 
                analysis?.status === 'scam' ? "bg-red-500" : 
                analysis?.status === 'suspicious' ? "bg-yellow-500" : 
                analysis?.status === 'safe' ? "bg-green-500" : 
                "bg-indigo-600"
              )
        )}>
          {isUser ? <User className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
        </div>

        {/* Bubble content */}
        <div className="flex flex-col select-text">
          {/* Main message text component */}
          <div className={clsx(
            "px-5 py-3.5 rounded-2xl shadow-sm border",
            isUser 
              ? "bg-blue-600 text-white rounded-tr-sm border-blue-600 dark:border-blue-500" 
              : twMerge("rounded-tl-sm", layoutColorClasses)
          )}>
            <p className={clsx("whitespace-pre-wrap leading-relaxed", isUser ? "text-white" : "")}>
              {isUser ? message.content : formatMessageText(message.content)}
            </p>
          </div>
          
          {/* Analysis Dashboard (only for Bot if analysis exists) */}
          {!isUser && analysis && (
            <div className={clsx(
              "mt-2 p-3 rounded-xl border flex flex-col gap-2 transition-all duration-300 md:min-w-[320px] max-w-[400px]",
              analysis.status === 'scam' ? "bg-white dark:bg-gray-800 border-red-200 dark:border-red-900/50 shadow-[0_2px_10px_-3px_rgba(239,68,68,0.2)]" :
              analysis.status === 'suspicious' ? "bg-white dark:bg-gray-800 border-yellow-200 dark:border-yellow-900/50 shadow-[0_2px_10px_-3px_rgba(234,179,8,0.2)]" :
              "bg-white dark:bg-gray-800 border-green-200 dark:border-green-900/50 shadow-[0_2px_10px_-3px_rgba(34,197,94,0.2)]"
            )}>
              <div className="flex items-center justify-between border-b pb-2 dark:border-gray-700">
                <div className="flex items-center gap-2">
                  {analysis.status === 'scam' && <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />}
                  {analysis.status === 'suspicious' && <AlertTriangle className="w-4 h-4 text-yellow-500 shrink-0" />}
                  {analysis.status === 'safe' && <ShieldCheck className="w-4 h-4 text-green-500 shrink-0" />}
                  
                  <span className={clsx(
                    "text-xs font-bold uppercase tracking-wider",
                    analysis.status === 'scam' ? "text-red-500" :
                    analysis.status === 'suspicious' ? "text-yellow-600 dark:text-yellow-500" :
                    "text-green-600 dark:text-green-500"
                  )}>
                    {analysis.status === 'scam' ? 'CẢNH BÁO LỪA ĐẢO' : 
                     analysis.status === 'suspicious' ? 'PHÁT HIỆN ĐÁNG NGỜ' : 'MỨC ĐỘ AN TOÀN'}
                  </span>
                </div>
                <div className="flex items-center justify-center bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    Độ tin cậy: {analysis.confidence}%
                  </span>
                </div>
              </div>
              <div className="pt-1">
                <p className="text-sm text-gray-700 dark:text-gray-300 font-bold mb-1">Lý do nhận định:</p>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 italic">
                  "{analysis.reason}"
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
