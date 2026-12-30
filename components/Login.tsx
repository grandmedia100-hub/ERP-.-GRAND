import React, { useState, useEffect } from 'react';
import type { User } from '../types.ts';

interface LoginProps {
  users: User[];
  onLogin: (user: User, rememberMe?: boolean) => void;
}

const Login: React.FC<LoginProps> = ({ users, onLogin }) => {
  const [selectedUsername, setSelectedUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = selectedUsername.trim().toLowerCase();
    if (!cleanUser) {
      setError('يرجى اختيار اسم المستخدم من القائمة');
      return;
    }
    const user = users.find(
      u => u.username.trim().toLowerCase() === cleanUser && u.password === password
    );
    if (user) {
      setError('');
      onLogin(user, rememberMe);
    } else {
      setError('كلمة المرور غير صحيحة للمستخدم المختار');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-900 via-blue-900 to-slate-900 font-['Cairo']">
      <div className="bg-white/10 backdrop-blur-xl p-8 rounded-2xl shadow-2xl border border-white/20 w-full max-w-md transform transition-all hover:scale-[1.01]">
        <div className="text-center mb-8">
          <div className="bg-blue-500 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg shadow-blue-500/50 rotate-3">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">MediaHive ERP</h1>
          <p className="text-blue-200/70 text-sm">نظام إدارة الموارد المتكامل</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5" autoComplete="on" dir="rtl">
          <div className="space-y-2">
            <label htmlFor="login-username" className="text-sm font-semibold text-blue-100 block mr-1">اختر المستخدم</label>
            <select
              id="login-username"
              name="username"
              required
              className="w-full bg-slate-900/80 border border-white/20 rounded-xl px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all cursor-pointer"
              value={selectedUsername}
              onChange={e => { setSelectedUsername(e.target.value); setError(''); }}
            >
              <option value="" className="bg-slate-900 text-blue-200">-- اختر اسمك من القائمة --</option>
              {users.map(u => (
                <option key={u.id || u.username} value={u.username} className="bg-slate-900 text-white">
                  {u.fullName ? `${u.fullName} (${u.username})` : u.username}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="login-password" className="text-sm font-semibold text-blue-100 block mr-1">كلمة المرور</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white placeholder:text-blue-200/40 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-blue-100/90 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={e => setRememberMe(e.target.checked)}
              className="w-4 h-4 rounded accent-blue-500"
            />
            <span>حفظ تسجيل الدخول على هذا الجهاز (يعمل تلقائياً في المرات القادمة)</span>
          </label>

          {error && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-200 text-sm px-4 py-2 rounded-lg text-center animate-shake">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-blue-600/30 hover:shadow-blue-600/50 active:scale-[0.98] mt-4"
          >
            تسجيل الدخول
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-white/10 text-center">
          <p className="text-white/40 text-xs">
            &copy; {new Date().getFullYear()} MediaHive - جميع الحقوق محفوظة
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
