import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import { Shield, ShieldAlert, ShieldCheck, User, Link as LinkIcon, ChevronsRight } from 'lucide-react';
import { clsx } from 'clsx';
import { Badge } from './ui/badge';

const getRiskConfig = (status: string) => {
  switch (status) {
    case 'scam':
      return { 
        color: 'text-rose-600 dark:text-rose-400', 
        bg: 'bg-rose-50 dark:bg-rose-950/30',
        badge: 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300',
        icon: ShieldAlert, 
        label: 'Cảnh báo lừa đảo' 
      };
    case 'suspicious':
      return { 
        color: 'text-amber-600 dark:text-amber-400', 
        bg: 'bg-amber-50 dark:bg-amber-950/30',
        badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300',
        icon: Shield, 
        label: 'Đáng ngờ' 
      };
    case 'safe':
      return { 
        color: 'text-emerald-600 dark:text-emerald-400', 
        bg: 'bg-emerald-50 dark:bg-emerald-950/30',
        badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300',
        icon: ShieldCheck, 
        label: 'An toàn' 
      };
    default:
      return { 
        color: 'text-slate-600 dark:text-slate-400', 
        bg: 'bg-slate-50 dark:bg-slate-900',
        badge: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
        icon: Shield, 
        label: 'Phân tích' 
      };
  }
};

const MessageBubble = ({ message }: { message: any }) => {
  const isUser = message.role === 'user';
  const analysis = message.analysis;
  const risk = analysis ? getRiskConfig(analysis.status) : null;
  const RiskIcon = risk?.icon || Shield;
  const riskScoreLabel = typeof analysis?.riskScore === 'number' ? `${analysis.riskScore}/100 Rủi ro` : null;
  const analysisConfidenceLabel =
    typeof analysis?.analysisConfidence === 'number'
      ? `${Math.round(analysis.analysisConfidence * 100)}% chắc chắn`
      : null;

  return (
    <div className={clsx("w-full py-6 flex justify-center", isUser ? "" : "bg-slate-50 dark:bg-[#1f2937]/30")}>
      <div className={clsx(
        "flex w-full max-w-3xl px-4 gap-4 md:gap-6",
        isUser ? "flex-row-reverse" : "flex-row"
      )}>
        
        {/* Avatar */}
        <div className="shrink-0 flex flex-col items-center">
          {isUser ? (
            <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center">
              <User className="w-5 h-5 text-slate-500 dark:text-slate-400" />
            </div>
          ) : (
            <div className="w-8 h-8 rounded-full bg-rose-600 shadow-sm shadow-rose-600/30 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5 text-white" />
            </div>
          )}
        </div>

        {/* Content Area */}
        <div className={clsx(
          "flex-1 min-w-0 pt-1",
          isUser ? "flex flex-col items-end" : "flex flex-col items-start"
        )}>
          
          <div className={clsx(
            "prose dark:prose-invert max-w-none text-[15px] leading-relaxed",
            isUser ? "bg-slate-100 dark:bg-slate-800 px-4 py-2.5 rounded-2xl rounded-tr-sm text-slate-800 dark:text-slate-200" : "text-slate-800 dark:text-slate-200"
          )}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw]}>
              {message.content}
            </ReactMarkdown>
          </div>

          {/* Analysis Data (Only for Bot with analysis) */}
          {analysis && risk && (
            <div className={clsx(
              "mt-5 w-full rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm",
              risk.bg
            )}>
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className={clsx("flex items-center gap-2 font-bold text-sm uppercase tracking-wider", risk.color)}>
                  <RiskIcon className="w-5 h-5" />
                  {risk.label}
                </div>
                <div className="flex items-center gap-2 flex-wrap justify-end">
                  {riskScoreLabel && (
                    <div className={clsx("px-3 py-1 text-xs font-bold rounded-full", risk.badge)}>
                      {riskScoreLabel}
                    </div>
                  )}
                  {analysisConfidenceLabel && (
                    <Badge variant="secondary" className="text-xs font-semibold">
                      {analysisConfidenceLabel}
                    </Badge>
                  )}
                </div>
              </div>

              {analysis.reason && (
                <p className="text-sm text-slate-700 dark:text-slate-300 font-medium pb-2 border-b border-slate-200/50 dark:border-slate-700/50">
                  {analysis.reason}
                </p>
              )}

              {analysis.suspiciousSigns?.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Dấu hiệu nhận biết</p>
                  <ul className="space-y-1.5 list-none p-0 m-0 text-sm">
                     {analysis.suspiciousSigns.map((sig: string, i: number) => (
                       <li key={i} className="flex gap-2 items-start text-slate-700 dark:text-slate-300">
                         <ChevronsRight className={clsx("w-4 h-4 shrink-0 mt-0.5", risk.color)} />
                         <span>{sig}</span>
                       </li>
                     ))}
                  </ul>
                </div>
              )}

              {analysis.recommendations?.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Khuyến nghị hành động</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.recommendations.map((rec: string, idx: number) => (
                      <span key={idx} className="bg-white/60 dark:bg-slate-900/40 border border-slate-200/50 dark:border-slate-700/50 text-slate-700 dark:text-slate-300 px-3 py-1 rounded-lg text-sm shadow-sm backdrop-blur-sm">
                        {rec}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {analysis.webSources?.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Nguồn web đã đối chiếu</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.webSources.map((src: any, i: number) => {
                      const href = src.sourceUrl || src.url || null;
                      const label = src.title || src.sourceName || src.sourceUrl || src.url || `Nguồn web ${i + 1}`;

                      if (!href) {
                        return (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1.5 bg-slate-200/50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 px-2 py-1.5 rounded-md text-xs"
                          >
                            <LinkIcon className="w-3 h-3" />
                            <span className="max-w-[150px] truncate">{label}</span>
                          </span>
                        );
                      }

                      return (
                        <a 
                          key={i} 
                          href={href}
                          target="_blank" 
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 bg-slate-200/50 dark:bg-slate-800/50 hover:bg-slate-300/50 dark:hover:bg-slate-700/50 text-slate-600 dark:text-slate-400 px-2 py-1.5 rounded-md text-xs transition-colors"
                        >
                          <LinkIcon className="w-3 h-3" />
                          <span className="max-w-[150px] truncate">{label}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {analysis.evidence?.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-bold text-slate-500 mb-2 uppercase tracking-wide">Bằng chứng nội bộ / căn cứ phân tích</p>
                  <div className="flex flex-wrap gap-2">
                    {analysis.evidence.map((src: any, i: number) => {
                      const label = src.title || src.sourceName || `Bằng chứng ${i + 1}`;
                      const detail = src.excerpt || src.summary || src.sourceUrl || '';

                      return (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1.5 bg-white/60 dark:bg-slate-900/40 border border-slate-200/50 dark:border-slate-700/50 text-slate-700 dark:text-slate-300 px-2 py-1.5 rounded-md text-xs"
                          title={detail}
                        >
                          <span className="max-w-[220px] truncate">{label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </div>
  );
};

export default MessageBubble;
