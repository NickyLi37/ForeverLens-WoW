-- The guide pane: what to remember before the pull, the line for your role
-- and the mechanics by tag. Bundled text; opening it never reads the meter.
local _, F = ...
if not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.guidePane = pane
local roleNames = {T("坦克","Tank"), T("输出","Damage"), T("治疗","Healer")}
local assigned = {TANK=1, DAMAGER=2, HEALER=3}
local tags = {
    interrupt=T("打断","Interrupt"), dispel=T("驱散","Dispel"), move=T("跑位","Move"), spread=T("分散","Spread"),
    stack=T("集合","Stack"), soak=T("分摊","Soak"), swap=T("换坦","Tank swap"), adds=T("小怪","Adds"),
    heal=T("治疗压力","Healing"), kite=T("风筝","Kite"), burst=T("爆发","Burst"), control=T("控制","Control"),
    defensive=T("减伤","Defensive"), los=T("卡视野","Line of sight"), positioning=T("站位","Positioning"),
}
local audiences = {
    all=T("全员","Everyone"), tank=T("坦克","Tank"), heal=T("治疗","Healer"), dps=T("输出","Damage"),
    melee=T("近战","Melee"), ranged=T("远程","Ranged"),
}
local notes = {
    route=T("路线提示 · 稀有目标","Route note · Rare spawn"),
    legacy=T("经典打法参考 · 以无限服实战为准","Legacy reference · Verify against Forever"),
    unverified=T("技能资料待核实","Abilities unconfirmed"),
    summon=T("召唤首领 · 开怪前先确认触发条件","Summoned boss · Check summon steps"),
}
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 422)
    ui.tactics = p
    p.title = K.elide(K.text(p, 12, 8, 300, 22, "", 15))
    p.code = K.text(p, 12, 8, 80, 22, "", 12, "faint")
    p.roles = K.segment(p, 0, 8, 22, roleNames, function(i)
        if ui.role == i then return end
        ui.role = i
        F.draw()
    end)
    K.put(p.roles, p, 611-p.roles.width, 8)
    local by = T("按职责看","By role")
    local span = K.measure(by, 12)+2
    p.by = K.text(p, 603-p.roles.width-span, 8, span, 22, by, 12, "faint", "RIGHT")
    p.edge = 595-p.roles.width-span
    p.alertsTitle = K.text(p, 12, 40, 599, 18, "", 12, "secondary")
    p.alerts = {}
    for i = 1, 4 do
        local badge = K.panel(p, 12, 0, 20, 20, nil, "line")
        K.text(badge, 0, 0, 20, 20, tostring(i), 12, "gold", "CENTER")
        p.alerts[i] = {badge=badge, body=K.text(p, 42, 0, 569, 30, "", 12, "text", "LEFT", true)}
    end
    p.roleTitle = K.text(p, 12, 0, 599, 18, "", 12, "secondary")
    p.card = K.panel(p, 12, 0, 599, 56, "panel", "line")
    p.lines, p.roleWidth = {}, 0
    for i = 1, 3 do p.roleWidth = math.max(p.roleWidth, K.measure(roleNames[i], 12)+2) end
    for i = 1, 3 do
        p.lines[i] = {
            role=K.text(p.card, 10, 0, p.roleWidth, 18, roleNames[i], 12, "muted"),
            body=K.text(p.card, 10, 0, 579, 40, "", 12, "text", "LEFT", true),
        }
    end
    p.mechTitle = K.text(p, 12, 0, 599, 18, T("机制速查","Mechanics at a glance"), 12, "secondary")
    p.mechs = {}
    for i = 1, 8 do
        local b = K.button(p, 0, 0, 293, 26, "", nil, nil, "plain")
        b.icon = K.icon(b, 2, 5, 16)
        b.name = K.elide(K.text(b, 24, 0, 112, 26, "", 12))
        b.tags = K.text(b, 140, 0, 100, 26, "", 12, "faint")
        b.who = K.text(b, 242, 0, 48, 26, "", 12, "muted", "RIGHT")
        p.mechs[i] = b
    end
    p.note = K.text(p, 12, 400, 599, 18, "", 12, "faint")
    return p
end
function pane.render(p, boss)
    local alerts = boss.alerts
    local code = "#" .. boss.encounter
    local wide = K.measure(code, 12)+2
    local span = math.min(K.measure(boss.name, 15)+4, (alerts and p.edge or 611)-20-wide)
    K.put(p.title, p, 12, 8, span, 22)
    p.title:SetText(boss.name)
    K.put(p.code, p, 20+span, 8, wide, 22)
    p.code:SetText(code)
    if not ui.role then ui.role = assigned[F.text(F.call(UnitGroupRolesAssigned, "player")) or ""] or 2 end
    local y = 40
    p.alertsTitle:SetShown(alerts ~= nil)
    if alerts then
        p.alertsTitle:SetText(string.format(T("开打前记住这 %d 条","Remember these %d before the pull"), #alerts))
        y = 62
    end
    for i, row in ipairs(p.alerts) do
        local text = alerts and alerts[i]
        row.badge:SetShown(text ~= nil)
        row.body:SetShown(text ~= nil)
        if text then
            local h = math.max(22, K.fit(row.body, text, 569, 12))
            K.put(row.badge, p, 12, y+1)
            K.put(row.body, p, 42, y, 569, h)
            y = y+h+6
        end
    end
    if alerts then y = y+4 end
    -- With alerts above, one role at a time. Without them the page has room for all three.
    local single = alerts ~= nil
    p.roles:SetShown(single)
    p.by:SetShown(single)
    if single then K.choose(p.roles, ui.role) end
    K.put(p.roleTitle, p, 12, y)
    p.roleTitle:SetText(single and T("本职责要点","For your role") or T("三个职责的要点","Notes for each role"))
    y = y+20
    local inner = 8
    for i, row in ipairs(p.lines) do
        local on = not single or i == ui.role
        row.role:SetShown(on and not single)
        row.body:SetShown(on)
        if on then
            local x = single and 10 or 18+p.roleWidth
            local w = 589-x
            local h = math.max(18, K.fit(row.body, boss.guide[i], w, 12))
            K.put(row.body, p.card, x, inner, w, h)
            K.put(row.role, p.card, 10, inner, p.roleWidth, 18)
            inner = inner+h+8
        end
    end
    K.put(p.card, p, 12, y)
    K.resize(p.card, 599, inner)
    y = y+inner+10
    local list = boss.mechanics
    local rows = list and math.min(math.ceil(#list/2), math.floor((396-y-20)/26)) or 0
    p.mechTitle:SetShown(rows > 0)
    if rows > 0 then K.put(p.mechTitle, p, 12, y) end
    -- One set of columns for the page: who it concerns on the right, the tags
    -- beside it, and the name takes what is left. Two tags when both fit.
    local shown, whoWide, tagWide, pair = list and math.min(#list, rows*2) or 0, 0, 0, true
    for i = 1, shown do
        local m = list[i]
        if not m.labels then
            m.labels = {}
            for tag in m.tags:gmatch("%a+") do m.labels[#m.labels+1] = tags[tag] end
        end
        whoWide = math.max(whoWide, K.measure(audiences[m.who] or "", 12)+2)
        tagWide = math.max(tagWide, K.measure(table.concat(m.labels, " · ", 1, math.min(2, #m.labels)), 12)+2)
    end
    if 24+104+8+tagWide+8+whoWide > 291 then
        pair, tagWide = false, 0
        for i = 1, shown do tagWide = math.max(tagWide, K.measure(list[i].labels[1] or "", 12)+2) end
    end
    tagWide = math.min(tagWide, 291-whoWide-8-24-60-8)
    local tagsAt = 291-whoWide-8-tagWide
    for i, b in ipairs(p.mechs) do
        local m = i <= shown and list[i] or nil
        b:SetShown(m ~= nil)
        if m then
            K.put(b, p, 12+((i-1)%2)*306, y+20+math.floor((i-1)/2)*26)
            -- The guide names mechanics in Chinese and English. Other clients show the game's own spell name.
            local name = (F.zh or F.locale == "enUS") and m.name
                or (C_Spell and F.text(F.call(C_Spell.GetSpellName, m.spell))) or m.name
            local _, icon = F.spell(m.spell)
            b.icon:File(icon)
            K.put(b.name, b, 24, 0, tagsAt-32, 26)
            b.name:SetText(name)
            K.put(b.tags, b, tagsAt, 0, tagWide, 26)
            b.tags:SetText(table.concat(m.labels, " · ", 1, math.min(pair and 2 or 1, #m.labels)))
            K.put(b.who, b, 291-whoWide, 0, whoWide, 26)
            b.who:SetText(audiences[m.who] or "")
            b.tip = name .. "   #" .. m.spell .. "\n" .. table.concat(m.labels, " · ") .. "   ·   " .. (audiences[m.who] or "")
            -- What it does and how to answer it are written in Chinese and English only.
            if (F.zh or F.locale == "enUS") and m.what then b.tip = b.tip .. "\n\n" .. m.what .. "\n\n" .. m.how end
        end
    end
    local hint = alerts and T("先看这几条，再按职责分工","Read these first, then your role") or T("与队伍分工一起看","Check your assignments")
    K.say(p.note, (notes[boss.note] or hint) .. "   ·   " .. boss.checked, boss.note and "gold" or "faint")
    K.status(F.copy.journal, "")
end
