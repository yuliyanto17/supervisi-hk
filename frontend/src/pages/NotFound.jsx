import { Link } from 'react-router-dom';
import { btn, Card } from '../components/ui.jsx';

export default function NotFound() {
  return (
    <Card className="mx-auto mt-6 max-w-md p-8 text-center">
      <p className="text-5xl font-extrabold text-brand-600">404</p>
      <p className="mt-2 text-slate-600">Halaman tidak ditemukan. Silakan scan ulang QR di area.</p>
      <Link to="/" className={btn('secondary', 'md', 'mt-5')}>Ke Beranda</Link>
    </Card>
  );
}