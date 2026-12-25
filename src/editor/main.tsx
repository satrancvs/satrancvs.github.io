import { createRoot } from 'react-dom/client';
import '../index.css';
import '../site.css';
import EditorApp from './EditorApp';
import Gate from './Gate';

createRoot(document.getElementById('root')!).render(<Gate><EditorApp /></Gate>);
