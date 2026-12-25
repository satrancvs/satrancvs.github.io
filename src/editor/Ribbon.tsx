import { useState } from 'react';
import { Bold, Code2, Eye, Heading2, Heading3, Highlighter, Image as ImageIcon, Italic, Link2, List, ListOrdered, Moon, PanelLeft, Quote, Redo2, Sun, Undo2, Grid2x2, MessageSquarePlus, Square, Ellipsis, ChevronUp, ChevronDown, Swords, Puzzle, PlayCircle, BookOpen, Dumbbell, AlertCircle, FileText } from 'lucide-react';

export type Actions = Record<string, () => void>;

function Btn({ icon, label, onClick, active, disabled }: { icon: JSX.Element; label: string; onClick: () => void; active?: boolean; disabled?: boolean }) {
  return (
    <button type="button" className={`rb${active ? ' on' : ''}`} onClick={onClick} disabled={disabled} title={label} onMouseDown={(e) => e.preventDefault()}>
      {icon}<span>{label}</span>
    </button>
  );
}
const Group = ({ name, children }: { name: string; children: React.ReactNode }) => <div className="rg"><div className="rg-b">{children}</div><div className="rg-n">{name}</div></div>;

export default function Ribbon({ a, flags, collapsed, onToggle }: { a: Actions; flags: { preview: boolean; tree: boolean; light: boolean; inComment: boolean }; collapsed: boolean; onToggle: () => void }) {
  const [tab, setTab] = useState<'giris' | 'ekle' | 'satranc' | 'gorunum'>('giris');
  const tabs = [['giris', 'Giriş'], ['ekle', 'Ekle'], ['satranc', 'Satranç'], ['gorunum', 'Görünüm']] as const;
  const s = 15;
  return (
    <div className="ed-ribbon">
      <div className="rt">
        {tabs.map(([k, l]) => <button key={k} className={tab === k && !collapsed ? 'on' : ''} onClick={() => { setTab(k); if (collapsed) onToggle(); }}>{l}</button>)}
        <button className="rt-toggle" onClick={onToggle} title={collapsed ? 'Şeridi aç' : 'Şeridi daralt'} aria-label={collapsed ? 'Şeridi aç' : 'Şeridi daralt'} aria-expanded={!collapsed}>{collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}</button>
      </div>
      <div className="rbody" hidden={collapsed}>
        {tab === 'giris' && (<>
          <Group name="Geri al"><Btn icon={<Undo2 size={s} />} label="Geri al" onClick={a.undo} /><Btn icon={<Redo2 size={s} />} label="Yinele" onClick={a.redo} /></Group>
          <Group name="Yazı">
            <Btn icon={<Bold size={s} />} label="Kalın" onClick={a.bold} />
            <Btn icon={<Italic size={s} />} label="İtalik" onClick={a.italic} />
            <Btn icon={<Highlighter size={s} />} label="Vurgu" onClick={a.highlight} />
            <Btn icon={<Code2 size={s} />} label="Kod" onClick={a.code} />
          </Group>
          <Group name="Paragraf">
            <Btn icon={<Heading2 size={s} />} label="Başlık ###" onClick={a.h3} />
            <Btn icon={<Heading3 size={s} />} label="Alt başlık ####" onClick={a.h4} />
            <Btn icon={<List size={s} />} label="Liste" onClick={a.ul} />
            <Btn icon={<ListOrdered size={s} />} label="Numaralı" onClick={a.ol} />
            <Btn icon={<Quote size={s} />} label="Alıntı" onClick={a.quoteLine} />
          </Group>
          <Group name="Bağlantı"><Btn icon={<Link2 size={s} />} label="Bağlantı" onClick={a.link} /></Group>
        </>)}
        {tab === 'ekle' && (<>
          <Group name="Blok">
            <Btn icon={<Quote size={s} />} label="Alıntı kutusu" onClick={a.insQuote} />
            <Btn icon={<Dumbbell size={s} />} label="Çalışma kutusu" onClick={a.insExercise} />
            <Btn icon={<ImageIcon size={s} />} label="Fotoğraf" onClick={a.insImage} />
            <Btn icon={<Ellipsis size={s} />} label="Devamı gelecek" onClick={a.insMore} />
          </Group>
          <Group name="Yorum"><Btn icon={<MessageSquarePlus size={s} />} label="Yorum ekle" onClick={a.addComment} /></Group>
          <Group name="Satranç"><Btn icon={<Grid2x2 size={s} />} label="FEN diyagramı" onClick={a.insFen} /><Btn icon={<Swords size={s} />} label="Oyun" onClick={a.insGame} /></Group>
        </>)}
        {tab === 'satranc' && (<>
          <Group name="Diyagram">
            <Btn icon={<Grid2x2 size={s} />} label="FEN diyagramı" onClick={a.insFen} />
          </Group>
          <Group name="Oyun">
            <Btn icon={<Swords size={s} />} label="Yeni oyun" onClick={a.insGame} />
            <Btn icon={<FileText size={s} />} label="PGN yapıştır" onClick={a.pastePgn} />
            <Btn icon={<PlayCircle size={s} />} label="Oynatıcı oyunu" onClick={a.insPlayer} />
            <Btn icon={<BookOpen size={s} />} label="Çalışma oyunu" onClick={a.insStudy} />
          </Group>
          <Group name="İşaret">
            <Btn icon={<Square size={s} />} label="[D] diyagram" onClick={a.insD} disabled={!flags.inComment} />
            <Btn icon={<Puzzle size={s} />} label="[P] bulmaca" onClick={a.insP} disabled={!flags.inComment} />
          </Group>
          <Group name="Denetim"><Btn icon={<AlertCircle size={s} />} label="Denetle" onClick={a.problems} /></Group>
        </>)}
        {tab === 'gorunum' && (<>
          <Group name="Paneller">
            <Btn icon={<PanelLeft size={s} />} label="Dosya paneli" onClick={a.toggleTree} active={flags.tree} />
            <Btn icon={<Eye size={s} />} label="Önizleme" onClick={a.togglePreview} active={flags.preview} />
          </Group>
          <Group name="Tema"><Btn icon={flags.light ? <Moon size={s} /> : <Sun size={s} />} label={flags.light ? 'Koyu önizleme' : 'Açık önizleme'} onClick={a.toggleTheme} /></Group>
        </>)}
      </div>
    </div>
  );
}
