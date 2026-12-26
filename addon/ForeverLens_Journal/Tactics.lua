-- The guide pane: what to remember before the pull, the line for your role
-- and the mechanics by tag. Bundled text; opening it never reads the meter.
local F = ForeverLensCore
if not F or not F.active then return end
local T, K, ui = F.T, F.kit, F.ui
local pane = {}
F.guidePane = pane
-- The dictionaries share one entry for the role and the metric. The client has a word for the role.
local dealer = not F.zh and F.text(_G.DAMAGER) or T("输出","Damage")
local roleNames = {T("坦克","Tank"), dealer, T("治疗","Healer")}
local assigned = {TANK=1, DAMAGER=2, HEALER=3}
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
-- Build one ordinary chat line from the open, bundled guide. Keep uncertainty
-- notices and complete sentences. Lua string lengths here are UTF-8 bytes.
local function clean(s)
    return (s:gsub("[|%c]", " "):gsub("%s+", " "):gsub("^%s+", ""):gsub("%s+$", ""))
end
local function sentence(s)
    return s:match("^.-。") or s:match("^.-！") or s:match("^(.-[%.!%?])%s") or s
end
local function brief(boss)
    local out = "[" .. clean(boss.name) .. "]"
    if notes[boss.note] then out = out .. " " .. notes[boss.note] end
    if boss.brief then
        local line = out .. " " .. clean(boss.brief)
        if #line <= 245 then return line end
    end
    local parts, seen = {}, {}
    for _, s in ipairs(boss.alerts or {}) do
        parts[#parts+1] = sentence(clean(s))
    end
    for i, s in ipairs(boss.guide) do
        parts[#parts+1] = roleNames[i] .. " · " .. sentence(clean(s))
    end
    local count = 0
    for _, s in ipairs(parts) do
        if s ~= "" and not seen[s] and #out+1+#s <= 245 then
            seen[s], count = true, count+1
            out = out .. " " .. s
            if count == 4 then break end
        end
    end
    return count > 0 and out or nil
end
local channels = {
    RAID=T("发到团队","Send to raid"), PARTY=T("发到小队","Send to party"),
    INSTANCE_CHAT=T("发到副本","Instance chat"),
}
local function channel()
    if LE_PARTY_CATEGORY_INSTANCE and F.call(IsInGroup, LE_PARTY_CATEGORY_INSTANCE) then return "INSTANCE_CHAT" end
    if F.call(IsInRaid) then return "RAID" end
    if F.call(IsInGroup) then return "PARTY" end
end
local function sender()
    return C_ChatInfo and C_ChatInfo.SendChatMessage or SendChatMessage
end
local function updateShare(p)
    p.channel = channel()
    local label = channels[p.channel] or channels.RAID
    p.send.caption:SetText(label)
    p.send.tip = label .. "\n" .. (p.brief or "")
    p.copy.tip = p.brief
    K.can(p.copy, p.brief ~= nil)
    K.can(p.send, p.brief and p.channel and type(sender()) == "function" and not p.cooldown and not F.locked())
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
    K.text(box, 14, 123, 571, 30, T("按 Ctrl+C（Mac 上按 ⌘C）复制，再粘贴到聊天框。","Copy with Ctrl+C (⌘C on Mac), then paste into chat."), 12, "muted")
    box:Hide()
    p.copy = K.button(p, 378, 20, 106, 30, T("复制攻略","Copy guide"), function() copy(p) end, nil, "field")
    p.send = K.button(p, 490, 20, 121, 30, "", function()
        -- Direct hardware click only. Recheck the visible destination at the
        -- last moment. Never retry, queue a send, or fall back to local chat.
        local target = channel()
        if p.cooldown or F.locked() or not p.brief then return end
        if not target or p.channel ~= target or type(sender()) ~= "function" then
            updateShare(p)
            copy(p)
            return
        end
        local ok, result = pcall(sender(), p.brief, target)
        if not ok or F.plain(result) == false then copy(p); return end
        box:Hide()
        p.cooldown = true
        updateShare(p)
        C_Timer.After(3, function()
            p.cooldown = nil
            if p:IsVisible() then updateShare(p) end
        end)
    end, nil, "field")
    for _, b in ipairs({p.send, p.copy}) do K.elide(b.caption) end
    K.fill(p.send.bg, "accent")
    K.ink(p.send.caption, "onAccent")
    p:SetScript("OnHide", function() box:Hide() end)
    p:SetScript("OnEvent", function() if p:IsVisible() then updateShare(p) end end)
    pcall(p.RegisterEvent, p, "GROUP_ROSTER_UPDATE")
end
function pane.create(parent)
    local p = K.frame("Frame", parent, 0, 0, 623, 444)
    ui.tactics = p
    shareControls(p)
    F.journalPortrait(p)
    p.title = K.elide(K.text(p, 76, 14, 296, 22, "", 16))
    p.code = K.elide(K.text(p, 76, 37, 296, 16, "", 12, "muted"))
    p.alertsTitle = K.text(p, 12, 68, 599, 18, T("开打前","Before the pull"), 12, "secondary")
    p.alerts = {}
    for i = 1, 4 do
        local badge = K.frame("Frame", p, 12, 0, 20, 20)
        K.round(badge, 0, 0, 20, 20, "gold", "BACKGROUND", .16)
        K.text(badge, 0, 0, 20, 20, tostring(i), 13, "gold", "CENTER")
        p.alerts[i] = {badge=badge, body=K.text(p, 42, 0, 569, 30, "", 12, "text", "LEFT", true)}
    end
    p.roles = K.segment(p, 12, 0, 22, roleNames, function(i)
        ui.settled = true
        if ui.role == i then return end
        ui.role = i
        F.draw()
    end)
    p.card = K.panel(p, 12, 0, 599, 56, "surface", "line")
    p.lines, p.roleWidth = {}, 0
    for i = 1, 3 do p.roleWidth = math.max(p.roleWidth, K.measure(roleNames[i], 12)+2) end
    for i = 1, 3 do
        p.lines[i] = {
            role=K.text(p.card, 10, 0, p.roleWidth, 18, roleNames[i], 12, "muted"),
            body=K.text(p.card, 10, 0, 579, 40, "", 12, "text", "LEFT", true),
        }
    end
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
    for i = 1, 8 do
        local b = K.button(p, 0, 0, 293, 32, "", nil, nil, "plain")
        b.back = K.round(b, 0, 0, 293, 32, "surface")
        b.icon = K.icon(b, 4, 4, 24)
        b.name = K.elide(K.text(b, 36, 1, 180, 15, "", 13))
        b.tags = K.elide(K.text(b, 36, 16, 180, 14, "", 12, "muted"))
        b.who = K.pill(b, 0, 8, 16)
        p.mechs[i] = b
    end
    return p
end
function pane.render(p, boss)
    local alerts = boss.alerts
    if p.boss ~= boss then
        p.clip:Hide()
        p.boss, p.brief = boss, brief(boss)
    end
    updateShare(p)
    F.paintPortrait(p, boss)
    p.title:SetText(boss.name)
    p.code:SetText(T("更新于 ","Updated ") .. (boss.checked or F.guideDate) .. (notes[boss.note] and "  ·  " .. notes[boss.note] or ""))
    -- Outside a group the role is unknown. A raid may assign it later in the evening.
    if not ui.settled then
        local own = assigned[F.text(F.call(UnitGroupRolesAssigned, "player")) or ""]
        ui.role, ui.settled = own or 2, own ~= nil
    end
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
    -- With alerts above, one role at a time. Without them the page has room for all three.
    local single = alerts ~= nil
    p.roles:SetShown(single)
    if single then
        K.choose(p.roles, ui.role)
        y = y+2
        K.put(p.roles, p, 12, y)
        -- The choice sits on the card it changes.
        y = y+21
    end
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
    y = y+inner+6
    -- Long texts leave less room. What does not fit scrolls, and the title counts it.
    local list = boss.mechanics
    local need = list and math.ceil(#list/2) or 0
    -- Cards when they fit, one-line rows when they do not, and only then a scroll.
    local room = 440-y-20
    local tight = need*36 > room+4
    local pitch = tight and 26 or 36
    local rows = math.min(need, 4, math.max(1, math.floor((room+4)/pitch)))
    if ui.mechBoss ~= boss.encounter then ui.mechBoss, ui.mechOffset = boss.encounter, 0 end
    p.over = need-rows
    ui.mechOffset = math.max(0, math.min(p.over, ui.mechOffset or 0))
    local skip = ui.mechOffset*2
    local shown = list and math.min(#list-skip, rows*2) or 0
    p.mechTitle:SetShown(need > 0)
    p.mechRange:SetShown(need > 0 and p.over > 0)
    K.put(p.mechTitle, p, 12, y)
    K.put(p.mechRange, p, 411, y)
    p.mechRange:SetText((skip+1) .. "–" .. (skip+shown) .. " / " .. #(list or {}))
    K.put(p.thumb.track, p, 616, y+20, 3, math.max(1, rows*pitch-4))
    p.thumb.y, p.thumb.h = y+20, rows*pitch-4
    K.slide(p.thumb, ui.mechOffset, rows, need)
    for i = 1, shown do
        local m = list[skip+i]
        if not m.labels then
            m.labels = {}
            for tag in m.tags:gmatch("%a+") do m.labels[#m.labels+1] = tags[tag] end
        end
    end
    for i, b in ipairs(p.mechs) do
        local m = i <= shown and list[skip+i] or nil
        b:SetShown(m ~= nil)
        if m then
            K.put(b, p, 12+((i-1)%2)*306, y+20+math.floor((i-1)/2)*pitch)
            -- The guide names mechanics in Chinese and English. Other clients show the game's own spell name.
            local name = (F.zh or F.locale == "enUS") and m.name
                or (C_Spell and F.text(F.call(C_Spell.GetSpellName, m.spell))) or m.name
            local _, icon = F.spell(m.spell)
            b.icon:File(icon)
            b.name:SetText(name)
            local labels = table.concat(m.labels, " · ")
            b.tags:SetText(labels)
            local wide = K.paintPill(b.who, audiences[m.who] or "", m.who == "tank" and "power" or m.who == "heal" and "green" or m.who == "all" and "gold" or "red")
            K.resize(b, 293, pitch-4)
            K.put(b.back, b, 0, 0, 293, pitch-4)
            K.put(b.who, b, 287-wide, tight and 3 or 8)
            b.icon:Resize(tight and 16 or 24, 4, tight and 3 or 4)
            if tight then
                local free = 281-wide-26
                local span = math.min(K.measure(name, 13)+4, math.floor(free*.6))
                K.put(b.name, b, 26, 2, span, 18)
                K.put(b.tags, b, 34+span, 2, free-span-8, 18)
            else
                K.put(b.name, b, 36, 1, 245-wide, 15)
                K.put(b.tags, b, 36, 16, 245-wide, 14)
            end
            -- One-line rows cut the tags in most languages. The tooltip then has them whole.
            b.tip = name .. "   #" .. m.spell .. (K.measure(labels, 12) > b.tags:GetWidth() and "\n" .. labels or "")
            -- What it does and how to answer it are written in Chinese and English only.
            if (F.zh or F.locale == "enUS") and m.what then b.tip = b.tip .. "\n\n" .. m.what .. "\n\n" .. m.how end
        end
    end
end
