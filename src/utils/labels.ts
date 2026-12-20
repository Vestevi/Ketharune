import type { Language } from '../i18n';

type Row = Record<Language, string>;

const DOC: Record<string, Row> = {
  prose: {
    ru: 'Проза', en: 'Prose', es: 'Prosa', fr: 'Prose', de: 'Prosa', pt: 'Prosa', it: 'Prosa',
    ar: 'نثر', hi: 'गद्य', id: 'Prosa', tr: 'Düzyazı', vi: 'Văn xuôi', ja: '散文', zh: '散文', ko: '산문',
    hy: 'Արձակ', kk: 'Проза', uk: 'Проза', be: 'Проза', uz: 'Nasr', az: 'Nəsr', ky: 'Проза', tg: 'Наср', tk: 'Proza', ro: 'Proză', ka: 'პროზა',
  },
  poem: {
    ru: 'Стих', en: 'Poem', es: 'Poema', fr: 'Poème', de: 'Gedicht', pt: 'Poema', it: 'Poesia',
    ar: 'قصيدة', hi: 'कविता', id: 'Puisi', tr: 'Şiir', vi: 'Thơ', ja: '詩', zh: '诗歌', ko: '시',
    hy: 'Բանաստեղծություն', kk: 'Өлең', uk: 'Вірш', be: 'Верш', uz: 'Sheʼr', az: 'Şeir', ky: 'Ыр', tg: 'Шеър', tk: 'Goşgy', ro: 'Poem', ka: 'ლექსი',
  },
  prosePoem: {
    ru: 'Верлибр', en: 'Free verse', es: 'Verso libre', fr: 'Vers libre', de: 'Freier Vers', pt: 'Verso livre', it: 'Verso libero',
    ar: 'شعر حر', hi: 'मुक्त छंद', id: 'Puisi bebas', tr: 'Serbest nazım', vi: 'Thơ tự do', ja: '自由詩', zh: '自由诗', ko: '자유시',
    hy: 'Ազատ ոտանավոր', kk: 'Еркін өлең', uk: 'Верлібр', be: 'Верлібр', uz: 'Erkin sheʼr', az: 'Sərbəst şeir', ky: 'Эркин ыр', tg: 'Шеъри озод', tk: 'Erkin goşgy', ro: 'Vers liber', ka: 'თავისუფალი ლექსი',
  },
  screenplay: {
    ru: 'Кино', en: 'Screenplay', es: 'Guion', fr: 'Scénario', de: 'Drehbuch', pt: 'Roteiro', it: 'Sceneggiatura',
    ar: 'سيناريو', hi: 'पटकथा', id: 'Skenario', tr: 'Senaryo', vi: 'Kịch bản phim', ja: '脚本', zh: '剧本', ko: '대본',
    hy: 'Կինոսցենար', kk: 'Сценарий', uk: 'Кіносценарій', be: 'Кінасцэнарый', uz: 'Ssenariy', az: 'Ssenari', ky: 'Сценарий', tg: 'Сенария', tk: 'Ssenariý', ro: 'Scenariu', ka: 'სცენარი',
  },
  stage: {
    ru: 'Пьеса', en: 'Stage play', es: 'Obra teatral', fr: 'Pièce', de: 'Theaterstück', pt: 'Peça teatral', it: 'Dramma',
    ar: 'مسرحية', hi: 'नाटक', id: 'Drama panggung', tr: 'Tiyatro oyunu', vi: 'Kịch sân khấu', ja: '戯曲', zh: '戏剧', ko: '희곡',
    hy: 'Պիես', kk: 'Пьеса', uk: 'Пʼєса', be: 'Пʼеса', uz: 'Pyesa', az: 'Pyes', ky: 'Пьеса', tg: 'Пьеса', tk: 'Pýesa', ro: 'Piesă', ka: 'პიესა',
  },
  comic: {
    ru: 'Комикс', en: 'Comic', es: 'Cómic', fr: 'BD', de: 'Comic', pt: 'Quadrinho', it: 'Fumetto',
    ar: 'كوميكس', hi: 'कॉमिक', id: 'Komik', tr: 'Çizgi roman', vi: 'Truyện tranh', ja: 'コミック', zh: '漫画', ko: '만화',
    hy: 'Կոմիքս', kk: 'Комикс', uk: 'Комікс', be: 'Комікс', uz: 'Komiks', az: 'Komiks', ky: 'Комикс', tg: 'Комикс', tk: 'Komiks', ro: 'Bandă desenată', ka: 'კომიქსი',
  },
  game: {
    ru: 'Игра', en: 'Game', es: 'Juego', fr: 'Jeu', de: 'Spiel', pt: 'Jogo', it: 'Gioco',
    ar: 'لعبة', hi: 'गेम', id: 'Gim', tr: 'Oyun', vi: 'Trò chơi', ja: 'ゲーム', zh: '游戏', ko: '게임',
    hy: 'Խաղ', kk: 'Ойын', uk: 'Гра', be: 'Гульня', uz: 'Oʻyin', az: 'Oyun', ky: 'Оюн', tg: 'Бозӣ', tk: 'Oýun', ro: 'Joc', ka: 'თამაში',
  },
  podcast: {
    ru: 'Подкаст', en: 'Podcast', es: 'Pódcast', fr: 'Podcast', de: 'Podcast', pt: 'Podcast', it: 'Podcast',
    ar: 'بودكاست', hi: 'पॉडकास्ट', id: 'Siniar', tr: 'Podcast', vi: 'Podcast', ja: 'ポッドキャスト', zh: '播客', ko: '팟캐스트',
    hy: 'Փոդքաստ', kk: 'Подкаст', uk: 'Подкаст', be: 'Падкаст', uz: 'Podkast', az: 'Podkast', ky: 'Подкаст', tg: 'Подкаст', tk: 'Podkast', ro: 'Podcast', ka: 'პოდკასტი',
  },
  essay: {
    ru: 'Эссе', en: 'Essay', es: 'Ensayo', fr: 'Essai', de: 'Essay', pt: 'Ensaio', it: 'Saggio',
    ar: 'مقال', hi: 'निबंध', id: 'Esai', tr: 'Deneme', vi: 'Tiểu luận', ja: '随筆', zh: '随笔', ko: '에세이',
    hy: 'Էսսե', kk: 'Эссе', uk: 'Есе', be: 'Эсэ', uz: 'Esse', az: 'Esse', ky: 'Эссе', tg: 'Эссе', tk: 'Esse', ro: 'Eseu', ka: 'ესე',
  },
  letter: {
    ru: 'Письмо', en: 'Letter', es: 'Carta', fr: 'Lettre', de: 'Brief', pt: 'Carta', it: 'Lettera',
    ar: 'رسالة', hi: 'पत्र', id: 'Surat', tr: 'Mektup', vi: 'Thư', ja: '手紙', zh: '书信', ko: '편지',
    hy: 'Նամակ', kk: 'Хат', uk: 'Лист', be: 'Ліст', uz: 'Xat', az: 'Məktub', ky: 'Кат', tg: 'Нома', tk: 'Hat', ro: 'Scrisoare', ka: 'წერილი',
  },
  markdown: {
    ru: 'Markdown', en: 'Markdown', es: 'Markdown', fr: 'Markdown', de: 'Markdown', pt: 'Markdown', it: 'Markdown',
    ar: 'Markdown', hi: 'Markdown', id: 'Markdown', tr: 'Markdown', vi: 'Markdown', ja: 'Markdown', zh: 'Markdown', ko: 'Markdown',
    hy: 'Markdown', kk: 'Markdown', uk: 'Markdown', be: 'Markdown', uz: 'Markdown', az: 'Markdown', ky: 'Markdown', tg: 'Markdown', tk: 'Markdown', ro: 'Markdown', ka: 'Markdown',
  },
};

const STATUS: Record<string, Row> = {
  idea: {
    ru: 'Идея', en: 'Idea', es: 'Idea', fr: 'Idée', de: 'Idee', pt: 'Ideia', it: 'Idea',
    ar: 'فكرة', hi: 'विचार', id: 'Ide', tr: 'Fikir', vi: 'Ý tưởng', ja: 'アイデア', zh: '想法', ko: '아이디어',
    hy: 'Գաղափար', kk: 'Идея', uk: 'Ідея', be: 'Ідэя', uz: 'Gʻoya', az: 'Fikir', ky: 'Идея', tg: 'Ғоя', tk: 'Pikir', ro: 'Idee', ka: 'იდეა',
  },
  plan: {
    ru: 'План', en: 'Plan', es: 'Plan', fr: 'Plan', de: 'Plan', pt: 'Plano', it: 'Piano',
    ar: 'خطة', hi: 'योजना', id: 'Rencana', tr: 'Plan', vi: 'Kế hoạch', ja: '計画', zh: '计划', ko: '계획',
    hy: 'Պլան', kk: 'Жоспар', uk: 'План', be: 'План', uz: 'Reja', az: 'Plan', ky: 'План', tg: 'Нақша', tk: 'Meýilnama', ro: 'Plan', ka: 'გეგმა',
  },
  draft: {
    ru: 'Черновик', en: 'Draft', es: 'Borrador', fr: 'Brouillon', de: 'Entwurf', pt: 'Rascunho', it: 'Bozza',
    ar: 'مسودة', hi: 'मसौदा', id: 'Draf', tr: 'Taslak', vi: 'Bản nháp', ja: '下書き', zh: '草稿', ko: '초안',
    hy: 'Սևագիր', kk: 'Жоба', uk: 'Чернетка', be: 'Чарнавік', uz: 'Qoralama', az: 'Qaralama', ky: 'Караламы', tg: 'Сиёҳнавис', tk: 'Garalama', ro: 'Ciornă', ka: 'შავი ვარიანტი',
  },
  revision: {
    ru: 'Правка', en: 'Revision', es: 'Revisión', fr: 'Révision', de: 'Überarbeitung', pt: 'Revisão', it: 'Revisione',
    ar: 'مراجعة', hi: 'संशोधन', id: 'Revisi', tr: 'Düzenleme', vi: 'Chỉnh sửa', ja: '改稿', zh: '修订', ko: '수정',
    hy: 'Խմբագրում', kk: 'Түзету', uk: 'Правка', be: 'Праўка', uz: 'Tahrir', az: 'Redaktə', ky: 'Оңдоо', tg: 'Таҳрир', tk: 'Düzediş', ro: 'Revizie', ka: 'რედაქტირება',
  },
  done: {
    ru: 'Готово', en: 'Done', es: 'Listo', fr: 'Terminé', de: 'Fertig', pt: 'Concluído', it: 'Fatto',
    ar: 'مكتمل', hi: 'पूर्ण', id: 'Selesai', tr: 'Tamamlandı', vi: 'Hoàn thành', ja: '完了', zh: '完成', ko: '완료',
    hy: 'Պատրաստ', kk: 'Дайын', uk: 'Готово', be: 'Гатова', uz: 'Tayyor', az: 'Hazır', ky: 'Даяр', tg: 'Тайёр', tk: 'Taýýar', ro: 'Gata', ka: 'მზადაა',
  },
};

export function docTypeLabel(lang: Language, type: string): string {
  return DOC[type]?.[lang] ?? DOC[type]?.en ?? type;
}

export function statusLabel(lang: Language, status: string): string {
  return STATUS[status]?.[lang] ?? STATUS[status]?.en ?? status;
}
