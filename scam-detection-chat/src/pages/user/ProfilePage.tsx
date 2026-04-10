import React from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useQuery } from '@tanstack/react-query';
import { getMyScamReports } from '../../services/api';
import { User, Mail, Shield, Calendar, FileWarning, CheckCircle, XCircle, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function ProfilePage() {
  const { user } = useAuthStore();

  const { data: reportsData } = useQuery({
    queryKey: ['myReports'],
    queryFn: () => getMyScamReports({ limit: 100 }),
  });

  const reports = reportsData?.items || [];
  const stats = {
    total: reports.length,
    approved: reports.filter((r: any) => r.status === 'APPROVED').length,
    pending: reports.filter((r: any) => r.status === 'PENDING').length,
    rejected: reports.filter((r: any) => r.status === 'REJECTED').length,
  };

  return (
    <div className="h-full overflow-auto bg-slate-50 dark:bg-slate-950">
      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        {/* Header Card */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="h-24 bg-gradient-to-r from-rose-600 to-rose-500" />
          <div className="px-6 pb-6">
            <div className="flex items-end gap-4 -mt-10 mb-4">
              <div className="w-20 h-20 rounded-2xl bg-white dark:bg-slate-800 border-4 border-white dark:border-slate-800 flex items-center justify-center shadow-xl">
                <User className="w-10 h-10 text-rose-600" />
              </div>
              <div className="pb-1">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">{user?.name || '—'}</h2>
                <span className={`inline-block text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                  user?.role === 'ADMIN'
                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                    : 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300'
                }`}>
                  {user?.role || 'USER'}
                </span>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoRow icon={Mail} label="Email" value={user?.email || '—'} />
              <InfoRow icon={Shield} label="Vai trò" value={user?.role === 'ADMIN' ? 'Quản trị viên' : 'Người dùng'} />
              {user?.status && <InfoRow icon={CheckCircle} label="Trạng thái" value={user.status === 'ACTIVE' ? 'Đang hoạt động' : user.status} />}
              {user?.createdAt && <InfoRow icon={Calendar} label="Tham gia từ" value={new Date(user.createdAt).toLocaleDateString('vi-VN')} />}
            </div>
          </div>
        </div>

        {/* Contribution Stats */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-200">Đóng góp cộng đồng</h3>
            <Link to="/reports" className="text-sm text-rose-600 hover:underline font-medium">Xem tất cả →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Tổng báo cáo', value: stats.total, icon: FileWarning, color: 'text-slate-600 dark:text-slate-300', bg: 'bg-slate-100 dark:bg-slate-800' },
              { label: 'Đã duyệt', value: stats.approved, icon: CheckCircle, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-950/40' },
              { label: 'Chờ duyệt', value: stats.pending, icon: Clock, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-50 dark:bg-amber-950/40' },
              { label: 'Từ chối', value: stats.rejected, icon: XCircle, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-50 dark:bg-rose-950/40' },
            ].map(s => (
              <div key={s.label} className={`${s.bg} rounded-xl p-4 flex flex-col gap-2`}>
                <s.icon className={`w-5 h-5 ${s.color}`} />
                <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 mb-4">Thao tác nhanh</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <Link to="/chat" className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-rose-300 dark:hover:border-rose-700 hover:bg-rose-50/50 dark:hover:bg-rose-950/20 transition-all group">
              <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-950/50 flex items-center justify-center group-hover:scale-105 transition-transform">
                <Shield className="w-4.5 h-4.5 text-rose-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Kiểm tra số điện thoại</p>
                <p className="text-xs text-slate-500">Phân tích ngay bây giờ</p>
              </div>
            </Link>
            <Link to="/reports" className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-all group">
              <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-950/50 flex items-center justify-center group-hover:scale-105 transition-transform">
                <FileWarning className="w-4.5 h-4.5 text-blue-600" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Gửi báo cáo mới</p>
                <p className="text-xs text-slate-500">Đóng góp cho cộng đồng</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function InfoRow({ icon: Icon, label, value }: { icon: any; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 py-2.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
      <div className="min-w-0">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{value}</p>
      </div>
    </div>
  );
}
