import { clients, bossNames, zoneNames } from './clientNames.ts'
import type { Fight } from './model.ts'

// Encounter IDs are DungeonEncounter.ID for the Forever client, not creature IDs.
// Read docs/CATALOG.md before adding maps, difficulty variants or portrait sources.
export type CatalogEntry = {
  mapId: number
  zone: string
  zoneEn: string
  raid: boolean
  level?: string
  encounter: number
  name: string
  nameEn: string
  /** Representative NPC for database links. Multi-actor fights may have more than one. */
  npc?: number
  aliases?: string[]
  iconKind: 'wcl' | 'journal' | 'model'
}

// Retain client rows for data audits. Only confirmed entries populate the
// journal, its name/ID lookup, progress and the generated addon directory.
// Re-enable 3312 after reviewing a real kill of this encounter on map 2959.
const hidden = new Set([3312])
export const hiddenFromJournal = (id: number) => hidden.has(id)
export const clientCatalog: CatalogEntry[] = []
export const catalog: CatalogEntry[] = []
const zones = new Map<string, string>()
const mapNames = new Map<number, string>()
const encounters = new Map<number, CatalogEntry>()
const names = new Map<string, CatalogEntry>()
const byMapAndName = new Map<string, CatalogEntry>()
const normalize = (s: string) => s.trim().normalize('NFKC').toLowerCase().replaceAll('’', "'").replaceAll('‧', '·')
const hiddenNames = new Set<string>()
export const hiddenJournalName = (name: string) => hiddenNames.has(normalize(name))
const ambiguous = new Set<string>()
function alias(map: Map<string, CatalogEntry>, key: string, entry: CatalogEntry) {
  if (ambiguous.has(key)) return
  if (map.has(key) && map.get(key) !== entry) {
    ambiguous.add(key)
    map.delete(key)
  } else map.set(key, entry)
}

type Entry = [
  id: number,
  name: string,
  nameEn: string,
  iconKind: CatalogEntry['iconKind'],
  npc: number,
  aliases?: string[],
]

function register(
  mapId: number,
  zone: string,
  zoneEn: string,
  level: string | null,
  list: Entry[],
) {
  const artKey = mapId === 229 && zone === '黑石塔上层' ? '229-upper' : String(mapId)
  zones.set(normalize(zone), artKey)
  zones.set(normalize(zoneEn), artKey)
  for (const alias of zoneNames(artKey)) zones.set(normalize(alias), artKey)
  if (mapId !== 229) mapNames.set(mapId, zone)
  for (const [encounter, name, nameEn, iconKind, npc, aliases] of list) {
    const entry: CatalogEntry = {
      mapId,
      zone,
      zoneEn,
      level: level ?? undefined,
      raid: level === null,
      encounter,
      name,
      nameEn,
      npc: npc || undefined,
      aliases,
      iconKind,
    }
    clientCatalog.push(entry)
    const labels = [name, nameEn, ...(aliases || []), ...bossNames(encounter)]
    if (hiddenFromJournal(encounter)) {
      for (const label of labels) hiddenNames.add(normalize(label))
      continue
    }
    catalog.push(entry)
    encounters.set(encounter, entry)
    for (const label of labels) {
      alias(names, normalize(label), entry)
      alias(byMapAndName, mapId + '/' + normalize(label), entry)
    }
  }
}

register(3052, '深穴', 'The Barrow Deeps', null, [
  [3491, '寒嚎', 'Chillhowl', 'wcl', 259867],
  [3483, '悲伤之井', 'Well of Sorrow', 'wcl', 259866],
  [3484, '阿梅斯拉克斯', 'Amethrax', 'wcl', 259907],
  [
    3489,
    '恐网者卡利斯',
    'Khalith the Dreadspinner',
    'wcl',
    259902,
    ['Broodweaver Arrax', '织巢者阿拉克丝'],
  ],
  [3486, '长者纠爪', 'Elder Tangleclaw', 'wcl', 259904],
  [
    3485,
    '萨亚德的折磨',
    'Torment of the Sayaad',
    'wcl',
    259905,
    ['Ravus and Darlissa', '拉弗斯与达莉莎', 'Ravus', 'Darlissa'],
  ],
  [3487, '德利纳尔·歌木', "Del'lynar Songwood", 'wcl', 259911],
  [3490, '索尼娅·暗影之谷', 'Sonya Darkhallow', 'wcl', 259912, ['Sonya Darkhollow']],
  [3488, '翁布里诺斯', 'Umbrinoth', 'wcl', 259913],
])
register(2981, '海加尔峰', 'Hyjal Summit', null, [
  [3337, '班达拉尔，巅峰守卫', 'Bandalar, Summit Guardian', 'wcl', 249790],
  [3338, '老暮暗潜伏者', 'Old Gloomlurker', 'wcl', 250070],
  [3339, '迷时军团', 'Time-Lost Battalion', 'wcl', 250081, ['Vaelorian', 'Basaltus', 'Astraea']],
  [
    3340,
    '希尔维斯翠丝与风暴怨灵',
    'Sylvestris and Stormwraith',
    'wcl',
    257638,
    ['Sylvestris Dusksong', '希尔维斯翠丝·暮歌', 'Stormwraith'],
  ],
  [
    3341,
    '月蚀女祭司',
    'Priestess of the Eclipse',
    'wcl',
    249787,
    ['Anara Chillwind', '阿娜拉·寒风'],
  ],
  [
    3342,
    '阿拉罗的复苏',
    "The Restoration of Ala'ro",
    'wcl',
    253861,
    ['Elder Minderel', '长者敏德雷尔'],
  ],
  [3343, '追踪者静风', 'Tracker Stillwind', 'wcl', 250074],
  [3344, '腐朽古树', 'Ancient of Decay', 'wcl', 250076],
  [3345, '深渊者加拉里斯', 'Gharalis the Abyssal', 'wcl', 250075],
  [3346, '鬼影缠身的卡斯里斯', 'Kathris the Haunted', 'wcl', 250077, ['Kathris', '卡斯里斯']],
  [
    3347,
    '荆棘议会',
    'Council of Thorns',
    'wcl',
    250082,
    ['Elder Sendariel', 'Lady Starsong', 'Baelin Ashleaf', 'Mave Whisperwind'],
  ],
  [3348, '缚梦者尼苏斯', 'Nythus the Dreambound', 'wcl', 250078],
  [3349, '荒野之王', 'The Wild King', 'wcl', 250079, ['Valdrus Blackthorne']],
])
register(249, '奥妮克希亚的巢穴', "Onyxia's Lair", null, [
  [1084, '奥妮克希亚', 'Onyxia', 'wcl', 10184],
])
register(329, '斯坦索姆', 'Stratholme', '58–60', [
  [473, '弗雷斯特恩', 'Hearthsinger Forresten', 'journal', 10558],
  [474, '残忍的提米', 'Timmy the Cruel', 'journal', 10808],
  [476, '狂热的玛洛尔', 'Malor the Zealous', 'model', 11032],
  [475, '炮手威利', 'Cannon Master Willey', 'model', 10997],
  [477, '档案管理员加尔福特', 'Archivist Galford', 'model', 10811],
  [
    478,
    '巴纳扎尔',
    'Balnazzar',
    'journal',
    10813,
    ['Grand Crusader Dathrohan', '大十字军战士达索汉'],
  ],
  [472, '不可宽恕者', 'The Unforgiven', 'journal', 10516],
  [479, '安娜丝塔丽男爵夫人', 'Baroness Anastari', 'journal', 10436],
  [480, '奈鲁布恩坎', "Nerub'enkan", 'journal', 10437],
  [481, '苍白的玛勒基', 'Maleki the Pallid', 'journal', 10438],
  [482, '巴瑟拉斯镇长', 'Magistrate Barthilas', 'journal', 10435],
  [483, '吞咽者拉姆斯登', 'Ramstein the Gorger', 'journal', 10439],
  [484, '瑞文戴尔男爵', 'Baron Rivendare', 'model', 10440],
  [2795, '黑衣守卫铸剑师', 'Black Guard Swordsmith', 'model', 11121],
  [2796, '红衣铸锤师', 'Crimson Hammersmith', 'model', 11120],
  [2797, '艾兹拉·格里姆', 'Ezra Grimm', 'model', 11058],
  [2798, '邮差马龙', 'Postmaster Malown', 'journal', 11143],
  [2799, '斯库尔', 'Skul', 'model', 10393],
  [2800, '石脊', 'Stonespine', 'model', 10809],
  [
    3760,
    '亚雷恩和索托斯',
    'Jarien and Sothos',
    'model',
    16101,
    ['Jarien', 'Sothos', '亚雷恩', '索托斯'],
  ],
])
register(229, '黑石塔下层', 'Lower Blackrock Spire', '55–60', [
  [267, '欧莫克大王', 'Highlord Omokk', 'journal', 9196],
  [268, '暗影猎手沃什加斯', "Shadow Hunter Vosh'gajin", 'journal', 9236],
  [269, '指挥官沃恩', 'War Master Voone', 'journal', 9237],
  [270, '烟网蛛后', 'Mother Smolderweb', 'journal', 10596],
  [271, '乌洛克', 'Urok Doomhowl', 'journal', 10584],
  [272, '军需官兹格雷斯', 'Quartermaster Zigris', 'journal', 9736],
  [274, '哈雷肯', 'Halycon', 'journal', 10220],
  [273, '奴役者基兹鲁尔', 'Gizrul the Slavener', 'journal', 10268],
  [275, '维姆萨拉克', 'Overlord Wyrmthalak', 'journal', 9568],
  [3761, '莫尔·灰蹄', 'Mor Grayhoof', 'model', 16080],
])
register(229, '黑石塔上层', 'Upper Blackrock Spire', '59–60', [
  [3062, '烈焰卫士艾博希尔', 'Pyroguard Emberseer', 'journal', 9816],
  [3063, '大酋长雷德·黑手', 'Warchief Rend Blackhand', 'journal', 10429, ['Gyth', '盖斯']],
  [3068, '比斯巨兽', 'The Beast', 'journal', 10430],
  [3069, '达基萨斯将军', 'General Drakkisath', 'journal', 10363],
  [3070, '瓦塔拉克公爵', 'Lord Valthalak', 'model', 16042],
])
register(289, '通灵学院', 'Scholomance', '58–60', [
  [2805, '基尔图诺斯', 'Kirtonos', 'journal', 10506, ['Kirtonos the Herald']],
  [2804, '詹迪斯·巴罗夫', 'Jandice Barov', 'journal', 10503],
  [2811, '血骨傀儡', 'Rattlegore', 'journal', 11622],
  [2809, '马杜克·布莱克波尔', 'Marduk Blackpool', 'journal', 10433],
  [2813, '维克图斯', 'Vectus', 'journal', 10432],
  [3055, '库尔莫克', 'Kormok', 'journal', 16118],
  [2810, '莱斯·霜语', 'Ras Frostwhisperer', 'journal', 10508, ['Ras Frostwhisper']],
  [2803, '讲师玛丽希亚', 'Instructor Malicia', 'journal', 10505],
  [2802, '瑟尔林·卡斯迪诺夫教授', 'Doctor Theolen Krastinov', 'journal', 11261],
  [2808, '博学者普克尔特', 'Lorekeeper Polkelt', 'journal', 10901],
  [2812, '拉文尼亚', 'The Ravenian', 'journal', 10507],
  [2807, '阿雷克斯·巴罗夫', 'Lord Alexei Barov', 'journal', 10504],
  [2806, '伊露希亚·巴罗夫', 'Lady Illucia Barov', 'journal', 10502],
  [2801, '黑暗院长加丁', 'Darkmaster Gandling', 'journal', 1853],
])
register(3001, '塑造者之台', "The Shaper's Terrace", '58–60', [
  [3498, '泰坦巨龙', 'Titanosaur', 'model', 253201],
  [
    3499,
    '暴掠龙猎手',
    'Ravasaur Hunters',
    'model',
    261811,
    ["Izha'rel and Tor'rel"],
  ],
  [3500, '雷蹄', 'Thunderhoof', 'model', 261812],
  [3501, '毒脊', 'Venomridge', 'model', 261813],
  [3507, '恐角龙母', 'Direhorn Matriarch', 'model', 262127],
  [3503, '烈火', 'Cinder', 'model', 261974],
  [3504, '奥普国王', 'King Op', 'model', 261993],
  [3597, '雪爪', 'Snowtalon', 'model', 262297],
  [3505, '霹雳', 'Bolt', 'model', 262081],
  [3600, '翠鳞', 'Vitrix', 'model', 272561],
  [3502, '娜娜亚', 'Nanaya', 'model', 261809],
])
register(2974, '黑喉要塞', 'Blackmaw Hold', '55–60', [
  [3315, '枯颌', 'Withermaw', 'model', 247195],
  [3316, '狱牢头鬼', 'Impaan the Imprisoner', 'model', 247206],
  [3327, '长者萨满血鬃', 'Elder Shaman Bloodmane', 'model', 247209],
  [3322, '不屈的白骨之吻', 'Bonesnout the Unbroken', 'model', 247198],
  [3334, '瓦罗克斯·暗蹄', 'Varrox Bleakhoof', 'model', 247234],
  [3323, '黑喉巨兽', 'Blackmaw Behemoth', 'model', 247207],
  [3336, '不羁之魂', 'Unbound Spirit', 'model', 247231],
])
register(429, '厄运之槌', 'Dire Maul', '54–60', [
  [343, '瑟雷姆·刺蹄', 'Zevrim Thornhoof', 'journal', 11490],
  [344, '海多斯博恩', 'Hydrospawn', 'journal', 13280],
  [345, '蕾瑟塔蒂丝', 'Lethtendris', 'journal', 14327],
  [2792, '普希林', 'Pusillin', 'model', 14354],
  [346, '奥兹恩', 'Alzzin the Wildshaper', 'journal', 11492],
  [3759, '伊萨莉恩', 'Isalien', 'model', 16097],
  [350, '特迪斯·扭木', 'Tendris Warpwood', 'journal', 11489],
  [347, '伊琳娜·暗木', 'Illyanna Ravenoak', 'journal', 11488],
  [348, '卡雷迪斯镇长', 'Magister Kalendris', 'journal', 11487],
  [349, '伊莫塔尔', "Immol'thar", 'journal', 11496],
  [361, '托塞德林王子', 'Prince Tortheldrin', 'journal', 11486],
  [362, '卫兵摩尔达', "Guard Mol'dar", 'journal', 14326],
  [363, '践踏者克雷格', 'Stomper Kreeg', 'journal', 14322],
  [364, '卫兵芬古斯', 'Guard Fengus', 'journal', 14321],
  [365, '卫兵斯里基克', "Guard Slip'kik", 'journal', 14323],
  [366, '克罗卡斯', 'Captain Kromcrush', 'journal', 14325],
  [367, '观察者克鲁什', "Cho'Rush the Observer", 'journal', 14324],
  [368, '戈多克大王', 'King Gordok', 'journal', 11501],
  [2793, '赫尔努拉斯', "Lord Hel'nurath", 'model', 14506],
  [2794, '苏斯', "Tsu'zee", 'model', 11467],
])
register(230, '黑石深渊', 'Blackrock Depths', '52–60', [
  [227, '审讯官格斯塔恩', 'High Interrogator Gerstahn', 'journal', 9018],
  [228, '洛考尔', 'Lord Roccor', 'journal', 9025],
  [229, '驯犬者格雷布玛尔', 'Houndmaster Grebmar', 'journal', 9319],
  [230, '秩序竞技场', 'Ring of Law', 'model', 0],
  [3758, '塞尔德林', 'Theldren', 'model', 16059],
  [231, '控火师罗格雷恩', 'Pyromancer Loregrain', 'journal', 9024],
  [232, '伊森迪奥斯', 'Lord Incendius', 'journal', 9017],
  [233, '典狱官斯迪尔基斯', 'Warder Stilgiss', 'journal', 9041],
  [234, '弗诺斯·达克维尔', 'Fineous Darkvire', 'journal', 9056],
  [235, '贝尔加', "Bael'Gar", 'journal', 9016],
  [236, '安格弗将军', 'General Angerforge', 'journal', 9033],
  [237, '傀儡统帅阿格曼奇', 'Golem Lord Argelmach', 'journal', 8983],
  [238, '霍尔雷·黑须', 'Hurley Blackbreath', 'journal', 9537],
  [239, '法拉克斯', 'Phalanx', 'journal', 9502],
  [240, '雷布里·斯库比格特', 'Ribbly Screwspigot', 'journal', 9543],
  [241, '普拉格', 'Plugger Spazzring', 'journal', 9499],
  [2791, '银行', 'The Vault', 'model', 0],
  [242, '弗莱拉斯大使', 'Ambassador Flamelash', 'journal', 9156],
  [243, '黑铁七贤', 'The Seven', 'journal', 0],
  [244, '玛格姆斯', 'Magmus', 'journal', 9938],
  [2789, '铁炉堡公主茉艾拉·铜须', 'Princess Moira Bronzebeard', 'model', 8929],
  [2790, '达格兰·索瑞森大帝', 'Emperor Dagran Thaurissan', 'model', 9019],
])
register(109, '沉没的神庙', 'Sunken Temple', '50–60', [
  [3582, '阿塔拉利恩', "Atal'alarion", 'model', 8580],
  [3583, '哈卡的化身', 'Avatar of Hakkar', 'journal', 8443],
  [3584, '伊兰尼库斯的阴影', 'Shade of Eranikus', 'journal', 5709],
  [3585, '哈扎斯', 'Hazzas', 'model', 5722],
  [3586, '摩弗拉斯', 'Morphaz', 'model', 5719],
  [3587, '德拉维沃尔', 'Weaver', 'model', 5720],
  [3588, '德姆塞卡尔', 'Dreamscythe', 'journal', 5721],
  [3589, '预言者迦玛兰', "Jammal'an the Prophet", 'journal', 5710],
])
register(2994, '奥卡兹监狱', 'Alcaz Prison', '48–55', [
  [3403, '狱监雷克斯', 'Overseer Wrex', 'model', 255391, ['监工雷克斯']],
  [3410, '海潮主母卡扎斯', "Tidemistress Ca'zass", 'model', 255997],
  [3418, '清道夫卡特琳娜', 'Katerina the Cleaner', 'model', 257016],
  [3415, '质问者', 'The Questioner', 'model', 256236],
  [3409, '烈焰咆哮者', 'Blazeroar', 'model', 255702],
])
register(349, '玛拉顿', 'Maraudon', '46–55', [
  [422, '诺克赛恩', 'Noxxion', 'journal', 13282],
  [423, '锐刺鞭笞者', 'Razorlash', 'journal', 12258],
  [427, '工匠吉兹洛克', 'Tinkerer Gizlock', 'journal', 13601],
  [424, '维利塔恩', 'Lord Vyletongue', 'journal', 12236],
  [425, '被诅咒的塞雷布拉斯', 'Celebras the Cursed', 'journal', 12225],
  [426, '兰斯利德', 'Landslide', 'journal', 12203],
  [428, '洛特格里普', 'Rotgrip', 'journal', 13596],
  [429, '瑟莱德丝公主', 'Princess Theradras', 'journal', 12201],
])
register(209, '祖尔法拉克', "Zul'Farrak", '44–54', [
  [593, '水占师维蕾萨', 'Hydromancer Velratha', 'journal', 7795],
  [594, '加兹瑞拉', "Gahz'rilla", 'journal', 7273],
  [595, '安图苏尔', "Antu'sul", 'journal', 8127],
  [596, '殉教者塞卡', 'Theka the Martyr', 'journal', 7272],
  [597, '巫医祖穆拉恩', "Witch Doctor Zum'rah", 'journal', 7271],
  [598, '耐克鲁姆', 'Nekrum Gutchewer', 'journal', 7796],
  [599, '暗影祭司塞瑟斯', "Shadowpriest Sezz'ziz", 'model', 7275],
  [600, '乌克兹·沙顶', 'Chief Ukorz Sandscalp', 'journal', 7267],
])
register(70, '奥达曼', 'Uldaman', '41–51', [
  [547, '鲁维罗什', 'Revelosh', 'journal', 6910],
  [548, '失踪的矮人', 'The Lost Dwarves', 'journal', 0],
  [549, '艾隆纳亚', 'Ironaya', 'journal', 7228],
  [1887, '黑曜石哨兵', 'Obsidian Sentinel', 'journal', 7023],
  [551, '古代的石头看守者', 'Ancient Stone Keeper', 'journal', 7206],
  [552, '加加恩·火锤', 'Galgann Firehammer', 'journal', 7291],
  [553, '格瑞姆洛克', 'Grimlok', 'journal', 4854],
  [554, '阿扎达斯', 'Archaedas', 'journal', 2748],
])
register(3039, '克罗多克要塞', "Krol'dok Stronghold", '40–47', [
  [3450, '碎奴者格罗克斯', 'Slavecrusher Grox', 'model', 258966],
  [3452, '暮光指挥官扎尔莫克', 'Twilight Commander Zarmok', 'model', 258972],
  [
    3453,
    '驯兽师阿什卡',
    'Handler Ashka',
    'model',
    259281,
    ['战争驯兽师阿什卡', 'War Handler Ashka'],
  ],
  [3449, '纳古克', "Nar'gurk", 'model', 258964],
  [
    3451,
    '监工莫格',
    'Overseer Mugg',
    'model',
    258968,
    ['霸主莫格', 'Overlord Mugg'],
  ],
])
register(129, '剃刀高地', 'Razorfen Downs', '37–46', [
  [2780, '图特卡什', "Tuten'kash", 'journal', 7355],
  [2781, '腐烂的普雷莫尔', 'Plaguemaw the Rotting', 'model', 7356],
  [2782, '火眼莫德雷斯', 'Mordresh Fire Eye', 'journal', 7357],
  [2783, '拉戈斯诺特', 'Ragglesnout', 'model', 7354],
  [2784, '暴食者', 'Glutton', 'journal', 8567],
  [2785, '寒冰之王亚门纳尔', 'Amnennar the Coldbringer', 'journal', 7358],
])
register(2970, '沉没之城', 'The Drowned City', '35–42', [
  [3474, '祖拉莱', "Zul'Alai", 'model', 258905],
  [3475, '瓦尔塔卡', "Var'Taka", 'model', 258924],
  [3476, '德雷德莱斯船长', 'Captain Dreadrise', 'model', 260042],
  [
    3478,
    '不死守护者',
    'Deathless Guardians',
    'model',
    260202,
    ['Deathless Marrow'],
  ],
  [3511, '原始元素', 'Primeval Elemental', 'model', 263886],
  [3479, '毒蛇明洛斯', "Min'loth the Serpent", 'model', 260243],
])
register(189, '血色修道院', 'Scarlet Monastery', '30–46', [
  [444, '审讯员韦沙斯', 'Interrogator Vishas', 'journal', 3983],
  [2779, '血法师萨尔诺斯', 'Bloodmage Thalnos', 'journal', 4543],
  [446, '驯犬者洛克希', 'Houndmaster Loksey', 'journal', 3974],
  [447, '奥法师杜安', 'Arcanist Doan', 'journal', 6487],
  [448, '赫洛德', 'Herod', 'journal', 3975],
  [449, '大检察官法尔班克斯', 'High Inquisitor Fairbanks', 'journal', 4542],
  [450, '大检察官怀特迈恩', 'High Inquisitor Whitemane', 'journal', 3977],
])
register(47, '剃刀沼泽', 'Razorfen Kraul', '29–38', [
  [2773, '鲁古格', 'Roogug', 'journal', 6168],
  [2774, '阿格姆', 'Aggem Thorncurse', 'journal', 4424],
  [2775, '亡语者贾格巴', 'Death Speaker Jargba', 'journal', 4428],
  [2776, '主宰拉姆塔斯', 'Overlord Ramtusk', 'journal', 4420],
  [2777, '暴怒的阿迦赛罗斯', 'Agathelos the Raging', 'journal', 4422],
  [2778, '卡尔加·刺肋', 'Charlga Razorflank', 'journal', 4421],
])
register(90, '诺莫瑞根', 'Gnomeregan', '29–38', [
  [2768, '格鲁比斯', 'Grubbis', 'journal', 7361],
  [2769, '粘性辐射尘', 'Viscous Fallout', 'journal', 7079],
  [2770, '电刑器6000型', 'Electrocutioner 6000', 'journal', 6235],
  [2771, '群体打击者9-60', 'Crowd Pummeler 9-60', 'journal', 6229],
  [2772, '机械师瑟玛普拉格', 'Mekgineer Thermaplugg', 'journal', 7800],
])
register(2959, '达拉然城', 'City of Dalaran', '28–35', [
  [3298, '奥术畸体', 'Arcane Anomaly', 'model', 245999],
  [3299, '邪能古树', 'Fel Ancient', 'model', 246003],
  [3300, '法力吞噬者', 'Mana Devourer', 'model', 246008],
  [3301, '法力元素', 'Mana Elemental', 'model', 246016, ['Arcanic Enigma']],
  [3302, '不稳定的哨兵', 'Unstable Sentinel', 'model', 246017],
  [3310, '被无视的琳恩', 'Lyn the Ignored', 'model', 247032],
  [3311, '墓穴骑士阿特雷克斯', 'Atrexis the Grave Knight', 'model', 247126],
  [3312, '法力怨魂', 'Mana Wraith', 'model', 246931],
  [3303, '大法师之影', 'Shade of the Archmage', 'model', 246020],
])
register(2998, '挖掘场：湿地', 'Excavation Site: Wetlands', '26–33', [
  [3480, '盐脊', 'Saltspine', 'model', 260322],
  [3481, '暗齿', 'Shadetooth', 'model', 260325],
  [3644, '高地恐魔', 'Highland Horror', 'model', 260808],
  [3482, '遗迹守卫者', 'Relic Guardian', 'model', 260326],
])
register(34, '暴风城监狱', 'Stormwind Stockade', '24–32', [
  [2756, '可怕的塔格尔', 'Targorr the Dread', 'model', 1696],
  [2757, '卡姆·深怒', 'Kam Deepfury', 'model', 1666],
  [2758, '哈姆霍克', 'Hamhock', 'model', 1717],
  [2759, '迪克斯特·瓦德', 'Dextren Ward', 'model', 1663],
  [2760, '巴吉尔·特雷德', 'Bazil Thredd', 'model', 1716],
])
register(48, '黑暗深渊', 'Blackfathom Deeps', '24–32', [
  [2916, '加摩拉', 'Ghamoo-ra', 'journal', 4887],
  [2915, '萨利维丝', 'Lady Sarevess', 'journal', 4831],
  [2914, '格里哈斯特', 'Geilhast', 'journal', 6243, ['Gelihast']],
  [2913, '洛古斯·杰特', 'Lorgus Jett', 'journal', 12902],
  [2912, '瑟拉吉斯', "Old Serra'kis", 'journal', 4830],
  [2911, '暮光领主克尔里斯', 'Twilight Lord Kelris', 'journal', 4832],
  [2910, '阿库麦尔', "Aku'mai", 'journal', 4829],
])
register(33, '影牙城堡', 'Shadowfang Keep', '20–30', [
  [2748, '雷希戈尔', 'Rethilgore', 'model', 3914],
  [2749, '屠夫拉佐克劳', 'Razorclaw the Butcher', 'model', 3886],
  [2750, '席瓦莱恩男爵', 'Baron Silverlaine', 'journal', 3887],
  [2751, '指挥官斯普林瓦尔', 'Commander Springvale', 'journal', 4278],
  [2752, '盲眼守卫奥杜', 'Odo the Blindwatcher', 'model', 4279],
  [2753, '吞噬者芬鲁斯', 'Fenrus the Devourer', 'model', 4274],
  [2754, '狼王南杜斯', 'Wolf Master Nandos', 'model', 3927],
  [2755, '大法师阿鲁高', 'Archmage Arugal', 'model', 4275],
])
register(36, '死亡矿井', 'Deadmines', '17–26', [
  [2741, '拉克佐', "Rhahk'Zor", 'journal', 644],
  [2742, '斯尼德', 'Sneed', 'journal', 643],
  [3676, '矿工约翰森', 'Miner Johnson', 'model', 3586],
  [2743, '基尔尼格', 'Gilnid', 'journal', 1763],
  [2744, '绿皮船长', 'Captain Greenskin', 'journal', 647],
  [2745, '重拳先生', 'Mr. Smite', 'journal', 646],
  [2746, '曲奇', 'Cookie', 'journal', 645],
  [2747, '艾德温·范克里夫', 'Edwin VanCleef', 'journal', 639],
])
register(43, '哀嚎洞穴', 'Wailing Caverns', '15–24', [
  [585, '安娜科德拉', 'Lady Anacondra', 'journal', 3671],
  [586, '考布莱恩', 'Lord Cobrahn', 'journal', 3669],
  [587, '克雷什', 'Kresh', 'journal', 3653],
  [588, '皮萨斯', 'Lord Pythas', 'journal', 3670],
  [589, '斯卡姆', 'Skum', 'journal', 3674],
  [590, '瑟芬迪斯', 'Lord Serpentis', 'journal', 3673],
  [591, '永生者沃尔丹', 'Verdan the Everliving', 'journal', 5775],
  [592, '吞噬者穆坦努斯', 'Mutanus the Devourer', 'journal', 3654],
])
register(2999, '洛丹伦废墟', 'Ruins of Lordaeron', '15–22', [
  [3353, '枯牙', 'Witherfang', 'model', 250483],
  [3357, '被遗弃者', 'The Abandoned', 'model', 250631],
  [3355, '屠夫', 'The Butcher', 'model', 250660, ['男爵', 'The Baron']],
  [3408, '洛丹伦上尉', 'Lordaeron Captain', 'model', 255699],
  [3411, '邪恶的维克多', 'Viktor the Vile', 'model', 256035],
  [3412, '比约克', 'Bjork', 'model', 256097],
  [3354, '拉斯玛尔', "Rath'mael", 'model', 250657],
])
register(3065, '领主大厅', 'The Hall of Thanes', '13–20', [
  [3493, '法德林·安威玛尔', 'Faldrim Anvilmar', 'model', 261306],
  [3495, '茵弗努斯', 'Infurnus', 'model', 0],
  [3494, '劫掠者', 'Plunder', 'model', 261311],
  [3496, '杜根·挽锤', 'Durgen Dirgehammer', 'model', 261319],
])
register(389, '怒焰裂谷', 'Ragefire Chasm', '13–18', [
  [2732, '奥格弗林特', 'Oggleflint', 'journal', 11517],
  [2733, '饥饿者塔拉加曼', 'Taragaman the Hungerer', 'journal', 11520],
  [2734, '祈求者耶戈什', 'Jergosh the Invoker', 'journal', 11518],
  [2735, '巴扎兰', 'Bazzalan', 'journal', 11519],
])

zones.set('海加尔山', '2981')
zones.set('barrow deeps', '3052')
zones.set('黑上', '229-upper')
zones.set('黑下', '229')
// A pull with no known wing still uses the shared Blackrock Spire landscape.
zones.set('黑石塔', '229')
for (const { spire } of clients) zones.set(normalize(spire), '229')
zones.set('blackrock spire', '229')
zones.set('海加爾峰', '2981')
zones.set('海加爾山', '2981')
zones.set('奧妮克希亞的巢穴', '249')
export const raidZones = [...new Set(catalog.filter((b) => b.raid).map((b) => b.zone))]

// Some old files report an earlier normal-mode ID for the same fight.
// Do not merge the larger raid variants or publish them as separate Forever encounters.
const variants: Record<number, number> = {
  2761: 2916,
  2762: 2915,
  2763: 2914,
  2764: 2913,
  2765: 2912,
  2766: 2911,
  2767: 2910,
  2814: 3582,
  492: 3583,
  493: 3584,
  491: 3585,
  490: 3586,
  487: 3587,
  486: 3588,
  488: 3589,
}
export function encounterEntry(id: number): CatalogEntry | undefined {
  return encounters.get(variants[id] ?? id)
}
export function identifyBoss(
  f: Pick<Fight, 'result' | 'encounter' | 'mapId' | 'name'>,
): CatalogEntry | undefined {
  if (f.result === 'pack' || hiddenFromJournal(f.encounter)) return
  const exact = encounterEntry(f.encounter)
  if (exact) return exact
  const key = normalize(f.name)
  return f.mapId ? byMapAndName.get(f.mapId + '/' + key) : names.get(key)
}
export function zoneArtKey(zone: string) {
  return zones.get(normalize(zone))
}
export function dungeonName(
  f: Pick<Fight, 'result' | 'encounter' | 'mapId' | 'name' | 'zone' | 'subzone'>,
) {
  const known = identifyBoss(f)
  if (known) return known.zone
  if (f.mapId === 229) {
    const area = f.zone + ' ' + (f.subzone || '')
    if (/黑石塔上层|Upper Blackrock Spire/i.test(area) || zoneNames('229-upper').some((s) => area.includes(s))) return '黑石塔上层'
    if (/黑石塔下层|Lower Blackrock Spire/i.test(area) || zoneNames('229').some((s) => area.includes(s))) return '黑石塔下层'
    // Map 229 is shared. Do not invent a floor for a trash pull without a wing.
    return '黑石塔'
  }
  return mapNames.get(f.mapId || 0) ?? f.zone
}
