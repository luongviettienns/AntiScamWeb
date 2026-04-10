import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { ShieldAlert, Users, Database, Activity } from 'lucide-react';

export default function AdminDashboardPage() {
  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Tổng quan Hệ thống</h1>
      
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
         <Card>
           <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
             <CardTitle className="text-sm font-medium">Tổng báo cáo rủi ro</CardTitle>
             <ShieldAlert className="h-4 w-4 text-muted-foreground" />
           </CardHeader>
           <CardContent>
             <div className="text-2xl font-bold">1,204</div>
             <p className="text-xs text-muted-foreground">+20.1% so với tháng trước</p>
           </CardContent>
         </Card>
         <Card>
           <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
             <CardTitle className="text-sm font-medium">Người dùng Active</CardTitle>
             <Users className="h-4 w-4 text-muted-foreground" />
           </CardHeader>
           <CardContent>
             <div className="text-2xl font-bold">+573</div>
             <p className="text-xs text-muted-foreground">+12 mới gia nhập tuần này</p>
           </CardContent>
         </Card>
         <Card>
           <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
             <CardTitle className="text-sm font-medium">Knowledge Base Records</CardTitle>
             <Database className="h-4 w-4 text-muted-foreground" />
           </CardHeader>
           <CardContent>
             <div className="text-2xl font-bold">8,349</div>
             <p className="text-xs text-muted-foreground">+392 từ Moderation Queue</p>
           </CardContent>
         </Card>
         <Card>
           <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
             <CardTitle className="text-sm font-medium">API Health</CardTitle>
             <Activity className="h-4 w-4 text-muted-foreground" />
           </CardHeader>
           <CardContent>
             <div className="text-2xl font-bold text-emerald-600">99.8%</div>
             <p className="text-xs text-muted-foreground">Uptime 30 ngày qua</p>
           </CardContent>
         </Card>
      </div>
      
      <Card>
        <CardHeader>
           <CardTitle>Biểu đồ hoạt động hệ thống (Mock)</CardTitle>
        </CardHeader>
        <CardContent className="h-64 flex items-center justify-center border-dashed border-2 rounded-xl mb-4 bg-muted/20">
           <p className="text-muted-foreground text-sm">Interactive charts will be embedded here.</p>
        </CardContent>
      </Card>
    </div>
  );
}
