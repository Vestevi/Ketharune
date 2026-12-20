import type { Project } from '../types';
import type { Language } from '../i18n';

const DEMO_COPY: Partial<Record<
  Language,
  {
    projectTitle: string;
    author: string;
    subtitle: string;
    premise: string;
    part1: string;
    part2: string;
    scene1Title: string;
    scene1Synopsis: string;
    scene1Notes: string;
    scene1Content: string;
    scene2Title: string;
    scene2Synopsis: string;
    scene2Notes: string;
    scene2Content: string;
    scene3Title: string;
    scene3Synopsis: string;
    scene3Content: string;
    char1Name: string;
    char1Role: string;
    char1Goal: string;
    char2Name: string;
    char2Role: string;
    char2Goal: string;
    place1Name: string;
    place1Desc: string;
    artifactName: string;
    artifactDesc: string;
    plotTitle: string;
    beat1: string;
    beat2: string;
    mindRoot: string;
    mindBranch1: string;
    mindBranch2: string;
    tagScene: string;
    tagWorld: string;
    tagMystery: string;
    scratch: string;
    snapLabel: string;
    snapContent: string;
    sourceTitle: string;
    sourceAuthor: string;
    sourceNotes: string;
  }
>> = {
  ru: {
    projectTitle: 'Хроники Маяка (Демо-проект)',
    author: 'Учебный режим',
    subtitle: 'Интерактивный пример рукописи',
    premise: 'Смотритель маяка находит карту исчезнувшего архипелага и должен раскрыть тайну до начала шторма.',
    part1: 'Часть I — Зов прилива',
    part2: 'Часть II — За горизонтом',
    scene1Title: 'Глава 1. Письмо в бутылке',
    scene1Synopsis: 'Старый смотритель находит на берегу запечатанный тубус с картой.',
    scene1Notes: 'Обратите внимание на атмосферу тумана и [[Глава 2. Архив башни]].',
    scene1Content:
      '## Рассвет у мыса\n\nРассвет над северной бухтой был цвета олова. Артур поднял с мокрой гальки **латунный тубус**, ещё тёплый, словно кто-то держал его в ладонях пару минут назад.\n\n— Неужели кто-то оставил его до прилива? — пробормотал он.\n\nВнутри лежал лист вощёной бумаги с контурами островов, которых не было ни в одном адмиралтейском атласе. На полях темнела короткая приписка: «Ищи ответы в [[Глава 2. Архив башни]]».',
    scene2Title: 'Глава 2. Архив башни',
    scene2Synopsis: 'Сопоставление старинной карты с судовыми журналами прошлых столетий.',
    scene2Notes: 'Связь с [[Глава 1. Письмо в бутылке]] и [[Глава 3. Ночной выход]].',
    scene2Content:
      'Под самой линзой маяка пылились полки с вахтенными журналами. В записи 1894 года Артур нашёл те же координаты, что упоминались в [[Глава 1. Письмо в бутылке]].\n\n— Не может быть, — прошептала Элен, сверяя углы секстанта. — Этот путь ведёт прямо к рифам, о которых говорится в [[Глава 3. Ночной выход]].',
    scene3Title: 'Глава 3. Ночной выход',
    scene3Synopsis: 'Герои отправляются в море перед самой бурей.',
    scene3Content:
      'Ветер усилился к полуночи. Фонарь баркаса выхватывал из темноты пену волн, пока [[Глава 2. Архив башни]] оставался позади — единственным местом, где ещё помнили правду о событиях из Глава 1. Письмо в бутылке.',
    char1Name: 'Артур Вейн',
    char1Role: 'Главный герой, смотритель маяка',
    char1Goal: 'Разгадать происхождение карты',
    char2Name: 'Элен Соль',
    char2Role: 'Картограф и союзница',
    char2Goal: 'Нанести исчезнувшие острова на карту',
    place1Name: 'Северный маяк',
    place1Desc: 'Каменная башня на базальтовом мысу с древним архивом под куполом.',
    artifactName: 'Латунный тубус',
    artifactDesc: 'Водонепроницаемый футляр с гравировкой неизвестного ордена.',
    plotTitle: 'Основная линия',
    beat1: 'Находка карты на рассвете',
    beat2: 'Проверка координат в архиве',
    mindRoot: 'Тайна архипелага',
    mindBranch1: 'Карта 1894 года',
    mindBranch2: 'Мотивы смотрителя',
    tagScene: 'завязка',
    tagWorld: 'мир',
    tagMystery: 'тайна',
    scratch: 'Идея для финала: огонь маяка гаснет ровно в 03:00 — момент отлива и открытия пролива.',
    snapLabel: 'Черновик 1',
    snapContent: 'Рассвет над бухтой был серым. Артур поднял старый футляр с мокрой гальки.',
    sourceTitle: 'Лоция Северных морей',
    sourceAuthor: 'Гидрографический департамент',
    sourceNotes: 'Описание течений и скрытых рифов у северного мыса.',
  },
  en: {
    projectTitle: 'Lighthouse Chronicles (Demo Project)',
    author: 'Tutorial Mode',
    subtitle: 'Interactive sample manuscript',
    premise: 'A lighthouse keeper discovers a map of a vanished archipelago and must uncover its secret before the storm hits.',
    part1: 'Part I — Call of the Tide',
    part2: 'Part II — Beyond the Horizon',
    scene1Title: 'Chapter 1. Letter in a Tube',
    scene1Synopsis: 'The keeper finds a sealed brass tube containing an uncharted map.',
    scene1Notes: 'Focus on the coastal mist and link to [[Chapter 2. Tower Archive]].',
    scene1Content:
      '## Dawn at the Headland\n\nDawn over the northern cove had the color of pewter. Arthur picked a **brass cylinder** from the wet shingle, still faintly warm as though someone had held it moments ago.\n\n"Could someone have left it before high tide?" he muttered.\n\nInside lay waxed paper showing islands absent from every admiralty atlas. A note in the margin read: "Seek the truth in [[Chapter 2. Tower Archive]]."',
    scene2Title: 'Chapter 2. Tower Archive',
    scene2Synopsis: 'Cross-referencing the old chart with centuries-old logbooks.',
    scene2Notes: 'Connects [[Chapter 1. Letter in a Tube]] and [[Chapter 3. Night Departure]].',
    scene2Content:
      'Beneath the lighthouse lens stood dusty shelves of ship logs. In the 1894 ledger, Arthur found the exact coordinates from [[Chapter 1. Letter in a Tube]].\n\n"Impossible," whispered Elena, checking her sextant angles. "This course leads straight toward the reefs from [[Chapter 3. Night Departure]]."',
    scene3Title: 'Chapter 3. Night Departure',
    scene3Synopsis: 'The crew sets sail just before the gale.',
    scene3Content:
      'The wind rose at midnight. The launch lantern cut through dark foam as [[Chapter 2. Tower Archive]] faded behind them, carrying memories of Chapter 1. Letter in a Tube.',
    char1Name: 'Arthur Vane',
    char1Role: 'Protagonist, lighthouse keeper',
    char1Goal: 'Uncover the origin of the chart',
    char2Name: 'Elena Sol',
    char2Role: 'Cartographer and ally',
    char2Goal: 'Map the vanished islands',
    place1Name: 'Northern Lighthouse',
    place1Desc: 'A basalt headland tower housing an old maritime archive.',
    artifactName: 'Brass Cylinder',
    artifactDesc: 'Watertight map case engraved with an unknown emblem.',
    plotTitle: 'Main Plotline',
    beat1: 'Map found at dawn',
    beat2: 'Coordinates verified in archive',
    mindRoot: 'Archipelago Mystery',
    mindBranch1: '1894 Ledger',
    mindBranch2: 'Keeper’s Motive',
    tagScene: 'opening',
    tagWorld: 'world',
    tagMystery: 'mystery',
    scratch: 'Ending note: the lighthouse beam goes dark at 03:00 — the exact moment the channel opens.',
    snapLabel: 'Draft 1',
    snapContent: 'Dawn over the cove was gray. Arthur picked an old brass case from the wet pebbles.',
    sourceTitle: 'Pilot Guide of the Northern Seas',
    sourceAuthor: 'Hydrographic Office',
    sourceNotes: 'Tidal currents and hidden reefs near the northern headland.',
  },
  ja: {
    projectTitle: '灯台年代記（デモプロジェクト）',
    author: 'チュートリアル',
    subtitle: 'インタラクティブ原稿サンプル',
    premise: '灯台守が消えた群島の地図を発見し、嵐が来る前に謎を解き明かす。',
    part1: '第1部 — 潮の呼び声',
    part2: '第2部 — 地平線の向こう',
    scene1Title: '第1章 筒の中の手紙',
    scene1Synopsis: '海岸で地図入りの真鍮の筒を見つける。',
    scene1Notes: '霧の描写と [[第2章 灯台の書庫]] へのリンク。',
    scene1Content:
      '## 岬の夜明け\n\n北の入り江の夜明けは錫色をしていた。アーサーは濡れた小石の上から**真鍮の筒**を拾い上げた。\n\n「誰かが満潮の前に置いていったのか？」\n\n中にはどの海図にもない島々が描かれていた。余白には「[[第2章 灯台の書庫]] で答えを探せ」と記されていた。',
    scene2Title: '第2章 灯台の書庫',
    scene2Synopsis: '古い地図と過去の航海日誌を照合する。',
    scene2Notes: '[[第1章 筒の中の手紙]] と [[第3章 夜間の出航]] を結ぶ。',
    scene2Content:
      '灯台のレンズの下には古い日誌が並んでいた。1894年の記録に [[第1章 筒の中の手紙]] と同じ座標があった。[[第3章 夜間の出航]] への航路が示されている。',
    scene3Title: '第3章 夜間の出航',
    scene3Synopsis: '嵐の直前に海へ出る。',
    scene3Content:
      '真夜中に風が強まった。[[第2章 灯台の書庫]] の灯りが遠ざかり、第1章 筒の中の手紙 の記憶だけが残る。',
    char1Name: 'アーサー・ヴェイン',
    char1Role: '主人公・灯台守',
    char1Goal: '地図の秘密を解き明かす',
    char2Name: 'エレナ・ソル',
    char2Role: '地図製作者・協力者',
    char2Goal: '消えた島々を記録する',
    place1Name: '北の灯台',
    place1Desc: '古い海事書庫を備えた岬の石塔。',
    artifactName: '真鍮の筒',
    artifactDesc: '未知の紋章が刻まれた防水地図入れ。',
    plotTitle: 'メインプロット',
    beat1: '夜明けに地図を発見',
    beat2: '書庫で座標を確認',
    mindRoot: '群島の謎',
    mindBranch1: '1894年の記録',
    mindBranch2: '灯台守の動機',
    tagScene: '導入',
    tagWorld: '世界観',
    tagMystery: '謎',
    scratch: '結末メモ：灯台の光は午前3時に消え、隠れた海峡が開く。',
    snapLabel: '初稿 1',
    snapContent: '入り江の夜明けは灰色だった。アーサーは濡れた砂利から古い筒を拾った。',
    sourceTitle: '北海水路誌',
    sourceAuthor: '水路局',
    sourceNotes: '北の岬周辺の潮流と暗礁に関する資料。',
  },
  zh: {
    projectTitle: '灯塔编年史（演示项目）',
    author: '教程模式',
    subtitle: '交互式示例手稿',
    premise: '灯塔看守人发现消失群岛的地图，必须在风暴来临前揭开秘密。',
    part1: '第一部 — 潮汐的呼唤',
    part2: '第二部 — 地平线之外',
    scene1Title: '第一章 铜筒中的信',
    scene1Synopsis: '在海滩拾获装有未知海图的密封铜筒。',
    scene1Notes: '注意海雾氛围与 [[第二章 灯塔档案馆]] 的关联。',
    scene1Content:
      '## 海角的黎明\n\n北海湾的黎明呈锡灰色。亚瑟从湿卵石上拾起一只**黄铜圆筒**。\n\n“难道有人赶在涨潮前留下了它？”\n\n里面是一张蜡纸海图，标注着从未出现在海军图册上的岛屿，页边写着：“去 [[第二章 灯塔档案馆]] 寻找答案。”',
    scene2Title: '第二章 灯塔档案馆',
    scene2Synopsis: '将古海图与百年航海日志进行核对。',
    scene2Notes: '连接 [[第一章 铜筒中的信]] 与 [[第三章 深夜起航]]。',
    scene2Content:
      '灯塔透镜下方排列着落满灰尘的航海日志。1894年的记录出现了与 [[第一章 铜筒中的信]] 相同的坐标，指向 [[第三章 深夜起航]] 中的暗礁。',
    scene3Title: '第三章 深夜起航',
    scene3Synopsis: '主角们在暴风雨前夕出海。',
    scene3Content:
      '午夜风势骤紧，小艇灯光刺破黑暗的海浪，[[第二章 灯塔档案馆]] 逐渐远去，唯有 第一章 铜筒中的信 的线索仍在心中。',
    char1Name: '亚瑟·韦恩',
    char1Role: '主角，灯塔看守人',
    char1Goal: '查明地图的来历',
    char2Name: '艾琳娜·索尔',
    char2Role: '制图师与盟友',
    char2Goal: '绘制失落的群岛',
    place1Name: '北方灯塔',
    place1Desc: '矗立在玄武岩海角上的石塔，藏有古老航海档案。',
    artifactName: '黄铜圆筒',
    artifactDesc: '刻有未知徽记的防水海图筒。',
    plotTitle: '主线剧情',
    beat1: '黎明发现海图',
    beat2: '在档案馆核对坐标',
    mindRoot: '群岛之谜',
    mindBranch1: '1894年日志',
    mindBranch2: '看守人的动机',
    tagScene: '开端',
    tagWorld: '世界',
    tagMystery: '悬疑',
    scratch: '结局灵感：凌晨 3:00 灯塔熄灭，隐藏水道随退潮显现。',
    snapLabel: '初稿 1',
    snapContent: '海湾的黎明一片灰暗，亚瑟从湿润的鹅卵石中拾起旧铜筒。',
    sourceTitle: '北海航道志',
    sourceAuthor: '海道测量局',
    sourceNotes: '北方海角附近的洋流与暗礁记录。',
  },
  ko: {
    projectTitle: '등대 연대기 (데모 프로젝트)',
    author: '튜토리얼 모드',
    subtitle: '대화형 샘플 원고',
    premise: '등대지기가 사라진 군도의 지도를 발견하고 폭풍이 오기 전에 비밀을 밝혀야 합니다.',
    part1: '1부 — 조수의 부름',
    part2: '2부 — 수평선 너머',
    scene1Title: '1장. 통 속의 편지',
    scene1Synopsis: '등대지기가 해변에서 지도가 든 밀봉된 황동 통을 발견합니다.',
    scene1Notes: '해무 분위기와 [[2장. 등대 기록관]] 연결을 참고하세요.',
    scene1Content:
      '## 곶의 새벽\n\n북쪽 만의 새벽은 주석빛이었다. 아서는 젖은 자갈 위에서 **황동 통**을 집어 들었다.\n\n“누군가 밀물 전에 남겨 둔 걸까?”\n\n그 안에는 어느 해도에도 없는 섬들이 그려져 있었고, 여백에는 “[[2장. 등대 기록관]] 에서 답을 찾아라”고 적혀 있었다.',
    scene2Title: '2장. 등대 기록관',
    scene2Synopsis: '오래된 해도를 수백 년 된 항해 일지와 대조합니다.',
    scene2Notes: '[[1장. 통 속의 편지]] 및 [[3장. 야간 출항]] 과 연결됩니다.',
    scene2Content:
      '등대 렌즈 아래에는 먼지 쌓인 항해 일지들이 놓여 있었다. 1894년 기록에서 아서는 [[1장. 통 속의 편지]] 와 같은 좌표를 찾았다. 그 항로는 [[3장. 야간 출항]] 의 암초로 이어졌다.',
    scene3Title: '3장. 야간 출항',
    scene3Synopsis: '폭풍 직전 바다로 떠납니다.',
    scene3Content:
      '자정이 되자 바람이 거세졌다. [[2장. 등대 기록관]] 의 불빛이 어둠 속으로 멀어지고 1장. 통 속의 편지 의 단서만 남았다.',
    char1Name: '아서 베인',
    char1Role: '주인공, 등대지기',
    char1Goal: '지도의 기원을 밝히기',
    char2Name: '엘레나 솔',
    char2Role: '지도 제작자이자 조력자',
    char2Goal: '사라진 섬을 기록하기',
    place1Name: '북쪽 등대',
    place1Desc: '고대 해양 기록관이 있는 현무암 곶의 석탑.',
    artifactName: '황동 통',
    artifactDesc: '알 수 없는 문양이 새겨진 방수 지도 보관함.',
    plotTitle: '메인 플롯',
    beat1: '새벽에 지도 발견',
    beat2: '기록관에서 좌표 확인',
    mindRoot: '군도의 미스터리',
    mindBranch1: '1894년 일지',
    mindBranch2: '등대지기의 동기',
    tagScene: '도입',
    tagWorld: '세계관',
    tagMystery: '미스터리',
    scratch: '결말 아이디어: 새벽 3시 등대 불빛이 꺼지며 숨겨진 해협이 열린다.',
    snapLabel: '초고 1',
    snapContent: '만의 새벽은 잿빛이었다. 아서는 젖은 자갈 위에서 낡은 보관함을 주웠다.',
    sourceTitle: '북해 항로 안내서',
    sourceAuthor: '수로국',
    sourceNotes: '북쪽 곶 일대의 해류와 암초 기록.',
  },
};

export function createTutorialDemoProject(lang: Language): Project {
  const c = DEMO_COPY[lang] ?? DEMO_COPY.en!;
  const now = new Date().toISOString();

  return {
    id: 'tutorial-demo-sandbox',
    title: c.projectTitle,
    author: c.author,
    subtitle: c.subtitle,
    workKind: 'novel',
    premise: c.premise,
    conflict: c.tagMystery,
    theme: c.tagWorld,
    epigraph: '',
    structure: 'three_act',
    sceneBreak: '* * *',
    citeStyle: 'authorYear',
    wordGoal: 5000,
    dailyGoal: 500,
    binder: [
      {
        id: 'demo-part-1',
        title: c.part1,
        kind: 'folder',
        docType: 'prose',
        content: '',
        synopsis: '',
        notes: '',
        status: 'plan',
        label: 'gold',
        include: true,
        wordTarget: 0,
        tags: [c.tagWorld],
        comments: [],
        snapshots: [],
        origin: '',
        children: [
          {
            id: 'demo-scene-1',
            title: c.scene1Title,
            kind: 'document',
            docType: 'prose',
            content: c.scene1Content,
            synopsis: c.scene1Synopsis,
            notes: c.scene1Notes,
            status: 'draft',
            label: 'blue',
            include: true,
            wordTarget: 800,
            tags: [c.tagScene, c.tagMystery],
            comments: [],
            snapshots: [
              { id: 'demo-snap-1', label: c.snapLabel, content: c.snapContent, created: now },
            ],
            origin: '',
            children: [],
          },
          {
            id: 'demo-scene-2',
            title: c.scene2Title,
            kind: 'document',
            docType: 'prose',
            content: c.scene2Content,
            synopsis: c.scene2Synopsis,
            notes: c.scene2Notes,
            status: 'revision',
            label: 'green',
            include: true,
            wordTarget: 1000,
            tags: [c.tagMystery, c.tagWorld],
            comments: [],
            snapshots: [],
            origin: '',
            children: [],
          },
        ],
      },
      {
        id: 'demo-part-2',
        title: c.part2,
        kind: 'folder',
        docType: 'prose',
        content: '',
        synopsis: '',
        notes: '',
        status: 'idea',
        label: 'violet',
        include: true,
        wordTarget: 0,
        tags: [],
        comments: [],
        snapshots: [],
        origin: '',
        children: [
          {
            id: 'demo-scene-3',
            title: c.scene3Title,
            kind: 'document',
            docType: 'prose',
            content: c.scene3Content,
            synopsis: c.scene3Synopsis,
            notes: '',
            status: 'idea',
            label: 'orange',
            include: true,
            wordTarget: 900,
            tags: [c.tagScene],
            comments: [],
            snapshots: [],
            origin: '',
            children: [],
          },
        ],
      },
    ],
    trash: [],
    pins: ['demo-scene-1'],
    characters: [
      {
        id: 'demo-char-1',
        name: c.char1Name,
        role: c.char1Role,
        pronouns: '',
        goal: c.char1Goal,
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: '',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#d97706',
      },
      {
        id: 'demo-char-2',
        name: c.char2Name,
        role: c.char2Role,
        pronouns: '',
        goal: c.char2Goal,
        need: '',
        flaw: '',
        fear: '',
        arc: '',
        appearance: '',
        voice: '',
        backstory: '',
        relations: '',
        notes: '',
        color: '#2563eb',
      },
    ],
    places: [
      {
        id: 'demo-place-1',
        name: c.place1Name,
        atmosphere: '',
        purpose: '',
        description: c.place1Desc,
        notes: '',
      },
    ],
    artifacts: [
      {
        id: 'demo-art-1',
        name: c.artifactName,
        kind: '',
        significance: '',
        description: c.artifactDesc,
      },
    ],
    sources: [
      {
        id: 'demo-src-1',
        citekey: 'hydro1894',
        kind: 'book',
        authors: c.sourceAuthor,
        year: '1894',
        title: c.sourceTitle,
        container: '',
        publisher: c.sourceAuthor,
        place: '',
        url: '',
        accessed: '',
        abstractText: c.sourceNotes,
        excerpt: '',
        tags: [c.tagWorld],
      },
    ],
    plotlines: [
      {
        id: 'demo-plot-1',
        title: c.plotTitle,
        color: '#d97706',
        beats: [
          { id: 'demo-beat-1', title: c.beat1, summary: c.scene1Synopsis, act: 1, storyDate: '', linkedId: 'demo-scene-1' },
          { id: 'demo-beat-2', title: c.beat2, summary: c.scene2Synopsis, act: 2, storyDate: '', linkedId: 'demo-scene-2' },
        ],
      },
    ],
    mind: [
      { id: 'demo-mn-1', parentId: '', text: c.mindRoot, x: 180, y: 140, color: '#d97706' },
      { id: 'demo-mn-2', parentId: 'demo-mn-1', text: c.mindBranch1, x: 420, y: 80, color: '#2563eb', docId: 'demo-scene-2' },
      { id: 'demo-mn-3', parentId: 'demo-mn-1', text: c.mindBranch2, x: 420, y: 210, color: '#16a34a', docId: 'demo-scene-1' },
    ],
    scratch: c.scratch,
    created: now,
    modified: now,
  };
}
