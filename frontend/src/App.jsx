import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import CsLayout from './layouts/CsLayout.jsx';
import { CS_BASE } from './lib/kebersihan.js';
import BerandaPage from './pages/BerandaPage.jsx';
import ScanPage from './pages/ScanPage.jsx';
import InputPage from './pages/InputPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CsMenuPage from './pages/CsMenuPage.jsx';
import CsInputPage from './pages/CsInputPage.jsx';
import CsSelesaiPage from './pages/CsSelesaiPage.jsx';
import CsTindakLanjutPage from './pages/CsTindakLanjutPage.jsx';
import AdminLoginPage from './pages/AdminLoginPage.jsx';
import AdminQrPage from './pages/AdminQrPage.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<BerandaPage />} />
        {/* input dari beranda: pilih area di halaman */}
        <Route path="/input" element={<InputPage />} />
        <Route path="/input/:jenis" element={<InputPage />} />
        {/* cross-check pekerjaan petugas CS (dari beranda) */}
        <Route path="/input/cek/:kebersihanId" element={<InputPage />} />
        {/* QR per area (stiker lama) tetap berfungsi */}
        <Route path="/scan/:token" element={<ScanPage />} />
        <Route path="/scan/:token/input" element={<InputPage />} />
        {/* link lama /cs/... diarahkan ke portal CS */}
        <Route path="/cs/*" element={<KeCs />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin/qr" element={<AdminQrPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      {/* portal petugas cleaning service: link terpisah, tanpa menu supervisi (tanpa login) */}
      <Route path={CS_BASE} element={<CsLayout />}>
        <Route index element={<CsMenuPage />} />
        <Route path="kerja/:id" element={<CsSelesaiPage />} />
        <Route path="tindak-lanjut" element={<CsTindakLanjutPage />} />
        <Route path=":menu" element={<CsInputPage />} />
        <Route path="*" element={<Navigate to={CS_BASE} replace />} />
      </Route>
    </Routes>
  );
}

function KeCs() {
  const { pathname, search } = useLocation();
  return <Navigate to={CS_BASE + pathname.replace(/^\/cs/, '') + search} replace />;
}
