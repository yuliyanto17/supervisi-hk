import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '../lib/api.js';
import { setAuth } from '../lib/auth.js';
import { Button, Card, Field } from '../components/ui.jsx';

const inputCls =
  'h-12 w-full rounded-xl bg-white px-4 text-base outline-none ring-1 ring-slate-300 focus:ring-2 focus:ring-brand-500';

export default function AdminLoginPage() {
  const nav = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const login = useMutation({
    mutationFn: (v) => api.post('/auth/login', v),
    onSuccess: (res) => { setAuth(res); nav('/admin/qr'); },
    onError: (e) => toast.error(e.message),
  });

  return (
    <Card className="mx-auto mt-6 max-w-sm p-6">
      <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Lock className="size-7" /></div>
      <h1 className="mt-4 text-center text-xl font-bold text-slate-800">Login Admin</h1>
      <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); login.mutate({ username, password }); }}>
        <Field label="Username">
          <input className={inputCls} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoFocus />
        </Field>
        <Field label="Password">
          <input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={login.isPending} disabled={!username || !password}>Masuk</Button>
      </form>
    </Card>
  );
}