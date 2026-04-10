import React, { useState, useRef, useEffect } from 'react';
import { Send, Settings2, ShieldAlert, ChevronUp } from 'lucide-react';
import { clsx } from 'clsx';

const modeOptions = [
  { id: 'auto', label: 'Auto (Khuyến dùng)' },
  { id: 'prompt_only', label: 'Prompt Only' },
  { id: 'rag', label: 'RAG' },
  { id: 'research', label: 'Research (Tìm kiếm Web)' },
];

const InputBox = ({ onSendMessage, isLoading, selectedMode, onModeChange }) => {
  const [text, setText] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (text.trim() && !isLoading) {
      onSendMessage(text.trim(), selectedMode);
      setText('');
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setText(e.target.value);
    if (inputRef.current) {
      inputRef.current.style.height = 'auto';
      inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 200)}px`;
    }
  };

  useEffect(() => {
    if (!isLoading && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isLoading]);

  // Handle clicking outside to close
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  const currentModeLabel = modeOptions.find(m => m.id === selectedMode)?.label || 'Auto';

  return (
    <div className="absolute bottom-0 w-full left-0 bg-gradient-to-t from-white via-white dark:from-[#0b1120] dark:via-[#0b1120] to-transparent pt-12 pb-6 z-10 pointer-events-none">
      <div className="max-w-3xl mx-auto px-4 w-full pointer-events-auto flex flex-col items-center">
        
        {/* Mode Selector Pill */}
        <div className="mb-2 relative" ref={dropdownRef}>
          <button 
            type="button"
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors shadow-sm focus:outline-none"
            disabled={isLoading}
          >
            <Settings2 className="w-3.5 h-3.5" />
            Chế độ: <span className="text-slate-900 dark:text-slate-200">{currentModeLabel}</span>
            <ChevronUp className="w-3 h-3 text-slate-400 ml-1" />
          </button>
          
          {isDropdownOpen && (
            <div className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1.5 mb-1 z-50 animate-in fade-in slide-in-from-bottom-2 duration-200">
              {modeOptions.map(opt => (
                 <button
                   key={opt.id}
                   type="button"
                   onClick={() => {
                     onModeChange(opt.id);
                     setIsDropdownOpen(false);
                   }}
                   className={clsx(
                     "w-full text-left flex items-center gap-2 cursor-pointer text-sm py-2 px-3 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors",
                     selectedMode === opt.id ? "text-rose-600 font-bold bg-rose-50/50 dark:bg-rose-950/20" : "text-slate-700 dark:text-slate-300"
                   )}
                 >
                   {opt.label}
                 </button>
              ))}
            </div>
          )}
        </div>

        {/* Input Form */}
        <form 
          onSubmit={handleSubmit}
          className={clsx(
             "relative w-full flex items-end gap-2 bg-slate-100 dark:bg-slate-800/80 backdrop-blur-sm rounded-2xl border transition-all duration-300 overflow-hidden shadow-sm",
             isLoading ? "border-slate-200 dark:border-slate-700 opacity-70" : "border-slate-300 dark:border-slate-700 focus-within:border-slate-400 dark:focus-within:border-slate-500 focus-within:ring-4 focus-within:ring-slate-400/10 dark:focus-within:ring-slate-500/10"
          )}
        >
          <textarea
            ref={inputRef}
            value={text}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder={isLoading ? "AI đang xử lý..." : "Nhập số điện thoại, tin nhắn lừa đảo hoặc URL để phân tích..."}
            disabled={isLoading}
            className="flex-1 max-h-[200px] min-h-[56px] py-4 pl-4 pr-12 bg-transparent outline-none resize-none text-[15px] text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 scrollbar-thin overflow-y-auto"
            rows={1}
          />
          <button
            type="submit"
            disabled={!text.trim() || isLoading}
            className={clsx(
              "absolute right-2 bottom-2 p-2.5 rounded-xl transition-all duration-200 flex items-center justify-center m-0.5",
              text.trim() && !isLoading 
                ? "bg-rose-600 text-white hover:bg-rose-700 active:scale-95 shadow-sm shadow-rose-600/20" 
                : "bg-slate-200 dark:bg-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed"
            )}
          >
            <Send className="w-4 h-4 ml-0.5" />
          </button>
        </form>

        <p className="text-center text-[10px] text-slate-500 mt-2.5 flex items-center justify-center gap-1.5 opacity-80">
          <ShieldAlert className="w-3 h-3" /> AntiScam AI Sandbox — Kết quả phân tích có thể không chính xác tuyệt đối.
        </p>
      </div>
    </div>
  );
};

export default InputBox;
