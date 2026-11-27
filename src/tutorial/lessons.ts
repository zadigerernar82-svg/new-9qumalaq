/**
 * Интерактивті оқу сабақтары. Әр қадамда нақты бастапқы позиция, күтілетін
 * әрекет және engine арқылы тексерілетін нәтиже бар (lessons.test.ts).
 */
import {
  applyMove,
  createInitialState,
  createPosition,
  globalIndex,
  isTuzdyk,
  sideOf,
  type GameState,
  type MoveOutcome,
} from '../engine/rules';

export type Lang = 'kk' | 'ru' | 'en';
export type L10n = Record<Lang, string>;

export interface Focus {
  /** Жарықпен белгіленетін global отау индекстері. */
  pits?: number[];
  kazans?: (0 | 1)[];
  camera?: 'top' | 'overview';
}

export interface InfoStep {
  kind: 'info';
  text: L10n;
  why?: L10n;
  position?: () => GameState;
  focus?: Focus;
}

export interface TapStep {
  kind: 'tap';
  text: L10n;
  why: L10n;
  position: () => GameState;
  focus?: Focus;
  /**
   * 'own'  — кез келген өз отауын тану (жүріс жасалмайды);
   * 'legal' — кез келген заңды жүріс;
   * number — нақты жергілікті отау (0..8).
   */
  accept: 'own' | 'legal' | number;
  /** Engine нәтижесін тексеру. */
  verify?: (out: MoveOutcome & { ok: true }) => boolean;
  /** Дұрыс әрекеттен кейінгі түсіндірме (engine нәтижесіне сүйенеді). */
  success: (out: (MoveOutcome & { ok: true }) | null) => L10n;
}

export interface BotGameStep {
  kind: 'botGame';
  text: L10n;
}

export type Step = InfoStep | TapStep | BotGameStep;

export interface Lesson {
  id: string;
  title: L10n;
  steps: Step[];
}

const z9 = () => new Array(9).fill(0);
const L = (kk: string, ru: string, en: string): L10n => ({ kk, ru, en });
const ownPits = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const oppPits = [9, 10, 11, 12, 13, 14, 15, 16, 17];

function sowSummary(out: MoveOutcome & { ok: true }): L10n {
  const sown = out.events.filter((e) => e.type === 'sow' || e.type === 'toTuzdyk').length;
  const stayed = out.events.find((e) => e.type === 'pickup');
  const count = stayed && stayed.type === 'pickup' ? stayed.count : sown;
  return count > 1
    ? L(
        `${count} құмалақ алдың: біреуі орнында қалды, қалған ${count - 1} құмалақ сағат тіліне қарсы бір-бірден таралды.`,
        `Ты взял ${count} камней: один остался на месте, остальные ${count - 1} разложены по одному против часовой стрелки.`,
        `You took ${count} stones: one stayed, the other ${count - 1} were sown one by one counter-clockwise.`,
      )
    : L(
        'Жалғыз құмалақ келесі отауға көшті.',
        'Единственный камень переместился в следующую лунку.',
        'The single stone moved to the next pit.',
      );
}

export const LESSONS: Lesson[] = [
  {
    id: 'board',
    title: L('Тақтамен танысу', 'Знакомство с доской', 'Meet the board'),
    steps: [
      {
        kind: 'info',
        position: () => createInitialState(),
        focus: { pits: [...ownPits, ...oppPits], camera: 'top' },
        text: L(
          'Сәлем! Мен Айсұлу, сенің жаттықтырушыңмын. Бұл — тоғызқұмалақ тақтасы. Онда 18 отау бар: әр жақта 9-дан.',
          'Привет! Я Айсулу, твой тренер. Это доска тогызкумалак. На ней 18 лунок (отау): по 9 с каждой стороны.',
          "Hi! I'm Aisulu, your coach. This is the togyzqumalaq board. It has 18 pits (otau): 9 on each side.",
        ),
      },
      {
        kind: 'info',
        position: () => createInitialState(),
        focus: { kazans: [0, 1] },
        text: L(
          'Ортада екі қазан тұр. Ұтып алған құмалақтарың өз қазаныңа жиналады.',
          'В центре два казана. Выигранные камни собираются в твой казан.',
          'In the middle are two kazans. Stones you win go into your kazan.',
        ),
      },
      {
        kind: 'info',
        position: () => createInitialState(),
        focus: { pits: [...ownPits, ...oppPits] },
        text: L(
          'Әр отауда 9 құмалақ. 18 × 9 = 162 құмалақ. Бұл сан ойын соңына дейін өзгермейді.',
          'В каждой лунке 9 камней (кумалак). 18 × 9 = 162. Это число не меняется до конца игры.',
          'Each pit holds 9 stones. 18 × 9 = 162. This total never changes during the game.',
        ),
      },
      {
        kind: 'tap',
        position: () => createInitialState(),
        focus: { pits: ownPits },
        accept: 'own',
        text: L(
          'Төменгі қатар — сенікі. Өз отауларыңның кез келгенін бас.',
          'Нижний ряд — твой. Нажми на любую свою лунку.',
          'The bottom row is yours. Tap any of your pits.',
        ),
        why: L(
          'Әр ойыншы тек өз жағындағы 9 отаудан жүре алады. Олар сенің сол жағыңнан оңға қарай 1-ден 9-ға дейін нөмірленген.',
          'Каждый игрок ходит только из своих 9 лунок. Они пронумерованы от 1 до 9 слева направо от тебя.',
          'Each player moves only from their own 9 pits, numbered 1 to 9 from their left to right.',
        ),
        success: () => L('Дәл солай! Бұл сенің отауың.', 'Верно! Это твоя лунка.', "Exactly! That's your pit."),
      },
    ],
  },
  {
    id: 'legal',
    title: L('Кезек және заңды отау', 'Очередь и допустимый ход', 'Turns and legal pits'),
    steps: [
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [0, 5, 0, 3, 0, 0, 7, 0, 0], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [35, 31] }),
        focus: { pits: [1, 3, 6] },
        accept: 'legal',
        text: L(
          'Кезек сенде. Бос отаудан жүруге болмайды. Құмалағы бар өз отауыңды таңда.',
          'Сейчас твой ход. Из пустой лунки ходить нельзя. Выбери свою лунку с камнями.',
          "It's your turn. You can't move from an empty pit. Choose one of your pits that has stones.",
        ),
        why: L(
          'Заңды жүріс: өз жағыңдағы, бос емес, тұздық емес отау. Ойыншылар кезектесіп жүреді.',
          'Допустимый ход: своя, непустая лунка, не являющаяся туздыком. Игроки ходят по очереди.',
          'A legal move: your own, non-empty pit that is not a tuzdyk. Players alternate turns.',
        ),
        success: (o) =>
          o
            ? L(
                `Жарайсың! ${o.record.pit + 1}-отаудан жүрдің. Енді кезек қарсыласта.`,
                `Отлично! Ты сходил из лунки ${o.record.pit + 1}. Теперь очередь соперника.`,
                `Well done! You moved from pit ${o.record.pit + 1}. Now it's the opponent's turn.`,
              )
            : L('', '', ''),
      },
    ],
  },
  {
    id: 'sowing',
    title: L('Құмалақ тарату', 'Раскладка камней', 'Sowing'),
    steps: [
      {
        kind: 'tap',
        position: () => createInitialState(),
        focus: { pits: [0] },
        accept: 0,
        verify: (o) => o.state.pits[0] === 1 && o.state.pits[8] === 10 && o.record.lastIndex === 8,
        text: L(
          '1-отауыңды бас. Ондағы 9 құмалақ қалай таралатынын бақыла.',
          'Нажми на свою лунку 1. Посмотри, как разложатся 9 камней.',
          'Tap your pit 1. Watch how its 9 stones are sown.',
        ),
        why: L(
          'Бірнеше құмалақ болса, біреуі бастапқы отауда қалады, қалғандары оңға қарай бір-бірден таралады.',
          'Если камней несколько, один остаётся в исходной лунке, остальные раскладываются по одному вправо.',
          'With several stones, one stays in the starting pit and the rest are sown one by one to the right.',
        ),
        success: (o) => (o ? sowSummary(o) : L('', '', '')),
      },
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [0, 0, 0, 1, 0, 4, 0, 0, 2], p1: [5, 5, 5, 5, 5, 5, 5, 5, 5], kazans: [60, 50] }),
        focus: { pits: [3, 4] },
        accept: 3,
        verify: (o) => o.state.pits[3] === 0 && o.state.pits[4] === 1,
        text: L(
          'Енді 4-отауда жалғыз құмалақ бар. Оны бас.',
          'Теперь в лунке 4 один камень. Нажми на неё.',
          'Now pit 4 has a single stone. Tap it.',
        ),
        why: L(
          'Жалғыз құмалақ орнында қалмайды — ол бірден келесі отауға көшеді.',
          'Одиночный камень не остаётся на месте — он сразу переходит в следующую лунку.',
          "A single stone doesn't stay — it moves straight to the next pit.",
        ),
        success: (o) => (o ? sowSummary(o) : L('', '', '')),
      },
    ],
  },
  {
    id: 'capture',
    title: L('Жұп санмен ұтып алу', 'Взятие по чётному числу', 'Capturing on even'),
    steps: [
      {
        kind: 'tap',
        position: () => createInitialState(),
        focus: { pits: [6, 14] },
        accept: 6,
        verify: (o) => o.record.captured === 10 && o.state.kazans[0] === 10 && o.state.pits[6] === 1,
        text: L(
          '7-отауыңды бас. Соңғы құмалақ қарсыластың 6-отауына түседі.',
          'Нажми на свою лунку 7. Последний камень попадёт в 6-ю лунку соперника.',
          "Tap your pit 7. The last stone will land in the opponent's pit 6.",
        ),
        why: L(
          'Соңғы құмалақ қарсылас отауындағы санды жұп етсе (2, 4, 6, 10...), ол отаудағы барлық құмалақ сенің қазаныңа түседі.',
          'Если последний камень делает число в лунке соперника чётным (2, 4, 6, 10…), все камни оттуда идут в твой казан.',
          "If your last stone makes the count in an opponent's pit even (2, 4, 6, 10…), all of them go to your kazan.",
        ),
        success: (o) =>
          o
            ? L(
                `Керемет! Бір құмалақ орнында қалды, сегізі таралды. Қарсыластың 6-отауы ${o.record.captured} болды — жұп сан! ${o.record.captured} құмалақ сенің қазаныңда.`,
                `Здорово! Один камень остался, восемь разложены. В 6-й лунке соперника стало ${o.record.captured} — чётное! ${o.record.captured} камней в твоём казане.`,
                `Great! One stone stayed, eight were sown. The opponent's pit 6 reached ${o.record.captured} — even! ${o.record.captured} stones are in your kazan.`,
              )
            : L('', '', ''),
      },
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [0, 1, 1, 0, 0, 0, 0, 0, 3], p1: [9, 9, 9, 9, 9, 9, 9, 9, 9], kazans: [40, 36] }),
        focus: { pits: [1, 2] },
        accept: 1,
        verify: (o) => o.record.captured === 0 && o.state.pits[2] === 2,
        text: L(
          '2-отауды бас. Құмалақ өз 3-отауыңа түсіп, 2 болады. Ұтасың ба?',
          'Нажми на лунку 2. Камень попадёт в твою лунку 3, станет 2. Будет взятие?',
          'Tap pit 2. The stone lands in your own pit 3, making 2. Will you capture?',
        ),
        why: L(
          'Өз жағыңдағы жұп сан ұтылмайды. Тек қарсылас жағында ұтасың.',
          'Чётное число на своей стороне не берётся. Брать можно только у соперника.',
          "An even number on your own side isn't captured. You only capture on the opponent's side.",
        ),
        success: () =>
          L(
            'Дұрыс түсіндің: өз жағыңда 2 болды, бірақ ұтып алу жоқ.',
            'Правильно: на своей стороне стало 2, но взятия нет.',
            'Right: your own pit has 2 now, but there is no capture.',
          ),
      },
    ],
  },
  {
    id: 'tuzdyk',
    title: L('Тұздық', 'Туздык', 'Tuzdyk'),
    steps: [
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [0, 0, 0, 0, 0, 0, 3, 0, 2], p1: [2, 1, 1, 1, 1, 1, 1, 1, 1], kazans: [70, 77] }),
        focus: { pits: [8, 9] },
        accept: 8,
        verify: (o) => o.record.tuzdykCreated === 9 && o.state.kazans[0] === 73,
        text: L(
          'Қарсыластың 1-отауында 2 құмалақ бар. 9-отауыңнан жүріп, оны 3-ке жеткіз.',
          'В 1-й лунке соперника 2 камня. Сходи из своей 9-й лунки и доведи их до 3.',
          "The opponent's pit 1 has 2 stones. Move from your pit 9 to make it 3.",
        ),
        why: L(
          'Соңғы құмалақ қарсылас отауын дәл 3 етсе, ол отау сенің тұздығың болады. Оған кейін түскен әр құмалақ сенің қазаныңа кетеді.',
          'Если последний камень делает в лунке соперника ровно 3, она становится твоим туздыком. Все камни, попавшие туда позже, идут в твой казан.',
          "If your last stone makes exactly 3 in an opponent's pit, it becomes your tuzdyk. Every stone landing there later goes to your kazan.",
        ),
        success: () =>
          L(
            'Тұздық алдың! 3 құмалақ қазаныңа түсті. Алтын белгіні көрдің бе?',
            'Ты получил туздык! 3 камня ушли в казан. Видишь золотую метку?',
            'You made a tuzdyk! 3 stones went to your kazan. See the golden mark?',
          ),
      },
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [0, 0, 0, 0, 0, 0, 0, 0, 10], p1: [1, 1, 1, 1, 1, 1, 1, 1, 2], kazans: [70, 72] }),
        focus: { pits: [8, 17] },
        accept: 8,
        verify: (o) => o.record.tuzdykCreated === -1 && o.state.pits[17] === 3,
        text: L(
          '1-шектеу: 9-отаудан тұздық алынбайды. 9-отауыңды басып тексер.',
          'Ограничение 1: из 9-й лунки туздык не берут. Нажми свою 9-ю лунку и проверь.',
          'Restriction 1: pit 9 can never become a tuzdyk. Tap your pit 9 and check.',
        ),
        why: L(
          'Үш шектеу: 1) қарсыластың 9-отауы тұздық болмайды; 2) әр ойыншы бір ғана тұздық алады; 3) қарсыластың тұздығымен нөмірлес отау тұздық болмайды.',
          'Три ограничения: 1) 9-я лунка не может стать туздыком; 2) у каждого только один туздык; 3) нельзя взять лунку с тем же номером, что у туздыка соперника.',
          "Three restrictions: 1) pit 9 can't be a tuzdyk; 2) each player gets only one tuzdyk; 3) you can't take the same-numbered pit as the opponent's tuzdyk.",
        ),
        success: () =>
          L(
            'Қарсыластың 9-отауы 3 болды, бірақ тұздық алынбады. Бұл — бірінші шектеу.',
            'В 9-й лунке соперника стало 3, но туздык не появился. Это первое ограничение.',
            "The opponent's pit 9 has 3 now, but no tuzdyk. That's restriction one.",
          ),
      },
      {
        kind: 'tap',
        position: () =>
          createPosition({
            p0: [0, 0, 0, 0, 0, 0, 0, 0, 2],
            p1: [2, 1, 1, 1, 1, 1, 1, 1, 1],
            kazans: [70, 80],
            tuzdyk: [-1, 0],
          }),
        focus: { pits: [0, 9] },
        accept: 8,
        verify: (o) => o.record.tuzdykCreated === -1 && o.state.pits[9] === 3,
        text: L(
          '3-шектеу: қарсыластың тұздығы сенің 1-отауыңда. Сен оның 1-отауынан тұздық ала алмайсың. 9-отауды бас.',
          'Ограничение 3: туздык соперника стоит на твоей 1-й лунке. Значит, ты не можешь взять его 1-ю. Нажми лунку 9.',
          "Restriction 3: the opponent's tuzdyk is on your pit 1, so you can't take their pit 1. Tap pit 9.",
        ),
        why: L(
          'Нөмірлес (симметриялы) тұздыққа тыйым салынған.',
          'Симметричный туздык (с тем же номером) запрещён.',
          'A symmetric (same-numbered) tuzdyk is not allowed.',
        ),
        success: () =>
          L(
            '3 болды, бірақ тұздық жоқ — нөмірлес отау. Ал екінші шектеу: бір ойында бір ғана тұздық.',
            'Стало 3, но туздыка нет — номер совпадает. И второе правило: один туздык за игру.',
            "It's 3, but no tuzdyk — same number. And restriction two: one tuzdyk per game.",
          ),
      },
    ],
  },
  {
    id: 'atsyrau',
    title: L('Атсырау', 'Атсырау', 'Atsyrau'),
    steps: [
      {
        kind: 'tap',
        position: () => createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 5], p1: z9(), kazans: [76, 80] }),
        focus: { pits: [0, 1, 8] },
        accept: 0,
        verify: (o) => o.state.result?.reason === 'atsyrau' && o.state.result.winner === 0 && o.state.kazans[0] === 82,
        text: L(
          'Қарсыласта құмалақ қалмады. 1-отауыңдағы жалғыз құмалақпен жүр — құмалақ қарсыласқа бармасын.',
          'У соперника не осталось камней. Сходи одиночным камнем из лунки 1 — так, чтобы ничего не досталось сопернику.',
          'The opponent has no stones left. Move the single stone from pit 1 so nothing reaches them.',
        ),
        why: L(
          'Атсырау: кезегі келген ойыншыда заңды жүріс болмаса, ойын бітеді. Қарсыласы өз жағындағы құмалақтарды өз қазанына алады.',
          'Атсырау: если у игрока, чей ход, нет допустимых ходов, игра заканчивается. Соперник забирает камни со своей стороны в свой казан.',
          'Atsyrau: if the player to move has no legal move, the game ends. The other player collects the stones on their own side.',
        ),
        success: (o) =>
          o
            ? L(
                `Атсырау! Қарсылас жүре алмайды. Өз жағыңдағы құмалақтар қазаныңа түсті: ${o.state.kazans[0]} : ${o.state.kazans[1]}.`,
                `Атсырау! Соперник не может ходить. Камни с твоей стороны ушли в твой казан: ${o.state.kazans[0]} : ${o.state.kazans[1]}.`,
                `Atsyrau! The opponent can't move. Your remaining stones went to your kazan: ${o.state.kazans[0]} : ${o.state.kazans[1]}.`,
              )
            : L('', '', ''),
      },
    ],
  },
  {
    id: 'victory',
    title: L('82 — жеңіс, 81:81 — тең', '82 — победа, 81:81 — ничья', '82 wins, 81:81 draws'),
    steps: [
      {
        kind: 'tap',
        position: () =>
          createPosition({ p0: [2, 2, 2, 2, 2, 2, 2, 2, 1], p1: [5, 2, 2, 2, 2, 2, 2, 2, 2], kazans: [76, 48] }),
        focus: { pits: [8, 9], kazans: [0] },
        accept: 8,
        verify: (o) => o.state.result?.reason === 'score' && o.state.kazans[0] >= 82,
        text: L(
          'Қазаныңда 76. Жеңіске 82 керек. Жеңіс әкелетін жүрісті тап! (Кеңес: қарсыластың 1-отауында 5.)',
          'В твоём казане 76. Для победы нужно 82. Найди победный ход! (Подсказка: в 1-й лунке соперника 5.)',
          'Your kazan has 76. You need 82 to win. Find the winning move! (Hint: the opponent’s pit 1 has 5.)',
        ),
        why: L(
          '82 немесе одан көп жинаған ойыншы бірден жеңеді. Екеуі 81:81 болса — тең ойын.',
          'Кто набрал 82 или больше — сразу побеждает. При 81:81 — ничья.',
          'Whoever collects 82 or more wins immediately. 81:81 is a draw.',
        ),
        success: (o) =>
          o
            ? L(
                `Жеңіс! ${o.state.kazans[0]} құмалақ. 162-нің жартысы 81, сондықтан 82 — жеңіс, 81:81 — тең.`,
                `Победа! ${o.state.kazans[0]} камней. Половина от 162 — это 81, поэтому 82 — победа, 81:81 — ничья.`,
                `Victory! ${o.state.kazans[0]} stones. Half of 162 is 81, so 82 wins and 81:81 is a draw.`,
              )
            : L('', '', ''),
      },
      {
        kind: 'tap',
        position: () => createPosition({ p0: [1, 0, 0, 0, 0, 0, 0, 0, 2], p1: z9(), kazans: [78, 81] }),
        focus: { pits: [0], kazans: [0, 1] },
        accept: 0,
        verify: (o) => o.state.result?.winner === null && o.state.kazans[0] === 81 && o.state.kazans[1] === 81,
        text: L(
          'Енді 1-отауыңды бас. Атсыраудан кейін есеп қандай болады?',
          'Теперь нажми лунку 1. Каким будет счёт после атсырау?',
          'Now tap pit 1. What will the score be after atsyrau?',
        ),
        why: L('81:81 — тең ойын.', '81:81 — ничья.', '81:81 is a draw.'),
        success: () => L('81:81 — тең ойын!', '81:81 — ничья!', '81:81 — a draw!'),
      },
    ],
  },
  {
    id: 'botgame',
    title: L('Жаттықтырушымен толық ойын', 'Полная партия с тренером', 'Full game with the coach'),
    steps: [
      {
        kind: 'botGame',
        text: L(
          'Енді шынайы ойын! Оңай ботқа қарсы ойна. «Кеңес» батырмасы ең жақсы жүрісті көрсетеді.',
          'Теперь настоящая партия! Сыграй с лёгким ботом. Кнопка «Подсказка» покажет лучший ход.',
          'Now a real game! Play the easy bot. The “Hint” button will show the best move.',
        ),
      },
    ],
  },
];

export type TapFeedback =
  | { ok: true; outcome: (MoveOutcome & { ok: true }) | null }
  | { ok: false; reason: L10n };

/** Пайдаланушының басқан отауын тексеру. Түсіндірме engine нәтижесіне сүйенеді. */
export function evaluateTap(step: TapStep, state: GameState, index: number): TapFeedback {
  const me = state.currentPlayer;
  if (sideOf(index) !== me) {
    return {
      ok: false,
      reason: L(
        'Бұл — қарсыластың отауы. Сен тек өз жағыңдағы (төменгі) отаулардан жүресің.',
        'Это лунка соперника. Ходить можно только из своих (нижних) лунок.',
        "That's the opponent's pit. You can only move from your own (bottom) pits.",
      ),
    };
  }
  const local = index % 9;
  if (step.accept === 'own') return { ok: true, outcome: null };
  if (isTuzdyk(state.tuzdyk, index)) {
    return { ok: false, reason: L('Бұл — тұздық, одан жүруге болмайды.', 'Это туздык, из него не ходят.', "That's a tuzdyk; you can't move from it.") };
  }
  if (state.pits[index] === 0) {
    return {
      ok: false,
      reason: L(
        'Бұл отау бос. Құмалағы бар отауды таңда.',
        'Эта лунка пустая. Выбери лунку с камнями.',
        'That pit is empty. Choose a pit with stones.',
      ),
    };
  }
  if (typeof step.accept === 'number' && step.accept !== local) {
    const preview = applyMove(state, local);
    const cap = preview.ok ? preview.record.captured : 0;
    return {
      ok: false,
      reason: L(
        `${local + 1}-отаудан жүру заңды, бірақ бұл сабақтың мақсатына жетпейді${cap ? ` (ол ${cap} құмалақ ұтар еді)` : ''}. Жарықпен белгіленген ${step.accept + 1}-отауды көр.`,
        `Ход из лунки ${local + 1} допустим, но не решает задачу урока${cap ? ` (он взял бы ${cap})` : ''}. Посмотри на подсвеченную лунку ${step.accept + 1}.`,
        `Moving from pit ${local + 1} is legal but doesn't solve this lesson${cap ? ` (it would capture ${cap})` : ''}. Look at the highlighted pit ${step.accept + 1}.`,
      ),
    };
  }
  const out = applyMove(state, local);
  if (!out.ok) return { ok: false, reason: L('Бұл жүріс заңсыз.', 'Этот ход недопустим.', 'That move is illegal.') };
  if (step.verify && !step.verify(out)) {
    return { ok: false, reason: L('Нәтиже күтілгендей емес, қайталап көр.', 'Результат не тот, попробуй ещё.', 'Not the expected result, try again.') };
  }
  return { ok: true, outcome: out };
}

export function tr(text: L10n, lang: Lang): string {
  return text[lang] || text.kk;
}

/** Сабақтың бастапқы отау жарығы ретінде ыңғайлы global индекстер. */
export function ownGlobal(local: number) {
  return globalIndex(0, local);
}
