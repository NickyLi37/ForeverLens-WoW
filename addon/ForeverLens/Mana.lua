-- Automatic personal records and optional imported team data stay separate.
-- Neither report goes into SavedVariables or depends on the native meter.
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
    text = text:match("^ *(.-) *$")
    if text=="" then return end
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
-- Boss history and personal estimates are a separate view. A manual team
-- import never overwrites a boss pull and no estimate enters a team sum.
local M = F.personalMana
local mySize, sourceSize = 8,8
local function personalView(parent)
    local v=K.frame("Frame",parent,0,78,820,410)
    v.list=K.panel(v,0,0,259,338,"panel","line")
    v.detail=K.panel(v,270,0,550,338,"panel","line")
    v.fights,v.sources={},{}
    v.top,v.skip=0,0
    v.heading=K.text(v.list,12,4,235,24,T("首领战","Boss fights"),12,"secondary")
    K.line(v.list,1,32,257)
    v.scroll=K.thumb(v.list,254,34,300)
    for i=1,mySize do
        local b=K.button(v.list,2,34+(i-1)*38,250,37,"",function(b)
            if not b.fight then return end
            if F.demo then v.sample=b.fight else M.selected=b.fight end
            F.draw()
        end,nil,"plain")
        v.fights[i]=b
        b.band=K.block(b,0,0,250,37,"accent","BACKGROUND",.14)
        b.line=K.block(b,0,0,3,37,"accent","ARTWORK")
        b.name=K.elide(K.text(b,10,1,181,18,"",13))
        b.when=K.text(b,10,19,161,16,"",11,"muted")
        b.result=K.elide(K.text(b,174,19,69,16,"",11,"muted","RIGHT"))
        b.duration=K.text(b,194,1,49,18,"",11,"secondary","RIGHT")
    end
    K.wheel(v.list,function(delta)
        v.top=K.clamp(v.top+delta*2,mySize,#v.history)
        F.draw()
    end)
    local d=v.detail
    K.text(d,12,4,183,24,T("回蓝来源","Mana source"),12,"secondary")
    K.text(d,198,4,58,24,T("次数","Count"),12,"secondary","RIGHT")
    K.text(d,258,4,76,24,T("持续","Uptime"),12,"secondary","RIGHT")
    v.column=K.text(d,336,4,90,24,"",12,"secondary","RIGHT")
    v.last=K.text(d,430,4,108,24,"",12,"secondary","RIGHT")
    K.line(d,1,32,548)
    v.track=K.thumb(d,545,34,300)
    for i=1,sourceSize do
        local b=K.button(d,2,34+(i-1)*38,542,37,"",function() end,nil,"plain")
        v.sources[i]=b
        b.tipSide="ANCHOR_LEFT"
        b.icon=K.icon(b,7,6,24)
        b.name=K.elide(K.text(b,38,1,156,29,"",13))
        b.window=K.elide(K.text(b,38,19,494,16,"",11,"muted"))
        b.count=K.text(b,196,1,58,29,"",12,"secondary","RIGHT")
        b.time=K.text(b,256,1,76,29,"",12,"secondary","RIGHT")
        b.net=K.text(b,334,1,90,29,"",12,"power","RIGHT")
        b.value=K.elide(K.text(b,428,1,108,29,"",12,"secondary","RIGHT"))
        b.bar=K.block(b,38,31,1,2,"power","ARTWORK")
    end
    K.wheel(d,function(delta)
        if not v.selected then return end
        v.skip=K.clamp(v.skip+delta*2,sourceSize,#v.selected.rows)
        F.draw()
    end)
    v.empty=K.text(d,30,98,490,126,
        T("未观察到可辨认的回蓝来源。部分被动触发和他人施加的增益可能不可见。","No identifiable gains. Some procs and buffs from others may be hidden."),
        14,"secondary","CENTER",true)
    v.intro=K.text(v,70,78,680,174,"",15,"secondary","CENTER",true)
    v.note=K.text(v,0,342,820,30,"",12,"secondary","LEFT",true)
    v.status=K.text(v,0,373,820,34,"",12,"muted","LEFT",true)
    return v
end
local function evidence(s)
    if s.count==0 and not s.seconds then return T("已装备","Equipped") end
    if s.inferred then return T("物品消耗","Item used") end
    if s.seconds and not s.expected then return T("增益","Buff") end
    if s.id==450554 or s.id==20353 or s.id==23684 then return T("触发","Proc") end
    return T("施法","Cast")
end
local function drawPersonal(parent,locked)
    local v=parent.mine
    local history=M.fights
    if F.demo then history=F.current and F.current.personal or {} end
    local fight
    if F.demo then fight=v.sample or history[1] else fight=M.selected or history[1] end
    if v.history~=history or v.first~=history[1] then
        v.history,v.first,v.top=history,history[1],0
        if F.demo then v.sample=nil;fight=history[1] end
    end
    if v.selected~=fight then
        v.selected,v.skip=fight,0
        for i,row in ipairs(history) do
            if row==fight and (i<=v.top or i>v.top+mySize) then v.top=K.clamp(i-1,mySize,#history) end
        end
    end
    parent.title:SetText(fight and (fight.name.."  ·  "..(fight.clock or "—").."  ·  "..F.time(fight.duration)) or T("我的回蓝","My mana"))
    local noMana=not fight and not F.demo and M.noMana()
    local measured=fight and fight.rise~=nil
    local caption=F.demo and T("示例数据","Sample data") or locked and T("脱战后更新","Updates after combat")
        or noMana and ""
        or (not measured and T("自动记录 · 本次登录","Automatic · this session")) or ""
    if measured then
        if fight.partial and caption=="" then caption=T("记录不完整","Partial record") end
        caption=(caption~="" and (caption.."  ·  ") or "")..T("蓝条累计回升","Total observed rises").."  "..F.whole(fight.rise)
            .."    ·    "..T("未归因","Unattributed").."  "..F.whole(fight.other)
    end
    K.say(parent.caption,caption,measured and "power" or "secondary")
    v.list:SetShown(fight~=nil)
    v.detail:SetShown(fight~=nil)
    v.intro:SetShown(not fight)
    v.note:SetShown(fight~=nil)
    v.status:SetShown(fight~=nil)
    if not fight then
        v.intro:SetText(noMana
            and T("当前职业不使用法力。切换到「团队导入」可查看队伍回蓝。","This class does not use mana. Switch to Team import to inspect your group.")
            or T("下一场首领战会自动记录个人回蓝。脱战后点速览卡的「我的回蓝」，或输入 /fl mana。无须开启战斗日志。","Personal tracking starts at the next boss pull. After combat, open My mana on the summary card or use /fl mana. No log file is required."))
        return
    end
    v.heading:SetText(T("首领战","Boss fights").."  ·  "..#history)
    for i,b in ipairs(v.fights) do
        local f=history[v.top+i]
        b.fight=f
        b:SetShown(f~=nil)
        if f then
            b.band:SetShown(f==fight)
            b.line:SetShown(f==fight)
            b.name:SetText(f.name)
            b.when:SetText(f.clock or "—")
            b.duration:SetText(F.time(f.duration))
            K.say(b.result,F.outcome(f))
            b.tip=f.name.."  ·  "..(f.clock or "—")
        end
    end
    K.slide(v.scroll,v.top,mySize,#history)
    local rows=fight.rows
    local corrected=false
    for _,row in ipairs(rows) do if row.charge then corrected=true;break end end
    local matches=T("匹配次数","Matched")
    v.column:SetText(measured and T("同期净增","Net rise") or T("记录依据","Evidence"))
    v.last:SetText(measured and matches or T("首次记录","First seen"))
    v.empty:SetShown(#rows==0)
    for i,b in ipairs(v.sources) do
        local s=rows[v.skip+i]
        b:SetShown(s~=nil)
        if s then
            local label=M.label(s,fight)
            b.icon:File(M.icon(s.id,s.mp5))
            local potential=s.low and (s.low==s.high and F.whole(s.low) or F.whole(s.low).."–"..F.whole(s.high)) or "—"
            K.say(b.name,label,s.count==0 and not s.seconds and "muted" or "text")
            local detail=s.during or s.mp5 or s.charge
            for _,field in ipairs({b.name,b.count,b.time,b.net,b.value}) do
                field:SetHeight(detail and 18 or 29)
            end
            b.window:SetShown(detail~=nil)
            local during
            if s.during then
                during=T("期间回升（全部）","Rises (all)").."  "..F.whole(s.during)
                if s.duringOther then
                    during=during.."    ·    "..T("未归因","Unattributed").."  "..F.whole(s.duringOther)
                end
                b.window:SetText(during)
            end
            b.count:SetText(s.count>0 and ((s.inferred and "≈" or "")..s.count) or "—")
            b.time:SetText(s.seconds and ((s.expected and "≈" or "")..string.format("%.1fs",s.seconds)) or "—")
            local basis=evidence(s)
            local amount=s.net and ((s.inferredNet and "≈" or "")..F.whole(s.net)) or "—"
            K.say(b.net,measured and amount or basis,measured and "power" or "secondary")
            local fraction=measured and s.times and (s.matched or 0).."/"..s.count
            local value=measured and fraction or not measured and (s.times and s.times[1] or s.first)
            K.say(b.value,value or "—","secondary")
            b.bar:SetShown(s.net~=nil and not detail)
            if s.net then b.bar:SetWidth(math.max(1,154*s.net/fight.rise)) end
            b.tip=label.."  #"..s.id.."  ·  "..basis
            if s.times then
                b.tip=b.tip.."\n"..table.concat(s.times,"  ·  ")..(s.count>#s.times and "  …" or "")
            elseif s.first then
                b.tip=b.tip.."\n"..T("首次记录","First seen").."  "..s.first
            end
            if fraction then b.tip=b.tip.."\n"..matches.."  "..fraction end
            if s.charge then
                local adjusted=T("耗蓝校正","Adjusted").."  ≈"..F.whole(s.net+s.charge)
                K.say(b.window,adjusted,"gold")
                b.tip=b.tip.."\n"..adjusted
            else K.ink(b.window,"muted") end
            if during then
                b.tip=b.tip.."\n"..T("增益期间回升（含其他来源）","Rises during buff (all sources)").."  "..F.whole(s.during)
                if s.duringOther then
                    b.tip=b.tip.."\n"..T("已扣除匹配的回升，剩余部分仍含自然回复。","Matched rises are excluded from the remainder, which includes passive regen.")
                end
            end
            if s.low then b.tip=b.tip.."\n"..T("理论回蓝","Potential").."  "..potential end
            if s.items then
                local info=string.format(T("共 %d 件 · 合计每 5 秒恢复 %d 点法力，实得无法拆分","%d items · %d mana per 5 sec total, actual gains not separable"),#s.items,s.mp5)
                b.window:SetText(info)
                local lines={label.."  ·  "..basis, info}
                for _,item in ipairs(s.items) do
                    local itemName=F.text(F.call(C_Item and C_Item.GetItemNameByID,item.id)) or ("#"..item.id)
                    lines[#lines+1]=itemName.."  +"..item.mp5.."/5s"
                end
                b.tip=table.concat(lines,"\n")
            elseif s.mp5 then
                local info=string.format(T("装备属性 · 每 5 秒恢复 %d 点法力，实得无法拆分","Gear stat · %d mana per 5 sec, actual gains not separable"),s.mp5)
                b.window:SetText(info)
                b.tip=b.tip.."\n"..info
            elseif s.count==0 and not s.seconds then
                b.tip=b.tip.."\n"..T("已装备，未观察到触发。","Equipped. No proc observed.")
            elseif s.seconds then
                b.tip=b.tip.."\n"..T("按增益覆盖估算，≈ 时长来自施法记录。","Based on buff uptime. ≈ duration comes from a cast.")
            end
        end
    end
    K.slide(v.track,v.skip,sourceSize,#rows)
    v.note:SetText(measured
        and T("累计回升含自然回复，同时耗蓝可能使结果偏低。同期净增只列匹配到的变化，可能包含其他回复。","Rises include passive regen and can miss gains masked by spending. Matched rises may include other effects.")
        or fight.hidden and T("蓝量受限，无法核实实得。部分触发可能不可见，横线不代表零。","Mana is restricted. Actual gains and some procs are unavailable. A dash does not mean zero.")
        or T("未观察到蓝量变化，无法核实实得。","No mana changes observed. Actual gains are unknown."))
    local status=corrected
        and T("≈ 校正值加回了同期施法的预计耗蓝。仅供参考，不计入累计回升。","≈ adds the estimated cost of a simultaneous cast. This adjustment is excluded from total rises.")
        or T("≈ 表示推算。装备只列每 5 秒回蓝属性，实际回蓝与溢出请核对本场战斗日志。","≈ marks estimates. Gear shows MP5 only. Check the fight log for actual gains and overflow.")
    v.status:SetText((fight.partial and T("记录不完整","Partial record").."  ·  " or "")..status)
end

function page.create(parent)
    local v = K.frame("Frame", parent, 0, 0, K.width, K.stage)
    rank(v)
    v.banner = K.panel(v, 0, 0, 820, 69, "panel", "line")
    v.back=K.iconButton(v.banner,9,7,25,"prev",function() F.show("report") end,T("返回战斗总览","Back to battle overview"))
    v.modes=K.segment(v.banner,42,7,25,{T("我的回蓝","My mana"),T("团队导入","Team import")},function(i)
        if F.demo then page.demoSelf=i==1 else M.auto=i==1 end
        if i==1 then clearInput(v); v.error=nil end
        F.draw()
    end)
    local start=v.modes.width+56
    v.caption = K.elide(K.text(v.banner, start, 8, 804-start, 23, "", 12, "secondary"))
    v.title = K.elide(K.text(v.banner, 14, 36, 490, 25, "", 16))
    v.all = K.button(v.banner, 510, 36, 128, 24, T("全部","All"), function() rank(v); F.draw() end, nil, "control")
    v.clear = K.button(v.banner, 648, 36, 158, 24, "", function()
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
        b.icon = K.icon(b, 3, 4, 20)
        b.name = K.elide(K.text(b, 29, 0, 177, 27, "", 12))
        b.count = K.text(b, 207, 0, 57, 27, "", 12, "muted", "RIGHT")
        b.amount = K.text(b, 266, 0, 76, 27, "", 12, "power", "RIGHT")
        b.waste = K.text(b, 344, 0, 76, 27, "", 12, "muted", "RIGHT")
        b.note = K.elide(K.text(b, 266, 0, 154, 27, "", 12, "gold", "RIGHT"))
        b.bar = K.block(b, 29, 23, 1, 2, "power", "ARTWORK")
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
            b.icon:File(M.icon(e.id))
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
                if e.amount>0 then b.bar:SetWidth(math.max(1,174*e.amount/row.amount)) end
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
    if not F.demo and M.auto==nil then
        M.auto = not M.noMana() and (M.latest~=nil or (not locked and M.available()) or true)
        if not locked then M.auto = M.available() end
    end
    local mine=M.auto
    if F.demo then mine=page.demoSelf==true end
    K.choose(v.modes,mine and 1 or 2)
    if mine and not v.mine then v.mine=personalView(v) end
    if v.mine then v.mine:SetShown(mine==true) end
    if mine then
        for _,part in ipairs({v.empty,v.board,v.clear,v.all,v.box,v.load,v.note}) do part:Hide() end
        if F.demo then
            v.clear.caption:SetText(T("退出示例","Close sample"))
            v.clear:Show()
        end
        if locked then clearInput(v) end
        drawPersonal(v,locked)
        return
    end
    v.note:Show()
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
        v.caption:SetText(T("整队回蓝和溢出需从日志导入。","Import a log for team gains and overflow."))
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
