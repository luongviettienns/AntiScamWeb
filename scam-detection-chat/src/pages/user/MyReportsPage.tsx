import React, { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Phone, ShieldCheck, Send, Info, List } from 'lucide-react';
import { createScamReport } from '../../services/api';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { Label } from '../../components/ui/label';

// Mock data list for recent reports
const mockReports = [
  { id: 1, phoneNumber: '0987 *** 123', scamTactic: 'Giả danh ngân hàng Vietcombank', date: 'Vừa xong' },
  { id: 2, phoneNumber: '0912 *** 456', scamTactic: 'Lừa đảo việc làm online (Tuyển dụng Shopee)', date: '5 phút trước' },
  { id: 3, phoneNumber: '0365 *** 789', scamTactic: 'Mạo danh công an yêu cầu cài app', date: '30 phút trước' },
  { id: 4, phoneNumber: '0933 *** 111', scamTactic: 'Cuộc gọi deepfake video mượn tiền', date: '1 giờ trước' },
  { id: 5, phoneNumber: '0888 *** 222', scamTactic: 'Gửi link trúng thưởng giả mạo', date: '2 giờ trước' },
];

export default function MyReportsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ phoneNumber: '', scamTactic: '', details: '' });
  const [success, setSuccess] = useState('');

  const mutation = useMutation({
    mutationFn: createScamReport,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['myReports'] });
      setSuccess('Cảm ơn bạn! Báo cáo đã được ghi nhận chờ kiểm duyệt.');
      setForm({ phoneNumber: '', scamTactic: '', details: '' });
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccess('');
    mutation.mutate(form);
  };

  return (
    <div className="flex h-full flex-col p-4 md:p-8 overflow-auto w-full">
      <div className="mx-auto w-full max-w-3xl space-y-10">
        
        {/* HEADER */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Gửi báo cáo <span className="text-rose-600">kẻ lừa đảo</span>
          </h1>
          <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
            Góp phần bảo vệ cộng đồng bằng cách chia sẻ các số điện thoại lừa đảo bạn gặp phải.
          </p>
        </div>

        {/* ACTION SECTION - Gửi Báo Cáo */}
        <section>
          <Card className="border-rose-100 dark:border-rose-900/30 shadow-lg shadow-rose-900/5 dark:bg-slate-900/50 backdrop-blur-sm overflow-hidden">
            <form onSubmit={handleSubmit}>
              <CardHeader className="bg-rose-50/50 dark:bg-rose-950/10 border-b border-rose-100 dark:border-rose-900/20 pb-5">
                <CardTitle className="flex items-center gap-2 text-lg font-bold">
                  <AlertTriangle className="w-5 h-5 text-rose-600" /> Báo cáo nhanh
                </CardTitle>
                <CardDescription>
                  Chỉ cần cung cấp số máy và thủ đoạn, hệ thống AI sẽ tự phân tích và cập nhật.
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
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
                        disabled={mutation.isPending}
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
                        disabled={mutation.isPending}
                        required
                      />
                    </div>
                  </div>
                </div>
                
                <div className="mt-4">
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
                  disabled={mutation.isPending || !form.phoneNumber || !form.scamTactic}
                >
                  <Send className="h-4 w-4 mr-2" />
                  Gửi báo cáo
                </Button>
              </CardFooter>
            </form>
          </Card>
        </section>

        {/* Danh sách báo cáo gần đây */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold flex items-center gap-2 text-slate-800 dark:text-slate-200">
              <List className="w-5 h-5 text-slate-400" /> Báo cáo gần đây từ cộng đồng
            </h2>
          </div>

          <Card className="shadow-sm border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {mockReports.map((r) => (
                <div key={r.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-900/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/50 flex items-center justify-center shrink-0">
                      <AlertTriangle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
                    </div>
                    <div>
                      <p className="text-base font-bold text-slate-900 dark:text-slate-100 font-mono tracking-tight">{r.phoneNumber}</p>
                      <p className="text-sm text-slate-600 dark:text-slate-400">{r.scamTactic}</p>
                    </div>
                  </div>
                  <div className="text-xs font-medium text-slate-400 bg-slate-100 dark:bg-slate-800/50 px-2.5 py-1 rounded-md shrink-0 w-fit">
                    {r.date}
                  </div>
                </div>
              ))}
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-900/30 border-t border-slate-100 dark:border-slate-800 text-center">
              <p className="text-xs text-slate-500">
                Dữ liệu mô phỏng. Khi triển khai thực tế sẽ tải từ hệ thống máy chủ.
              </p>
            </div>
          </Card>
        </section>

      </div>
    </div>
  );
}
