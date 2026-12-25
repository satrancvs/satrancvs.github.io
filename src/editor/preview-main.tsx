// Önizleme sayfası (iframe içinde çalışır): editör pencereyi değil, bu çerçevenin genişliğini görür,
// bu yüzden site.css'in @media kuralları ve Tailwind duyarlı sınıfları gerçek ekran gibi davranır.
import { createRoot } from 'react-dom/client';
import '../index.css';
import '../site.css';
import './preview-frame.css';
import PreviewPage from './PreviewPage';

createRoot(document.getElementById('root')!).render(<PreviewPage />);
