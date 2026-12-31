-- A separate, volatile view for an enemy the desktop log can distinguish
-- even when the game meter knows only a name. Never attach it to a session.
local _, F = ...
if not F.active then return end
local T, K, transfer = F.T, F.kit, F.transfer
local number, valid = transfer.integer, transfer.valid
local limit = 2147483647
local function side(name, total)
    return {enemy=true, name=name, amount=total, icon=132337, members={rows={}, sum=0}, abilities={rows={}, sum=0}}
end
local function insert(c, n, i, member, id, name)
    if n == 0 then return end
    local entry = {amount=n, order=i, name=name}
    if member then
        entry.contributor, entry.person, entry.class = true, i, transfer.classes[id]
    else
        entry.spell = id > 0 and id or nil
        local _, icon = F.spell(entry.spell, name)
        entry.icon = icon
    end
    c.rows[#c.rows+1] = entry
    c.sum = c.sum+n
end
local function order(a,b)
    if a.amount == b.amount then return a.order < b.order end
    return a.amount > b.amount
end
-- Strict plain text reader shared by enemy and Wild Spirit details.
function transfer.reader(value, tag)
    local text = F.plain(value)
    if type(text) ~= "string" or #text > 32000 or F.locked() then return end
    -- Anchor both passes so long runs of whitespace still take linear time.
    text = text:gsub("^%s+", ""):reverse():gsub("^%s+", ""):reverse()
    if text:sub(1,5) ~= tag.."," or text:sub(-4) ~= ";END" or not transfer.legible(text) then return end
    local nextLine = (text..";"):gmatch("([^;]*);")
    local function fields(key, size)
        local line = nextLine()
        if not line or #line > 400 then return end
        local data = {}
        for field in (line..","):gmatch("([^,]*),") do
            if #data == size then return end
            data[#data+1] = field
        end
        if #data == size and data[1] == key then return data end
    end
    return fields, nextLine
end

-- FLE1, fight, clock, duration, demo; E, target, NPC, units, first ms,
-- damage out, damage in; N, member count, spell count; P...; S...; END.
-- Require exact counts, both independent column sums and a clean terminator.
function F.parseEnemy(value)
    local fields, nextLine = transfer.reader(value, "FLE1")
    if not fields then return end
    local h, e, counts = fields("FLE1",5), fields("E",7), fields("N",3)
    if not h or not e or not counts or not valid(h[2]) or not valid(e[2]) or
        not h[3]:match("^[0-2]%d:[0-5]%d:[0-5]%d$") or h[3]:sub(1,2) > "23" or not number(h[5],1) then return end
    local seconds, npc, units = number(h[4],86400), number(e[3],limit), number(e[4],5000)
    local at, out, taken = number(e[5],86400000), number(e[6],limit), number(e[7],limit)
    local people, spells = number(counts[2],80), number(counts[3],500)
    if not seconds or not npc or not units or units < 1 or not at or at > seconds*1000 or not out or not taken
        or not people or people == 0 or not spells or spells == 0 then return end
    local data = {name=h[2], clock=h[3], duration=seconds, demo=h[5]=="1", alias={},
        target=e[2], npc=npc, units=units, first=at/1000,
        out=side(T("团队 → 敌人","Team → Enemies"),out), taken=side(T("敌人 → 团队","Enemies → Team"),taken)}
    for _, part in ipairs({"members","abilities"}) do
        local member = part == "members"
        local first, second = data.out[part], data.taken[part]
        for i=1,member and people or spells do
            local d = fields(member and "P" or "S",5)
            if not d or not valid(d[3]) then return end
            local id, a, b = number(d[2],member and 99999 or limit), number(d[4],limit), number(d[5],limit)
            if not id or not a or not b then return end
            if member then data.alias[i] = i end
            insert(first,a,i,member,id,d[3])
            insert(second,b,i,member,id,d[3])
        end
        if first.sum ~= out or second.sum ~= taken then return end
        table.sort(first.rows, order)
        table.sort(second.rows, order)
    end
    if nextLine() == "END" and not nextLine() then return data end
end

local page = {title=T("敌人明细 · 桌面导入","Enemies · Desktop import")}
F.pages.enemyImport = page
-- The button is as wide as its words, and the box takes the room that is left.
local function prompt(v)
    local text = v.input:GetText()
    local other = transfer.stray(text, v.kind)
    local label = other and other.what or v.bad == "other" and v.foreign
        or v.bad and T("粘贴内容不完整，请回桌面端重新复制。","Invalid details. Copy again.")
        or text ~= "" and T("已粘贴，按回车导入","Pasted. Press Enter to import")
        or v.placeholder
    K.say(v.box.caption, label, other and "gold" or v.bad and "red" or "muted")
    if not K.rename(v.load, other and other.open or T("导入明细","Import details")) then return end
    local at = v.edge-v.load:GetWidth()
    K.put(v.load, v, at, K.stage-30)
    K.resize(v.box, at-32, 30)
    K.put(v.box.caption, v.box, 12, 0, at-56, 30)
    v.input:SetSize(at-56, 30)
end
local function clear(v)
    v.input:SetText("")
    v.input:ClearFocus()
    v.bad = nil
end
local function submit(v)
    if F.locked() then return end
    local text = v.input:GetText()
    if text == "" then v.input:SetFocus(); return end
    local other = transfer.stray(text, v.kind)
    if other then return other.take(text) end
    local data = v.parse(text)
    clear(v)
    -- Something else altogether, or the right thing with a piece missing.
    v.bad = not data and (text:match("^%s*(%w+),") == v.kind and "cut" or "other") or nil
    if data then
        v.data = data
        if v.accept then v.accept(data) end
    end
    F.draw()
end
-- A page announces its kind of data: the words for it, and how to get there with the text.
function transfer.announce(kind, what, label, open)
    transfer.kinds[kind] = {what=what, open=label, take=function(text)
        local v = open()
        v.input:SetText(text)
        submit(v)
    end}
end
-- The same clipboard behaviour, keyboard shortcuts, input limits and
-- combat restrictions for every report that uses these controls. "foreign" is what the box says about
-- a text that belongs to no page.
function transfer.input(v, kind, parse, placeholder, foreign, accept)
    v.kind, v.parse, v.placeholder, v.foreign, v.accept = kind, parse, placeholder, foreign, accept
    v.locked = K.text(v, 0, K.stage-30, K.width, 30, T("脱战后可以导入","Import after combat"), 12, "muted", "CENTER")
    local remove = T("清除数据","Clear data")
    local other = K.measure(remove,12)+28
    v.edge = K.width-32-other
    v.remove = K.button(v, v.edge+8, K.stage-30, other, 30, remove, function()
        clear(v)
        v.data = nil
        if v.accept then v.accept(nil) end
        F.draw()
    end, nil, "control")
    v.load = K.primary(K.button(v, 0, K.stage-30, 60, 30, "", function() submit(v) end))
    v.box = K.button(v, 24, K.stage-30, 60, 30, "", function() v.input:SetFocus() end, nil, "field")
    v.box.caption:SetJustifyH("LEFT")
    -- Never display raw pasted text, even while changing name privacy.
    local input = K.frame("EditBox",v.box,12,0,36,30)
    v.input = input
    input:SetAutoFocus(false)
    input:SetMaxLetters(32001)
    if input.SetMaxBytes then input:SetMaxBytes(32001) end
    K.font(input,12)
    input:SetAlpha(0)
    -- Emptying the box after a refused paste is a change as well, and the client may report it later.
    input:SetScript("OnTextChanged",function()
        if input:GetText() ~= "" then v.bad = nil end
        prompt(v)
    end)
    input:SetScript("OnEscapePressed",function() clear(v); prompt(v) end)
    input:SetScript("OnEnterPressed",function() submit(v) end)
    prompt(v)
end
function transfer.hide(v) clear(v) end
function transfer.paint(v, locked, hidden)
    if locked or hidden then clear(v) end
    v.locked:SetShown(locked and not hidden)
    v.box:SetShown(not locked and not hidden)
    v.load:SetShown(not locked and not hidden)
    v.remove:SetShown(not locked and not hidden and v.data ~= nil)
    prompt(v)
end
function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    v.back = K.link(v, 0, 0, 26, T("返回战报","Back to report"), function() F.show("report") end)
    local x = v.back:GetWidth()+16
    v.title = K.flow(v, x, 0, K.width-x, 26, 11, 0)
    v.available = K.width-x
    v.out = K.enemyCard(v, 24, false)
    v.taken = K.enemyCard(v, K.width-384, true)
    v.help = K.text(v, 70, 157, K.width-140, 66,
        T("在桌面端「敌人明细」选中单只或同类目标，点「复制到插件」再粘贴到这里；左侧看团队输出，右侧看团队承伤。","On desktop, open Enemies, select a target or group and press Copy to addon. Both directions appear here."),
        14, "secondary", "CENTER", true)
    transfer.input(v, "FLE1", F.parseEnemy, T("在此粘贴敌人明细","Paste enemy details"),
        T("这不是敌人明细。请在桌面端点「复制到插件」。","These are not enemy details. Press Copy to addon on desktop."))
    return v
end
page.hide = transfer.hide
transfer.announce("FLE1", T("这是敌人明细","These are enemy details"), T("打开敌人明细","Open Enemies"), function()
    F.open("enemyImport")
    return page.frame
end)
function page.render(v,locked)
    local s = v.data
    transfer.paint(v, locked)
    v.help:SetShown(not s)
    v.out:Report(s, s and s.out)
    v.taken:Report(s, s and s.taken)
    local parts = {}
    if s then
        if s.demo then parts[#parts+1] = {{T("示例数据","Sample data"),"gold"}} end
        parts[#parts+1] = {{s.target,"text",15,cut=true}}
        if s.units > 1 then parts[#parts+1] = {{"×"..s.units,"secondary"}} end
        parts[#parts+1] = {{s.name,"secondary",cut=true},drop=1}
        parts[#parts+1] = {{s.clock.."  ·  "..F.time(s.duration),"muted"}}
        parts[#parts+1] = {{T("首次交战","First contact").." "..F.time(s.first),"muted"},drop=2}
    end
    v.title:Set(parts,v.available)
end
