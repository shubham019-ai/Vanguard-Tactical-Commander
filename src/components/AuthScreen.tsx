import React, { useState } from 'react';
import { ShieldAlert, Lock, User, Sparkles, Loader2, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { motion } from 'motion/react';

interface AuthScreenProps {
  onLoginSuccess: (userId: string, token: string, data: any) => void;
}

export default function AuthScreen({ onLoginSuccess }: AuthScreenProps) {
  const [isRegister, setIsRegister] = useState<boolean>(false);
  const [userId, setUserId] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const trimmedUserId = userId.trim();
    const trimmedPassword = password.trim();

    if (!trimmedUserId || !trimmedPassword) {
      setError('Please fill in all fields.');
      return;
    }

    if (trimmedUserId.length < 3) {
      setError('User ID must be at least 3 characters.');
      return;
    }

    if (trimmedPassword.length < 5) {
      setError('Password must be at least 5 characters.');
      return;
    }

    setLoading(true);

    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: trimmedUserId,
          password: trimmedPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }

      if (isRegister) {
        setSuccessMsg('Account created successfully! Auto-logging in...');
        setTimeout(() => {
          onLoginSuccess(data.userId, data.token, data.data);
        }, 1500);
      } else {
        onLoginSuccess(data.userId, data.token, data.data);
      }
    } catch (err: any) {
      setError(err.message || 'Connection failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-zinc-950 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative ambient blobs */}
      <div className="absolute top-1/4 left-1/4 h-96 w-96 bg-rose-500/10 blur-[120px] rounded-full pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 h-96 w-96 bg-amber-500/5 blur-[120px] rounded-full pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="w-full max-w-md"
      >
        {/* Brand / Logo Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-950/40 text-rose-400 border border-rose-900/30 text-[11px] font-mono tracking-widest uppercase font-bold mb-4">
            <ShieldAlert className="h-3.5 w-3.5 animate-pulse" />
            Tactical Interception Portal
          </div>
          <h2 className="text-3xl font-extrabold tracking-tight text-zinc-100 font-sans">
            Vanguard Tactical Commander
          </h2>
          <p className="mt-2.5 text-zinc-400 text-sm max-w-sm mx-auto leading-relaxed">
            Isolated tactical dashboards & custom AI deadline organizers built to guarantee success.
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 md:p-8 backdrop-blur-xl shadow-2xl relative">
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-rose-500 to-transparent" />
          
          <h3 className="text-xl font-bold text-zinc-100 mb-6 flex items-center gap-2 font-mono uppercase tracking-wider text-sm">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            {isRegister ? 'Register Security ID' : 'Authenticate Security ID'}
          </h3>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* User ID Field */}
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 font-semibold">
                User Security ID
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-zinc-500">
                  <User className="h-4 w-4" />
                </span>
                <input
                  type="text"
                  required
                  placeholder="e.g. pilot_echo"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  disabled={loading}
                  className="w-full pl-9 pr-4 py-2.5 bg-zinc-950/80 text-zinc-100 border border-zinc-800 rounded-xl focus:border-rose-500 focus:outline-none transition-all text-sm font-sans placeholder-zinc-600 disabled:opacity-50"
                />
              </div>
            </div>

            {/* Password Field */}
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-zinc-400 mb-1.5 font-semibold">
                Secure Password
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-zinc-500">
                  <Lock className="h-4 w-4" />
                </span>
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={loading}
                  className="w-full pl-9 pr-10 py-2.5 bg-zinc-950/80 text-zinc-100 border border-zinc-800 rounded-xl focus:border-rose-500 focus:outline-none transition-all text-sm font-sans placeholder-zinc-600 disabled:opacity-50"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="p-3 bg-rose-950/20 border border-rose-900/40 rounded-xl text-rose-400 text-xs font-medium leading-relaxed">
                ⚠️ {error}
              </div>
            )}

            {/* Success Message */}
            {successMsg && (
              <div className="p-3 bg-emerald-950/20 border border-emerald-900/45 rounded-xl text-emerald-400 text-xs font-medium flex items-center gap-2">
                <CheckCircle className="h-4 w-4 shrink-0 text-emerald-500" />
                {successMsg}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-all text-xs font-mono tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer shadow-lg hover:shadow-rose-500/10 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  AUTHENTICATING...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  {isRegister ? 'GENERATE NEW PROFILE' : 'INITIATE SECURE SESSION'}
                </>
              )}
            </button>
          </form>

          {/* Toggle Button */}
          <div className="mt-6 pt-5 border-t border-zinc-800/60 text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError(null);
                setSuccessMsg(null);
              }}
              disabled={loading}
              className="text-xs text-zinc-400 hover:text-rose-400 transition-colors font-mono cursor-pointer"
            >
              {isRegister ? (
                <span>ALREADY HAVE A SECURITY ID? <strong className="text-rose-500 underline ml-1 uppercase">LOG IN</strong></span>
              ) : (
                <span>NEW TO THE PLATFORM? <strong className="text-rose-500 underline ml-1 uppercase">CREATE ID</strong></span>
              )}
            </button>
          </div>
        </div>

        {/* Security Footer Notice */}
        <p className="mt-8 text-center text-[10px] text-zinc-500 font-mono tracking-widest uppercase">
          ✦ isolated sandbox encryption active ✦
        </p>
      </motion.div>
    </div>
  );
}
