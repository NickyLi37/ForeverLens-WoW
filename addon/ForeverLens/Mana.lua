-- The native meter has no mana events. View one explicit clipboard summary
-- independently of its sessions. Nothing from it goes into SavedVariables.
local _, F = ...
if not F.active then return end
local T, K = F.T, F.kit
local page = {}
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

-- FLM1 is delimited text. Reject markup, malformed counts and partial
-- pastes before changing a visible report. Never evaluate clipboard text.
function F.parseMana(text)
    text = F.plain(text)
    if type(text)~="string" or #text>32000 or text:find("[|%c]") then return end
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
    if not h or #h~=6 or h[1]~="FLM1" or not valid(h[2]) or
        not h[3]:match("^[0-2]%d:[0-5]%d:[0-5]%d$") or h[3]:sub(1,2)>"23" then return end
    local duration, count = integer(h[4], 86400), integer(h[6], 40)
    if not duration or not count or count==0 or not integer(h[5], 1) then return end
    local data = {name=h[2], clock=h[3], duration=duration, demo=h[5]=="1", rows={}, alias={}, total=0}
    for i=1,count do
        local c = fields()
        if not c or #c~=4 or c[1]~="P" or not valid(c[2]) then return end
        local spec, n = integer(c[3], 99999), integer(c[4], 80)
        if not spec or not n or n==0 then return end
        local row = {person=i, name=c[2], class=classes[spec], entries={}, amount=0, waste=0, sources={}}
        data.alias[i] = i
        for j=1,n do
            local values = fields()
            local e = values and entry(values)
            if not e then return end
            row.entries[j] = e
            if e.amount then
                if row.sources[e.id] then return end
                row.sources[e.id] = e
                row.amount, row.waste = row.amount+e.amount, row.waste+e.waste
                row.measured = true
            end
        end
        data.rows[i] = row
        data.total = data.total + row.amount
    end
    if nextRecord()~="END" or nextRecord() then return end
    table.sort(data.rows, function(a,b)
        if a.amount~=b.amount then return a.amount>b.amount end
        if a.waste~=b.waste then return a.waste>b.waste end
        return a.person<b.person
    end)
    return data
end

local leftSize, rightSize = 11, 10
-- The left table can rank the party by a single effect. The detail always
-- shows all sources for the selected player, even when the filter changes.
local function rank(v, source)
    v.filter, v.ranks, v.total = source, {}, 0
    v.selected, v.offset, v.detailOffset = 1, 0, 0
    if not v.data then return end
    if not source then v.ranks, v.total = v.data.rows, v.data.total; return end
    for _,row in ipairs(v.data.rows) do
        local e = row.sources[source.id]
        if e then
            v.ranks[#v.ranks+1] = row
            v.total = v.total + e.amount
        end
    end
    table.sort(v.ranks, function(a,b)
        local x, y = a.sources[source.id], b.sources[source.id]
        if x.amount~=y.amount then return x.amount>y.amount end
        if x.waste~=y.waste then return x.waste>y.waste end
        return a.person<b.person
    end)
end
local function filter(b)
    local v = page.frame
    if not b.entry or not b.entry.amount then return end
    if v.filter and v.filter.id==b.entry.id then rank(v) else rank(v,b.entry) end
    F.draw()
end
local function clearInput(v)
    v.input:SetText("")
    v.input:ClearFocus()
end
local function submit(v)
    if F.locked() or F.demo then return end
    local result = F.parseMana(v.input:GetText())
    clearInput(v)
    v.error = not result
    if result then v.imported = result end
    F.draw()
end
local function selectRow(b)
    local v = page.frame
    v.selected, v.detailOffset = b.index, 0
    F.draw()
end
function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    rank(v)
    v.banner = K.panel(v, 0, 0, 820, 69, "panel", "line")
    v.title = K.elide(K.text(v.banner, 14, 8, 490, 22, "", 16))
    v.caption = K.elide(K.text(v.banner, 14, 34, 790, 22, "", 12, "secondary"))
    v.all = K.button(v.banner, 510, 8, 128, 24, T("全部","All"), function() rank(v); F.draw() end, nil, "control")
    v.clear = K.button(v.banner, 648, 8, 158, 24, "", function()
        if F.demo then F.leaveDemo(); F.open("Overview"); return end
        v.imported, v.error = nil, nil
        clearInput(v)
        F.draw()
    end, nil, "control")
    v.empty = K.text(v, 80, 142, 660, 98,
        T("打开桌面端或离线网页，选中一场战斗。在「回蓝排行」点「复制到插件」，再粘贴到下方。数据只保留到重载或退出。","Open a fight on desktop or offline. In Mana gains, choose Copy to addon, then paste below. Data clears on reload or logout."),
        14, "secondary", "CENTER", true)
    local board = K.frame("Frame", v, 0, 78, 820, 344)
    v.board = board
    K.text(board, 48, 0, 124, 20, T("成员","Member"), 12, "muted")
    K.text(board, 218, 0, 70, 20, T("获得","Gained"), 12, "muted", "RIGHT")
    K.text(board, 290, 0, 68, 20, T("溢出","Overflow"), 12, "muted", "RIGHT")
    K.line(board, 0, 21, 362)
    board.rows = {}
    for i=1,leftSize do
        board.rows[i] = K.memberRow(board, 0, 23+(i-1)*29, 358, 29, {{218,70},{290,68,"muted"}}, selectRow)
    end
    board.thumb = K.thumb(board, 362, 23, 319)
    K.wheel(board, function(delta)
        if not v.data then return end
        v.offset = K.clamp(v.offset+delta*3, leftSize, #v.ranks)
        F.draw()
    end)
    local d = K.panel(board, 378, 0, 442, 344, "panel", "line")
    board.detail = d
    d.name = K.elide(K.text(d, 12, 6, 260, 21, "", 15))
    d.total = K.text(d, 272, 6, 156, 21, "", 15, "power", "RIGHT")
    K.text(d, 12, 31, 190, 18, T("回蓝来源","Mana source"), 12, "muted")
    K.text(d, 206, 31, 66, 18, T("次数","Count"), 12, "muted", "RIGHT")
    K.text(d, 274, 31, 76, 18, T("获得","Gained"), 12, "muted", "RIGHT")
    K.text(d, 352, 31, 76, 18, T("溢出","Overflow"), 12, "muted", "RIGHT")
    K.line(d, 8, 51, 426)
    d.rows = {}
    for i=1,rightSize do
        local b = K.button(d, 8, 55+(i-1)*28, 422, 28, "", filter, nil, "plain")
        b.name = K.elide(K.text(b, 4, 0, 202, 27, "", 12))
        b.count = K.text(b, 207, 0, 57, 27, "", 12, "muted", "RIGHT")
        b.amount = K.text(b, 266, 0, 76, 27, "", 12, "power", "RIGHT")
        b.waste = K.text(b, 344, 0, 76, 27, "", 12, "muted", "RIGHT")
        b.note = K.elide(K.text(b, 266, 0, 154, 27, "", 12, "gold", "RIGHT"))
        b.bar = K.block(b, 4, 23, 1, 2, "power", "ARTWORK")
        b.tipSide = "ANCHOR_LEFT"
        d.rows[i] = b
    end
    d.thumb = K.thumb(d, 435, 55, 280)
    K.wheel(d, function(delta)
        if not v.data then return end
        local row = v.ranks[v.selected]
        v.detailOffset = K.clamp(v.detailOffset+delta*2, rightSize, #row.entries)
        F.draw()
    end)
    v.note = K.elide(K.text(v, 0, 426, 820, 23, "", 12, "muted"))
    local box = K.panel(v, 0, 454, 640, 30, "panel", "line")
    v.box = box
    v.prompt = K.text(box, 10, 0, 620, 30, T("在此粘贴回蓝数据","Paste mana data here"), 12, "faint")
    local input = K.frame("EditBox", box, 10, 0, 620, 30)
    v.input = input
    input:SetAutoFocus(false)
    input:SetMaxLetters(32001)
    if input.SetMaxBytes then input:SetMaxBytes(32001) end
    if input.SetPassword then input:SetPassword(true) end
    K.font(input, 12)
    K.ink(input, "text")
    input:SetScript("OnTextChanged", function(self) v.prompt:SetShown(self:GetText()=="") end)
    input:SetScript("OnEscapePressed", function() clearInput(v) end)
    input:SetScript("OnEnterPressed", function() submit(v) end)
    v.load = K.primary(K.button(v, 650, 454, 170, 30, T("导入回蓝","Import mana"), function() submit(v) end))
    return v
end
function page.hide(v)
    clearInput(v)
    v.error = nil
end
local function paint(d, data, row, offset, source)
    d.name:SetText(F.displayName(data,row))
    d.total:SetText(row.measured and F.whole(row.amount) or "—")
    for i,b in ipairs(d.rows) do
        local e = row.entries[offset+i]
        b.entry = e
        b:SetShown(e~=nil)
        if e then
            K.say(b.name, e.name, e.amount and source and e.id==source.id and "accent" or "text")
            b.count:SetText(e.seconds and e.incomplete and e.count==0 and "—" or e.count)
            b.note:SetShown(e.seconds~=nil)
            b.amount:SetShown(e.amount~=nil)
            b.waste:SetShown(e.amount~=nil)
            b.bar:SetShown(e.amount and e.amount>0 or false)
            b.tip = e.name .. "  #" .. e.id
            if e.amount then
                b.amount:SetText(F.whole(e.amount))
                b.waste:SetText(F.whole(e.waste))
                if e.amount>0 then b.bar:SetWidth(math.max(1,198*e.amount/row.amount)) end
                b.tip = b.tip .. "\n" .. T("获得","Gained") .. "  " .. e.amount .. "   " .. T("溢出","Overflow") .. "  " .. e.waste
            else
                local text = (e.incomplete and "≈" or "") .. string.format("%.1fs",e.seconds)
                if e.low then text = text .. "  ·  ≈" .. e.low .. "–" .. e.high end
                b.note:SetText(text)
                b.tip = b.tip .. "\n" .. text .. "\n" .. T("金色为增益时长和精神回蓝估算，不计入排行。","Gold shows buff uptime and estimated Spirit gains, excluded from totals.")
            end
        end
    end
    K.slide(d.thumb, offset, rightSize, #row.entries)
end
function page.render(v, locked)
    local data = v.imported
    if F.demo then data = F.current and F.current.mana end
    if data~=v.data then v.data = data; rank(v) end
    v.empty:SetShown(not data)
    v.board:SetShown(data~=nil)
    v.clear:SetShown(data~=nil)
    v.all:SetShown(v.filter~=nil)
    v.clear.caption:SetText(F.demo and T("退出示例","Close sample") or T("清除数据","Clear data"))
    v.box:SetShown(not locked and not F.demo)
    v.load:SetShown(not locked and not F.demo)
    if locked then clearInput(v) end
    local note = T("点来源看单项排行。金色为增益时长和精神回蓝估算，不计入排行。","Click a source to rank by it. Gold shows buff uptime and estimated Spirit gains, excluded from totals.")
    if locked then note = T("脱战后更新","Updates after combat")
    elseif v.error then note = T("格式不正确，请重新复制完整数据。","Invalid data. Copy the full report again.")
    elseif not data then note = T("只导入一场战斗。","One fight per import.") end
    K.say(v.note, note, v.error and "red" or "muted")
    if not data then
        v.title:SetText(T("回蓝排行","Mana gains"))
        v.caption:SetText(T("游戏不提供回蓝明细，需从战斗日志导入。","The game does not supply mana details. Import them from a combat log."))
        return
    end
    v.title:SetText(data.name.."  ·  "..data.clock.."  ·  "..F.time(data.duration))
    v.caption:SetText((data.demo and T("示例数据","Sample data") or T("日志导入","Imported log")) ..
        "  ·  " .. (v.filter and v.filter.name or T("总量","Total")) .. "  " .. F.whole(v.total))
    for i,b in ipairs(v.board.rows) do
        local index = i+v.offset
        local row = v.ranks[index]
        b:SetShown(row~=nil)
        b.index = index
        if row then
            local source = v.filter and row.sources[v.filter.id] or row
            local top = v.filter and v.ranks[1].sources[v.filter.id] or v.ranks[1]
            K.paintMember(b, data, row, row.measured and index, source.amount, top.amount, index==v.selected)
            b.cells[1]:SetText(row.measured and F.whole(source.amount) or "—")
            b.cells[2]:SetText(row.measured and F.whole(source.waste) or "—")
            b.tip = F.displayName(data,row)
        end
    end
    K.slide(v.board.thumb, v.offset, leftSize, #v.ranks)
    paint(v.board.detail, data, v.ranks[v.selected], v.detailOffset, v.filter)
end
