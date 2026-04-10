import React, { useEffect, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, ShieldX, FileSearch, Loader2, Filter } from 'lucide-react';
import { getAdminScamReports, getAdminScamReport, approveScamReport, rejectScamReport } from '../../services/api';
import { Card, CardContent } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';

const statusTone: Record<string, any> = {
  PENDING: { label: 'Chờ duyệt', variant: 'secondary' },
  APPROVED: { label: 'Đã duyệt', variant: 'default' },
  REJECTED: { label: 'Từ chối', variant: 'destructive' },
};

function StatusPill({ status }: { status: string }) {
  const tone = statusTone[status] || statusTone.PENDING;
  return (
    <Badge variant={tone.variant} className="px-2.5 py-0.5 text-xs font-semibold">
      {tone.label}
    </Badge>
  );
}

export default function AdminReportsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);

  const { data: reportsData, isLoading } = useQuery({
    queryKey: ['adminReports', statusFilter, searchPhone],
    queryFn: async () => {
      const resp = await getAdminScamReports({ limit: 50, status: statusFilter, phoneNumber: searchPhone });
      return resp.items || [];
    }
  });

  const { data: selectedReport, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['adminReportDetail', selectedReportId],
    queryFn: () => getAdminScamReport(selectedReportId!),
    enabled: !!selectedReportId,
  });

  const handleFilter = () => {
    setSearchPhone(phoneNumber);
  };

  const approveMutation = useMutation({
    mutationFn: ({ id, payload }: any) => approveScamReport(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminReports'] });
      queryClient.invalidateQueries({ queryKey: ['adminReportDetail'] });
    }
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, payload }: any) => rejectScamReport(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminReports'] });
      queryClient.invalidateQueries({ queryKey: ['adminReportDetail'] });
    }
  });

  const [draft, setDraft] = useState({ reviewNote: '', moderationSummary: '', primaryScamTactic: '' });

  // Sync draft when report is loaded
  useEffect(() => {
    if (selectedReport) {
       setDraft({
         reviewNote: selectedReport?.reviewNote || '',
         moderationSummary: selectedReport?.approvedPhone?.moderationSummary || selectedReport?.details || '',
         primaryScamTactic: selectedReport?.approvedPhone?.primaryScamTactic || selectedReport?.scamTactic || '',
       });
    }
  }, [selectedReport]);

  const onApprove = () => {
    if (!selectedReport) return;
    approveMutation.mutate({
      id: selectedReport.id,
      payload: {
        reviewNote: draft.reviewNote || null,
        moderationSummary: draft.moderationSummary || null,
        primaryScamTactic: draft.primaryScamTactic,
      }
    });
  };

  const onReject = () => {
    if (!selectedReport) return;
    rejectMutation.mutate({
      id: selectedReport.id,
      payload: { reviewNote: draft.reviewNote }
    });
  };

  const isActing = approveMutation.isPending || rejectMutation.isPending;

  return (
    <div className="flex h-full w-full gap-4 p-4 lg:p-6 overflow-hidden">
      {/* Queue Sidebar */}
      <div className="w-full md:w-1/3 lg:w-[400px] flex flex-col gap-4 border-r pr-4">
        <div className="flex justify-between items-center shrink-0">
          <h2 className="text-lg font-bold">Queue Xét duyệt</h2>
          <Badge variant="outline" className="text-muted-foreground">{reportsData?.length || 0} mục</Badge>
        </div>
        
        <div className="flex flex-col gap-2 shrink-0">
          <div className="flex gap-1.5 p-1 bg-muted rounded-xl">
            {['PENDING', 'APPROVED', 'REJECTED'].map((s) => (
              <button
                key={s}
                onClick={() => { setStatusFilter(s); setSelectedReportId(null); }}
                className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${statusFilter === s ? 'bg-background shadow-sm' : 'text-muted-foreground hover:bg-muted-foreground/10'}`}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input 
              value={phoneNumber} onChange={e => setPhoneNumber(e.target.value)} 
              placeholder="Lọc số điện thoại..." className="h-9 text-sm" 
              onKeyDown={(e) => e.key === 'Enter' && handleFilter()}
            />
            <Button variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={handleFilter}>
               <Filter className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto pr-1 pb-4">
           {isLoading ? (
              <div className="flex justify-center p-8"><Loader2 className="animate-spin w-5 h-5 text-muted-foreground" /></div>
           ) : reportsData?.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center border border-dashed rounded-xl mt-2">
                <FileSearch className="w-8 h-8 opacity-40 mb-2 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">Không có dữ liệu</p>
              </div>
           ) : (
              <div className="flex flex-col gap-2">
                {reportsData?.map((r: any) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedReportId(r.id)}
                    className={`text-left w-full p-3 rounded-xl border transition-all ${
                      selectedReportId === r.id 
                        ? 'border-primary ring-1 ring-primary shadow-sm bg-blue-50/50 dark:bg-blue-900/10' 
                        : 'border-border hover:bg-muted/50'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-semibold text-sm">{r.phoneNumber}</span>
                      <StatusPill status={r.status} />
                    </div>
                    <p className="text-xs font-medium text-rose-600 line-clamp-1">{r.scamTactic}</p>
                    <p className="text-[10px] text-muted-foreground mt-2">
                      Ngày tạo: {new Date(r.createdAt).toLocaleString('vi')}
                    </p>
                  </button>
                ))}
              </div>
           )}
        </div>
      </div>

      {/* Detail Area */}
      <div className="flex-1 overflow-y-auto">
        {!selectedReportId ? (
          <div className="flex h-full items-center justify-center border border-dashed rounded-xl bg-muted/20">
             <div className="text-center p-8 max-w-sm">
                <FileSearch className="w-12 h-12 mx-auto opacity-20 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-muted-foreground mb-2">Chọn một báo cáo</h3>
                <p className="text-sm text-muted-foreground">Vui lòng chọn báo cáo từ thanh bên trái để xem chi tiết và thực hiện kiểm duyệt.</p>
             </div>
          </div>
        ) : isLoadingDetail ? (
           <div className="flex h-full items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : selectedReport ? (
          <div className="max-w-3xl mx-auto py-2">
            <div className="flex justify-between items-start mb-6 border-b pb-4">
              <div>
                <p className="text-xs uppercase font-bold text-rose-500 tracking-wider mb-1">Moderation Desk</p>
                <h2 className="text-2xl font-bold">{selectedReport.phoneNumber}</h2>
                <p className="text-sm text-muted-foreground mt-1">Báo cáo bởi: {selectedReport.reporter?.name || 'Ẩn danh'} • {selectedReport.reporter?.email || 'N/A'}</p>
              </div>
              <StatusPill status={selectedReport.status} />
            </div>

            <Card className="mb-6 bg-rose-50/50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/50 shadow-none">
              <CardContent className="p-4">
                <p className="text-xs uppercase font-bold text-rose-600 dark:text-rose-400 mb-2">Thủ đoạn tiếp nhận</p>
                <p className="font-semibold">{selectedReport.scamTactic}</p>
                {selectedReport.details && <p className="text-sm text-muted-foreground mt-2 border-l-2 border-rose-300 pl-3">{selectedReport.details}</p>}
              </CardContent>
            </Card>

            <div className="grid gap-5">
              <div className="grid gap-2">
                <label className="text-sm font-semibold">Thủ đoạn chính thức (Sau duyệt)</label>
                <Input 
                  value={draft.primaryScamTactic} 
                  onChange={e => setDraft({...draft, primaryScamTactic: e.target.value})}
                  disabled={isActing}
                />
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-semibold">Tóm tắt kiểm duyệt (Dành cho AI context)</label>
                <Textarea 
                  value={draft.moderationSummary}
                  onChange={e => setDraft({...draft, moderationSummary: e.target.value})}
                  className="min-h-[100px]"
                  disabled={isActing}
                />
              </div>

              <div className="grid gap-2">
                <label className="text-sm font-semibold">Ghi chú duyệt</label>
                <Textarea 
                  value={draft.reviewNote}
                  onChange={e => setDraft({...draft, reviewNote: e.target.value})}
                  className="min-h-[80px]"
                  disabled={isActing}
                />
              </div>

              <div className="flex gap-3 pt-4 border-t">
                <Button 
                  onClick={onApprove} 
                  disabled={isActing || !draft.primaryScamTactic} 
                  className="bg-emerald-600 hover:bg-emerald-700 font-semibold shadow-md"
                >
                  {approveMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ShieldCheck className="w-4 h-4 mr-2" />}
                  Phê duyệt
                </Button>
                <Button 
                  onClick={onReject} 
                  disabled={isActing || !draft.reviewNote} 
                  variant="destructive"
                  className="font-semibold"
                >
                  {rejectMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ShieldX className="w-4 h-4 mr-2" />}
                  Từ chối
                </Button>
              </div>

              {approveMutation.isError && <p className="text-sm text-destructive mt-2">Lỗi: {approveMutation.error.message}</p>}
              {rejectMutation.isError && <p className="text-sm text-destructive mt-2">Lỗi: {rejectMutation.error.message}</p>}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
