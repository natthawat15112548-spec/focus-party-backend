import { Link } from 'react-router-dom';

// Placeholder for pages not built yet
export default function ComingSoon({ title }) {
  return (
    <div className="container" style={{ maxWidth: 480, paddingTop: 80 }}>
      <div className="panel" style={{ textAlign: 'center' }}>
        <h2>{title}</h2>
        <p className="muted">Coming next 🚧</p>
        <Link to="/" className="btn small">◀ BACK TO LOBBY</Link>
      </div>
    </div>
  );
}
