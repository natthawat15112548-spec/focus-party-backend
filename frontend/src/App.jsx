import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Login from './pages/Login.jsx';
import Lobby from './pages/Lobby.jsx';
import ComingSoon from './pages/ComingSoon.jsx';
import Room from './pages/Room.jsx';
import AvatarEditor from './pages/AvatarEditor.jsx';
import Garden from './pages/Garden.jsx';
import MusicToggle from './components/MusicToggle.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="pixel" style={{ textAlign: 'center', marginTop: 80 }}>LOADING...</p>;
  return user ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <>
    <MusicToggle />
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<RequireAuth><Lobby /></RequireAuth>} />
      {/* next pages to build */}
      <Route path="/room/:id" element={<RequireAuth><Room /></RequireAuth>} />
      <Route path="/avatar" element={<RequireAuth><AvatarEditor /></RequireAuth>} />
      <Route path="/garden" element={<RequireAuth><Garden /></RequireAuth>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </>
  );
}
