import { createRoot } from 'react-dom/client';
import '../index.css';
import '../site.css';
import '../editor/editor.css';
import Gate from '../editor/Gate';
import StudioApp from './StudioApp';

createRoot(document.getElementById('root')!).render(<Gate name="Paylaşım stüdyosu"><StudioApp /></Gate>);
