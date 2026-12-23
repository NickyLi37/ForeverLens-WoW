// One message per pull. Keep the actions and distances in sync with raids.json.
// Leave room for the localized encounter name and the game's UTF-8 chat limit.
export const raidBriefs: Record<number, [string, string]> = {
  3491: [
    '分散 5 码，雪球读完横移 5 码。寒冷风暴一吸人就跑出 20 码，等落锤再回来。沿墙放雪，别站积雪。',
    'Spread 5 yards. Sidestep 5 yards as the snowball cast ends. Run out 20 yards as soon as the pull starts. Wait for the slam before moving back in. Keep snow along the wall.',
  ],
  3483: [
    '井边始终留人贴身。中势不可挡离人 8 码，层数高了进绿水消层。坦克接住腐化之泪，别让它冲后排。',
    'Keep someone in melee at the well. With Unstoppable, stay 8 yards from others and use the green pools to clear stacks. Tanks pick up the tears before they reach the back line.',
  ],
  3484: [
    '两坦轮流接水晶破坏者，清仇恨后马上嘲讽。避开紫水晶，转场前找好空地。第一次脉冲后抬满团血。',
    'Alternate tanks on each crystal smash. Taunt as soon as threat resets. Plan a clear path around the crystals and top everyone up after the first pulse.',
  ],
  3489: [
    '提前拉开距离，被盯就跑。队友被裹住马上破网，稳住血线后解毒。两只控好血量，尽量一起杀。',
    'Keep your distance and kite when targeted. Break webs immediately and cleanse poison once the group is safe. Balance damage so both bosses die together.',
  ],
  3486: [
    '先打火焰和轻风图腾，清完再压进 30%。转火打破水泡，先救治疗。',
    'Kill the fire and wind totems before pushing below 30%. Break bubbles immediately, starting with trapped healers.',
  ],
  3485: [
    '两只拉开 30 码以上。队友被魅惑先控再打到半血，别让他靠近首领。点名去墙边放水。',
    'Keep the bosses over 30 yards apart. Stop charmed players before they reach a boss, then bring them to half health. Drop pools against the wall.',
  ],
  3487: [
    '每颗球安排三人依次挡，挡过的 30 秒内别再挡。第二颗球炸完跑对面，离首领和影像 10 码。',
    'Assign three players per orb to intercept in order. Wait 30 seconds before taking another. After the second orb bursts, cross the room and stay 10 yards from the boss and images.',
  ],
  3490: [
    '先杀复仇化身。暗影打击后换坦。天黑躲弹幕，全团往同一侧跑出 10 码。渡鸦光线带出人群。',
    'Kill the Avatar first. Swap tanks after Shadow Strike. In the dark, dodge the barrage together by moving 10 yards to the same side. Take raven beams away from the group.',
  ],
  3488: [
    '末日印记离队 3 码，10 秒内解咒。轮流分摊挥砍，别连续接。躲开火雨，提前控住会自爆的小鬼。',
    'Move 3 yards out with the mark and decurse within 10 seconds. Rotate cleave soaks. Leave the rain immediately and control the imps before they explode.',
  ],
  3337: [
    '优先解被点名的人的根须。三个落点分开。近战血低停手，转火树人，下一波前清完。',
    'Free rooted players targeted by the storm first. Separate the three impacts. If low on health, stop hitting into thorns and clear the treants before the next wave.',
  ],
  3338: [
    '穿雾找恐魔，报位置，拉离首领 30 码再集火。坦克被击飞后停手，等仇恨稳住再打。',
    'Find the terror in the fog and call it out. Pull it 30 yards away from the boss and focus it down. Stop damage after the tank gets knocked back until threat is secure.',
  ],
  3339: [
    '分散 6 码，先破盾再清援军。相位撕裂结束前抬血。指挥官快倒时，空闲坦克提前接下一波。',
    'Spread 6 yards. Focus the shield and clear reinforcements. Top the raid before the rift expires. The free tank should be ready for the next commander.',
  ],
  3340: [
    '分好解咒，陨灭 15 秒内全解。分散防弹射，躲开风暴之跃落点 10 码。坦克盯好充能射击交接。',
    'Assign decursers and clear all five curses in 15 seconds. Spread to prevent bounces. Stay 10 yards from the leap. Tanks coordinate the charged shot swap.',
  ],
  3341: [
    '月光印记先离队再驱散。坦克带月光之火跑出 10 码再解。奇点结束就散开，星辰坠落读完同向走。',
    'Move out with the mark before dispels. Give the tank 10 yards before clearing the fire. Spread after the singularity and move together as Starfall finishes casting.',
  ],
  3342: [
    '站好再给阿拉罗加血。先清小怪，利爪德鲁伊减速接晕。旋风来回各扫一次，两次都要躲。',
    'Wait until everyone is in position before healing Alaro. Clear adds first. Slow and stun the Druids of the Claw. Dodge both passes of each cyclone.',
  ],
  3343: [
    '呼嚎之风逆风跑，远离边缘。别踩冰冻陷阱，中钩刺先躲多重射击。近战站背后，离坦克 5 码。',
    'Run into the wind and keep away from edges. Avoid ice traps. If hooked, leave the Multi-Shot cone first. Melee stay behind the boss, 5 yards away from the tank.',
  ],
  3344: [
    '吐息后换坦。中真菌感染先离队，站好再喊祛病。全团同向移动，蘑菇留身后，别回头。',
    'Swap tanks after the breath. Move out with the infection and call for a disease cleanse once clear. Move in one direction and leave mushrooms behind you.',
  ],
  3345: [
    '中瘴气离人 8 码，沿预留路线下水。咬完换坦，尖啸前抬血。卡斯里斯一出现就转火。',
    'Take miasma into the water along the clear lane, 8 yards from others. Swap on each bite. Top everyone before the scream and switch to Kathris as soon as she appears.',
  ],
  3346: [
    '轮流断尖啸，留人补断。破碎之魂先控再集火。夺魂分散 5 码，受折磨的心智到期前解咒。',
    'Rotate interrupts on the scream and assign a backup. Control and kill the souls first. Spread 5 yards for the blast and remove curses before mind control.',
  ],
  3347: [
    '轮流断宁静，留人补断。全员别出门。贝林开猛虎之怒，猎人宁神。飓风点名马上离开落点。',
    'Rotate kicks on Tranquility with a backup. Keep the council inside. Hunters use Tranquilizing Shot on the enrage. Move out of Hurricane immediately.',
  ],
  3348: [
    '立刻转火打荆棘救人，限时 25 秒。首领正面只站坦克。安排一人站最远引闪电，其他人离他远点。',
    'Switch to the thorns immediately. Free trapped players within 25 seconds. Only the current tank stands in front. Leave one player alone at max range to bait lightning.',
  ],
  3349: [
    '首领拉出水池。被荒野之灵追就跑，远程先打灵。蜘蛛形态靠拢破茧，其他形态分散，离开坦克。',
    'Move the boss out of pools. Kite spirits while ranged kill them. Stack to break webs in spider form. Otherwise spread and stay away from the tank.',
  ],
  1084: [
    '站龙身两侧，避开龙头、尾巴和蛋洞。深呼吸往飞行路线两侧跑。落地先停手，坦克接稳再打。',
    'Stand on her flanks, away from the tail and egg caves. Run sideways out of the Deep Breath path. Stop damage as she lands until the tank has her facing away.',
  ],
}
