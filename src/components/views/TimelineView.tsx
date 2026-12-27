import { useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { useStore } from '../../store/useStore';
import { t } from '../../i18n';
import { uid, flattenDocuments, displayTitle } from '../../utils/nodes';
import { downloadTextFile } from '../../utils/exportOutline';
import { ChevronUp, ChevronDown, ArrowUpDown, Download, ExternalLink, List, GanttChart, Rows, Search, CheckCircle2, Circle, Plus, Copy, Trash2 } from 'lucide-react';
import { ConfirmDeleteButton } from '../ConfirmDeleteButton';
import { HelpTip } from '../HelpTip';
import { contextMenuManager } from '../../core/ContextMenuManager';

const ARC_HELP: Record<string, string> = {
  three_act: 'Трёхактная структура — классическая схема из трёх частей: Акт I (завязка), Акт II (развитие и конфликт), Акт III (развязка). Проста и универсальна.',
  hero_journey: 'Путь героя — шаблон из 12 ступеней (К. Воглер): герой покидает обычный мир, проходит испытания, получает «дар» и возвращается изменённым.',
  five_act: 'Пятиактная структура — классическая драматургическая дуга Шекспира и Фрейтага: экспозиция, усложнение, кульминация, спад и развязка.',
  save_the_cat: '«Спасите котика» — 15 чётких сценарных битов Блейка Снайдера с точным таймингом и переходом между актами.',
  fichtean: 'Фихтеанская кривая — безынтервальная серия нарастающих кризисов от завязки прямо к климаксу, идеальна для триллеров и детективов.',
  seven_point: 'Семиточечная структура — баланс от стартового крючка к развязке через два поворота, два сжима и активный мидпойнт.',
  story_circle: 'Круг истории Дэна Хармона — 8 цикличных шагов трансформации героя от зоны комфорта через цену победы обратно домой.',
  kishotenketsu: 'Кисётэнкэцу — восточная 4-частная структура без центрального конфликта: ки (завязка), сё (развитие), тэн (неожиданный поворот), кэцу (итог).',
};

/** Translate stage name from Russian to target language */
function trStage(lang: string, name: string): string {
  const map: Record<string, Record<string, string>> = {
    'Трёхактная структура': { en: 'Three-act structure', ja: '三幕構成', zh: '三幕结构', ko: '3막 구조' },
    'Путь героя': { en: 'Hero\'s journey', ja: '英雄の旅', zh: '英雄之旅', ko: '영웅의 여정' },
    'Пятиактная структура': { en: 'Five-act structure', ja: '五幕構成', zh: '五幕结构', ko: '5막 구조' },
    'Спасите котика': { en: 'Save the Cat', ja: 'Save the Cat', zh: '救猫咪', ko: '세이브 더 캣' },
    'Фихтеанская кривая': { en: 'Fichtean Curve', ja: 'フィヒテ曲線', zh: '费希特曲线', ko: '피히테 곡선' },
    'Семиточечная структура': { en: 'Seven-point structure', ja: '7ポイント構成', zh: '七点结构', ko: '7포인트 구조' },
    'Круг истории': { en: 'Story Circle', ja: 'ストーリーサークル', zh: '故事圆环', ko: '스토리 서클' },
    'Кисётэнкэцу': { en: 'Kishōtenketsu', ja: '起承転結', zh: '起承转结', ko: '기승전결' },
    'Экспозиция': { en: 'Exposition', ja: '導入', zh: '介绍', ko: '소개' },
    'Завязка': { en: 'Setup', ja: '発端', zh: '开端', ko: '발단' },
    'Первый поворот': { en: 'First turn', ja: '第一の転換', zh: '第一个转折', ko: '첫 번째 전환' },
    'Развитие действия': { en: 'Rising action', ja: '上昇', zh: '上升', ko: '상승' },
    'Мидпойнт': { en: 'Midpoint', ja: '中間点', zh: '中点', ko: '중간점' },
    'Второй поворот': { en: 'Second turn', ja: '第二の転換', zh: '第二个转折', ko: '두 번째 전환' },
    'Климакс': { en: 'Climax', ja: 'クライマックス', zh: '高潮', ko: '절정' },
    'Развязка': { en: 'Resolution', ja: '解決', zh: '结局', ko: '해결' },
    'Обычный мир': { en: 'Ordinary world', ja: '日常の世界', zh: '平凡世界', ko: '평범한 세계' },
    'Зов к приключению': { en: 'Call to adventure', ja: '冒険への呼びかけ', zh: '冒险的召唤', ko: '모험의 소명' },
    'Отказ от зова': { en: 'Refusal of the call', ja: '呼びかけの拒否', zh: '拒绝召唤', ko: '소명의 거부' },
    'Встреча с наставником': { en: 'Meeting the mentor', ja: '師との出会い', zh: '遇见导师', ko: '멘토와의 만남' },
    'Переход порога': { en: 'Crossing the threshold', ja: '敷居を越える', zh: '跨越门槛', ko: '문턱 넘기' },
    'Испытания, союзники, враги': { en: 'Tests, allies, enemies', ja: '試練、仲間、敵', zh: '考验、盟友、敌人', ko: '시련, 동맹, 적' },
    'Приближение к сокровенной пещере': { en: 'Approach to the cave', ja: '洞窟への接近', zh: '接近洞穴', ko: '동굴로의 접근' },
    'Решающее испытание': { en: 'Ordeal', ja: '試練', zh: '磨难', ko: '시련' },
    'Награда': { en: 'Reward', ja: '報酬', zh: '回报', ko: '보상' },
    'Reward': { en: 'Reward', ja: '報酬', zh: '回报', ko: '보상' },
    'Путь назад': { en: 'The road back', ja: '帰り道', zh: '归途', ko: '돌아가는 길' },
    'Воскрешение': { en: 'Resurrection', ja: '復活', zh: '复活', ko: '부활' },
    'Возвращение с эликсиром': { en: 'Return with elixir', ja: '霊薬を持ち帰る', zh: '带着灵药归来', ko: '영약과 함께 귀환' },
    'Ки (起) — Введение': { en: 'Ki (起) — Introduction', ja: '起 — 導入', zh: '起 — 介绍', ko: '기(起) — 소개' },
    'Сё (承) — Развитие': { en: 'Shō (承) — Development', ja: '承 — 展開', zh: '承 — 展开', ko: '승(承) — 전개' },
    'Тэн (転) — Поворот': { en: 'Ten (転) — Twist', ja: '転 — 転換', zh: '转 — 转折', ko: '전(転) — 전환' },
    'Кэцу (結) — Заключение': { en: 'Ketsu (結) — Conclusion', ja: '結 — 結論', zh: '结 — 结论', ko: '결(結) — 결론' },
  };
  if (lang === 'ru' || !map[name]) return name;
  return map[name][lang] || name;
}

/** Translate stage description from Russian to target language */
function trStageDesc(lang: string, desc: string): string {
  const map: Record<string, Record<string, string>> = {
    'Знакомство с миром и персонажами': { en: 'Introduction to the world and characters', ja: '世界とキャラクターの紹介', zh: '介绍世界和角色', ko: '세계와 캐릭터 소개' },
    'Инцидент, запускающий историю': { en: 'Inciting incident', ja: '物語を始める出来事', zh: '触发事件', ko: '이야기를 시작하는 사건' },
    'Герой принимает вызов': { en: 'Hero accepts the call', ja: '英雄が挑戦を受け入れる', zh: '英雄接受挑战', ko: '영웅이 소명을 받아들임' },
    'Герой действует, препятствия растут': { en: 'Hero acts, obstacles grow', ja: '英雄が行動し、障害が増える', zh: '英雄行动，障碍增加', ko: '영웅이 행동하고 장애물이 증가' },
    'Всё меняется, ставки повышаются': { en: 'Everything changes, stakes rise', ja: 'すべてが変わり、賭け金が上がる', zh: '一切改变，赌注升高', ko: '모든 것이 변하고 판돈이 올라감' },
    'Всё рушится, кажется, что проиграл': { en: 'Everything falls apart, seems defeated', ja: 'すべてが崩れ、負けたように見える', zh: '一切崩塌，似乎失败了', ko: '모든 것이 무너지고 패배한 것 같음' },
    'Решающее противостояние': { en: 'Decisive confrontation', ja: '決定的な対決', zh: '决定性对抗', ko: '결정적 대결' },
    'Последствия, новое равновесие': { en: 'Aftermath, new equilibrium', ja: 'その後、新しい均衡', zh: '后果，新的平衡', ko: '여파, 새로운 균형' },
    'Герой в привычной среде, до начала приключения': { en: 'Hero in familiar environment, before adventure', ja: '冒険の前の日常の環境', zh: '冒险前的熟悉环境', ko: '모험 전 익숙한 환경' },
    'Событие, нарушающее равновесие': { en: 'Event that disrupts balance', ja: '均衡を崩す出来事', zh: '打破平衡的事件', ko: '균형을 깨는 사건' },
    'Герой колеблется, боится перемен': { en: 'Hero hesitates, fears change', ja: '英雄がためらい、変化を恐れる', zh: '英雄犹豫，害怕变化', ko: '영웅이 망설이고 변화를 두려워함' },
    'Мудрый советчик даёт совет или артефакт': { en: 'Mentor gives advice or artifact', ja: '賢者が助言や秘宝を与える', zh: '导师给予建议或神器', ko: '현명한 조언자가 조언이나 유물을 줌' },
    'Герой покидает обычный мир': { en: 'Hero leaves ordinary world', ja: '英雄が日常の世界を離れる', zh: '英雄离开平凡世界', ko: '영웅이 평범한 세계를 떠남' },
    'Герой учится правилам особого мира': { en: 'Hero learns rules of special world', ja: '英雄が特別な世界のルールを学ぶ', zh: '英雄学习特殊世界规则', ko: '영웅이 특별한 세계의 규칙을 배움' },
    'Подготовка к главному испытанию': { en: 'Preparation for ordeal', ja: '試練への準備', zh: '为磨难做准备', ko: '시련을 위한 준비' },
    'Главная битва, смерть и возрождение': { en: 'Main battle, death and rebirth', ja: '主要な戦い、死と再生', zh: '主战，死亡与重生', ko: '주요 전투, 죽음과 재생' },
    'Герой получает то, за чем пришёл': { en: 'Hero gets what they came for', ja: '英雄が求めていたものを得る', zh: '英雄得到所求之物', ko: '영웅이 원하던 것을 얻음' },
    'Возвращение с наградой, новые препятствия': { en: 'Return with reward, new obstacles', ja: '報酬を持ち帰り、新たな障害', zh: '带着回报归来，新障碍', ko: '보상과 함께 귀환, 새로운 장애물' },
    'Финальное испытание, очищение': { en: 'Final test, purification', ja: '最終試練、浄化', zh: '最终考验，净化', ko: '최종 시련, 정화' },
    'Герой приносит в обычный мир то, что его изменит': { en: 'Hero brings change to ordinary world', ja: '英雄が日常の世界に変化をもたらす', zh: '英雄为平凡世界带来改变', ko: '영웅이 평범한 세계에 변화를 가져옴' },
    'Знакомство с ситуацией': { en: 'Introduction to situation', ja: '状況の紹介', zh: '介绍情况', ko: '상황 소개' },
    'Углубление в тему, развитие без конфликта': { en: 'Deepening, development without conflict', ja: 'テーマの深化、葛藤なしの発展', zh: '深化主题，无冲突发展', ko: '주제 심화, 갈등 없는 전개' },
    'Неожиданный элемент, меняющий перспективу': { en: 'Unexpected element, shifts perspective', ja: '予期せぬ要素、視点が変わる', zh: '意外元素，改变视角', ko: '예상치 못한 요소, 관점 변화' },
    'Объединение всех элементов, новое понимание': { en: 'Unification, new understanding', ja: 'すべての要素の統合、新たな理解', zh: '统一所有元素，新理解', ko: '모든 요소의 통합, 새로운 이해' },
  };
  if (lang === 'ru' || !map[desc]) return desc;
  return map[desc][lang] || desc;
}

interface StoryDate {
  year?: number | null;
  month?: number | null;
  day?: number | null;
  hour?: number | null;
  minute?: number | null;
  era: string;
  display: string;
}
interface TimelineEvent {
  id: string;
  title: string;
  description: string;
  date: StoryDate;
  durationDays: number;
  characters: string[];
  places: string[];
  linkedScenes: string[];
  color: string;
  tags: string[];
  facts: string[];
}
interface ArcStage {
  name: string;
  description: string;
  percentage: number;
  linkedScenes: string[];
  completed: boolean;
}
interface StoryArc {
  id: string;
  title: string;
  arcType: string;
  stages: ArcStage[];
}

const arcOptions: Array<{ id: string; label: string }> = [
  { id: 'three_act', label: 'Трёхактная' },
  { id: 'hero_journey', label: 'Путь героя' },
  { id: 'five_act', label: 'Пятиактная' },
  { id: 'save_the_cat', label: 'Спасите котика' },
  { id: 'fichtean', label: 'Фихтеанская' },
  { id: 'seven_point', label: '7 точек' },
  { id: 'story_circle', label: 'Круг истории' },
  { id: 'kishotenketsu', label: 'Кисётэнкэцу' },
];

function trArcLabel(lang: string, label: string): string {
  const map: Record<string, Record<string, string>> = {
    'Трёхактная': { en: 'Three-act', ja: '三幕構成', zh: '三幕', ko: '3막' },
    'Путь героя': { en: 'Hero\'s journey', ja: '英雄の旅', zh: '英雄之旅', ko: '영웅의 여정' },
    'Пятиактная': { en: 'Five-act', ja: '五幕構成', zh: '五幕', ko: '5막' },
    'Спасите котика': { en: 'Save the Cat', ja: 'Save the Cat', zh: '救猫咪', ko: '세이브 더 캣' },
    'Фихтеанская': { en: 'Fichtean', ja: 'フィヒテ曲線', zh: '费希特曲线', ko: '피히테 곡선' },
    '7 точек': { en: '7-Point', ja: '7ポイント', zh: '七点结构', ko: '7포인트' },
    'Круг истории': { en: 'Story Circle', ja: 'ストーリーサークル', zh: '故事圆环', ko: '스토리 서클' },
    'Кисётэнкэцу': { en: 'Kishōtenketsu', ja: '起承転結', zh: '起承转结', ko: '기승전결' },
  };
  if (lang === 'ru' || !map[label]) return label;
  return map[label][lang] || label;
}

function CommaTagsInput({ value, onCommit, placeholder, className }: { value: string[]; onCommit: (tags: string[]) => void; placeholder?: string; className?: string }) {
  const joined = (value || []).join(', ');
  const [draft, setDraft] = useState(joined);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(joined);
  }, [joined, focused]);
  const commit = (raw: string) => {
    const parsed = Array.from(new Set(raw.split(',').map((item) => item.trim()).filter(Boolean)));
    onCommit(parsed);
  };
  return (
    <input
      value={draft}
      onFocus={() => setFocused(true)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { setFocused(false); commit(draft); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit(draft);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      placeholder={placeholder}
      className={className}
    />
  );
}

export function TimelineView() {
  const currentProject = useStore((s) => s.currentProject);
  const selectNode = useStore((s) => s.selectNode);
  const setView = useStore((s) => s.setView);
  const updateSettings = useStore((s) => s.updateSettings);
  const timelineDefaultArc = useStore((s) => s.timelineDefaultArc);
  const timelineSortAsc = useStore((s) => s.timelineSortAsc);
  const lang = useStore((s) => s.language);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [trackers, setTrackers] = useState<Array<{ id: string; title: string; participants: string[] }>>([]);
  const [themes, setThemes] = useState<Array<{ theme: string; appearances: Record<string, string> }>>([]);
  const [arc, setArc] = useState<StoryArc | null>(null);
  const [completedStages, setCompletedStages] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<'list' | 'gantt' | 'lanes'>('list');
  const [laneBy, setLaneBy] = useState<'character' | 'era'>('character');
  const [ganttZoom, setGanttZoom] = useState(1);
  const [query, setQuery] = useState('');
  const [charFilter, setCharFilter] = useState('');
  const [eraFilter, setEraFilter] = useState('');
  const [calendar, setCalendar] = useState<{ name: string; eras: string[] }>({ name: 'Моё исчисление', eras: [] });
  const [isDefaultCalendarName, setIsDefaultCalendarName] = useState(true);
  const [newEra, setNewEra] = useState('');
  const loadedCalKeyRef = useRef<string | null>(null);

  const projectId = currentProject?.id;
  const calKey = `ketharune.calendar.${projectId || 'none'}`;

  useEffect(() => {
    loadedCalKeyRef.current = null;
    try {
      const raw = localStorage.getItem(calKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; eras?: string[] };
        const name = parsed.name ?? 'Моё исчисление';
        setCalendar({ name, eras: Array.isArray(parsed.eras) ? parsed.eras : [] });
        setIsDefaultCalendarName(name === 'Моё исчисление');
      } else {
        setCalendar({ name: 'Моё исчисление', eras: [] });
        setIsDefaultCalendarName(true);
      }
    } catch {
      setCalendar({ name: 'Моё исчисление', eras: [] });
      setIsDefaultCalendarName(true);
    }
    loadedCalKeyRef.current = calKey;
  }, [calKey]);
  useEffect(() => {
    if (loadedCalKeyRef.current !== calKey) return;
    const timer = setTimeout(() => { try { localStorage.setItem(calKey, JSON.stringify(calendar)); } catch { /* ignore */ } }, 300);
    return () => clearTimeout(timer);
  }, [calendar, calKey]);

  useEffect(() => {
    if (!projectId) return;
    invoke<TimelineEvent[]>('load_timeline_events', { projectId })
      .then((evs) => setEvents(evs.map((e) => ({ ...e, facts: e.facts || [] }))))
      .catch(() => setEvents([]));
  }, [projectId]);

  useEffect(() => {
    if (!timelineDefaultArc) return;
    invoke<StoryArc>('generate_story_arc', { arcType: timelineDefaultArc })
      .then(setArc)
      .catch(() => {});
  }, [timelineDefaultArc]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`ketharune.arcDone.${projectId || 'none'}`);
      setCompletedStages(raw ? JSON.parse(raw) : {});
    } catch {
      setCompletedStages({});
    }
  }, [projectId]);

  const toggleStageDone = (key: string) => {
    setCompletedStages((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try { localStorage.setItem(`ketharune.arcDone.${projectId || 'none'}`, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const docs = useMemo(() => (currentProject ? flattenDocuments(currentProject.binder) : []), [currentProject]);
  const docById = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs]);
  const characters = currentProject?.characters || [];
  const places = currentProject?.places || [];

  const allEras = useMemo(() => {
    const set = new Set<string>(calendar.eras);
    events.forEach((e) => { if (e.date.era?.trim()) set.add(e.date.era.trim()); });
    return Array.from(set);
  }, [calendar.eras, events]);

  const filteredSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...events]
      .filter((ev) => {
        if (charFilter && !ev.characters.includes(charFilter)) return false;
        if (eraFilter && ev.date.era !== eraFilter) return false;
        if (q) {
          const hay = `${ev.title} ${ev.description} ${(ev.tags || []).join(' ')} ${(ev.facts || []).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dy = (a.date.year ?? 0) - (b.date.year ?? 0);
        if (dy !== 0) return timelineSortAsc ? dy : -dy;
        const dm = (a.date.month ?? 0) - (b.date.month ?? 0);
        if (dm !== 0) return timelineSortAsc ? dm : -dm;
        const dd = (a.date.day ?? 0) - (b.date.day ?? 0);
        return timelineSortAsc ? dd : -dd;
      });
  }, [events, query, charFilter, eraFilter, timelineSortAsc]);

  if (!currentProject) return null;

  const persist = (next: TimelineEvent[]) => {
    setEvents(next);
    invoke('save_timeline_events', { projectId, events: next }).catch(() => {});
  };

  const addEvent = () => {
    const ev: TimelineEvent = {
      id: uid('ev'),
      title: 'Новое событие',
      description: '',
      date: { era: '', display: '' },
      durationDays: 0,
      characters: [],
      places: [],
      linkedScenes: [],
      color: '#d97706',
      tags: [],
      facts: [],
    };
    persist([...events, ev]);
  };

  const update = (id: string, updates: Partial<TimelineEvent>) => {
    persist(events.map((e) => (e.id === id ? { ...e, ...updates } : e)));
  };

  const deleteEvent = (id: string) => persist(events.filter((e) => e.id !== id));

  const checkConflicts = async () => {
    try {
      const res = await invoke<string[]>('analyze_timeline_conflicts', { events });
      setConflicts(res);
    } catch {
      setConflicts([]);
    }
    try {
      const tr = await invoke<Array<{ id: string; title: string; participants: string[] }>>('analyze_conflict_trackers', { events });
      setTrackers(tr);
    } catch {
      setTrackers([]);
    }
    try {
      const th = await invoke<Array<{ theme: string; appearances: Record<string, string> }>>('analyze_themes', { events });
      setThemes(th);
    } catch {
      setThemes([]);
    }
  };

  const loadArc = async (arcType: string) => {
    try {
      const res = await invoke<StoryArc>('generate_story_arc', { arcType });
      setArc(res);
    } catch {
      setArc(null);
    }
  };

  const sorted = filteredSorted;

  const toggleCharacter = (ev: TimelineEvent, charName: string) => {
    const has = ev.characters.includes(charName);
    update(ev.id, {
      characters: has ? ev.characters.filter((c) => c !== charName) : [...ev.characters, charName],
    });
  };

  const togglePlace = (ev: TimelineEvent, placeName: string) => {
    const list = ev.places || [];
    const has = list.includes(placeName);
    update(ev.id, {
      places: has ? list.filter((p) => p !== placeName) : [...list, placeName],
    });
  };

  const exportTimeline = (format: 'md' | 'csv') => {
    const slug = (currentProject.title || 'timeline').replace(/[^\p{L}\p{N}_-]+/gu, '_');
    if (format === 'md') {
      const md = [
        `# ${t(lang, 'Хронология')}: ${currentProject.title}`,
        '',
        ...sorted.map((ev) => {
          const dateStr = [ev.date.year, ev.date.month, ev.date.day].filter((x) => x != null).join('-') || t(lang, 'Без даты');
          const eraStr = ev.date.era ? ` (${ev.date.era})` : '';
          const durStr = ev.durationDays ? ` · ${ev.durationDays} ${t(lang, 'дн.')}` : '';
          return `## ${dateStr}${eraStr} — ${ev.title}${durStr}\n${ev.characters.length ? `- **${t(lang, 'Персонажи')}:** ${ev.characters.join(', ')}\n` : ''}${(ev.places || []).length ? `- **${t(lang, 'Места')}:** ${(ev.places || []).join(', ')}\n` : ''}${ev.description ? `\n${ev.description}\n` : ''}`;
        }),
      ].join('\n');
      downloadTextFile(`${slug}-timeline.md`, md, 'text/markdown;charset=utf-8');
    } else {
      const esc = (v: unknown) => {
        const s = String(v ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csv = [
        'Year,Month,Day,Era,DurationDays,Title,Characters,Places,Tags,Description',
        ...sorted.map((ev) =>
          [ev.date.year ?? '', ev.date.month ?? '', ev.date.day ?? '', ev.date.era, ev.durationDays, ev.title, ev.characters.join('; '), (ev.places || []).join('; '), (ev.tags || []).join('; '), ev.description]
            .map(esc)
            .join(','),
        ),
      ].join('\n');
      downloadTextFile(`${slug}-timeline.csv`, csv, 'text/csv;charset=utf-8');
    }
  };

  const hasFilters = Boolean(query.trim() || charFilter || eraFilter);

  const moveEvent = (id: string, dir: -1 | 1) => {
    if (hasFilters) return;
    const idx = sorted.findIndex((e) => e.id === id);
    const j = idx + dir;
    if (idx < 0 || j < 0 || j >= sorted.length) return;
    const neighborId = sorted[j].id;
    const rawA = events.findIndex((e) => e.id === id);
    const rawB = events.findIndex((e) => e.id === neighborId);
    if (rawA < 0 || rawB < 0) return;
    const next = [...events];
    [next[rawA], next[rawB]] = [next[rawB], next[rawA]];
    persist(next);
  };

  const toggleScene = (ev: TimelineEvent, sceneId: string) => {
    const has = ev.linkedScenes.includes(sceneId);
    update(ev.id, {
      linkedScenes: has ? ev.linkedScenes.filter((s) => s !== sceneId) : [...ev.linkedScenes, sceneId],
    });
  };

  const openScene = (sceneId: string) => {
    const doc = docById.get(sceneId);
    if (doc) { selectNode(doc); setView('editor'); }
  };

  const evDayIndex = (ev: TimelineEvent) => (ev.date.year ?? 0) * 365 + ((ev.date.month ?? 1) - 1) * 30 + (ev.date.day ?? 1);

  return (
    <div data-tutorial="timeline-view" className="h-full flex bg-paper dark:bg-dark-bg">
      <div className="flex-1 overflow-auto custom-scrollbar p-4">
        <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center rounded-lg border border-border-light dark:border-dark-border p-0.5 bg-paper-surface dark:bg-dark-surface">
              {(
                [
                  { id: 'list' as const, label: 'Список', icon: List },
                  { id: 'gantt' as const, label: 'Лента', icon: GanttChart },
                  { id: 'lanes' as const, label: 'Дорожки', icon: Rows },
                ]
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => setViewMode(m.id)}
                    className={`px-2 py-1 rounded-md text-xs flex items-center gap-1 ${viewMode === m.id ? 'bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium' : 'text-ink-secondary hover:text-ink dark:hover:text-dark-text'}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{t(lang, m.label)}</span>
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-ink-tertiary absolute left-2 top-1/2 -translate-y-1/2" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(lang, 'Поиск событий...')} className="input text-xs pl-7 py-1 w-36" />
            </div>

            {characters.length > 0 && (
              <select value={charFilter} onChange={(e) => setCharFilter(e.target.value)} className="input text-xs py-1 w-auto">
                <option value="">{t(lang, 'Все персонажи')}</option>
                {characters.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            )}
            {allEras.length > 0 && (
              <select value={eraFilter} onChange={(e) => setEraFilter(e.target.value)} className="input text-xs py-1 w-auto">
                <option value="">{t(lang, 'Все эры')}</option>
                {allEras.map((era) => <option key={era} value={era}>{era}</option>)}
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => updateSettings({ timelineSortAsc: !timelineSortAsc })}
              className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1"
              title={t(lang, 'Порядок сортировки')}
            >
              <ArrowUpDown className="w-3 h-3" /> {timelineSortAsc ? '↑' : '↓'}
            </button>
            <button onClick={() => exportTimeline('md')} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1" title="Export Markdown">
              <Download className="w-3 h-3" /> MD
            </button>
            <button onClick={() => exportTimeline('csv')} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1" title="Export CSV">
              <Download className="w-3 h-3" /> CSV
            </button>
            <button onClick={checkConflicts} className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated">
              {t(lang, 'Проверить конфликты')}
            </button>
            <button onClick={addEvent} className="text-xs px-2.5 py-1 rounded bg-accent text-white dark:bg-dark-accent dark:text-dark-bg font-medium">
              + {t(lang, 'Событие')}
            </button>
          </div>
        </div>

        {conflicts.length > 0 && (
          <div className="mb-3 p-3 rounded-lg bg-orange-500/10 border border-orange-500/30 text-xs">
            <div className="font-medium mb-1 text-orange-600 dark:text-orange-400">{t(lang, 'Возможные конфликты хронологии:')}</div>
            <ul className="list-disc ml-4 space-y-0.5">
              {conflicts.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {trackers.length > 0 && (
          <div className="mb-3 p-3 rounded-lg bg-paper-elevated dark:bg-dark-elevated text-xs">
            <div className="font-medium mb-1">{t(lang, 'Конфликты (трекеры):')} {trackers.length}</div>
            <ul className="list-disc ml-4 space-y-0.5">
              {trackers.slice(0, 8).map((trItem) => (
                <li key={trItem.id}>{trItem.title}{trItem.participants.length > 0 ? ` — ${trItem.participants.join(', ')}` : ''}</li>
              ))}
            </ul>
          </div>
        )}
        {themes.length > 0 && (
          <div className="mb-3 p-3 rounded-lg bg-paper-elevated dark:bg-dark-elevated text-xs">
            <div className="font-medium mb-1">{t(lang, 'Темы и мотивы:')} {themes.length}</div>
            <ul className="list-disc ml-4 space-y-0.5">
              {themes.slice(0, 8).map((t) => (
                <li key={t.theme}>{t.theme} ({Object.keys(t.appearances).length})</li>
              ))}
            </ul>
          </div>
        )}

        {sorted.length === 0 ? (
          <p className="text-sm text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Нет событий. Добавьте первое.')}</p>
        ) : viewMode === 'gantt' ? (
          (() => {
            const days = sorted.map(evDayIndex);
            const minDay = Math.min(...days);
            const maxDay = Math.max(...sorted.map((ev, i) => days[i] + Math.max(1, ev.durationDays || 1)));
            const span = Math.max(1, maxDay - minDay);
            const trackW = Math.max(760, Math.round(920 * ganttZoom));
            return (
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-ink-secondary">{t(lang, 'Масштаб ленты:')}</span>
                  <input type="range" min={50} max={250} value={Math.round(ganttZoom * 100)} onChange={(e) => setGanttZoom(Number(e.target.value) / 100)} className="w-36 accent-accent" />
                  <span className="tabular-nums">{Math.round(ganttZoom * 100)}%</span>
                </div>
                <div className="overflow-x-auto border border-border-light dark:border-dark-border rounded-xl bg-paper-surface dark:bg-dark-surface p-4">
                  <div style={{ width: trackW }} className="space-y-2.5">
                    {sorted.map((ev, idx) => {
                      const startRatio = (days[idx] - minDay) / span;
                      const widthRatio = Math.max(0.06, Math.max(1, ev.durationDays || 1) / span);
                      const leftPx = Math.round(startRatio * (trackW - 180));
                      const barW = Math.max(110, Math.round(widthRatio * (trackW - 180)));
                      const dateLabel = [ev.date.year, ev.date.month, ev.date.day].filter((x) => x != null).join('.') || `#${idx + 1}`;
                      return (
                        <div key={ev.id} className="relative h-10 flex items-center border-b border-border-light/40 dark:border-dark-border/40">
                          <div
                            onClick={() => setViewMode('list')}
                            style={{ marginLeft: leftPx, width: barW, background: ev.color }}
                            className="h-7 rounded-lg px-2.5 text-white text-xs font-medium flex items-center justify-between gap-2 shadow-sm cursor-pointer hover:opacity-90"
                            title={`${ev.title} (${dateLabel}${ev.durationDays ? ` · ${ev.durationDays} дн.` : ''})\n${ev.description}`}
                          >
                            <span className="truncate">{ev.title}</span>
                            <span className="text-[10px] opacity-85 shrink-0">{dateLabel}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })()
        ) : viewMode === 'lanes' ? (
          (() => {
            const laneMap = new Map<string, TimelineEvent[]>();
            for (const ev of sorted) {
              const keys =
                laneBy === 'character'
                  ? ev.characters.length > 0 ? ev.characters : [t(lang, 'Общие события')]
                  : [ev.date.era?.trim() || t(lang, 'Без эры')];
              for (const k of keys) {
                const arr = laneMap.get(k) ?? [];
                arr.push(ev);
                laneMap.set(k, arr);
              }
            }
            const entries = Array.from(laneMap.entries());
            return (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-ink-secondary">{t(lang, 'Группировать дорожки:')}</span>
                  <button onClick={() => setLaneBy('character')} className={`px-2.5 py-1 rounded ${laneBy === 'character' ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>{t(lang, 'По персонажам')}</button>
                  <button onClick={() => setLaneBy('era')} className={`px-2.5 py-1 rounded ${laneBy === 'era' ? 'bg-accent/15 text-accent dark:text-dark-accent font-medium' : 'bg-paper-elevated dark:bg-dark-elevated'}`}>{t(lang, 'По эрам')}</button>
                </div>
                {entries.map(([laneName, laneEvents]) => (
                  <div key={laneName} className="rounded-xl border border-border-light dark:border-dark-border bg-paper-surface/60 dark:bg-dark-surface/60 p-3 space-y-2">
                    <div className="text-xs font-semibold flex items-center justify-between">
                      <span>{laneName}</span>
                      <span className="text-ink-tertiary">{laneEvents.length}</span>
                    </div>
                    <div className="flex gap-2.5 overflow-x-auto pb-1">
                      {laneEvents.map((ev) => {
                        const dateStr = [ev.date.year, ev.date.month, ev.date.day].filter((x) => x != null).join('.') || '—';
                        const linkedFirst = ev.linkedScenes[0] ? docById.get(ev.linkedScenes[0]) : undefined;
                        return (
                          <div
                            key={ev.id}
                            onContextMenu={(e) => {
                              contextMenuManager.openFromEvent(
                                e,
                                [
                                  ...(linkedFirst
                                    ? [{ id: 'tl-open-scene', label: t(lang, 'Открыть связанную сцену'), icon: ExternalLink, onSelect: () => openScene(linkedFirst.id) }]
                                    : []),
                                  {
                                    id: 'tl-dup',
                                    label: t(lang, 'Дублировать событие'),
                                    icon: Copy,
                                    onSelect: () => persist([...events, { ...ev, id: uid('ev'), title: `${ev.title} (${t(lang, 'копия')})` }]),
                                  },
                                  { id: 'tl-add', label: t(lang, 'Добавить событие'), icon: Plus, onSelect: addEvent },
                                  { type: 'separator' },
                                  { id: 'tl-del', label: t(lang, 'Удалить событие'), icon: Trash2, danger: true, onSelect: () => deleteEvent(ev.id) },
                                ],
                                { title: ev.title || t(lang, 'Событие') },
                              );
                            }}
                            className="w-60 shrink-0 p-2.5 rounded-lg bg-paper dark:bg-dark-bg border border-border-light dark:border-dark-border border-t-4 space-y-1"
                            style={{ borderTopColor: ev.color }}
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] text-ink-tertiary">
                              <span>{dateStr} {ev.date.era}</span>
                              {ev.durationDays > 0 && <span>{ev.durationDays}д</span>}
                            </div>
                            <div className="text-xs font-semibold truncate">{ev.title}</div>
                            {ev.description && <p className="text-[11px] text-ink-secondary line-clamp-2">{ev.description}</p>}
                            {linkedFirst && (
                              <button onClick={() => openScene(linkedFirst.id)} className="text-[10px] text-accent dark:text-dark-accent hover:underline flex items-center gap-1 pt-0.5">
                                <ExternalLink className="w-2.5 h-2.5" /> {displayTitle(linkedFirst, lang)}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()
        ) : (
          <div className="relative pl-4 border-l-2 border-border-light dark:border-dark-border space-y-4">
            {sorted.map((ev) => (
              <div
                key={ev.id}
                onContextMenu={(e) => {
                  const linkedFirst = ev.linkedScenes[0] ? docById.get(ev.linkedScenes[0]) : undefined;
                  contextMenuManager.openFromEvent(
                    e,
                    [
                      ...(linkedFirst
                        ? [{ id: 'tll-open-scene', label: t(lang, 'Открыть связанную сцену'), icon: ExternalLink, onSelect: () => openScene(linkedFirst.id) }]
                        : []),
                      {
                        id: 'tll-dup',
                        label: t(lang, 'Дублировать событие'),
                        icon: Copy,
                        onSelect: () => persist([...events, { ...ev, id: uid('ev'), title: `${ev.title} (${t(lang, 'копия')})` }]),
                      },
                      { id: 'tll-up', label: t(lang, 'Переместить выше'), icon: ChevronUp, disabled: hasFilters, onSelect: () => moveEvent(ev.id, -1) },
                      { id: 'tll-down', label: t(lang, 'Переместить ниже'), icon: ChevronDown, disabled: hasFilters, onSelect: () => moveEvent(ev.id, 1) },
                      { type: 'separator' },
                      { id: 'tll-add', label: t(lang, 'Добавить событие'), icon: Plus, onSelect: addEvent },
                      { id: 'tll-del', label: t(lang, 'Удалить событие'), icon: Trash2, danger: true, onSelect: () => deleteEvent(ev.id) },
                    ],
                    { title: ev.title || t(lang, 'Событие') },
                  );
                }}
                className="relative"
              >
                <span
                  className="absolute -left-[21px] top-2 w-3 h-3 rounded-full border-2 border-paper dark:border-dark-bg"
                  style={{ background: ev.color }}
                />
                <div className="card">
                  <div className="flex items-center gap-2 mb-1">
                    <input
                      value={ev.title}
                      onChange={(e) => update(ev.id, { title: e.target.value })}
                      className="flex-1 text-sm font-semibold bg-transparent border-none outline-none"
                    />
                    <input
                      value={ev.date.year ?? ''}
                      onChange={(e) =>
                        update(ev.id, {
                          date: { ...ev.date, year: e.target.value ? parseInt(e.target.value, 10) : null },
                        })
                      }
                      placeholder={t(lang, 'Год')}
                      type="number"
                      className="w-20 text-xs input"
                    />
                    <input
                      value={ev.date.month ?? ''}
                      onChange={(e) =>
                        update(ev.id, {
                          date: { ...ev.date, month: e.target.value ? Math.max(1, Math.min(12, parseInt(e.target.value, 10))) : null },
                        })
                      }
                      placeholder={t(lang, 'Месяц')}
                      type="number"
                      min={1}
                      max={12}
                      className="w-16 text-xs input"
                    />
                    <input
                      value={ev.date.day ?? ''}
                      onChange={(e) =>
                        update(ev.id, {
                          date: { ...ev.date, day: e.target.value ? Math.max(1, Math.min(31, parseInt(e.target.value, 10))) : null },
                        })
                      }
                      placeholder={t(lang, 'День')}
                      type="number"
                      min={1}
                      max={31}
                      className="w-16 text-xs input"
                    />
                    <input
                      value={ev.durationDays || ''}
                      onChange={(e) =>
                        update(ev.id, { durationDays: Math.max(0, parseInt(e.target.value, 10) || 0) })
                      }
                      placeholder={t(lang, 'Длительность (дн.)')}
                      title={t(lang, 'Длительность (дн.)')}
                      type="number"
                      min={0}
                      className="w-16 text-xs input"
                    />
                    <input
                      value={ev.date.era}
                      onChange={(e) => update(ev.id, { date: { ...ev.date, era: e.target.value } })}
                      placeholder={t(lang, 'Эра')}
                      list="era-options"
                      className="w-24 text-xs input"
                    />
                    <input
                      type="color"
                      value={ev.color}
                      onChange={(e) => update(ev.id, { color: e.target.value })}
                      title={t(lang, 'Цвет события')}
                      className="w-5 h-5 rounded cursor-pointer bg-transparent border-none p-0"
                    />
                    <button onClick={() => moveEvent(ev.id, -1)} disabled={hasFilters} title={t(lang, 'Выше')} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-35"><ChevronUp className="w-3.5 h-3.5" /></button>
                    <button onClick={() => moveEvent(ev.id, 1)} disabled={hasFilters} title={t(lang, 'Ниже')} className="p-1 rounded hover:bg-paper-elevated dark:hover:bg-dark-elevated disabled:opacity-35"><ChevronDown className="w-3.5 h-3.5" /></button>
                    <ConfirmDeleteButton onConfirm={() => deleteEvent(ev.id)} />
                  </div>
                  <div className="mt-2">
                    <div className="text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary flex items-center gap-1">
                      {t(lang, 'Связанные сцены')}
                      <HelpTip text={t(lang, 'Отметьте документы (сцены) рукописи, к которым относится это событие. Так событие будет связано с конкретными главами.')} />
                    </div>
                    {docs.length === 0 ? (
                      <div className="text-[11px] text-ink-tertiary dark:text-dark-text-tertiary">{t(lang, 'Нет документов в проекте')}</div>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-h-24 overflow-auto custom-scrollbar">
                        {docs.map((d) => {
                          const on = ev.linkedScenes.includes(d.id);
                          return (
                            <span key={d.id} className="inline-flex items-center">
                              <button
                                onClick={() => toggleScene(ev, d.id)}
                                className={`text-[11px] px-2 py-0.5 border ${on ? 'bg-accent/10 text-accent dark:text-dark-accent border-accent/40 rounded-l' : 'bg-paper-elevated dark:bg-dark-elevated border-border-light dark:border-dark-border rounded'}`}
                              >
                                {displayTitle(d, lang) || t(lang, 'Без названия')}
                              </button>
                              {on && (
                                <button
                                  onClick={() => openScene(d.id)}
                                  title={t(lang, 'Открыть сцену в редакторе')}
                                  className="px-1 py-0.5 text-[11px] border border-l-0 border-accent/40 bg-accent/15 text-accent dark:text-dark-accent rounded-r hover:bg-accent/25"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {places.length > 0 && (
                    <div className="mt-2">
                      <div className="text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary">
                        {t(lang, 'Места')}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {places.map((pl) => {
                          const on = (ev.places || []).includes(pl.name);
                          return (
                            <button
                              key={pl.id}
                              onClick={() => togglePlace(ev, pl.name)}
                              className={`text-[11px] px-2 py-0.5 rounded border ${on ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/40' : 'bg-paper-elevated dark:bg-dark-elevated border-border-light dark:border-dark-border'}`}
                            >
                              {pl.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {characters.length > 0 && (
                    <div className="mt-2">
                      <div className="text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary">
                        {t(lang, 'Персонажи')}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {characters.map((c) => {
                          const on = ev.characters.includes(c.name);
                          return (
                            <button
                              key={c.id}
                              onClick={() => toggleCharacter(ev, c.name)}
                              className={`text-[11px] px-2 py-0.5 rounded border ${on ? 'bg-accent/10 text-accent dark:text-dark-accent border-accent/40' : 'bg-paper-elevated dark:bg-dark-elevated border-border-light dark:border-dark-border'}`}
                            >
                              {c.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div className="mt-2">
                    <CommaTagsInput
                      value={ev.tags || []}
                      onCommit={(tags) => update(ev.id, { tags })}
                      placeholder={t(lang, 'Теги (через запятую)')}
                      className="input text-xs"
                    />
                  </div>
                  <textarea
                    value={ev.description}
                    onChange={(e) => update(ev.id, { description: e.target.value })}
                    placeholder={t(lang, 'Описание события...')}
                    rows={2}
                    className="w-full text-xs bg-transparent border-none outline-none resize-none text-ink-secondary dark:text-dark-text-secondary"
                  />
                  <div className="mt-2 pt-2 border-t border-border-light dark:border-dark-border">
                    <div className="text-[11px] font-medium mb-1 text-ink-secondary dark:text-dark-text-secondary flex items-center gap-1">
                      {t(lang, 'Доп. факты')}
                      <HelpTip text={t(lang, 'Дополнительные факты о событии (например, «дождь», «поединок на рассвете»). Пригодятся для проверки непротиворечивости хронологии.')} />
                    </div>
                    {(ev.facts || []).map((f, fi) => (
                      <div key={fi} className="flex items-center gap-1 mb-1">
                        <input
                          value={f}
                          onChange={(e) => update(ev.id, { facts: (ev.facts || []).map((x, xi) => (xi === fi ? e.target.value : x)) })}
                          placeholder={t(lang, 'Факт')}
                          className="input text-xs flex-1"
                        />
                        <button onClick={() => update(ev.id, { facts: (ev.facts || []).filter((_, xi) => xi !== fi) })} className="text-xs text-red-500 px-1">✕</button>
                      </div>
                    ))}
                    <button onClick={() => update(ev.id, { facts: [...(ev.facts || []), ''] })} className="text-[11px] text-accent dark:text-dark-accent">+ {t(lang, 'факт')}</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="w-80 overflow-auto custom-scrollbar p-3 border-l border-border-light dark:border-dark-border">
        <datalist id="era-options">
          {calendar.eras.map((e, i) => <option key={i} value={e} />)}
        </datalist>

        <div className="text-sm font-semibold mb-2 flex items-center gap-1">
          {t(lang, 'Своё исчисление времени')}
          <HelpTip text={t(lang, 'Задайте собственный календарь и названия эр/периодов (например, «Год Империи», «До Катаклизма»). Эти эры будут доступны в подсказке при вводе даты события.')} />
        </div>
        <div className="space-y-2 mb-4">
          <input value={isDefaultCalendarName ? t(lang, 'Моё исчисление') : calendar.name} onChange={(e) => { setCalendar({ ...calendar, name: e.target.value }); setIsDefaultCalendarName(false); }} placeholder={t(lang, 'Название календаря')} className="input text-xs" />
          <div className="flex flex-wrap gap-1">
            {calendar.eras.map((era, i) => (
              <span key={i} className="text-[11px] px-2 py-0.5 rounded bg-paper-elevated dark:bg-dark-elevated flex items-center gap-1">
                {era}
                <button onClick={() => setCalendar({ ...calendar, eras: calendar.eras.filter((_, xi) => xi !== i) })} className="text-red-500">✕</button>
              </span>
            ))}
          </div>
          <div className="flex gap-1">
            <input value={newEra} onChange={(e) => setNewEra(e.target.value)} placeholder={t(lang, 'Новая эра/период')} className="input text-xs flex-1" />
            <button onClick={() => { if (newEra.trim()) { setCalendar({ ...calendar, eras: [...calendar.eras, newEra.trim()] }); setNewEra(''); } }} className="text-xs px-2 py-1 rounded bg-accent/10 text-accent dark:text-dark-accent">+</button>
          </div>
        </div>

        <div className="text-sm font-semibold mb-2 flex items-center gap-1">
          {t(lang, 'Структурный шаблон')}
          <HelpTip text={t(lang, 'Выберите шаблон, чтобы построить скелет сюжета. Справа появится список этапов с процентом прохождения — это ориентир, доли текста на каждый этап, не строгое правило. На этапе видно пояснение, что он означает.')} />
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          {arcOptions.map((o) => (
            <div
              key={o.id}
              className="text-xs px-2 py-1 rounded bg-paper-elevated dark:bg-dark-elevated hover:bg-accent/10 inline-flex items-center gap-1"
            >
              <button
                type="button"
                onClick={() => loadArc(o.id)}
                className="text-left"
              >
                {trArcLabel(lang, o.label)}
              </button>
              <HelpTip text={ARC_HELP[o.id] || 'Структурный шаблон сюжета.'} />
            </div>
          ))}
        </div>
        {arc && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">{trStage(lang, arc.title)}</div>
              <span className="text-[11px] text-accent dark:text-dark-accent font-medium">
                {arc.stages.filter((s) => completedStages[`${arc.title}::${s.name}`]).length}/{arc.stages.length}
              </span>
            </div>
            {arc.stages.map((s, i) => {
              const key = `${arc.title}::${s.name}`;
              const done = Boolean(completedStages[key]);
              return (
                <div key={i} className={`text-xs p-2 rounded-lg border border-border-light/60 dark:border-dark-border/60 ${done ? 'opacity-65 bg-emerald-500/5' : ''}`}>
                  <div className="flex justify-between items-center gap-1">
                    <button onClick={() => toggleStageDone(key)} className="font-medium flex items-center gap-1.5 text-left">
                      {done ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <Circle className="w-3.5 h-3.5 text-ink-tertiary shrink-0" />}
                      <span className={done ? 'line-through' : ''}>{trStage(lang, s.name)}</span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <HelpTip text={trStageDesc(lang, s.description)} />
                      <span className="text-ink-tertiary dark:text-dark-text-tertiary">{Math.round(s.percentage)}%</span>
                    </div>
                  </div>
                  <div className="text-ink-secondary dark:text-dark-text-secondary mt-0.5 pl-5">{trStageDesc(lang, s.description)}</div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}