import React from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Database, Plus } from 'lucide-react';

export default function AdminKnowledgePage() {
  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Knowledge Base (Kho tri thức)</h1>
        <Button><Plus className="w-4 h-4 mr-2" /> Thêm tài liệu mới</Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Danh sách tài liệu</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col items-center justify-center p-12 text-center border-2 border-dashed rounded-lg bg-muted/20">
             <Database className="w-12 h-12 text-muted-foreground opacity-30 mb-4" />
             <h3 className="text-lg font-semibold text-muted-foreground">Tính năng đang xây dựng</h3>
             <p className="text-sm text-muted-foreground mt-2 max-w-md">Khu vực này sẽ cho phép import documents, quản lý vector embeddings và điều chỉnh tham số RAG retrieval.</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
