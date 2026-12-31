-- The mana page of a fight: my own record, and beside it the team's figures pasted from the companion
-- app. The two stay apart. Neither goes into SavedVariables or depends on the native meter.
local _, F = ...
if not F.active then return end
local T, K = F.T, F.kit
local page = {title=T("回蓝","Mana"), desk=true}
F.pages.mana = page
local classes = {[1482]="MAGE",[1484]="DRUID",[1485]="HUNTER",[1486]="PALADIN",[1487]="PRIEST",
    [1488]="ROGUE",[1489]="SHAMAN",[1490]="WARLOCK",[1491]="WARRIOR"}
local function integer(s, cap)
    if s and #s <= 10 and s:match("^%d+$") then
        local n = tonumber(s)
        if n and n <= cap then return n end
    end
end
local function amount(s)
    if s and #s <= 24 and (s:match("^%d+$") or s:match("^%d+%.%d+$")) then
        local n = tonumber(s)
        if n and n <= 2147483647 then return n end
    end
end
local function valid(s)
    return s and #s <= 240 and s:find("%S")
end
local function entry(c)
    local id = integer(c[2], 2147483647)
    if not id or id == 0 or not valid(c[3]) then return end
    local e = {id=id, name=c[3]}
    if c[1]=="S" and #c==6 then
        e.amount, e.waste, e.count = amount(c[4]), amount(c[5]), integer(c[6], 1000000)
        if not e.amount or not e.waste or not e.count or e.count==0 then return end
    elseif c[1]=="B" and #c==8 then
        e.seconds, e.count = amount(c[4]), integer(c[5], 1000000)
        if not e.seconds or e.seconds>86400 or not e.count or not integer(c[6], 1) then return end
        e.incomplete = c[6]=="1"
        if c[7]~="-" or c[8]~="-" then
            e.low, e.high = integer(c[7], 2147483647), integer(c[8], 2147483647)
            if not e.low or not e.high or e.high<e.low or e.incomplete then return end
        end
    else return end
    return e
end

-- Lua 5.1 knows no UTF-8. A byte that begins no character would print as a box or cut the next one.
local shapes = {"[\194-\223][\128-\191]", "\224[\160-\191][\128-\191]", "[\225-\236\238\239][\128-\191][\128-\191]",
    "\237[\128-\159][\128-\191]", "\240[\144-\191][\128-\191][\128-\191]",
    "[\241-\243][\128-\191][\128-\191][\128-\191]", "\244[\128-\143][\128-\191][\128-\191]"}
local function legible(text)
    if text:find("[|%z\1-\31\127]") then return false end
    for _,shape in ipairs(shapes) do text = text:gsub(shape," ") end
    return not text:find("[\128-\255]")
end
-- The companion app copies three kinds of data, and each has its page here. The first four letters
-- tell them apart. A page names what belongs to another one and leads there with the text.
local kinds = {}
local function stray(text, own)
    text = F.plain(text)
    local kind = type(text) == "string" and kinds[text:match("^%s*(%u+%d),") or ""]
    return kind ~= kinds[own] and kind or nil
end
-- All of these paste formats use the same input bounds and character rules.
F.transfer = {classes=classes, integer=integer, valid=valid, legible=legible, kinds=kinds, stray=stray}
-- FLM1 is delimited text. Reject markup, malformed counts and partial
-- pastes before changing a visible report. Never evaluate clipboard text.
-- Returns the report, or nil and what is wrong with the paste.
function F.parseMana(text)
    text = F.plain(text)
    if type(text)~="string" then return nil,"other" end
    text = text:match("^[ \r\n\t]*(.-)[ \r\n\t]*$")
    if text:sub(1,5)~="FLM1," then return nil,"other" end
    if #text>32000 or text:sub(-4)~=";END" then return nil,"cut" end
    if not legible(text) then return nil,"text" end
    local nextRecord = (text..";"):gmatch("([^;]*);")
    local function fields()
        local line = nextRecord()
        if not line or #line>400 then return end
        local parts = {}
        for part in (line..","):gmatch("([^,]*),") do
            if #parts>=8 then return end
            parts[#parts+1] = part
        end
        return parts
    end
    local h = fields()
    if not h or #h~=6 or not valid(h[2]) or
        not h[3]:match("^[0-2]%d:[0-5]%d:[0-5]%d$") or h[3]:sub(1,2)>"23" then return nil,"damaged" end
    local duration, count = integer(h[4], 86400), integer(h[6], 40)
    if not duration or not count or count==0 or not integer(h[5], 1) then return nil,"damaged" end
    local data = {name=h[2], clock=h[3]:sub(1,5), duration=duration, demo=h[5]=="1", rows={}, alias={}}
    for i=1,count do
        local c = fields()
        if not c or #c~=4 or c[1]~="P" or not valid(c[2]) then return nil,"damaged" end
        local spec, n = integer(c[3], 99999), integer(c[4], 80)
        if not spec or not n or n==0 then return nil,"damaged" end
        local row = {person=i, name=c[2], class=classes[spec], entries={}, amount=0, waste=0, sources={}}
        data.alias[i] = i
        for j=1,n do
            local values = fields()
            local e = values and entry(values)
            -- The export rounds the length of the fight down. No buff was up for longer.
            if not e or e.seconds and e.seconds>duration+1 then return nil,"damaged" end
            row.entries[j] = e
            if e.amount then
                if row.sources[e.id] then return nil,"damaged" end
                row.sources[e.id] = e
                row.amount, row.waste = row.amount+e.amount, row.waste+e.waste
                row.measured = true
            end
        end
        data.rows[i] = row
    end
    if nextRecord()~="END" or nextRecord() then return nil,"damaged" end
    table.sort(data.rows, function(a,b)
        if a.amount~=b.amount then return a.amount>b.amount end
        if a.waste~=b.waste then return a.waste>b.waste end
        return a.person<b.person
    end)
    return data
end

-- The team as the companion app exported it. Two lists share their lines: at the left who gained
-- how much, at the right where one member got it from. The first line of each is the sum.
local M, mine = F.personalMana, F.myMana
local tall, shown, split = 26, 12, 392
local desk = K.desk-30
local wrong = {
    other=T("这不是回蓝数据。请在桌面端点「复制到插件」。","This is not mana data. Press Copy to addon on desktop."),
    cut=T("数据不完整，请重新复制整段。","The data is cut off. Copy all of it again."),
    text=T("数据里有无法显示的字符，请重新复制。","The data has unreadable characters. Copy it again."),
    damaged=T("数据校验不通过，请重新复制。","The data has been changed. Copy it again."),
}
-- The list can follow a single source. The other side always has everything the member got.
local function rank(v, source)
    v.filter, v.ranks, v.total, v.waste, v.measured = source, {}, 0, 0, false
    v.selected, v.offset, v.skip = 1, 0, 0
    if not v.data then return end
    for _,row in ipairs(v.data.rows) do
        local part = source and row.sources[source.id] or not source and row
        if part then
            v.ranks[#v.ranks+1] = row
            v.total, v.waste, v.measured = v.total+part.amount, v.waste+part.waste, v.measured or row.measured
        end
    end
    if not source then return end
    table.sort(v.ranks, function(a,b)
        local x, y = a.sources[source.id], b.sources[source.id]
        if x.amount~=y.amount then return x.amount>y.amount end
        if x.waste~=y.waste then return x.waste>y.waste end
        return a.person<b.person
    end)
end
-- The way in stands in the middle of an empty page, and at the foot of the lists.
local function placeBox(v)
    local spot = v.spot
    if not spot then return end
    local x, y, right = spot[1], spot[2], spot[3]
    local at = right-(v.clear:IsShown() and v.clear:GetWidth()+8 or 0)-v.load:GetWidth()
    local w = at-8-x
    K.put(v.box, v, x, y)
    K.resize(v.box, w, 30)
    K.put(v.prompt, v.box, 12, 0, w-24, 30)
    v.input:SetSize(w-24, 30)
    K.put(v.load, v, at, y)
    K.put(v.clear, v, right-v.clear:GetWidth(), y)
    K.put(v.later, v, x, y, right-x, 30)
end
-- What is in the box. A pasted report has the members' names in it, so it stays out of sight while
-- they are hidden. Data of another page has nothing to show here at all.
local function cover(v)
    local text = v.input:GetText()
    local filled, other = text ~= "", stray(text, "FLM1")
    local veiled = filled and (F.db.hideNames or other ~= nil)
    if filled then v.error = nil end
    v.input:SetAlpha(veiled and 0 or 1)
    v.prompt:SetShown(not filled or veiled)
    if other then K.say(v.prompt, other.what, "gold")
    else K.say(v.prompt, veiled and T("已粘贴，点「导入回蓝」","Pasted. Press Import mana") or v.error and wrong[v.error]
        or T("在此粘贴回蓝数据","Paste mana data here"), veiled and "text" or v.error and "red" or "faint") end
    if K.rename(v.load, other and other.open or T("导入回蓝","Import mana")) then placeBox(v) end
end
local function clearInput(v)
    v.input:SetText("")
    v.input:ClearFocus()
end
local function submit(v)
    if F.locked() or F.demo then return end
    local text = v.input:GetText()
    if text=="" then v.input:SetFocus(); return end
    local other = stray(text, "FLM1")
    if other then return other.take(text) end
    local result, why = F.parseMana(text)
    clearInput(v)
    v.error = why
    if result then v.imported = result end
    F.draw()
end
local function heads(v, x, labels)
    local out = {}
    for i,c in ipairs(labels) do out[i] = K.text(v, x+c[1], 6, c[2], tall, c[3], 12, "muted", c[4] or "RIGHT") end
    return out
end
local team = {}
function team.create(parent)
    local v = K.frame("Frame", parent, 0, 30, K.width, desk)
    local board = K.frame("Frame", v, 0, 0, K.width, desk)
    v.board = board
    heads(board, 0, {{16, 110, T("成员","Member"), "LEFT"}, {130, 150, T("有效回蓝","Effective mana")}, {286, 74, T("溢出","Overflow")}})
    K.line(board, 0, 32, 376)
    local sum = K.button(board, 0, 32, 376, tall, "", function() rank(v); F.draw() end, nil, "plain")
    v.sum = sum
    sum.icon = K.icon(sum, 16, 4, 18)
    sum.name = K.elide(K.text(sum, 16, 0, 180, tall, "", 12, "secondary"))
    sum.cross = K.glyph(sum, "close", 0, 8, 10, "muted")
    sum.amount = K.text(sum, 200, 0, 80, tall, "", 12, "text", "RIGHT")
    sum.waste = K.text(sum, 286, 0, 74, tall, "", 12, "muted", "RIGHT")
    K.line(board, 0, 58, 376, false, "line")
    v.rows = {}
    for i=1,shown do
        local b = K.memberRow(board, 0, 58+(i-1)*tall, 376, tall, {{200,80},{286,74,"muted"}}, function(b)
            v.selected, v.skip = b.index, 0
            F.draw()
        end)
        b.icon:Resize(18, 16, 4)
        v.rows[i] = b
    end
    v.thumb = K.thumb(board, 380, 60, shown*tall-4)
    K.wheel(board, function(delta)
        if not v.data then return end
        v.offset = K.clamp(v.offset+delta*3, shown, #v.ranks)
        F.draw()
    end)
    K.line(board, split, 8, 58+shown*tall-8, true)

    local x, wide = split+16, K.width-split-16
    local d = K.frame("Frame", board, x, 0, wide, 58+shown*tall)
    v.detail = d
    d.name = K.elide(K.text(d, 16, 6, 150, tall, "", 14))
    heads(d, 0, {{172, 52, T("次数","Count")}, {226, 94, T("有效回蓝","Effective mana")}, {322, 74, T("溢出","Overflow")}})
    K.line(d, 0, 32, wide)
    K.text(d, 16, 32, 150, tall, T("合计","Total"), 12, "secondary")
    d.amount = K.text(d, 226, 32, 94, tall, "", 12, "text", "RIGHT")
    d.waste = K.text(d, 322, 32, 74, tall, "", 12, "muted", "RIGHT")
    K.line(d, 0, 58, wide, false, "line")
    d.rows = {}
    for i=1,shown do
        local b = K.button(d, 0, 58+(i-1)*tall, wide, tall, "", function(b)
            local e = b.entry
            if not e or not e.amount then return end
            rank(v, not (v.filter and v.filter.id==e.id) and e or nil)
            F.draw()
        end, nil, "plain")
        b.chosen = K.block(b, 0, 0, wide, tall, "pick")
        b.icon = K.icon(b, 16, 4, 18)
        b.name = K.elide(K.text(b, 42, 0, 132, tall, "", 12))
        b.title = K.text(b, 16, 0, wide-32, tall, T("增益 · 不计入有效回蓝","Buffs · not part of effective mana"), 12, "muted")
        b.count = K.text(b, 178, 0, 46, tall, "", 12, "secondary", "RIGHT")
        b.amount = K.text(b, 226, 0, 94, tall, "", 12, "power", "RIGHT")
        b.waste = K.text(b, 322, 0, 74, tall, "", 12, "muted", "RIGHT")
        b.note = K.elide(K.text(b, 232, 0, 164, tall, "", 12, "gold", "RIGHT"))
        b.rule = K.line(b, 0, tall-1, wide)
        b.tipSide = "ANCHOR_CURSOR"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, wide-4, 60, shown*tall-4)
    K.wheel(d, function(delta)
        if not v.data then return end
        v.skip = K.clamp(v.skip+delta, shown, #v.lines)
        F.draw()
    end)

    -- Nothing imported yet: where the text comes from, and the box right below.
    v.drop = K.glyph(v, "mana", K.width/2-14, 104, 28, "faint")
    v.guide = K.text(v, 70, 144, K.width-140, 44,
        T("在桌面端或离线网页打开一场战斗，进入「补给与回蓝 · 回蓝」，点「复制到插件」，再粘贴到这里。","Open a fight on desktop or offline, go to Supplies & mana · Mana, press Copy to addon, then paste here."),
        14, "secondary", "CENTER", true)
    v.later = K.text(v, 0, 0, 400, 30, T("脱战后可以导入","Import after combat"), 12, "muted")
    v.box = K.button(v, 0, desk-30, 400, 30, "", function() v.input:SetFocus() end, nil, "field")
    v.prompt = K.elide(v.box.caption)
    v.prompt:SetJustifyH("LEFT")
    local input = K.frame("EditBox", v.box, 12, 0, 376, 30)
    v.input = input
    input:SetAutoFocus(false)
    input:SetMaxLetters(32001)
    if input.SetMaxBytes then input:SetMaxBytes(32001) end
    K.font(input, 12)
    K.ink(input, "text")
    input:SetScript("OnTextChanged", function() cover(v) end)
    input:SetScript("OnEscapePressed", function() clearInput(v) end)
    input:SetScript("OnEnterPressed", function() submit(v) end)
    local load, clear = T("导入回蓝","Import mana"), T("清除数据","Clear data")
    v.load = K.primary(K.button(v, 0, desk-30, 60, 30, "", function() submit(v) end))
    K.rename(v.load, load)
    v.clear = K.button(v, 0, desk-30, K.measure(clear, 12)+28, 30, clear, function()
        v.imported, v.error = nil, nil
        clearInput(v)
        F.draw()
    end, nil, "control")
    rank(v)
    return v
end
-- What came from a source first, then the buffs. The log has no figure for those.
local function entries(row)
    local list, buffs = {}, {}
    for _,e in ipairs(row.entries) do
        local part = e.amount and list or buffs
        part[#part+1] = e
    end
    if #buffs>0 then list[#list+1] = {} end
    for _,e in ipairs(buffs) do list[#list+1] = e end
    return list
end
local function paintEntry(b, e, chosen)
    local gained = e.amount~=nil
    b.entry = e
    b.chosen:SetShown(chosen)
    b.title:SetShown(not e.id)
    b.icon:SetShown(e.id~=nil)
    for _,part in ipairs({b.name, b.count}) do part:SetShown(e.id~=nil) end
    for _,part in ipairs({b.amount, b.waste}) do part:SetShown(gained) end
    b.note:SetShown(e.seconds~=nil)
    if not e.id then b.tip = nil; return end
    b.icon:File(M.icon(e.id))
    b.name:SetText(e.name)
    b.count:SetText(e.incomplete and e.count==0 and "—" or tostring(e.count))
    b.tip = e.name .. "  #" .. e.id
    if gained then
        b.amount:SetText(F.whole(e.amount))
        b.waste:SetText(F.whole(e.waste))
        b.tip = b.tip .. "\n" .. (chosen and T("点击看全部来源","Click to show all sources") or T("点击只看这一项","Click to show only this source"))
        return
    end
    local text = string.format(T("%s 秒","%s s"), (e.incomplete and "≈" or "") .. math.floor(e.seconds+.5))
    if e.low then
        local range = e.low==e.high and F.whole(e.low) or F.whole(e.low) .. "–" .. F.whole(e.high)
        text = text .. " · ≈" .. range
        b.tip = b.tip .. "\n" .. T("理论回蓝","Potential") .. "  ≈" .. range
    end
    b.note:SetText(text)
    if e.incomplete then b.tip = b.tip .. "\n" .. T("日志缺开始或结束，时长仅统计有记录的部分。","The log lacks its start or end. Only the logged part counts.") end
end
function team.render(v, locked)
    local data
    if F.demo then data = F.current and F.current.mana else data = v.imported end
    if data~=v.data then v.data = data; rank(v) end
    local open = not locked and not F.demo
    v.board:SetShown(data~=nil)
    v.drop:SetShown(not data)
    v.guide:SetShown(not data)
    v.box:SetShown(open)
    v.load:SetShown(open)
    v.clear:SetShown(open and data~=nil)
    v.later:SetShown(locked and not F.demo)
    v.later:SetJustifyH(data and "LEFT" or "CENTER")
    if locked then clearInput(v) end
    v.spot = data and {0, desk-30, K.width} or {130, 204, K.width-130}
    cover(v)
    placeBox(v)
    if not data then return end

    local source, sum = v.filter, v.sum
    sum.icon:SetShown(source~=nil)
    sum.cross:SetShown(source~=nil)
    if source then sum.icon:File(M.icon(source.id)) end
    local name = source and source.name or T("团队合计","Team total")
    local x = source and 42 or 16
    local w = math.min(K.measure(name, 12)+2, 194-x-(source and 18 or 0))
    K.put(sum.name, sum, x, 0, w, tall)
    sum.name:SetText(name)
    K.put(sum.cross, sum, x+w+6, 8)
    sum.tip = source and T("点击看全部来源","Click to show all sources") or nil
    sum:SetEnabled(source~=nil)
    sum.amount:SetText(v.measured and F.whole(v.total) or "—")
    sum.waste:SetText(v.measured and F.whole(v.waste) or "—")
    local function part(row) return source and row.sources[source.id] or row end
    for i,b in ipairs(v.rows) do
        local index = i+v.offset
        local row = v.ranks[index]
        b:SetShown(row~=nil)
        b.index = index
        if row then
            K.paintMember(b, data, row, nil, part(row).amount, part(v.ranks[1]).amount, index==v.selected)
            b.cells[1]:SetText(row.measured and F.whole(part(row).amount) or "—")
            b.cells[2]:SetText(row.measured and F.whole(part(row).waste) or "—")
            b.tip = F.displayName(data, row)
        end
    end
    K.slide(v.thumb, v.offset, shown, #v.ranks)

    local d, row = v.detail, v.ranks[v.selected]
    v.lines = entries(row)
    v.skip = K.clamp(v.skip, shown, #v.lines)
    d.name:SetText(F.displayName(data, row))
    d.amount:SetText(row.measured and F.whole(row.amount) or "—")
    d.waste:SetText(row.measured and F.whole(row.waste) or "—")
    for i,b in ipairs(d.rows) do
        local e = v.lines[v.skip+i]
        b:SetShown(e~=nil)
        if e then paintEntry(b, e, source~=nil and e.amount~=nil and e.id==source.id) end
        b.rule:SetShown(i<shown and v.lines[v.skip+i+1]~=nil)
    end
    K.slide(d.thumb, v.skip, shown, #v.lines)
    return data.name .. "  ·  " .. data.clock .. "  ·  " .. F.time(data.duration), "secondary"
end

function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.desk)
    -- Halfway between the tabs and the cards.
    v.modes = K.segment(v, 0, -3, 26, {T("我的回蓝","My mana"),T("团队导入","Team import")}, function(i)
        M.auto = i==1
        F.draw()
    end)
    v.aside = K.button(v, 0, -3, 10, 26, "", nil, nil, "plain")
    v.aside.hover = nil
    K.elide(v.aside.caption):SetJustifyH("RIGHT")
    return v
end
kinds.FLM1 = {what=T("这是回蓝数据","This is mana data"), open=T("打开团队回蓝","Open team mana"), take=function(text)
    -- The sample report has a team of its own and takes no other.
    if F.demo then F.leaveDemo("mana") end
    M.openReport("team")
    page.frame.team.input:SetText(text)
    submit(page.frame.team)
end}
local function leave(v)
    if not v.team then return end
    clearInput(v.team)
    v.team.error = nil
end
page.hide = leave
function page.render(v, locked)
    -- Unless the player chose a half: a class without mana has nothing in the first one.
    local other = M.auto==false
    if M.auto==nil then other = not F.demo and M.noMana() end
    K.choose(v.modes, other and 2 or 1)
    if not other then leave(v) end
    if other and not v.team then v.team = team.create(v) end
    if not other and not v.mine then v.mine = mine.create(v) end
    if v.team then v.team:SetShown(other) end
    if v.mine then v.mine:SetShown(not other) end
    local text, tone, tip
    if other then text, tone = team.render(v.team, locked) else text, tone, tip = mine.render(v.mine, locked) end
    text = text or ""
    local room = K.width-v.modes.width-16
    local w = math.min(K.measure(text, 12)+2, room)
    K.put(v.aside, v, K.width-w, -3, w, 26)
    K.put(v.aside.caption, v.aside, 0, 0, w, 26)
    K.say(v.aside.caption, text, tone)
    v.aside.tip = tip or w==room and text or nil
end
