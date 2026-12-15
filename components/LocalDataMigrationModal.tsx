import React, { useState } from 'react';
import {
    LocalScanResult,
    MigrationReport,
    migrateDiscoveredDataToCloud
} from '../utils/localDataScanner.ts';

interface LocalDataMigrationModalProps {
    isOpen: boolean;
    scanResult: LocalScanResult | null;
    onClose: () => void;
    onMigrationComplete: (report: MigrationReport) => void;
}

const LocalDataMigrationModal: React.FC<LocalDataMigrationModalProps> = ({
    isOpen,
    scanResult,
    onClose,
    onMigrationComplete
}) => {
    const [isMigrating, setIsMigrating] = useState(false);
    const [progress, setProgress] = useState<{ processed: number; total: number; currentLabel: string } | null>(null);
    const [report, setReport] = useState<MigrationReport | null>(null);

    if (!isOpen || !scanResult) return null;

    const handleApproveAndMigrate = async () => {
        setIsMigrating(true);
        setReport(null);
        setProgress({ processed: 0, total: scanResult.totalUnmigratedRecords, currentLabel: 'بدء الترحيل...' });
        try {
            const res = await migrateDiscoveredDataToCloud(scanResult, (info) => {
                setProgress(info);
            });
            setReport(res);
            onMigrationComplete(res);
        } finally {
            setIsMigrating(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[100] flex items-center justify-center p-4" dir="rtl">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200">
                {/* Header */}
                <div className="bg-gradient-to-l from-emerald-800 to-slate-900 text-white px-6 py-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <span className="text-2xl">☁️</span>
                        <div>
                            <h2 className="text-lg font-bold">اكتشاف بيانات محلية غير مُرحّلة للسحابة</h2>
                            <p className="text-xs text-emerald-200">
                                تم فحص الذاكرة المحلية للمتصفح (localStorage &amp; IndexedDB) على هذا الجهاز
                            </p>
                        </div>
                    </div>
                    {!isMigrating && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="text-slate-300 hover:text-white text-xl font-bold px-2"
                            title="تأجيل وإغلاق"
                        >
                            ✕
                        </button>
                    )}
                </div>

                {/* Body */}
                <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
                    {!report ? (
                        <>
                            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 leading-relaxed">
                                ⚠️ توجد بيانات مخزنة محلياً على هذا الجهاز لم تُرفع بعد إلى قاعدة البيانات السحابية (Supabase).
                                <br />
                                <strong>ملاحظة أمان:</strong> لن يتم حذف أي بيانات من جهازك، ولن يتم تعليمها كمُرحّلة إلا بعد تأكيد نجاح الحفظ من السحابة.
                            </div>

                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                <div className="bg-slate-50 px-4 py-2 text-xs font-bold text-slate-700 border-b border-slate-200 flex justify-between">
                                    <span>نوع البيانات المكتشفة</span>
                                    <span>عدد السجلات غير المرحّلة</span>
                                </div>
                                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                                    {scanResult.tables.map((t) => (
                                        <div key={t.table} className="px-4 py-2.5 flex items-center justify-between text-sm">
                                            <span className="font-semibold text-slate-800">{t.label}</span>
                                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                                                {t.unmigratedRows.length} سجل
                                            </span>
                                        </div>
                                    ))}
                                    {scanResult.kvEntries.map((kv) => (
                                        <div key={kv.kvKey} className="px-4 py-2.5 flex items-center justify-between text-sm">
                                            <span className="font-semibold text-slate-800">{kv.label}</span>
                                            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-bold">
                                                {kv.count} سجل
                                            </span>
                                        </div>
                                    ))}
                                </div>
                                <div className="bg-slate-50 px-4 py-2 text-xs font-bold text-slate-800 border-t border-slate-200 flex justify-between">
                                    <span>الإجمالي المكتشف للترحيل</span>
                                    <span className="text-emerald-700">{scanResult.totalUnmigratedRecords} سجل</span>
                                </div>
                            </div>

                            {isMigrating && progress && (
                                <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 space-y-2">
                                    <div className="flex justify-between text-xs font-bold text-blue-900">
                                        <span>جاري الترحيل الآمن: {progress.currentLabel}</span>
                                        <span>{progress.processed} / {progress.total}</span>
                                    </div>
                                    <div className="w-full h-2.5 bg-blue-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-emerald-600 transition-all duration-200"
                                            style={{ width: `${progress.total > 0 ? Math.round((progress.processed / progress.total) * 100) : 0}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </>
                    ) : (
                        <div className="space-y-4">
                            <div className={`p-4 rounded-xl border ${
                                report.failed === 0
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                    : 'bg-amber-50 border-amber-200 text-amber-900'
                            }`}>
                                <h3 className="font-bold text-base mb-1">
                                    {report.failed === 0 ? '✅ اكتمل الترحيل للسحابة بنجاح!' : '⚠️ اكتمل الترحيل مع بعض الملاحظات'}
                                </h3>
                                <p className="text-sm font-semibold">
                                    تم ترحيل <span className="text-emerald-700 font-bold">{report.succeeded}</span> سجل
                                    {' / '}
                                    فشل <span className="text-rose-700 font-bold">{report.failed}</span> سجل
                                </p>
                                {report.totalCloudRecords > 0 && (
                                    <p className="text-xs mt-1 text-slate-600">
                                        تم التحقق من Supabase: إجمالي السجلات الفعلية الآن على السحابة = <strong>{report.totalCloudRecords}</strong> سجل.
                                    </p>
                                )}
                            </div>

                            {report.failures.length > 0 && (
                                <div className="border border-rose-200 rounded-xl overflow-hidden">
                                    <div className="bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800 border-b border-rose-200">
                                        تفاصيل السجلات التي تعذر ترحيلها ({report.failures.length}):
                                    </div>
                                    <div className="max-h-40 overflow-y-auto divide-y divide-rose-100 text-xs">
                                        {report.failures.map((f, idx) => (
                                            <div key={idx} className="px-3 py-2 text-rose-900">
                                                <span className="font-bold">[{f.source} - {f.id}]:</span> {f.reason}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-3">
                    {!report ? (
                        <>
                            <button
                                type="button"
                                onClick={onClose}
                                disabled={isMigrating}
                                className="px-4 py-2 rounded-xl text-sm font-bold bg-slate-200 hover:bg-slate-300 text-slate-700 disabled:opacity-50"
                            >
                                تأجيل
                            </button>
                            <button
                                type="button"
                                onClick={handleApproveAndMigrate}
                                disabled={isMigrating}
                                className="px-5 py-2 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md disabled:opacity-50 flex items-center gap-2"
                            >
                                <span>{isMigrating ? '⏳' : '⬆️'}</span>
                                <span>{isMigrating ? 'جاري الترحيل...' : 'موافقة وترحيل للسحابة'}</span>
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-6 py-2 rounded-xl text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-md"
                        >
                            إغلاق ومزامنة الشاشة
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
};

export default LocalDataMigrationModal;
