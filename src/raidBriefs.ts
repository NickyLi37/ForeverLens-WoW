// One message per pull. Keep the actions and distances in sync with raids.json.
// Leave room for the localized encounter name and the game's UTF-8 chat limit.
export const raidBriefs: Record<number, [string, string]> = {
  3491: [
    '分散 5 码，雪球读完锁点再横移 5 码。寒冷风暴一吸人就跑出 20 码，等砸完再回。贴墙放雪，别踩积雪。',
    'Spread 5 yards. Sidestep 5 yards as the snowball cast ends. Run out 20 yards as soon as the pull starts. Wait for the slam before moving back in. Keep snow along the wall.',
  ],
  3483: [
    '井边别断近战位。中势不可挡出人群 8 码，高层去踩绿水消层。坦克接住腐化之泪，别让它冲后排。',
    'Keep someone in melee at the well. With Unstoppable, stay 8 yards from others and use the green pools to clear stacks. Tanks pick up the tears before they reach the back line.',
  ],
  3484: [
    '两坦背墙一人一下轮接水晶破坏者，清仇恨秒嘲讽。绕开紫水晶提前看空地，第一发脉冲后抬满团血。',
    'Alternate tanks on each crystal smash. Taunt as soon as threat resets. Plan a clear path around the crystals and top everyone up after the first pulse.',
  ],
  3489: [
    '卡利斯全程挂减速，提前拉开别等被盯才跑。队友被网秒转火破网，团血稳了再解毒。两只修血一起杀。',
    'Keep your distance and kite when targeted. Break webs immediately and cleanse poison once the group is safe. Balance damage so both bosses die together.',
  ],
  3486: [
    '图腾不吃 AOE，单点顺位火 > 风 > 水 > 土，清完火风再压 30%。水泡秒破，先救治疗。',
    'Kill the fire and wind totems before pushing below 30%. Break bubbles immediately, starting with trapped healers.',
  ],
  3485: [
    '两只拉开 30 码以上。队友被魅惑先控住打到半血，别挂 DoT 别让近身。中爆炸贴墙边放水。',
    'Keep the bosses over 30 yards apart. Stop charmed players before they reach a boss, then bring them to half health. Drop pools against the wall.',
  ],
  3487: [
    '两组各 3 人轮挡宝珠，带易伤 30 秒别再挡。第二球炸完回中看墙，集体跑对面，离首领和影像 10 码。',
    'Assign three players per orb to intercept in order. Wait 30 seconds before taking another. After the second orb bursts, cross the room and stay 10 yards from the boss and images.',
  ],
  3490: [
    '暗影打击秒换坦。天黑外圈集合引闪现，集体同向撤出 10 码。渡鸦光线带去空地。复仇化身一出全爆发秒掉。',
    'Kill the Avatar first. Swap tanks after Shadow Strike. In the dark, dodge the barrage together by moving 10 yards to the same side. Take raven beams away from the group.',
  ],
  3488: [
    '末日印记出人群 3 码，10 秒内解咒。两组轮摊挥砍别连吃。火雨秒出，小鬼提前控，20% 弃怪强杀本体。',
    'Move 3 yards out with the mark and decurse within 10 seconds. Rotate cleave soaks. Leave the rain immediately and control the imps before they explode.',
  ],
  3337: [
    '秒驱同时中根须和苍穹之怒的人，三个落点分开 10 码。近战血危先停手，树人聚首领脚下顺劈清完。',
    'Free rooted players targeted by the storm first. Separate the three impacts. If low on health, stop hitting into thorns and clear the treants before the next wave.',
  ],
  3338: [
    '穿雾找恐魔，见标记报点，首领拉离 30 码再集火秒掉。坦克被击飞先停手防 OT，别打浓雾潜伏者。',
    'Find the terror in the fog and call it out. Pull it 30 yards away from the boss and focus it down. Stop damage after the tank gets knocked back until threat is secure.',
  ],
  3339: [
    '分散 6 码，棱彩神盾一出全火力破盾，援军聚齐再清。相位撕裂前抬血，指挥官快倒时副坦提前就位接怪。',
    'Spread 6 yards. Focus the shield and clear reinforcements. Top the raid before the rift expires. The free tank should be ready for the next commander.',
  ],
  3340: [
    '按区解陨灭，15 秒全清。分散防弹射，躲风暴之跃 10 码。两坦盯紧充能射击交接，60% 合体顺劈。',
    'Assign decursers and clear all five curses in 15 seconds. Spread to prevent bounces. Stay 10 yards from the leap. Tanks coordinate the charged shot swap.',
  ],
  3341: [
    '月光印记先出人群秒驱，坦克带火跑出 20 码再解。奇点往外跑，结束先散开，星辰坠落读完同向挪。',
    'Move out with the mark before dispels. Give the tank 10 yards before clearing the fire. Spread after the singularity and move together as Starfall finishes casting.',
  ],
  3342: [
    '站好位再奶阿拉罗开怪。先清小怪，熊德减速接晕、猎人宁神。二阶段旋风来回两趟都要躲。',
    'Wait until everyone is in position before healing Alaro. Clear adds first. Slow and stun the Druids of the Claw. Dodge both passes of each cyclone.',
  ],
  3343: [
    '呼嚎之风朝大鸟方向逆风跑，远离边缘。别踩冰陷阱，全团贴近首领横移躲多重，近战站背离坦 5 码。',
    'Run into the wind and keep away from edges. Avoid ice traps. If hooked, leave the Multi-Shot cone first. Melee stay behind the boss, 5 yards away from the tank.',
  ],
  3344: [
    '吐息 1–2 层换坦。中真菌感染出人群站定再喊祛病。腐烂时全组同向小步挪，把蘑菇甩身后别回头。',
    'Swap tanks after the breath. Move out with the infection and call for a disease cleanse once clear. Move in one direction and leave mushrooms behind you.',
  ],
  3345: [
    '恶臭瘴气离人 8 码沿空道下水洗，洗完秒上岸。恶毒之咬每口换坦，尖啸前抬血，卡斯里斯现身全爆发。',
    'Take miasma into the water along the clear lane, 8 yards from others. Swap on each bite. Top everyone before the scream and switch to Kathris as soon as she appears.',
  ],
  3346: [
    '排好尖啸打断链加补断。夺魂隔开 5 码放，破碎之魂先群晕再清光。受折磨的心智 12 秒内全解咒。',
    'Rotate interrupts on the scream and assign a backup. Control and kill the souls first. Spread 5 yards for the blast and remove curses before mind control.',
  ],
  3347: [
    '四只拉开 20 码别出前厅门。排好宁静打断链加补断，贝林猛虎猎人宁神，树皮切目标，飓风秒出圈。',
    'Rotate kicks on Tranquility with a backup. Keep the council inside. Hunters use Tranquilizing Shot on the enrage. Move out of Hurricane immediately.',
  ],
  3348: [
    '荆棘一出秒转火救人，限时 25 秒。正面只留主坦 2 层换坦。专人独站最远引翡翠闪电，打到 10% 就过。',
    'Switch to the thorns immediately. Free trapped players within 25 seconds. Only the current tank stands in front. Leave one player alone at max range to bait lightning.',
  ],
  3349: [
    '出同化水池秒带首领拉出。荒野之灵远程秒转，被追拉过首领。蜘蛛抱团破茧，其余形态分散离坦克。',
    'Move the boss out of pools. Kite spirits while ranged kill them. Stack to break webs in spider form. Otherwise spread and stay away from the tank.',
  ],
  1084: [
    '站龙身两侧避头尾蛋洞。深呼吸往飞行路线两侧跑。落地先停手，无限服主坦秒嘲讽稳住龙头再打。',
    'Stand on her flanks, away from the tail and egg caves. Run sideways out of the Deep Breath path. Stop damage as she lands until the tank has her facing away.',
  ],
}
