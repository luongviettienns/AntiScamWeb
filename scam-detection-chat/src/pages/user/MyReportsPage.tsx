import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Phone, ShieldCheck, Send, Info, List, Loader2, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { createScamReport, getMyScamReports } from '../../services/api';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { Label } from '../../components/ui/label';
import { useAuthStore } from '../../store/useAuthStore';
import { Link } from 'react-router-dom';

function formatRelativeTime(dateValue: string | Date) {
  const date = new Date(dateValue);
  const diffMs = Date.now() - date.getTime();
  const minutes = Math.floor(diffMs / 60000);

  if (minutes < 1) return 'Vừa xong';
  if (minutes < 60) return `${minutes} phút trước`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} giờ trước`;

  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} ngày trước`;

  return date.toLocaleDateString('vi-VN');
}

function statusMeta(status: 'PENDING' | 'APPROVED' | 'REJECTED') {
  switch (status) {
    case 'APPROVED':
      return {
        label: 'Đã duyệt',
        icon: CheckCircle2,
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/50',
      };
    case 'REJECTED':
      return {
        label: 'Từ chối',
        icon: XCircle,
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50',
      };
    default:
      return {
        label: 'Chờ duyệt',
        icon: Clock,
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50',
      };
  }
}

export default function MyReportsPage() {
  const queryClient = useQueryClient();
  const { token } = useAuthStore();
  const isGuest = !token;
  const [form, setForm] = useState({ phoneNumber: '', scamTactic: '', details: '' });
  const [success, setSuccess] = useState('');

  const { data: reportsData, isLoading: isReportsLoading } = useQuery({
    queryKey: ['myReports'],
    queryFn: () => getMyScamReports({ limit: 50 }),
    enabled: !isGuest,
  });

  const reports = reportsData?.items || [];

  const mutation = useMutation({
    mutationFn: createScamReport,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myReports'] });
      setSuccess('Cảm ơn bạn! Báo cáo đã được ghi nhận chờ kiểm duyệt.');
      setForm({ phoneNumber: '', scamTactic: '', details: '' });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess('');
    mutation.mutate(form);
  };

  return (
    <div className="flex h-full flex-col p-4 md:p-8 overflow-auto w-full">
      <div className="mx-auto w-full max-w-4xl space-y-10">
        <div className="text-center space-y-2">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Gửi báo cáo <span className="text-rose-600">kẻ lừa đảo</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">
            Góp phần bảo vệ cộng đồng bằng cách chia sẻ các số điện thoại lừa đảo bạn gặp phải và theo dõi trạng thái các báo cáo bạn đã gửi.
          </p>
        </div>

        <section>
          <Card className="border-rose-100 dark:border-rose-900/30 shadow-lg shadow-rose-900/5 dark:bg-slate-900/50 backdrop-blur-sm overflow-hidden">
            <form onSubmit={handleSubmit}>
              <CardHeader className="bg-rose-50/50 dark:bg-rose-950/10 border-b border-rose-100 dark:border-rose-900/20 pb-5">
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                  <AlertTriangle className="w-5 h-5 text-rose-600" /> Báo cáo nhanh
                </CardTitle>
                <CardDescription>
                  Chỉ cần cung cấp số máy và thủ đoạn, báo cáo sẽ được ghi nhận để kiểm duyệt và đồng bộ vào hệ thống.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                {isGuest && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50">
                    Bạn cần <Link to="/login" className="font-semibold underline">đăng nhập</Link> để gửi và theo dõi báo cáo của mình.
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="phoneNumber" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Số điện thoại <span className="text-rose-600">*</span>
                    </Label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="phoneNumber"
                        value={form.phoneNumber}
                        onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                        placeholder="Ví dụ: 0987123456"
                        className="pl-10 h-10 bg-white dark:bg-slate-950"
                        disabled={mutation.isPending || isGuest}
                        required
                      />
                    </div>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="scamTactic" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Thủ đoạn ngắn gọn <span className="text-rose-600">*</span>
                    </Label>
                    <div className="relative">
                      <AlertTriangle className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                      <Input
                        id="scamTactic"
                        value={form.scamTactic}
                        onChange={(e) => setForm({ ...form, scamTactic: e.target.value })}
                        placeholder="Ví dụ: Giả danh công an..."
                        className="pl-10 h-10 bg-white dark:bg-slate-950"
                        disabled={mutation.isPending || isGuest}
                        required
                      />
                    </div>
                  </div>
                </div>

                <div>
                  {mutation.isError && (
                    <div className="flex items-center gap-2 text-sm text-destructive font-medium bg-destructive/10 p-3 rounded-lg border border-destructive/20 mb-2">
                      <Info className="w-4 h-4 shrink-0" />
                      {mutation.error instanceof Error ? mutation.error.message : 'Có lỗi xảy ra'}
                    </div>
                  )}
                  {success && (
                    <div className="flex items-center gap-2 text-sm text-green-700 font-medium bg-green-50 p-3 rounded-lg border border-green-200 dark:bg-green-950/40 dark:text-green-400 dark:border-green-900/50 mb-2">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      {success}
                    </div>
                  )}
                </div>
              </CardContent>
              <CardFooter className="bg-slate-50 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800/60 p-4 flex justify-end">
                <Button
                  type="submit"
                  className="bg-rose-600 hover:bg-rose-700 text-white font-semibold shadow-md shadow-rose-600/20 px-8"
                  disabled={mutation.isPending || isGuest || !form.phoneNumber || !form.scamTactic}
                >
                  <Send className="h-4 w-4 mr-2" />
                  Gửi báo cáo
                </Button>
              </CardFooter>
            </form>
          </Card>
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <List className="w-5 h-5 text-slate-400" /> Báo cáo của tôi
            </h2>
          </div>

          <Card className="shadow-sm border-slate-200 dark:border-slate-800 overflow-hidden">
            {isGuest ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Đăng nhập để xem danh sách báo cáo của bạn.
              </div>
            ) : isReportsLoading ? (
              <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin" /> Đang tải báo cáo...
              </div>
            ) : reports.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                Bạn chưa gửi báo cáo nào.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {reports.map((report: any) => {
                  const meta = statusMeta(report.status);
                  const StatusIcon = meta.icon;
                  return (
                    <div key={report.id} className="p-4 flex flex-col gap-3 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/50 flex items-center justify-center shrink-0">
                            <AlertTriangle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
                          </div>
                          <div>
                            <p className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono tracking-tight">{report.phoneNumber}</p>
                            <p className="text-sm text-slate-600 dark:text-slate-400">{report.scamTactic}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold ${meta.badgeClass}`}>
                            <StatusIcon className="w-3.5 h-3.5" />
                            {meta.label}
                          </div>
                          <div className="text-xs font-medium text-slate-400 bg-slate-100 dark:bg-slate-800/50 px-2.5 py-1 rounded-md shrink-0 w-fit">
                            {formatRelativeTime(report.createdAt)}
                          </div>
                        </div>
                      </div>

                      {report.details && (
                        <div className="text-sm text-slate-600 dark:text-slate-400 pl-[52px]">
                          {report.details}
                        </div>
                      )}

                      {report.reviewNote && (
                        <div className="ml-[52px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                          <span className="font-semibold">Ghi chú kiểm duyệt:</span> {report.reviewNote}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </section>
      </div>
    </div>
  );
}
