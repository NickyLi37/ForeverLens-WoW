-- The introduction: what happens after a fight, the card that comes after a boss, and the way to
-- the desktop app. A new account sees it once, before anything else. The settings open it again.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local start = F.sections.Start
local page = {title=T("使用介绍","Introduction")}
F.pages.intro = page
local wide, tall, edge = 484, 400, 20

function page.open(again)
    if ui.view ~= "intro" then page.back = again and ui.view or "home" end
    page.again, ui.view = again, "intro"
    if again then
        F.closeMenu()
        F.draw()
    end
end
-- Left for any page, or with the window: this account has seen it. Not when a boss closed it.
function page.hide(_, folded) if not folded then F.account.seen = true end end

local function step(v, i, title, text)
    local s = {text=text}
    s.disc = K.round(v, edge, 0, 22, 22, "accent", "BORDER", .17, "dot")
    s.number = K.text(v, edge, 0, 22, 22, tostring(i), 12, "accent", "CENTER")
    s.title = K.text(v, edge+34, 0, wide-2*edge-34, 18, title, 14)
    s.body = K.text(v, edge+34, 0, wide-2*edge-34, 18, "", 12, "muted", "LEFT", true)
    return s
end
function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    local left = K.card(v, 0, 4, wide, tall, "panel", "hair")
    v.left = left
    -- It has faded out before the text of the first step begins.
    v.scene = K.scene(left, wide-300, 1, 299, 131, .9, true, "panel", {{0, 0}, {.36, .3}, {.72, .8}, {1, 1}, corner=true}, 100)
    v.eyebrow = K.text(left, edge, edge, 260, 18, "", 12, "gold")
    v.headline = K.text(left, edge, 40, wide-2*edge, 34, "", 26)
    v.steps = {
        step(left, 1, T("挑战副本首领","Fight a dungeon or raid boss"),
            T("五人本和团本只列首领战。每次尝试都会标明击杀或未击杀。","The list includes both kills and wipes. Each pull gets its own entry.")),
        step(left, 2, T("脱战后查看战报","Review the fight after combat"),
            T("点速览卡看详情。用 /fl 或小地图按钮回首页，再点副本看历次尝试。","Click the glance card for details. Use /fl or the minimap icon to go home and pick an instance.")),
    }
    v.link = K.block(left, edge+10, 0, 2, 10, "accent", "ARTWORK", .30)
    v.rule = K.line(left, edge, 0, wide-2*edge)
    -- Not a step: the report in the game works without it.
    local app = T("桌面端","Desktop app")
    local w = K.measure(app, 14)+2
    v.app = K.text(left, edge, 0, w, 18, app, 14)
    v.optional = K.text(left, edge+w+2, 0, 200, 18, "·  " .. T("可选","optional"), 12, "faint")
    v.why = K.text(left, edge, 0, wide-2*edge, 18, "", 12, "muted", "LEFT", true)
    v.offer = K.frame("Frame", left, edge, 0, wide-2*edge, 22)
    F.copy.offer(v.offer, 0, 0)
    -- Many clients have it off, and the log of the first evening could not be replayed.
    local note = K.frame("Frame", left, edge, 0, wide-2*edge, 34)
    v.note = note
    note.plate = K.plate(note, 0, 0, wide-2*edge, 34, 4)
    note.plate:Paint("gold", "gold", .13, .36, "panel")
    K.glyph(note, "alert", 10, 10, 14, "gold")
    local on = T("开启","Turn on")
    w = K.measure(on, 12)+20
    note.fix = K.button(note, wide-2*edge-6-w, 6, w, 22, on, function() F.setAdvanced(true) end, nil, "control")
    K.ink(note.fix.caption, "accent")
    note.words = K.elide(K.text(note, 32, 0, wide-2*edge-46-w, 34, T("高级战斗日志未开启，日志里没有站位","Advanced combat logging is off, so logs have no positions."), 12, "gold"))
    v.done = K.primary(K.button(left, edge, tall-48, 10, 28, "", function() F.show(page.back) end, nil, "control"))
    local late = T("战斗中没有数字，脱战后更新","No numbers during combat. They update right after.")
    w = K.measure(late, 12)+2
    v.late = K.text(left, wide-edge-w, tall-48, w, 28, late, 12, "muted", "RIGHT")
    v.info = K.glyph(left, "info", wide-edge-w-20, tall-41, 14, "faint")

    -- The card as it comes after a boss, with the pull of the sample report. The button opens it.
    local right = K.card(v, wide+12, 4, K.width-wide-12, tall, "rail", "hair")
    v.right = right
    v.label = K.text(right, 12, 0, 300, 18, T("速览卡","Glance card") .. "  ·  " .. T("示例","Sample"), 12, "faint")
    v.card = F.sampleCard(right)
    v.try = K.button(right, 12, tall-48, 300, 28, T("看示例战报","See a sample report"), F.showDemo, nil, "control")

    v.now = K.text(v, 0, 420, 400, 18, T("现在就能用","Ready to use now"), 12, "faint")
    v.entries = {
        {key="guide", tile=start.entry(v, "library", T("首领攻略","Boss guides"), nil, function() F.browse("guide") end)},
        {key="loot", tile=start.entry(v, "crate", T("掉落图鉴","Loot journal"), nil, function() F.browse("loot") end)},
        {key="best", tile=start.entry(v, "crown", T("BiS 配装","BiS gear"), nil, function() F.bestMode("best") end), classed=true},
        {key="talents", tile=start.entry(v, "talents", T("推荐天赋","Talent builds"), nil, function() F.bestMode("talents") end), classed=true},
    }
    return v
end

-- Texts can need a second line in another language. Then the room between the parts shrinks, never
-- the text. Returns where the last part ends.
local function arrange(v, warned, near)
    local gap = near and 6 or 12
    local y = near and 82 or 90
    for i, s in ipairs(v.steps) do
        local h = math.max(18, K.fit(s.body, F.typed(s.text), wide-2*edge-34, 12))
        K.put(s.disc, v.left, edge, y)
        K.put(s.number, v.left, edge, y)
        K.put(s.title, v.left, edge+34, y+2)
        K.put(s.body, v.left, edge+34, y+22, wide-2*edge-34, h)
        if i == 1 then K.put(v.link, v.left, edge+10, y+26, 2, h+gap-8) end
        y = y+22+h+gap
    end
    y = y-gap+(near and 8 or 16)
    K.put(v.rule, v.left, edge, y)
    y = y+(near and 8 or 16)
    K.put(v.app, v.left, edge, y)
    K.put(v.optional, v.left, edge+v.app:GetWidth()+2, y)
    local why = T("导入游戏记录的战斗日志，查看时间轴、站位回放和多次尝试对比。","Import your combat log to replay positions, inspect the timeline and compare pulls.")
    local h = math.max(18, K.fit(v.why, why, wide-2*edge, 12))
    K.put(v.why, v.left, edge, y+20, wide-2*edge, h)
    y = y+20+h
    if #F.links > 0 then
        K.put(v.offer, v.left, edge, y+8)
        y = y+30
    end
    v.note:SetShown(warned)
    if warned then
        K.put(v.note, v.left, edge, y+gap)
        y = y+gap+34
    end
    return y
end
function page.render(v, locked)
    K.paintScene(v.scene, F.zones["3052"])
    v.eyebrow:SetText(page.again and T("使用介绍","Introduction") or T("第一次使用","First time here"))
    local headline = T("从第一场首领战开始","Your first boss fight")
    K.font(v.headline, K.measure(headline, 26) > wide-2*edge and 19 or 26)
    v.headline:SetText(headline)
    local warned = not F.advancedOn()
    if arrange(v, warned) > tall-60 then arrange(v, warned, true) end
    local label = page.again and T("关闭","Close") or T("进入首页","Go to home")
    local w = K.measure(label, 12)+36
    v.done.caption:SetText(label)
    K.resize(v.done, w, 28)
    K.put(v.done.caption, v.done, 4, 0, w-8, 28)
    K.can(v.note.fix, not locked)
    K.can(v.try, not locked)

    local h = F.paintSample(v.card)
    local top = math.floor((edge+tall-48-26-h)/2)
    K.put(v.label, v.right, 12, top)
    K.put(v.card, v.right, 12, top+26)

    local shown, class = {}, start.class()
    for _, item in ipairs(v.entries) do
        local on = F.moduleEnabled(item.key)
        item.tile:SetShown(on)
        if on then shown[#shown+1] = item end
    end
    v.now:SetShown(#shown > 0)
    local each, short = (K.width-12*(#shown-1))/#shown, false
    -- The two class pages stand side by side, so both name the class or neither does.
    for _, item in ipairs(shown) do
        short = short or item.classed and class and not start.roomy(item.tile, each, class) or false
    end
    for i, item in ipairs(shown) do
        start.paintEntry(item.tile, (i-1)*(each+12), 444, each, 40, item.classed and class or nil, short)
    end
end
