import { useState } from 'react';
import { AlertCircle, Bold, BookOpen, ChevronDown, ChevronUp, Code2, Columns2, Dumbbell, Ellipsis, Eye, Feather, FileText, Grid2x2, Heading2, Heading3, Highlighter, Image as ImageIcon, Images, Italic, Link2, List, ListOrdered, LocateFixed, MessageSquarePlus, Minus, PanelLeft, PlayCircle, Puzzle, Quote, Redo2, Search, SpellCheck, Square, Swords, Table, Undo2, Youtube } from 'lucide-react';

export type Actions = Record<string, () => void>;

function Btn({ icon, label, onClick, active, disabled, hint }: { icon: JSX.Element; label: string; onClick: () => void; active?: boolean; disabled?: boolean; hint?: string }) {
  return (
    <button type="button" className={`rb${active ? ' on' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={active} title={hint ? `${label} (${hint})` : label} onMouseDown={(e) => e.preventDefault()}>
      {icon}<span>{label}</span>
    </button>
  );
}
const Group = ({ name, children }: { name: string; children: React.ReactNode }) => <div className="rg"><div className="rg-b">{children}</div><div className="rg-n">{name}</div></div>;

/** Her komut tek bir sekmede durur: Giriş = yazı biçimi, Ekle = satranç dışı bloklar, Satranç = diyagram ve oyun, Görünüm = paneller ve ayarlar. */
export default function Ribbon({ a, flags, collapsed, onToggle }: { a: Actions; flags: { preview: boolean; tree: boolean; inComment: boolean; follow: boolean; spell: boolean }; collapsed: boolean; onToggle: () => void }) {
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
          <Group name="Geçmiş">
            <Btn icon={<Undo2 size={s} />} label="Geri al" hint="Ctrl+Z" onClick={a.undo} />
            <Btn icon={<Redo2 size={s} />} label="Yinele" hint="Ctrl+Y" onClick={a.redo} />
          </Group>
          <Group name="Yazı">
            <Btn icon={<Bold size={s} />} label="Kalın" hint="Ctrl+B" onClick={a.bold} />
            <Btn icon={<Italic size={s} />} label="İtalik" hint="Ctrl+I" onClick={a.italic} />
            <Btn icon={<Highlighter size={s} />} label="Vurgu" onClick={a.highlight} />
            <Btn icon={<Code2 size={s} />} label="Kod" onClick={a.code} />
            <Btn icon={<Link2 size={s} />} label="Bağlantı" onClick={a.link} />
          </Group>
          <Group name="Paragraf">
            <Btn icon={<Heading2 size={s} />} label="Başlık" hint="###, İçindekiler’e girer" onClick={a.h3} />
            <Btn icon={<Heading3 size={s} />} label="Alt başlık" hint="####" onClick={a.h4} />
            <Btn icon={<List size={s} />} label="Liste" onClick={a.ul} />
            <Btn icon={<ListOrdered size={s} />} label="Numaralı liste" onClick={a.ol} />
          </Group>
          <Group name="Bul">
            <Btn icon={<Search size={s} />} label="Bul ve değiştir" hint="Ctrl+F" onClick={a.find} />
          </Group>
        </>)}
        {tab === 'ekle' && (<>
          <Group name="Kutu">
            <Btn icon={<Quote size={s} />} label="Alıntı" hint="metin seçiliyse seçimi alıntı yapar" onClick={a.insQuote} />
            <Btn icon={<Feather size={s} />} label="Şiir" hint="alıntı kutusunda italik dizeler" onClick={a.insPoem} />
            <Btn icon={<Dumbbell size={s} />} label="Çalışma" hint="soru kutusu" onClick={a.insExercise} />
          </Group>
          <Group name="Görsel">
            <Btn icon={<ImageIcon size={s} />} label="Fotoğraf" onClick={a.insImage} />
            <Btn icon={<Images size={s} />} label="Fotoğraf sırası" hint="yan yana fotoğraflar" onClick={a.insImages} />
            <Btn icon={<Youtube size={s} />} label="YouTube videosu" onClick={a.insVideo} />
          </Group>
          <Group name="Yapı">
            <Btn icon={<Table size={s} />} label="Tablo" onClick={a.insTable} />
            <Btn icon={<Minus size={s} />} label="Ayırıcı çizgi" onClick={a.insHr} />
            <Btn icon={<Ellipsis size={s} />} label="Devamı gelecek" hint="yazının sonundaki bülten kutusu" onClick={a.insMore} />
          </Group>
          <Group name="Not">
            <Btn icon={<MessageSquarePlus size={s} />} label="Yorum" hint="Ctrl+Alt+M; yazıya girmez" onClick={a.addComment} />
          </Group>
        </>)}
        {tab === 'satranc' && (<>
          <Group name="Diyagram">
            <Btn icon={<Grid2x2 size={s} />} label="Diyagram" hint="FEN konumu" onClick={a.insFen} />
            <Btn icon={<Columns2 size={s} />} label="Diyagram sırası" hint="yan yana diyagramlar" onClick={a.insFens} />
          </Group>
          <Group name="Oyun ekle">
            <Btn icon={<Swords size={s} />} label="Metin oyunu" hint="hamleler ve yorumlar yazı içinde" onClick={a.insGame} />
            <Btn icon={<PlayCircle size={s} />} label="Oynatıcı" hint="tahtada oynatılan oyun" onClick={a.insPlayer} />
            <Btn icon={<BookOpen size={s} />} label="Çalışma görünümü" hint="uzun yorumlu oyun: solda tahta, sağda hamleler" onClick={a.insStudy} />
            <Btn icon={<FileText size={s} />} label="PGN / Lichess’ten al" hint="PGN yapıştır ya da Lichess bağlantısından getir" onClick={a.pastePgn} />
          </Group>
          <Group name="Oyun yorumunun içine">
            <Btn icon={<Square size={s} />} label="[D] diyagram" onClick={a.insD} disabled={!flags.inComment} />
            <Btn icon={<Puzzle size={s} />} label="[P] bulmaca" onClick={a.insP} disabled={!flags.inComment} />
          </Group>
          <Group name="Denetim">
            <Btn icon={<AlertCircle size={s} />} label="Oyunları denetle" onClick={a.problems} />
          </Group>
        </>)}
        {tab === 'gorunum' && (<>
          <Group name="Paneller">
            <Btn icon={<PanelLeft size={s} />} label="Dosya paneli" onClick={a.toggleTree} active={flags.tree} />
            <Btn icon={<Eye size={s} />} label="Önizleme" onClick={a.togglePreview} active={flags.preview} />
          </Group>
          <Group name="Ayarlar">
            <Btn icon={<LocateFixed size={s} />} label="İmleci izle" hint="önizleme, imlecin olduğu yere kayar" onClick={a.toggleFollow} active={flags.follow} />
            <Btn icon={<SpellCheck size={s} />} label="Yazım denetimi" hint="Türkçe" onClick={a.toggleSpell} active={flags.spell} />
          </Group>
        </>)}
      </div>
    </div>
  );
}
