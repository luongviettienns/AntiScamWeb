import React, { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '../../components/ui/card';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { getAdminAiSettings, testAdminGeminiApiKey, updateAdminGeminiApiKey } from '../../services/api';
import { KeyRound, Loader2, ShieldCheck, ShieldAlert, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

type AiSettings = {
  configured: boolean;
  provider: 'gemini';
  apiKeyMasked: string | null;
  source: 'db' | 'env' | null;
  updatedAt: string | null;
  updatedByUserId: string | null;
};

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AiSettings | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isTesting, setIsTesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [testMessage, setTestMessage] = useState<string | null>(null);
  const [testPassed, setTestPassed] = useState<boolean | null>(null);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const data = await getAdminAiSettings();
      setSettings(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể tải cấu hình AI');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleTestKey = async () => {
    if (!apiKey.trim()) {
      toast.error('Vui lòng nhập Gemini API key');
      return;
    }

    setIsTesting(true);
    setTestMessage(null);
    setTestPassed(null);
    try {
      const result = await testAdminGeminiApiKey(apiKey.trim());
      setTestPassed(true);
      setTestMessage(result.message || 'Gemini API key hợp lệ');
      toast.success('Kiểm tra API key thành công');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini API key không hợp lệ';
      setTestPassed(false);
      setTestMessage(message);
      toast.error(message);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveKey = async () => {
    if (!apiKey.trim()) {
      toast.error('Vui lòng nhập Gemini API key');
      return;
    }

    setIsSaving(true);
    try {
      const result = await updateAdminGeminiApiKey(apiKey.trim(), false);
      toast.success(result.message || 'Đã lưu Gemini API key');
      setApiKey('');
      setShowKey(false);
      setTestMessage(null);
      setTestPassed(null);
      await loadSettings();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không thể lưu Gemini API key');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Cấu hình AI</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Quản lý Gemini API key cho backend. Ở phase hiện tại, sau khi lưu thành công bạn cần restart backend để áp dụng đầy đủ.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="w-5 h-5" /> Trạng thái Gemini hiện tại
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" /> Đang tải cấu hình...
            </div>
          ) : settings ? (
            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2">
                {settings.configured ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                )}
                <span>
                  Trạng thái: <strong>{settings.configured ? 'Đã cấu hình' : 'Chưa cấu hình'}</strong>
                </span>
              </div>
              <div>
                Provider: <strong>{settings.provider}</strong>
              </div>
              <div>
                Source hiện tại: <strong>{settings.source ?? 'none'}</strong>
              </div>
              <div>
                API key hiện tại: <strong>{settings.apiKeyMasked ?? 'Chưa có'}</strong>
              </div>
              <div>
                Cập nhật gần nhất: <strong>{settings.updatedAt ? new Date(settings.updatedAt).toLocaleString('vi-VN') : 'Chưa có'}</strong>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cập nhật Gemini API key</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="gemini-api-key">Gemini API key mới</Label>
            <div className="relative">
              <Input
                id="gemini-api-key"
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Nhập Gemini API key mới"
                className="pr-10"
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => !prev)}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Key sẽ được kiểm tra và lưu ở backend dưới dạng mã hóa. Hệ thống không hiển thị lại raw key sau khi lưu.
            </p>
          </div>

          {testMessage && (
            <div className={`rounded-lg border px-3 py-2 text-sm ${testPassed ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
              {testMessage}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Button onClick={handleTestKey} disabled={isTesting || isSaving} variant="outline">
              {isTesting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Kiểm tra key
            </Button>
            <Button onClick={handleSaveKey} disabled={isSaving || isTesting}>
              {isSaving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Lưu cấu hình
            </Button>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Sau khi lưu thành công, bạn cần <strong>restart backend</strong> để các runtime service hiện tại áp dụng key mới đầy đủ.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
