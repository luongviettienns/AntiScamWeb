import React, { useState, useRef, useEffect } from 'react';
import { Send } from 'lucide-react';
import clsx from 'clsx';

const modeOptions = [
  { id: 'prompt_only', label: 'Prompt Only' },
  { id: 'rag', label: 'RAG' },
];

const InputBox = ({ onSendMessage, isLoading, selectedMode, onModeChange }) => {
  const [text, setText] = useState('');
  const inputRef = useRef(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (text.trim() && !isLoading) {
      onSendMessage(text.trim(), selectedMode);
      setText('');
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  useEffect(() => {
    if (!isLoading && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isLoading]);

  return (
    <div className="p-4 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 transition-colors duration-300 relative z-10 w-full max-w-4xl mx-auto shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] dark:shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.2)] rounded-t-3xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Chế độ phân tích
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Chọn cách chatbot xử lý tin nhắn hiện tại
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
          {modeOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              disabled={isLoading}
              onClick={() => onModeChange(option.id)}
              className={clsx(
                'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                selectedMode === option.id
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white',
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <form 
        onSubmit={handleSubmit}
        className={clsx(
          "flex items-end gap-2 bg-gray-50 dark:bg-gray-800 rounded-2xl border transition-all duration-300 overflow-hidden",
          isLoading ? "border-gray-200 dark:border-gray-700 opacity-60" : "border-gray-300 dark:border-gray-600 focus-within:border-blue-500 dark:focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/20 shadow-sm"
        )}
      >
        <textarea
          ref={inputRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isLoading ? "Đang phân tích dữ liệu..." : "Nhập hoặc dán đoạn tin nhắn, hoặc URL cần kiểm tra (VD: Bạn đã trúng thưởng đặc biệt!)..."}
          disabled={isLoading}
          className="flex-1 max-h-32 min-h-[56px] py-4 pl-4 bg-transparent outline-none resize-none text-gray-900 dark:text-gray-100 placeholder-gray-500 dark:placeholder-gray-400"
          rows={1}
        />
        <button
          type="submit"
          disabled={!text.trim() || isLoading}
          className={clsx(
            "p-3 mb-2 mr-2 rounded-xl transition-all duration-200 flex items-center justify-center",
            text.trim() && !isLoading 
              ? "bg-blue-600 text-white hover:bg-blue-700 hover:shadow-md" 
              : "bg-gray-200 dark:bg-gray-700 text-gray-400 dark:text-gray-500 cursor-not-allowed"
          )}
        >
          <Send className="w-5 h-5 ml-1" />
        </button>
      </form>
      <div className="text-center mt-3">
        <p className="text-[11px] text-gray-500 dark:text-gray-400 font-medium">
          Hệ thống AI có thể đem lại độ chính xác không tuyệt đối. Vui lòng cẩn trọng và kiểm chứng lại các thông tin nhạy cảm.
        </p>
      </div>
    </div>
  );
};

export default InputBox;
