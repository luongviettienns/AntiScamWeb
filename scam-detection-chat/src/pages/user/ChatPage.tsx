import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { getConversations, createConversation, deleteConversation } from '../../services/api';
import { Shield, MessageSquarePlus, MessageSquare, Loader2, Menu, Trash2, ShieldAlert, LogIn, UserPlus } from 'lucide-react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import ChatBox from '../../components/ChatBox';
import { Button } from '../../components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '../../components/ui/sheet';
import { toast } from 'sonner';
import { useAuthStore } from '../../store/useAuthStore';
import { clsx } from 'clsx';

export default function ChatPage() {
  const { id: conversationId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { token } = useAuthStore();
  const isGuest = !token;

  const { data: conversations, isLoading } = useQuery({
    queryKey: ['conversations'],
    queryFn: getConversations,
    enabled: !isGuest,
  });

  const createMutation = useMutation({
    mutationFn: () => createConversation('Hội thoại mới'),
    onSuccess: (conv) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      navigate(`/chat/${conv.id}`);
      setIsSidebarOpen(false);
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : 'Không thể tạo hội thoại'),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteConversation,
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (conversationId === deletedId) navigate('/chat');
      toast.success('Đã xóa hội thoại');
    },
    onError: () => toast.error('Không thể xóa hội thoại'),
  });

  const items: any[] = conversations?.items || [];

  /* ── Sidebar content (ChatGPT Style) ── */
  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-slate-50 dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="p-3">
        <Button
          onClick={() => { navigate('/chat'); createMutation.mutate(); }}
          disabled={createMutation.isPending}
          className="w-full flex items-center justify-start gap-3 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 shadow-sm border border-slate-200 dark:border-slate-700 font-medium rounded-xl h-11 px-4 transition-all"
        >
          {createMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : <div className="w-6 h-6 rounded-full bg-rose-600 flex items-center justify-center shrink-0"><ShieldAlert className="w-3.5 h-3.5 text-white" /></div>}
          Hội thoại mới
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5 mt-2 scrollbar-thin">
        <p className="text-[11px] text-slate-500 font-semibold uppercase tracking-wider px-3 pb-2 pt-1 font-mono">Lịch sử phân tích</p>
        {isLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-6 px-4">
            <p className="text-xs text-slate-400 dark:text-slate-500">Chưa có lịch sử</p>
          </div>
        ) : (
          items.map((c: any) => (
            <div
              key={c.id}
              className={clsx(
                "group flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors cursor-pointer",
                conversationId === c.id
                  ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 font-medium'
                  : 'hover:bg-slate-200/50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
              )}
              onClick={() => { navigate(`/chat/${c.id}`); setIsSidebarOpen(false); }}
            >
               <MessageSquare className="w-4 h-4 shrink-0 opacity-70" />
               <span className="flex-1 truncate text-[13px]">{c.title || 'Phân tích mới'}</span>
               <button
                 className="opacity-0 group-hover:opacity-100 p-1.5 rounded-md hover:bg-rose-100 dark:hover:bg-rose-900/50 hover:text-rose-600 dark:hover:text-rose-400 transition-all shrink-0"
                 onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(c.id); }}
                 title="Xóa hội thoại"
               >
                 <Trash2 className="w-3.5 h-3.5" />
               </button>
            </div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-[calc(100vh-4rem)] w-full overflow-hidden bg-white dark:bg-[#0b1120]">
      {/* Desktop Sidebar */}
      {!isGuest && (
        <div className="hidden md:flex h-full w-[260px] flex-shrink-0 relative z-10">
          <SidebarContent />
        </div>
      )}

      {/* Main Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full relative">
        
        {/* Mobile sidebar toggle */}
        {!isGuest && (
          <div className="absolute top-0 left-0 w-full h-12 flex items-center px-4 md:hidden bg-white/80 dark:bg-[#0b1120]/80 backdrop-blur-md z-20 justify-between">
            <span className="font-bold text-sm text-slate-800 dark:text-slate-200">AntiScam AI Chat</span>
            <Sheet open={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-slate-100 dark:hover:bg-slate-800">
                  <Menu className="w-5 h-5 text-slate-700 dark:text-slate-300" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="p-0 w-[260px]">
                <SidebarContent />
              </SheetContent>
            </Sheet>
          </div>
        )}

        {/* Guest banner (Floating alert style) */}
        {isGuest && (
          <div className="absolute top-4 inset-x-0 mx-auto max-w-lg z-20 px-4">
            <div className="flex items-center justify-between gap-3 px-4 py-2 bg-slate-900 dark:bg-slate-800 rounded-full shadow-lg border border-slate-700/50 backdrop-blur-sm">
               <div className="flex items-center gap-2">
                 <ShieldAlert className="w-4 h-4 text-emerald-400 shrink-0" />
                 <span className="text-xs font-semibold text-white">Chế độ khách. Lịch sử không được lưu.</span>
               </div>
               <div className="flex gap-2">
                 <Link to="/login" className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/10 text-white hover:bg-white/20 transition">Đăng nhập</Link>
                 <Link to="/register" className="px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-500 text-white hover:bg-emerald-600 transition hidden sm:block">Đăng ký</Link>
               </div>
            </div>
          </div>
        )}

        {/* Chat box */}
        <div className={clsx("flex-1 overflow-hidden relative", !isGuest && "md:pt-0 pt-12")}>
          <ChatBox
            activeView="chat"
            conversationIdOverride={isGuest ? undefined : conversationId}
            isGuest={isGuest}
            onConversationCreated={(newConversationId) => navigate(`/chat/${newConversationId}`, { replace: true })}
          />
        </div>
      </div>
    </div>
  );
}
