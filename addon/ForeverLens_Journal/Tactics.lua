-- The guide pane: what to watch out for, the line for your role and the mechanics by tag. A click on
-- a mechanic opens its note in the box of the role. Bundled text; opening it never reads the meter.
local F = ForeverLensCore
if not F or not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.guidePane = pane
-- The dictionaries share one entry for the role and the metric. The client has a word for the role.
local dealer = not F.zh and F.text(_G.DAMAGER) or T("输出","Damage")
local roleNames = {T("坦克","Tank"), dealer, T("治疗","Healer")}
-- A raid boss has two texts more: the line for everyone, and what to settle before the pull. The
-- second is written in Chinese and English only.
local all, setup = 4, 5
local pages = {roleNames[1], roleNames[2], roleNames[3], T("全员","Everyone"),
    (F.zh or F.locale == "enUS") and T("开打前","Setup") or nil}
local tags = {
    interrupt=T("打断","Interrupt"), dispel=T("驱散","Dispel"), move=T("跑位","Move"), spread=T("分散","Spread"),
    stack=T("集合","Stack"), soak=T("分摊","Soak"), swap=T("换坦","Tank swap"), adds=T("小怪","Adds"),
    heal=T("治疗压力","Heavy healing"), kite=T("风筝","Kite"), burst=T("爆发","Burst"), control=T("控制","Control"),
    defensive=T("减伤","Defensive"), los=T("卡视野","Line of sight"), positioning=T("站位","Positioning"),
}
local audiences = {
    all=T("全员","Everyone"), tank=T("坦克","Tank"), heal=T("治疗","Healer"), dps=dealer,
    melee=T("近战","Melee"), ranged=T("远程","Ranged"),
}
-- A guide that is not certain says so beside its name. All others say nothing.
local notes = {
    route=T("稀有目标","Rare spawn"), legacy=T("经典旧世打法，未在无限服核实","From Classic, not confirmed in Forever"),
    unverified=T("技能未核实","Abilities unconfirmed"), summon=T("需要召唤","Must be summoned"),
}
local function clean(s)
    return (s:gsub("[|%c]", " "):gsub("%s+", " "):gsub("^%s+", ""):gsub("%s+$", ""))
end
-- Every sentence with the space behind it, so that they join to the same text again.
local function sentences(s)
    local list = {}
    s = clean(s):gsub("。 ?", "。\n"):gsub("！", "%0\n"):gsub("？", "%0\n"):gsub("[%.!%?] ", "%0\n")
    for part in s:gmatch("[^\n]+") do list[#list+1] = part end
    return list
end
-- The parts, as long as they fit into one ordinary chat line. The client counts UTF-8 bytes, and
-- so does Lua.
local function fit(line, parts)
    local count = 0
    for _, part in ipairs(parts) do
        if #line+#part <= 245 then line, count = line .. part, count+1
        elseif count > 0 then break end
    end
    return count > 0 and clean(line) or nil
end
-- Names of mechanics, what they do and how to answer them are written in Chinese and English. Any
-- other client has its own name and description of the spell, and the tags say what to do.
local function written() return F.zh or F.locale == "enUS" end
local function called(m)
    return written() and m.name or C_Spell and F.text(F.call(C_Spell.GetSpellName, m.spell)) or m.name
end
local function labels(m)
    if not m.labels then
        m.labels = {}
        for tag in m.tags:gmatch("%a+") do m.labels[#m.labels+1] = tags[tag] end
    end
    return m.labels
end
local function explain(m)
    if written() and m.what then return m.what, m.how end
    local text = C_Spell and F.call(C_Spell.GetSpellDescription, m.spell)
    text = type(text) == "string" and text:gsub("|c%x%x%x%x%x%x%x%x", ""):gsub("|cn[^:|]*:", ""):gsub("|r", "") or ""
    return text:gsub("%s+", " "):gsub("^ ", ""):gsub(" $", ""), table.concat(labels(m), " · ")
end
-- What everyone has to know. Where nobody wrote a line for it, the alerts begin and the roles
-- follow, one sentence each.
local function everyone(boss)
    if boss.brief then return {boss.brief} end
    local parts = {}
    for _, s in ipairs(boss.alerts or {}) do parts[#parts+1] = clean(sentences(s)[1]) .. " " end
    for i, s in ipairs(boss.guide) do parts[#parts+1] = roleNames[i] .. " · " .. clean(sentences(s)[1]) .. " " end
    while #parts > 4 do table.remove(parts) end
    return parts
end
-- What to settle before the pull. Behind it stands how one gets to the fight at all, where that is
-- not obvious.
local function before(boss)
    local list = {boss.prep}
    for _, s in ipairs(boss.start or {}) do list[#list+1] = s end
    return #list > 0 and table.concat(list, "\n") or nil
end
-- The line for the chat says what the open page says. A doubt about the guide stays with it.
local function line(boss, page, text)
    local head = "[" .. clean(boss.name) .. "] " .. (notes[boss.note] and notes[boss.note] .. " " or "")
    if page == all then return fit(head, everyone(boss)) end
    if type(page) == "table" then return fit(head .. called(page) .. " · ", sentences(select(2, explain(page)))) end
    return fit(head .. pages[page] .. " · ", sentences(text))
end
-- As many of the tags as fit in whole. The tooltip has them all.
local function fitting(labels, room)
    local out = ""
    for _, label in ipairs(labels) do
        local more = out == "" and label or out .. " · " .. label
        if K.measure(more, 12)+2 > room then break end
        out = more
    end
    return out
end
local share = F.share
local function updateShare(p)
    p.channel = share.channel()
    local label = share.label(p.channel)
    p.send.caption:SetText(label)
    p.send.tip = label .. "\n" .. (p.brief or "")
    p.copy.tip = p.brief
    K.can(p.copy, p.brief ~= nil)
    K.can(p.send, share.able(p.brief))
end
local function copy(p)
    if not p.brief then return end
    local box = p.clip
    box:Show()
    box.edit:SetText(p.brief)
    box.edit:SetFocus()
    box.edit:HighlightText()
end
local function shareControls(p)
    local box = K.panel(p, 12, 68, 599, 160, "panel", "line")
    box:SetFrameLevel(p:GetFrameLevel()+20)
    box:EnableMouse(true)
    p.clip = box
    K.text(box, 14, 6, 528, 23, T("简明攻略","Quick guide"), 14, "gold")
    K.iconButton(box, 564, 4, 26, "close", function() box:Hide() end)
    K.round(box, 12, 34, 575, 86, "surface")
    local edit = K.frame("EditBox", box, 21, 40, 555, 74)
    box.edit = edit
    edit:SetAutoFocus(false)
    edit:SetMultiLine(true)
    K.font(edit, 13)
    K.ink(edit, "text")
    edit:SetScript("OnEscapePressed", function() box:Hide() end)
    edit:SetScript("OnEnterPressed", function() box:Hide() end)
    box:SetScript("OnHide", function() edit:ClearFocus() end)
    K.text(box, 14, 123, 571, 30, T("按 Ctrl+C（Mac 上按 Cmd+C）复制，再粘贴到聊天框。","Copy with Ctrl+C (Cmd+C on Mac), then paste into chat."), 12, "muted")
    box:Hide()
    p.copy = K.button(p, 378, 20, 106, 30, T("复制攻略","Copy guide"), function() copy(p) end, nil, "field")
    p.send = K.button(p, 490, 20, 121, 30, "", function()
        if share.resting or F.locked() or not p.brief then return end
        -- A line that did not go out can still be pasted by hand.
        local sent = share.send(p.brief, p.channel, function()
            if p:IsVisible() then updateShare(p) end
        end, function()
            if p:IsVisible() then updateShare(p); copy(p) end
        end)
        updateShare(p)
        if sent then box:Hide() else copy(p) end
    end, nil, "field")
    for _, b in ipairs({p.send, p.copy}) do K.elide(b.caption) end
    K.fill(p.send.bg, "accent")
    K.ink(p.send.caption, "onAccent")
    -- The next time the guide opens it begins with the role again. A window that only made room for a
    -- boss comes back as it was.
    p:SetScript("OnHide", function() box:Hide(); if not ui.folded then pane.forget() end end)
    p:SetScript("OnEvent", function(_, event, spell)
        if not p:IsVisible() then return end
        if event == "GROUP_ROSTER_UPDATE" then return updateShare(p) end
        -- The game has fetched the description of the open mechanic. It may say so while it is being
        -- asked, and with either event. A spell without one must not be asked for ever.
        if not p.asked or F.number(spell) ~= p.asked then return end
        p.tries = p.tries-1
        if p.tries == 0 then p.asked = nil end
        C_Timer.After(0, function() if p:IsVisible() then F.draw() end end)
    end)
    pcall(p.RegisterEvent, p, "GROUP_ROSTER_UPDATE")
    if written() then return end
    pcall(p.RegisterEvent, p, "SPELL_TEXT_UPDATE")
    pcall(p.RegisterEvent, p, "SPELL_DATA_LOAD_RESULT")
end
-- Puts a mechanic into the box: what it does, and below it how to answer. Returns the height.
local function tell(p, m)
    local what, how = explain(m)
    -- The game's own description can be of any length. Six lines leave a row of the list below.
    local top = what ~= "" and math.min(K.fit(p.what, what, 579, 12), 6*(K.size(12)+3)) or 0
    local below = K.fit(p.how, how, 579, 12)
    if top == 0 then p.what:SetText("") else p.asked = nil end
    -- Two single lines read like one paragraph. Longer ones need a gap to show where the second begins.
    local gap = top > 0 and top+below > 3*K.size(12) and 4 or 0
    K.put(p.what, p.card, 10, 8, 579, math.max(1, top))
    K.put(p.how, p.card, 10, 8+top+gap, 579, below)
    return top+gap+below
end
function pane.forget() ui.settled, ui.mech = nil, nil end
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 444)
    ui.tactics = p
    shareControls(p)
    F.journalPortrait(p)
    p.title = K.elide(K.text(p, 76, 14, 296, 22, "", 16))
    p.code = K.elide(K.text(p, 76, 37, 296, 16, "", 12, "muted"))
    p.note = K.text(p, 76, 48, 296, 16, "", 12, "muted")
    p.alertsTitle = K.text(p, 12, 68, 599, 18, T("特别注意","Watch out"), 12, "secondary")
    p.alerts = {}
    for i = 1, 4 do
        local badge = K.frame("Frame", p, 12, 0, 20, 20)
        K.round(badge, 0, 0, 20, 20, "gold", "BACKGROUND", .16)
        K.text(badge, 0, 0, 20, 20, tostring(i), 13, "gold", "CENTER")
        p.alerts[i] = {badge=badge, body=K.text(p, 42, 0, 569, 30, "", 12, "text", "LEFT", true)}
    end
    p.roles = K.segment(p, 12, 0, 22, pages, function(i)
        ui.role, ui.settled, ui.mech = i, true, nil
        -- The other two pages are the same for everyone.
        if i < all then F.db.role = i end
        if p.page ~= i then F.draw() end
    end)
    p.card = K.panel(p, 12, 0, 599, 56, "surface", "line")
    p.lines, p.roleWidth = {}, 0
    for i = 1, 3 do p.roleWidth = math.max(p.roleWidth, K.measure(roleNames[i], 12)+2) end
    for i in ipairs(pages) do
        p.lines[i] = {
            role=K.text(p.card, 10, 0, p.roleWidth, 18, roleNames[i] or "", 12, "muted"),
            body=K.text(p.card, 10, 0, 579, 40, "", 12, "text", "LEFT", true),
        }
    end
    p.what = K.text(p.card, 10, 0, 579, 18, "", 12, "secondary", "LEFT", true)
    p.how = K.text(p.card, 10, 0, 579, 18, "", 12, "text", "LEFT", true)
    p.mechTitle = K.text(p, 12, 0, 300, 18, T("机制","Mechanics"), 12, "secondary")
    p.mechRange = K.text(p, 411, 0, 200, 18, "", 12, "faint", "RIGHT")
    p.thumb = K.thumb(p, 616, 0, 40)
    K.wheel(p, function(delta)
        local target = math.max(0, math.min((p.over or 0), (ui.mechOffset or 0)+delta))
        if target == (ui.mechOffset or 0) then return end
        ui.mechOffset = target
        F.draw()
    end)
    p.mechs = {}
    -- A second click on the open one leads back to the role.
    local function pick(self)
        local m = p.page ~= self.mech and self.mech or nil
        ui.mech, p.reveal = m, true
        if m and not written() then
            p.asked, p.tries = m.spell, 2
            if C_Spell then F.call(C_Spell.RequestLoadSpellData, m.spell) end
        end
        F.draw()
    end
    for i = 1, 8 do
        local b = K.button(p, 0, 0, 293, 34, "", pick, nil, "plain")
        b.back = K.round(b, 0, 0, 293, 34, "surface")
        b.side = K.block(b, 0, 5, 2, 24, "accent", "ARTWORK")
        b.icon = K.icon(b, 5, 5, 24)
        b.name = K.elide(K.text(b, 36, 0, 180, 17, "", 13))
        b.tags = K.text(b, 36, 17, 180, 17, "", 12, "muted")
        b.who = K.pill(b, 0, 9, 16)
        p.mechs[i] = b
    end
    return p
end
function pane.render(p, boss)
    -- The role the group assigned, then the one chosen last, then the one of the own talents. A raid
    -- may assign it later in the evening.
    if not ui.settled then
        local own, lists = F.player.assigned(), F.gearLists or {}
        ui.role = own or F.db.role or (lists[F.player.own(lists)] or {}).role or 2
        ui.settled = own ~= nil
    end
    if ui.mechBoss ~= boss.encounter then ui.mechBoss, ui.mechOffset, ui.mech = boss.encounter, 0, nil end
    -- With alerts above, one text at a time. Without them the page has room for all three roles. An
    -- open mechanic takes the place of either.
    local alerts, single, mech = boss.alerts, boss.alerts ~= nil, ui.mech
    local open = mech or single and ui.role or all
    if p.boss ~= boss or p.page ~= open then
        p.clip:Hide()
        p.boss, p.page = boss, open
        p.texts = {boss.guide[1], boss.guide[2], boss.guide[3], clean(table.concat(everyone(boss))), before(boss)}
        p.brief = line(boss, open, p.texts[open])
    end
    updateShare(p)
    F.paintPortrait(p, boss)
    p.title:SetText(boss.name)
    local dated, note = T("更新于 ","Updated ") .. (boss.checked or F.guideDate), notes[boss.note]
    -- A doubt about the guide is never cut. Where the line is too short it has one of its own.
    local apart = note and K.measure(dated .. "  ·  " .. note, 12)+2 > 296
    K.put(p.title, p, 76, apart and 8 or 14, 296, 22)
    K.put(p.code, p, 76, apart and 31 or 37, 296, 16)
    p.code:SetText(note and not apart and dated .. "  ·  " .. note or dated)
    p.note:SetText(apart and note or "")
    local y = 68
    p.alertsTitle:SetShown(alerts ~= nil)
    if alerts then y = 90 end
    for i, row in ipairs(p.alerts) do
        local text = alerts and alerts[i]
        row.badge:SetShown(text ~= nil)
        row.body:SetShown(text ~= nil)
        if text then
            local h = math.max(22, K.fit(row.body, text, 569, 12))
            K.put(row.badge, p, 12, y+math.floor((h-20)/2))
            K.put(row.body, p, 42, y, 569, h)
            y = y+h+3
        end
    end
    p.roles:SetShown(single)
    if single then
        K.choose(p.roles, open) -- none of them while a mechanic is open
        y = y+2
        K.put(p.roles, p, 12, y)
        -- The choice sits on the card it changes.
        y = y+21
    end
    -- The box is as tall as the longest text it can show, so the mechanics below stay where they are
    -- while one after the other is opened. It is not that tall when a row would have to go for it. How
    -- one gets to a fight is long and read once: only its own page makes room for that.
    local list, tall, longest = boss.mechanics, 0, 0
    local need = list and math.ceil(#list/2) or 0
    local x = single and 10 or 18+p.roleWidth
    for i, row in ipairs(p.lines) do
        local text = (single or i < all) and p.texts[i]
        local on = text and not mech and (not single or i == open) or false
        row.role:SetShown(on and not single)
        row.body:SetShown(on)
        if text then
            local top = single and 8 or 8+tall
            local h = math.max(18, K.fit(row.body, text, 589-x, 12))
            K.put(row.body, p.card, x, top, 589-x, h)
            K.put(row.role, p.card, 10, top, p.roleWidth, 18)
            if not single then tall = tall+h+8
            elseif i == open then tall = h
            elseif i ~= setup or not boss.start then longest = math.max(longest, h) end
        end
    end
    if not single then tall = tall-8 end
    if written() then for _, m in ipairs(list or {}) do longest = math.max(longest, tell(p, m)) end end
    if mech then tall = math.max(tall, tell(p, mech)) end
    tall = math.max(tall, math.min(longest, 402-y-need*26))
    p.what:SetShown(mech ~= nil)
    p.how:SetShown(mech ~= nil)
    K.put(p.card, p, 12, y)
    K.resize(p.card, 599, tall+16)
    y = y+tall+22
    -- Long texts leave less room. What does not fit scrolls, and the title counts it.
    -- Cards when they fit, one-line rows when they do not, and only then a scroll. A text that takes
    -- the whole page has it for itself, unless it belongs to a row of the list.
    local room = 440-y-20
    local tight = need*38 > room+4
    local pitch = tight and 26 or 38
    local rows = math.min(need, 4, math.max(mech and 1 or 0, math.floor((room+4)/pitch)))
    p.over = rows > 0 and need-rows or 0
    ui.mechOffset = math.max(0, math.min(p.over, ui.mechOffset or 0))
    -- A long description can take a row from the list. It must not be the one that was clicked.
    if p.reveal then
        p.reveal = nil
        for i, m in ipairs(list or {}) do
            local row = m == mech and math.ceil(i/2)-1
            if row then ui.mechOffset = math.max(row-rows+1, math.min(row, ui.mechOffset)) end
        end
    end
    local skip = ui.mechOffset*2
    local shown = list and math.min(#list-skip, rows*2) or 0
    p.mechTitle:SetShown(rows > 0)
    p.mechRange:SetShown(p.over > 0)
    K.put(p.mechTitle, p, 12, y)
    K.put(p.mechRange, p, 411, y)
    p.mechRange:SetText((skip+1) .. "–" .. (skip+shown) .. " / " .. #(list or {}))
    K.put(p.thumb.track, p, 616, y+20, 3, math.max(1, rows*pitch-4))
    p.thumb.y, p.thumb.h = y+20, math.max(1, rows*pitch-4)
    K.slide(p.thumb, ui.mechOffset, rows, rows+p.over)
    for i, b in ipairs(p.mechs) do
        local m = i <= shown and list[skip+i] or nil
        b.mech = m
        b:SetShown(m ~= nil)
        if m then
            K.put(b, p, 12+((i-1)%2)*306, y+20+math.floor((i-1)/2)*pitch)
            local name, tagged = called(m), table.concat(labels(m), " · ")
            local _, icon = F.spell(m.spell)
            b.icon:File(icon)
            b.name:SetText(name)
            local wide = K.paintPill(b.who, audiences[m.who] or "", m.who == "tank" and "power" or m.who == "heal" and "green" or m.who == "all" and "gold" or "red")
            K.resize(b, 293, pitch-4)
            K.put(b.back, b, 0, 0, 293, pitch-4)
            K.fill(b.back, m == mech and "pick" or "surface")
            K.put(b.side, b, 0, 5, 2, pitch-14)
            b.side:SetShown(m == mech)
            K.put(b.who, b, 287-wide, tight and 3 or 9)
            b.icon:Resize(tight and 16 or 24, tight and 4 or 5, tight and 3 or 5)
            if tight then
                -- The name comes first. Behind it is room for the tags that still fit.
                local free = 281-wide-26
                local span = math.min(K.measure(name, 13)+4, free-12)
                K.put(b.name, b, 26, 2, span, 18)
                K.put(b.tags, b, 34+span, 2, free-span-8, 18)
            else
                K.put(b.name, b, 36, 0, 245-wide, 17)
                K.put(b.tags, b, 36, 17, 245-wide, 17)
            end
            b.tags:SetText(fitting(m.labels, b.tags:GetWidth()))
            b.tip = name .. "   #" .. m.spell .. (b.tags:GetText() ~= tagged and "\n" .. tagged or "")
            if written() and m.what then b.tip = b.tip .. "\n\n" .. m.what .. "\n\n" .. m.how end
        end
    end
end
