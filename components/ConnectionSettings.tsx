import React, { useState, useEffect } from 'react';
import apiService from '../services/api.ts';
import { getSupabaseConfig } from '../services/supabaseClient.ts';

interface ConnectionSettingsProps {
    isOpen: boolean;
    onClose: () => void;
}

const ConnectionSettings: React.FC<ConnectionSettingsProps> = ({ isOpen, onClose }) => {
    const defaultAutoUrl = `http://${window.location.hostname || 'localhost'}:4000`;
    const [serverUrl, setServerUrl] = useState(
        localStorage.getItem('serverUrl') || defaultAutoUrl
    );
    const [supabaseUrl, setSupabaseUrl] = useState(
        getSupabaseConfig().url || 'https://exzcorfrrskukyhmkjkk.supabase.co'
    );
    const [supabaseAnonKey, setSupabaseAnonKey] = useState(
        getSupabaseConfig().anonKey || ''
    );
    const [status, setStatus] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setServerUrl(localStorage.getItem('serverUrl') || `http://${window.location.hostname || 'localhost'}:4000`);
            const cfg = getSupabaseConfig();
            setSupabaseUrl(cfg.url || 'https://exzcorfrrskukyhmkjkk.supabase.co');
            setSupabaseAnonKey(cfg.anonKey || '');
            setStatus('');
        }
    }, [isOpen]);

    const handleTest = async () => {
        setIsLoading(true);
        setStatus('');
        try {
            if (supabaseUrl.trim() && supabaseAnonKey.trim()) {
                localStorage.setItem('supabaseUrl', supabaseUrl.trim().replace(/\/+$/, ''));
                localStorage.setItem('supabaseAnonKey', supabaseAnonKey.trim());
            } else {
                apiService.setServerUrl(serverUrl);
            }
            const result = await apiService.checkHealth();
            if (result?.connected) {
                setStatus(`✅ متصل بنجاح (${result.databaseLabel || result.database}) - ${result.latencyMs ?? 0} ms • ${result.totalCloudRecords ?? 0} سجل`);
                window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
            } else {
                setStatus(`❌ ${result?.error || 'تعذر الاتصال بقاعدة البيانات'}`);
            }
        } catch (error: any) {
            setStatus(`❌ فشل الاتصال: ${error?.message || 'تأكد من تشغيل الخادم أو مفاتيح Supabase'}`);
        } finally {
            setIsLoading(false);
        }
    };

    const handleSave = () => {
        if (supabaseUrl.trim() && supabaseAnonKey.trim()) {
            localStorage.setItem('supabaseUrl', supabaseUrl.trim().replace(/\/+$/, ''));
            localStorage.setItem('supabaseAnonKey', supabaseAnonKey.trim());
        } else {
            localStorage.removeItem('supabaseUrl');
            localStorage.removeItem('supabaseAnonKey');
            apiService.setServerUrl(serverUrl);
        }
        window.dispatchEvent(new CustomEvent('erp:cloud-refresh'));
        setStatus('✅ تم حفظ الإعدادات بنجاح');
        setTimeout(() => {
            onClose();
        }, 1000);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
            <div className="bg-white rounded-lg shadow-2xl p-6 w-full max-w-md m-4" onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center justify-between mb-6">
                    <h2 className="text-2xl font-bold text-gray-800">⚙️ إعدادات الاتصال بالخادم</h2>
                    <button
                        onClick={onClose}
                        className="text-gray-500 hover:text-gray-700 transition-colors"
                    >
                        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                <div className="space-y-4">
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
                        <div className="text-xs font-bold text-emerald-900">☁️ الربط السحابي المباشر (Supabase / Vercel)</div>
                        <div>
                            <label className="block text-[11px] font-medium text-emerald-800 mb-1">Supabase Project URL</label>
                            <input
                                type="text"
                                value={supabaseUrl}
                                onChange={(e) => setSupabaseUrl(e.target.value)}
                                placeholder="https://exzcorfrrskukyhmkjkk.supabase.co"
                                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-lg bg-white"
                                dir="ltr"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-medium text-emerald-800 mb-1">Supabase Anon Key (اختياري إذا كان مضافاً في Vercel)</label>
                            <input
                                type="password"
                                value={supabaseAnonKey}
                                onChange={(e) => setSupabaseAnonKey(e.target.value)}
                                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                                className="w-full px-3 py-2 text-xs border border-emerald-300 rounded-lg bg-white"
                                dir="ltr"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-2">
                            أو عنوان الخادم المحلي (Local Server URL)
                        </label>
                        <input
                            type="text"
                            value={serverUrl}
                            onChange={(e) => setServerUrl(e.target.value)}
                            placeholder="http://192.168.1.10:4000"
                            className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                            dir="ltr"
                        />
                        <p className="text-xs text-gray-500 mt-1">
                            💡 للاتصال المحلي: http://localhost:4000<br />
                            💡 للاتصال من الشبكة: http://[IP]:4000
                        </p>
                    </div>

                    {status && (
                        <div className={`p-3 rounded-lg ${status.startsWith('✅')
                                ? 'bg-green-50 text-green-800 border border-green-200'
                                : 'bg-red-50 text-red-800 border border-red-200'
                            }`}>
                            {status}
                        </div>
                    )}

                    <div className="flex gap-3 mt-6">
                        <button
                            onClick={handleTest}
                            disabled={isLoading}
                            className="flex-1 bg-blue-500 hover:bg-blue-600 text-white px-4 py-3 rounded-lg font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isLoading ? '🔄 جاري الاختبار...' : '🔍 اختبار الاتصال'}
                        </button>
                        <button
                            onClick={handleSave}
                            className="flex-1 bg-green-500 hover:bg-green-600 text-white px-4 py-3 rounded-lg font-medium transition-colors"
                        >
                            💾 حفظ
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                localStorage.removeItem('serverUrl');
                                const autoUrl = `http://${window.location.hostname || 'localhost'}:4000`;
                                setServerUrl(autoUrl);
                                apiService.baseUrl = autoUrl;
                                setStatus(`✅ تم التفعيل التلقائي: ${autoUrl}`);
                            }}
                            className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-3 rounded-lg font-medium transition-colors text-xs"
                            title="مسح العنوان اليدوي والاعتماد على الاكتشاف التلقائي"
                        >
                            تلقائي
                        </button>
                    </div>
                </div>

                <div className="mt-6 p-4 bg-blue-50 rounded-lg border border-blue-200">
                    <h3 className="font-bold text-blue-900 mb-2">📌 ملاحظات:</h3>
                    <ul className="text-sm text-blue-800 space-y-1">
                        <li>• تأكد من تشغيل الخادم أولاً</li>
                        <li>• للحصول على IP الخادم: افتح CMD واكتب ipconfig</li>
                        <li>• تأكد من إيقاف الجدار الناري (Firewall) للمنفذ 4000</li>
                    </ul>
                </div>
            </div>
        </div>
    );
};

export default ConnectionSettings;
