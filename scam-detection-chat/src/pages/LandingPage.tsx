import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert, Zap, Users, Database, ArrowRight,
  CheckCircle, MessageSquare, FileWarning, Shield,
  ChevronRight
} from 'lucide-react';

/* ── Animated counter ── */
function CountUp({ to, suffix = '' }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let start = 0;
    const duration = 1600;
    const step = Math.ceil(to / (duration / 16));
    const timer = setInterval(() => {
      start = Math.min(start + step, to);
      if (ref.current) ref.current.textContent = start.toLocaleString('vi-VN') + suffix;
      if (start >= to) clearInterval(timer);
    }, 16);
    return () => clearInterval(timer);
  }, [to, suffix]);
  return <span ref={ref}>0{suffix}</span>;
}

/* ── Risk badge ── */
function RiskBadge({ level, label }: { level: 'high' | 'medium' | 'safe'; label: string }) {
  const styles = {
    high: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-900',
    medium: 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-900',
    safe: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900',
  };
  const icons = { high: ShieldAlert, medium: Shield, safe: CheckCircle };
  const Icon = icons[level];
  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${styles[level]}`}>
      <Icon className="w-3.5 h-3.5" /> {label}
    </span>
  );
}

/* ── Mock chat demo ── */
function ChatDemo() {
  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
      {/* Chrome bar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80">
        <div className="flex gap-1.5">
          <span className="w-3 h-3 rounded-full bg-rose-400" />
          <span className="w-3 h-3 rounded-full bg-amber-400" />
          <span className="w-3 h-3 rounded-full bg-emerald-400" />
        </div>
        <div className="flex-1 mx-2 h-6 rounded-md bg-slate-200 dark:bg-slate-700 flex items-center px-3">
          <span className="text-[10px] text-slate-400">antiscam.ai/chat</span>
        </div>
      </div>

      {/* Chat messages */}
      <div className="p-4 space-y-3 min-h-[260px]">
        {/* User message */}
        <div className="flex justify-end">
          <div className="bg-blue-600 text-white text-sm px-4 py-2.5 rounded-2xl rounded-tr-sm max-w-[80%]">
            Tôi nhận được tin nhắn bảo chuyển 2 triệu để nhận thưởng 50 triệu từ ngân hàng, có nên tin không?
          </div>
        </div>

        {/* Bot response */}
        <div className="flex gap-2.5">
          <div className="w-8 h-8 rounded-full bg-rose-600 flex items-center justify-center shrink-0 mt-1">
            <ShieldAlert className="w-4 h-4 text-white" />
          </div>
          <div className="flex-1 max-w-[80%] space-y-2">
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-sm px-4 py-2.5 rounded-2xl rounded-tl-sm text-rose-900 dark:text-rose-100">
              Đây là dấu hiệu lừa đảo rất rõ ràng. Không ai tặng tiền thưởng miễn phí yêu cầu chuyển tiền trước.
            </div>
            {/* Analysis card */}
            <div className="bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-900/50 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" /> Cảnh báo lừa đảo
                </span>
                <RiskBadge level="high" label="Rủi ro cao · 95%" />
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {['Yêu cầu chuyển tiền trước', 'Hứa hẹn thưởng lớn', 'Ngân hàng giả mạo'].map(s => (
                  <span key={s} className="text-[10px] bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-2 py-0.5 rounded-full font-medium">{s}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════
   LANDING PAGE
══════════════════════════════════════════════ */
export default function LandingPage() {
  return (
    <div className="w-full">

      {/* ── Hero Section ── */}
      <section className="relative min-h-[88vh] flex items-center justify-center overflow-hidden bg-slate-950">
        {/* Grid background */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)`,
            backgroundSize: '60px 60px',
          }}
        />
        {/* Red glow: chỉ 1 điểm nhỏ, không phải mesh gradient */}
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full bg-rose-600/10 blur-[120px] pointer-events-none" />

        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-24 grid lg:grid-cols-2 gap-16 items-center">
          {/* Left: copy */}
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-rose-900/60 bg-rose-950/40 text-rose-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
              Được hỗ trợ bởi Google Gemini AI
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.05]">
              Phát hiện lừa đảo{' '}
              <span className="text-rose-500">ngay lập tức</span>{' '}
              trước khi quá muộn
            </h1>

            <p className="text-lg text-slate-400 leading-relaxed max-w-lg">
              Dán tin nhắn, số điện thoại hay đường link nghi ngờ — AI sẽ phân tích và cảnh báo rủi ro trong vài giây, dựa trên cơ sở dữ liệu lừa đảo cập nhật liên tục từ cộng đồng.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <Link
                to="/chat"
                className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-rose-600 text-white font-semibold text-base hover:bg-rose-500 shadow-lg shadow-rose-600/30 hover:shadow-rose-500/40 transition-all hover:-translate-y-0.5 active:translate-y-0"
              >
                Phân tích ngay — miễn phí
                <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl border border-slate-700 text-slate-300 font-medium text-base hover:bg-slate-800 hover:border-slate-600 transition-colors"
              >
                Tạo tài khoản
              </Link>
            </div>

            {/* Social proof */}
            <div className="flex items-center gap-6 text-sm text-slate-500">
              <div className="flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>Miễn phí hoàn toàn</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>Không cần cài đặt</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle className="w-4 h-4 text-emerald-500" />
                <span>RAG knowledge base</span>
              </div>
            </div>
          </div>

          {/* Right: demo UI */}
          <div className="hidden lg:block">
            <ChatDemo />
          </div>
        </div>

        {/* Bottom fade */}
        <div className="absolute bottom-0 inset-x-0 h-24 bg-gradient-to-t from-white dark:from-slate-950 to-transparent" />
      </section>

      {/* ── Stats Banner ── */}
      <section className="border-y border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900">
        <div className="max-w-5xl mx-auto px-4 py-10 grid grid-cols-2 sm:grid-cols-4 gap-8 text-center">
          {[
            { label: 'Phân tích đã thực hiện', value: 12400, suffix: '+' },
            { label: 'Tình huống lừa đảo', value: 3200, suffix: '+' },
            { label: 'Người dùng tin tưởng', value: 850, suffix: '+' },
            { label: 'Độ chính xác AI', value: 94, suffix: '%' },
          ].map(s => (
            <div key={s.label}>
              <p className="text-3xl font-black text-rose-600 dark:text-rose-500">
                <CountUp to={s.value} suffix={s.suffix} />
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Features Section ── */}
      <section className="py-24 bg-white dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-16">
            <p className="text-rose-600 dark:text-rose-500 text-sm font-bold uppercase tracking-widest mb-3">Tính năng</p>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
              Bảo vệ bạn trước mọi hình thức lừa đảo
            </h2>
            <p className="mt-4 text-slate-500 dark:text-slate-400">
              Hệ thống kết hợp AI và cơ sở tri thức cộng đồng để phân tích toàn diện.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Zap,
                title: 'Phân tích thời gian thực',
                desc: 'Dán nội dung nghi ngờ, AI phân tích ngay trong vài giây với Google Gemini. Hỗ trợ tin nhắn, số điện thoại, đường link.',
                color: 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400',
              },
              {
                icon: Database,
                title: 'RAG Knowledge Base',
                desc: 'Kết quả phân tích được tham chiếu từ kho dữ liệu lừa đảo đã kiểm duyệt, giúp tăng độ chính xác và truy xuất được nguồn gốc.',
                color: 'bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
              },
              {
                icon: Users,
                title: 'Cộng đồng báo cáo',
                desc: 'Người dùng có thể báo cáo số điện thoại lừa đảo. Sau khi được admin kiểm duyệt, dữ liệu sẽ cải thiện AI cho toàn cộng đồng.',
                color: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
              },
            ].map(f => (
              <div key={f.title} className="group p-6 rounded-2xl border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 hover:shadow-md transition-all">
                <div className={`w-11 h-11 rounded-xl ${f.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <f.icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">{f.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ── */}
      <section className="py-24 bg-slate-50 dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-rose-600 dark:text-rose-500 text-sm font-bold uppercase tracking-widest mb-3">Cách hoạt động</p>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
              3 bước đơn giản
            </h2>
          </div>

          <div className="space-y-6">
            {[
              {
                step: '01',
                icon: MessageSquare,
                title: 'Dán nội dung cần kiểm tra',
                desc: 'Nhập tin nhắn, số điện thoại, link, hoặc mô tả tình huống bạn đang đối mặt vào hộp chat.',
              },
              {
                step: '02',
                icon: Zap,
                title: 'AI phân tích và truy xuất',
                desc: 'Gemini AI phân tích nội dung, đồng thời tìm kiếm bằng chứng trong kho tri thức lừa đảo (RAG pipeline).',
              },
              {
                step: '03',
                icon: ShieldAlert,
                title: 'Nhận cảnh báo chi tiết',
                desc: 'Kết quả trả về mức rủi ro (Cao / Trung bình / An toàn), dấu hiệu nghi ngờ và khuyến nghị hành động.',
              },
            ].map((s, i) => (
              <div key={s.step} className="flex gap-5 items-start group">
                <div className="shrink-0 w-12 h-12 rounded-2xl bg-rose-600 flex items-center justify-center text-white font-black text-sm shadow-md shadow-rose-600/20 group-hover:scale-105 transition-transform">
                  {s.step}
                </div>
                <div className="flex-1 pt-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">{s.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{s.desc}</p>
                </div>
                {i < 2 && (
                  <div className="hidden sm:block absolute left-6 mt-12 w-px h-6 bg-slate-200 dark:bg-slate-700" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Risk levels showcase ── */}
      <section className="py-24 bg-white dark:bg-slate-950">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <p className="text-rose-600 dark:text-rose-500 text-sm font-bold uppercase tracking-widest mb-3">Kết quả phân tích</p>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
              Mức độ rủi ro rõ ràng, dễ hiểu
            </h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                level: 'high' as const,
                label: 'Rủi ro cao',
                desc: 'Phát hiện dấu hiệu lừa đảo rõ ràng. Cần cảnh giác ngay lập tức.',
                score: 89,
                color: 'border-rose-200 dark:border-rose-900',
                bar: 'bg-rose-500',
                signs: ['Yêu cầu chuyển tiền trước', 'Ngân hàng giả mạo'],
              },
              {
                level: 'medium' as const,
                label: 'Đáng ngờ',
                desc: 'Có một số điểm bất thường, cần xác minh thêm trước khi hành động.',
                score: 52,
                color: 'border-amber-200 dark:border-amber-900',
                bar: 'bg-amber-500',
                signs: ['Thông tin không rõ ràng', 'URL bất thường'],
              },
              {
                level: 'safe' as const,
                label: 'An toàn',
                desc: 'Không phát hiện dấu hiệu lừa đảo rõ ràng trong nội dung này.',
                score: 12,
                color: 'border-emerald-200 dark:border-emerald-900',
                bar: 'bg-emerald-500',
                signs: ['Nguồn đáng tin cậy', 'Thông tin minh bạch'],
              },
            ].map(card => (
              <div key={card.level} className={`p-5 rounded-2xl border-2 ${card.color} bg-white dark:bg-slate-900`}>
                <div className="flex items-center justify-between mb-3">
                  <RiskBadge level={card.level} label={card.label} />
                  <span className="text-2xl font-black text-slate-700 dark:text-slate-200">{card.score}%</span>
                </div>
                {/* Score bar */}
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mb-3">
                  <div className={`h-full ${card.bar} rounded-full transition-all`} style={{ width: `${card.score}%` }} />
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">{card.desc}</p>
                <div className="space-y-1">
                  {card.signs.map(s => (
                    <div key={s} className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <ChevronRight className="w-3 h-3 shrink-0" />
                      {s}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Report feature ── */}
      <section className="py-24 bg-slate-50 dark:bg-slate-900">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-12 items-center">
            <div>
              <p className="text-rose-600 dark:text-rose-500 text-sm font-bold uppercase tracking-widest mb-3">Cộng đồng</p>
              <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-4">
                Bạn là lá chắn<br />cho cộng đồng
              </h2>
              <p className="text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
                Mỗi báo cáo lừa đảo bạn gửi đều được kiểm duyệt kỹ và đưa vào kho tri thức — giúp AI phát hiện chính xác hơn cho tất cả người dùng.
              </p>
              <ul className="space-y-3">
                {[
                  'Báo cáo số điện thoại lừa đảo',
                  'Admin kiểm duyệt và xác nhận',
                  'Dữ liệu được đưa vào RAG pipeline',
                  'AI ngày càng thông minh hơn',
                ].map(s => (
                  <li key={s} className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-300">
                    <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    {s}
                  </li>
                ))}
              </ul>
              <Link
                to="/reports"
                className="inline-flex items-center gap-2 mt-8 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm hover:opacity-90 transition-opacity"
              >
                <FileWarning className="w-4 h-4" />
                Gửi báo cáo ngay
              </Link>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">Báo cáo gần đây</h4>
              </div>
              {[
                { phone: '0987 *** 123', tactic: 'Giả danh ngân hàng Vietcombank', status: 'APPROVED' },
                { phone: '0912 *** 456', tactic: 'Lừa đảo việc làm online', status: 'APPROVED' },
                { phone: '0365 *** 789', tactic: 'Mạo danh công an', status: 'APPROVED' },
              ].map(r => (
                <div key={r.phone} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-700/50">
                  <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center shrink-0">
                    <Shield className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{r.phone}</p>
                    <p className="text-xs text-slate-500 truncate">{r.tactic}</p>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400">
                    Đã duyệt
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA Section ── */}
      <section className="py-24 bg-slate-950 relative overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)`,
            backgroundSize: '60px 60px',
          }}
        />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full bg-rose-600/10 blur-[100px] pointer-events-none" />
        <div className="relative z-10 max-w-3xl mx-auto px-4 text-center">
          <h2 className="text-4xl sm:text-5xl font-black text-white mb-6">
            Đừng để lừa đảo<br />
            <span className="text-rose-500">lấy mất</span> tiền của bạn
          </h2>
          <p className="text-lg text-slate-400 mb-10">
            Kiểm tra ngay bây giờ — miễn phí, không cần cài đặt, không cần đăng ký.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              to="/chat"
              className="group inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-rose-600 text-white font-bold text-base hover:bg-rose-500 shadow-lg shadow-rose-600/30 transition-all hover:-translate-y-0.5 active:translate-y-0"
            >
              Bắt đầu phân tích ngay
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl border border-slate-700 text-slate-300 font-medium text-base hover:bg-slate-800 transition-colors"
            >
              Tạo tài khoản miễn phí
            </Link>
          </div>
          <p className="mt-8 text-sm text-slate-600">
            Dự án nghiên cứu khoa học sinh viên · Powered by Google Gemini
          </p>
        </div>
      </section>
    </div>
  );
}
