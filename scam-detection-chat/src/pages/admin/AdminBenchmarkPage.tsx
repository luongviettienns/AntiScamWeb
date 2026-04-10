import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { runBenchmark } from '../../services/api';
import { Loader2 } from 'lucide-react';
import { Badge } from '../../components/ui/badge';

const normalizeBenchmarkData = (data: any) => {
  if (data?.prompt_only && data?.rag) return data;
  if (data?.mode) return { [data.mode]: data };
  return null;
};

export default function AdminBenchmarkPage() {
  const [benchmarkData, setBenchmarkData] = useState<any>(null);
  const [benchmarkMode, setBenchmarkMode] = useState('compare');
  const [isBenchmarkLoading, setIsBenchmarkLoading] = useState(false);

  const handleRunBenchmark = async () => {
    setIsBenchmarkLoading(true);
    try {
      const result = await runBenchmark(benchmarkMode === 'compare' ? undefined : benchmarkMode);
      setBenchmarkData(normalizeBenchmarkData(result));
    } catch (error) {
      console.error('Lỗi khi chạy benchmark', error);
    } finally {
      setIsBenchmarkLoading(false);
    }
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">AI Evaluation & Benchmark</h1>
      <Card className="mb-6">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
             <div>
               <h3 className="font-semibold text-lg">Chạy Evaluator tự động</h3>
               <p className="text-sm text-muted-foreground mt-1">So sánh các mô hình trên bộ Dataset có sẵn của hệ thống.</p>
             </div>
             
             <div className="flex items-center gap-3">
               <div className="flex p-1 bg-muted rounded-lg">
                  {[
                    { id: 'compare', label: 'Tất cả' },
                    { id: 'prompt_only', label: 'Prompt Only' },
                    { id: 'rag', label: 'RAG' },
                  ].map((option) => (
                    <button
                      key={option.id}
                      onClick={() => setBenchmarkMode(option.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        benchmarkMode === option.id ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground hover:bg-muted-foreground/10'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
               </div>
               <Button onClick={handleRunBenchmark} disabled={isBenchmarkLoading}>
                 {isBenchmarkLoading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                 Chạy Benchmark
               </Button>
             </div>
          </div>
        </CardContent>
      </Card>

      {benchmarkData && (
        <div className="grid gap-6 md:grid-cols-2">
          {Object.entries(benchmarkData).map(([mode, result]: [string, any]) => (
            <Card key={mode} className="shadow-sm">
              <CardHeader>
                <CardTitle className="uppercase tracking-wider text-sm text-primary flex justify-between items-center">
                  <span>Mô hình: {mode}</span>
                  <Badge variant={result.accuracy > 0.8 ? 'default' : 'secondary'}>{Math.round(result.accuracy * 100)}% Match</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent>
                 <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="bg-muted px-4 py-3 rounded-lg flex flex-col items-center">
                       <span className="text-xs text-muted-foreground font-semibold">Độ chính xác</span>
                       <span className="text-xl font-bold">{Math.round(result.accuracy * 100)}%</span>
                    </div>
                    <div className="bg-muted px-4 py-3 rounded-lg flex flex-col items-center">
                       <span className="text-xs text-muted-foreground font-semibold">Trả lời đúng</span>
                       <span className="text-xl font-bold">{result.correct} / {result.total}</span>
                    </div>
                 </div>

                 <p className="text-xs text-muted-foreground font-semibold uppercase mb-2 mt-4 tracking-wider">Confusion Matrix</p>
                 <div className="flex gap-4 text-sm mb-4">
                    <span>TP: <span className="font-bold text-emerald-600">{result.confusionMatrix.truePositive}</span></span>
                    <span>FP: <span className="font-bold text-rose-600">{result.confusionMatrix.falsePositive}</span></span>
                    <span>FN: <span className="font-bold text-amber-600">{result.confusionMatrix.falseNegative}</span></span>
                 </div>

                 <p className="text-xs text-muted-foreground font-semibold uppercase mb-2 tracking-wider">Lịch sử đánh giá</p>
                 <div className="max-h-[250px] overflow-y-auto pr-2 flex flex-col gap-2">
                   {result.results.map((item: any) => (
                      <div key={item.id} className={`p-3 text-xs border rounded-lg ${item.correct ? 'bg-emerald-50/30' : 'bg-rose-50/30'} flex flex-col gap-1`}>
                         <div className="font-semibold">{item.text}</div>
                         <div className="flex gap-4 opacity-80 mt-1">
                            <span className={item.expected === 'True' ? 'text-emerald-700' : 'text-rose-700'}>Gốc: {item.expected}</span>
                            <span>Dự đoán: {item.actual}</span>
                         </div>
                      </div>
                   ))}
                 </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
