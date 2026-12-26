-- One local, event-driven record per boss attempt. The meter and the combat
-- log are not inputs. Discard restricted values before using or storing them.
local _, F = ...
if not F.active then return end
local T, num, call, plain = F.T, F.number, F.call, F.plain
local M = {fights={}}
F.personalMana = M
local active, pending, baseline
local events = CreateFrame("Frame")

-- Spell -> carried item, low and high tooltip values (before the mana cap).
-- See docs/DATA.md. Keep the spell as the key, even on an uncached item.
local items = {
    [437]={2455,140,180}, [438]={3385,280,360}, [2023]={3827,455,585},
    [2370]={2456,90,150}, [11387]={9144,1,1875},
    [11903]={6149,700,900}, [17530]={13443,900,1500}, [17531]={13444,1350,2250},
    [21395]={17351,980,1260}, [21396]={17352,560,720},
    [22729]={18253,1440,1760}, [1312702]={282013}, -- 20% of maximum mana
    [15701]={11952,394,456,"plant"}, [18832]={14894,394,456,"plant"},
    [16666]={12662,900,1500,"rune"}, [27869]={20520,900,1500,"rune"},
    [5405]={5514,375,425,"gem"}, [10052]={5513,550,650,"gem"},
    [10057]={8007,775,925,"gem"}, [10058]={8008,1000,1200,"gem"},
}
local gearUses = {[18385]=14152, [15604]=11819}
local wisdom = {[19742]=12, [19850]=18, [19852]=24, [19853]=30, [19854]=36,
    [25894]=36, [25290]=40, [25918]=40}
local buffs = {
    [29166]=20, [23684]=15, [12051]=8, [1299796]=3600, [15604]=10,
    [16190]=12, [16191]=12, [17354]=12, [17359]=12, [1325257]=12,
    [5677]=60, [10491]=60, [10493]=60, [10494]=60, [408510]=600,
}
for id in pairs(wisdom) do buffs[id]=3600 end
-- An energize in a log need not raise a player cast event. In particular,
-- wearing a set never establishes a proc. Missing sources remain unknown.
local procs = {[450554]=200, [20353]=59}
local lifeTaps = {[1454]=true, [1455]=true, [1456]=true, [11687]=true, [11688]=true, [11689]=true, [31818]=true}
local unmeasured = {[31818]=true, [1317007]=true}
local labels = {
    [17531]=T("特效法力药水","Major Mana Potion"),
    [17530]=T("超强法力药水","Superior Mana Potion"),
    [11903]=T("强效法力药水","Greater Mana Potion"),
    [21395]=T("特效法力合剂","Major Mana Draught"),
    [21396]=T("超强法力合剂","Superior Mana Draught"),
    [15701]=T("夜龙之息","Night Dragon's Breath"),
    [18832]=T("百合根","Lily Root"),
    [16666]=T("恶魔符文","Demonic Rune"), [27869]=T("黑暗符文","Dark Rune"),
    [10058]=T("法力红宝石","Mana Ruby"), [450554]=T("刹那洞见","Sudden Insight"),
    [1317007]=T("圣光连祷","Litany of Light"), [31818]=T("生命分流","Life Tap"),
    [408510]=T("水之护盾","Water Shield"),
    [16190]=T("法力之潮","Mana Tide"), [16191]=T("法力之潮","Mana Tide"),
    [17354]=T("法力之潮","Mana Tide"), [17359]=T("法力之潮","Mana Tide"), [1325257]=T("法力之潮","Mana Tide"),
    [5677]=T("法力之泉","Mana Spring"), [10491]=T("法力之泉","Mana Spring"),
    [10493]=T("法力之泉","Mana Spring"), [10494]=T("法力之泉","Mana Spring"),
    [29166]=T("激活","Innervate"), [23684]=T("蓝龙光环","Aura of the Blue Dragon"),
    [12051]=T("唤醒","Evocation"), [20353]=T("智慧审判","Judgement of Wisdom"),
    [25894]=T("强效智慧祝福","Greater Blessing of Wisdom"), [19854]=T("智慧祝福","Blessing of Wisdom"),
}
function M.label(row, fight)
    if row.items then return T("开战装备 · 每 5 秒回蓝","Opening gear · MP5") end
    if row.mp5 then return F.text(call(C_Item and C_Item.GetItemNameByID,row.id)) or ("#"..row.id) end
    if row.id==450554 and fight.set then return T("刹那洞见 · 坚贞 4 件","Sudden Insight · Virtuous 4pc") end
    local itemID = gearUses[row.id] or items[row.id] and items[row.id][1]
    local item = itemID and F.text(call(C_Item and C_Item.GetItemNameByID,itemID))
    return item or labels[row.id] or F.spell(row.id)
end
function M.icon(id, gear)
    local item = gear and id or gearUses[id] or items[id] and items[id][1] or id == 23684 and 19288
    local file = item and num(call(C_Item and C_Item.GetItemIconByID, item))
    if file and file > 0 then return file end
    if gear then return 134400 end
    -- The energize effect borrows Judgement's artwork. Show Life Tap's cast.
    local _, texture = F.spell(id == 31818 and 1454 or id)
    return texture
end
function M.forReport(s)
    if not s then return end
    if s.demo then return s.personal and s.personal[1] end
    local record = s.id and F.results[s.id]
    for _,fight in ipairs(M.fights) do
        if (s.personal and fight == s.personal) or (record and fight.record == record) or (s.retry and fight == s.retry.personal) then
            return fight
        end
    end
end
function M.openReport()
    if not F.locked() then M.settle() end
    if F.demo then F.pages.mana.demoSelf=true
    else
        M.selected=M.forReport(F.current) or M.latest
        M.auto=M.selected~=nil or M.available()
    end
    F.show("mana")
end

local function permitted(which,...)
    local fn = C_Secrets and C_Secrets[which]
    if not fn then return true end
    return call(fn,...)==false
end
local function maximum()
    if permitted("ShouldUnitPowerMaxBeSecret","player",0) then
        return num(call(UnitPowerMax, "player", 0))
    end
end
local function playerClass()
    local class = call(UnitClassBase,"player")
    if not class and UnitClass then
        local ok,_,token = pcall(UnitClass,"player")
        if ok then class=plain(token) end
    end
    return class
end
function M.noMana(class)
    class = class or playerClass()
    return class=="ROGUE" or class=="WARRIOR"
end
function M.available()
    local class = playerClass()
    if M.noMana(class) then return false end
    if type(UnitPowerMax)~="function" then return class~=nil end
    local max = maximum()
    return not max or max>0 or class=="DRUID"
end
local function spirit()
    if not UnitStat or not permitted("ShouldUnitStatsBeSecret") then return end
    local ok,_,effective = pcall(UnitStat,"player",5)
    local n = ok and num(effective)
    if n and n>0 and n<100000 then return n end
end
-- Do not ask for a restricted aura, even by its well-known spell ID.
-- A failed query is different from a public query returning no aura.
local function aura(id)
    local api = C_UnitAuras and C_UnitAuras.GetPlayerAuraBySpellID
    if not api or not permitted("ShouldSpellAuraBeSecret",id) then return end
    if not (C_Secrets and C_Secrets.ShouldSpellAuraBeSecret) and F.locked() then return end
    local ok, value = pcall(api,id)
    if not ok or (issecretvalue and issecretvalue(value)) then return end
    if value==nil then return false end
    if type(value)~="table" or (issecrettable and issecrettable(value)) then return end
    local actual = num(F.read(value,"spellId"))
    if actual~=id then return end
    local d, ends = num(F.read(value,"duration")), num(F.read(value,"expirationTime"))
    if not d or d<=0 or d>buffs[id]*1.5+1 or not ends or ends<=0 then return end
    return ends-d, ends
end
function M.prepare()
    if active or F.locked() or not M.available() then return end
    baseline = nil
    local n = spirit()
    if n and aura(23684)==false and aura(1299796)==false then
        baseline = {value=n, time=GetTime()}
    end
end
local function equipped()
    local count, dragon, stone, passives = 0, false, false, {}
    for slot=1,18 do
        local id = num(call(GetInventoryItemID,"player",slot))
        -- The three variations of set 1675 share the bonus.
        if id and id>=226945 and id<=226968 and slot<13 then count=count+1 end
        if slot>=13 and id==19288 then dragon=true end
        if slot>=13 and id==13503 then stone=true end
        local mp5 = id and F.manaGear[id]
        if mp5 then passives[#passives+1]={id=id,slot=slot,count=0,mp5=mp5} end
    end
    return count>=4,dragon,stone,passives
end

local function source(p,id)
    local s=p.sources[id]
    if not s then
        s={id=id, count=0}
        p.sources[id]=s
    end
    return s
end
local function use(p,id,at,bag)
    local item,last=items[id],p.last[id]
    -- A cast and a bag notification can arrive in either order. For
    -- consumables the true cooldown is much longer than this window.
    if item and last and math.abs(at-last.at)<3 then
        if last.bag and not bag then last.bag=nil;last.at=at end
        return
    end
    if id==31818 and last and math.abs(at-last.at)<.5 then return end
    if #p.uses>=512 then p.partial=true;return end
    local low, high = procs[id],procs[id]
    if item then
        low,high=item[2],item[3]
        if p.stone and not item[4] and high then high=math.ceil(high*1.4) end
    end
    if id==18385 then low,high=375,625 end -- Robe of the Archmage
    if id==1312702 then
        local n=maximum()
        if n and n>0 then low,high=math.floor(n*.2),math.ceil(n*.2) end
    end
    local hit={id=id,at=at,life=p.life,bag=bag,low=low,high=high}
    p.uses[#p.uses+1],p.last[id]=hit,hit
end
-- Cooldowns can be reported just after the item count. Recheck only
-- unresolved losses, never all the player's bags on a cooldown event.
local function cooldowns(p,now)
    local cd=C_Item and C_Item.GetItemCooldown or C_Container and C_Container.GetItemCooldown or GetItemCooldown
    if not cd then return end
    for id,at in pairs(p.losses) do
        if now-at>2 then p.losses[id]=nil
        else
            local ok,start,duration,enabled=pcall(cd,items[id][1])
            start,duration,enabled=num(start),num(duration),plain(enabled)
            if ok and start and start>0 and start>=p.start and start<=(p.stop or now+.05) and
                now-start<=2 and duration and duration>=10 and (enabled==1 or enabled==true) then
                use(p,id,start,true)
                p.losses[id]=nil
            end
        end
    end
end
local function bags(p,now)
    local counter = C_Item and C_Item.GetItemCount or GetItemCount
    if not counter then return end
    for id,info in pairs(items) do
        local n=num(call(counter,info[1],false,false,false,false))
        local prior=p.bags[id]
        p.bags[id]=n
        if n~=prior then p.losses[id]=n and prior and prior==n+1 and now or nil end
    end
    cooldowns(p,now)
end

-- Mana events report a resource, not a delta. Read only an ordinary,
-- public value. One restricted sample invalidates the whole trace.
local function hidePower(p)
    p.hidden,p.lastPower,p.changes,p.spending,p.pre=true,nil,{},{},nil
end
local function changeCap(p,now,cap)
    -- A stat buff or a resurrection can change max and current mana in
    -- either event order. Keep the rest of the fight, never the transition.
    p.max,p.lastPower,p.pre,p.partial,p.hold=cap,nil,{},true,now+.20
    for i=#p.changes,1,-1 do
        local c=p.changes[i]
        if c.at<now-.20 or c.life~=p.life then break end
        if c.delta>0 then p.rise=p.rise-c.delta end
        p.changes[i]=nil
    end
end
local function power(p,now)
    if p.hidden or p.dead then return end
    local current
    if permitted("ShouldUnitPowerBeSecret","player",0) then current=num(call(UnitPower,"player",0)) end
    local cap=maximum()
    if not current or not cap or cap<=0 then hidePower(p);return end
    if cap~=p.max then changeCap(p,now,cap) end
    local transition=p.hold and now<=p.hold
    if current>cap then
        if transition then p.lastPower=nil else hidePower(p) end
        return
    end
    if not transition and p.lastPower and current~=p.lastPower then
        if #p.changes>=4096 then p.partial=true;hidePower(p);return end
        local delta=current-p.lastPower
        p.changes[#p.changes+1]={from=p.lastAt,at=now,delta=delta,cap=current==p.max,life=p.life}
        if delta>0 then p.rise=p.rise+delta end
    end
    p.lastPower,p.lastAt=current,now
end

-- Only a fixed, public price read BEFORE this very cast is a candidate
-- for correcting a merged tick. A listed cost is not a receipt for mana.
local function fixedCost(id)
    local costs=call(C_Spell and C_Spell.GetSpellPowerCost,id)
    if type(costs)~="table" or (issecrettable and issecrettable(costs)) then return end
    if #costs==0 then return 0 end
    if #costs~=1 then return end
    local entry=F.read(costs,1)
    if type(entry)~="table" or (issecrettable and issecrettable(entry)) then return end
    local kind=num(F.read(entry,"type"))
    if kind==nil then return end
    if kind~=0 then return 0 end
    local n=num(F.read(entry,"cost"))
    if n and num(F.read(entry,"minCost"))==n and num(F.read(entry,"costPerSec"))==0
        and num(F.read(entry,"costPercent"))==0 and num(F.read(entry,"requiredAuraID"))==0 then return n end
end
local function prepareCast(p,now,id,guid)
    if p.hidden or p.dead or not guid or not id or items[id] or gearUses[id] or procs[id] or lifeTaps[id] or unmeasured[id] then return end
    -- Keep a few overlapping requests (queue, instant casts). The success
    -- event, never a sent/failed spell by itself, establishes the timestamp.
    p.preIndex=p.preIndex%8+1
    p.pre[p.preIndex]={at=now,id=id,guid=guid,cost=fixedCost(id)}
end
local function spending(p,now,id,guid)
    if p.hidden or p.dead or items[id] or gearUses[id] or procs[id] or lifeTaps[id] or unmeasured[id] or id==23684 or id==29166 or id==12051 then return end
    local cost
    if guid then
        for i=1,8 do
            local cast=p.pre[i]
            if cast and cast.guid==guid and cast.id==id and now-cast.at<=15 then
                if cast.cost and cast.cost<=p.max then cost=cast.cost end
                p.pre[i]=nil
                break
            end
        end
    end
    if cost==0 then return end
    if #p.spending>=2048 then p.partial=true;hidePower(p);return end
    -- Unknown or variable cost still prevents clean attribution.
    p.spending[#p.spending+1]={at=now,cost=cost,life=p.life}
end
local function netRise(p,u)
    if p.hidden or not u.low then return end
    for _,other in ipairs(p.uses) do
        if other~=u and other.life==u.life and math.abs(u.at-other.at)<=.4 then return end
    end
    local found,charge,debit,castAt
    for _,change in ipairs(p.changes) do
        if change.life==u.life and math.abs(change.at-u.at)<=.20 then
            if change.delta<0 then
                if debit then return end
                debit=change
            else
                if found or change.matched or change.delta>u.high then return end
                found=change
            end
        end
    end
    if not found then return end
    for _,cast in ipairs(p.spending) do
        if cast.life==u.life and math.abs(cast.at-u.at)<=.4 then
            if charge or not cast.cost or math.abs(found.at-cast.at)>.20 then return end
            charge,castAt=cast.cost,cast.at
        end
    end
    -- The cooldown start plus a single item loss gives a fallback timestamp
    -- when a public cast is missing. Accept only an isolated, uncapped,
    -- in-range rise. Its association with the item remains inferred.
    if u.bag and (charge or debit or found.cap or found.delta<u.low) then return end
    if debit then
        -- Two distinct updates: a known cast has already paid its full
        -- cost. The positive update needs no correction, in either order.
        if charge ~= -debit.delta or math.abs(debit.at-castAt)>.20 or
            (found.delta<u.low and not found.cap) then return end
        charge=nil
    elseif charge then
        -- A cost might be settled on a later update. Only show a separate
        -- estimate if the raw rise cannot explain the use, the gap can be
        -- accounted for and neither a cap nor another debit confounds it.
        if found.cap or found.delta>=u.low or found.delta+charge<u.low or found.delta+charge>u.high then return end
        for _,change in ipairs(p.changes) do
            if change.life==u.life and math.abs(change.at-found.at)<=.4 and change.delta<0 then return end
        end
    elseif found.delta<u.low and not found.cap then return end
    found.matched=true
    return found.delta,charge
end
-- If two stacks fell on a shared cooldown, trust only a confirmed cast.
local function ambiguous(p,u)
    if not u.bag then return false end
    for _,other in ipairs(p.uses) do
        if other~=u and items[other.id] and items[other.id][4]==items[u.id][4]
            and math.abs(u.at-other.at)<3 then return true end
    end
    return false
end
local function matchChanges(p)
    for _,u in ipairs(p.uses) do
        if ambiguous(p,u) then p.partial=true
        else
            local s=source(p,u.id)
            s.count=s.count+1
            if s.count<=8 then
                s.times=s.times or {}
                s.times[s.count]=F.time(u.at-p.start)
            end
            if u.bag then s.inferred=true end
            if u.low then
                s.low,s.high=(s.low or 0)+u.low,(s.high or 0)+u.high
            else s.unknown=true end
            local rise,charge=netRise(p,u)
            if rise then
                if u.bag then s.inferredNet=true end
                s.net=(s.net or 0)+rise
                s.matched=(s.matched or 0)+1
                if charge then s.charge=(s.charge or 0)+charge end
                p.matched=p.matched+rise
            end
        end
    end
end

local function close(p,id,t)
    local w=p.open[id]
    if w then w.stop=math.min(w.stop,t);p.open[id]=nil end
end
local function window(p,id,first,last,seen)
    if last<=p.start or p.stop and first>=p.stop then return end
    if first<=p.start and (id==23684 or id==1299796) then p.spirit=nil end
    -- A surviving aura can become readable again after combat. Do not
    -- reopen a window that was already closed at death or a channel stop.
    if p.death and first<p.death then return end
    local old=p.open[id]
    if old and (math.abs(old.first-first)<.45 or not seen and first<old.stop and old.seen) then
        if seen then old.first,old.stop,old.seen=first,last,true end
        return
    end
    if #p.windows>=200 then p.partial=true;return end
    close(p,id,first)
    local w={id=id,first=first,stop=last,seen=seen}
    p.open[id]=w
    p.windows[#p.windows+1]=w
end
local function readBuffs(p,now)
    if not C_UnitAuras then return end
    for id in pairs(buffs) do
        local first, last=aura(id)
        if first and first<=now+.1 and last>now then
            window(p,id,first,last,true)
        elseif first==false and p.open[id] and p.open[id].seen then close(p,id,now) end
    end
end
local function spiritRate(n) return math.min(n/4,6.25+n/8) end
local function spiritEffect(id) return id==29166 or id==23684 or id==12051 end
local function windows(p)
    for _,w in ipairs(p.windows) do
        local a,b=math.max(w.first,p.start),math.min(w.stop,p.stop)
        if w.id~=1299796 and b>a then
            local s, seconds=source(p,w.id),b-a
            s.seconds=(s.seconds or 0)+seconds
            if w.first>=p.start-.05 then
                s.count=s.count+1
                s.first=s.first or F.time(math.max(0,w.first-p.start))
            end
            if not w.seen then s.expected=true
            elseif not p.hidden then
                -- These rises can include other effects. Never add an
                -- uptime window to the source rows or to the total again.
                for _,c in ipairs(p.changes) do
                    if c.from>=a and c.at<b then
                        local rise=math.max(0,c.delta)
                        s.during=(s.during or 0)+rise
                        s.duringOther=(s.duringOther or 0)+(c.matched and 0 or rise)
                    end
                end
            end
            if w.id==15604 then
                -- Second Wind doubles in mountainous areas. Use both
                -- rates because this event does not expose the terrain.
                s.low=(s.low or 0)+math.floor(seconds)*63
                s.high=(s.high or 0)+math.ceil(seconds)*126
            elseif wisdom[w.id] then
                -- Unknown tick phase. Never count two ranks at the same time.
                local each=wisdom[w.id]
                s.low=(s.low or 0)+math.floor(seconds/5)*each
                s.high=(s.high or 0)+math.ceil(seconds/5)*each
            end
            for _,v in ipairs(p.windows) do
                if w~=v and w.id~=v.id and math.min(b,v.stop)-math.max(a,v.first)>.5 and
                    (wisdom[w.id] and wisdom[v.id] or spiritEffect(w.id) and spiritEffect(v.id)) then
                    s.overlap=true
                end
            end
        end
    end
    for id,s in pairs(p.sources) do
        if s.overlap then s.low,s.high=nil,nil
        elseif s.seconds and p.spirit and (id==29166 or id==23684) then
            local normal=spiritRate(p.spirit)
            if id==29166 then
                s.low,s.high=4*normal*s.seconds,5*normal*s.seconds
            else
                s.low,s.high=0,(spiritRate(p.spirit+150)-normal)*s.seconds
            end
        end
    end
end

local function publish(p)
    matchChanges(p)
    windows(p)
    -- Show an equipped source without claiming any unobserved procs.
    if p.set then source(p,450554) end
    if p.dragon then source(p,23684) end
    local report={name=p.name, encounter=p.encounter, clock=p.clock, result=p.result,
        duration=p.stop-p.start, rows={}, set=p.set, hidden=p.hidden, partial=p.partial}
    if not p.hidden and #p.changes>0 then
        report.rise,report.other=p.rise,p.rise-p.matched
    end
    for _,s in pairs(p.sources) do
        if s.unknown then s.low,s.high=nil,nil end
        if s.low then s.low,s.high=math.floor(s.low+.5),math.floor(s.high+.5) end
        report.rows[#report.rows+1]=s
    end
    if #p.passives >= 2 then
        local total = 0
        for _,item in ipairs(p.passives) do total = total + item.mp5 end
        report.rows[#report.rows+1] = {id=p.passives[1].id, slot=0, count=0, mp5=total, items=p.passives}
    else
        for _,item in ipairs(p.passives) do report.rows[#report.rows+1]=item end
    end
    table.sort(report.rows,function(a,b)
        if a.mp5 or b.mp5 then
            if a.mp5 and b.mp5 then return a.slot<b.slot end
            return not a.mp5
        end
        if a.net~=b.net then return (a.net or -1)>(b.net or -1) end
        if a.high~=b.high then return (a.high or -1)>(b.high or -1) end
        if a.count~=b.count then return a.count>b.count end
        return a.id<b.id
    end)
    table.insert(M.fights,1,report)
    M.fights[41]=nil
    M.latest, M.selected = report,report
    -- Remember the exact end event for the glance card, never match by
    -- translated name, clock, meter order or a later combat session.
    if p.outcome then
        p.outcome.personal=report
        report.record=p.outcome.record
    end
    M.auto=true
end

local watched={"UNIT_SPELLCAST_SENT","UNIT_SPELLCAST_SUCCEEDED","UNIT_SPELLCAST_CHANNEL_STOP",
    "UNIT_AURA","UNIT_POWER_UPDATE","UNIT_POWER_FREQUENT","UNIT_MANA","UNIT_MAXPOWER",
    "PLAYER_DEAD","PLAYER_ALIVE","PLAYER_UNGHOST","BAG_UPDATE_DELAYED","BAG_UPDATE_COOLDOWN"}
local function listen(on)
    for _,event in ipairs(watched) do
        if not on then pcall(events.UnregisterEvent,events,event)
        elseif event:sub(1,5)=="UNIT_" and events.RegisterUnitEvent then
            pcall(events.RegisterUnitEvent,events,event,"player")
        else pcall(events.RegisterEvent,events,event) end
    end
end
function M.cancel()
    if active then listen(false) end
    active,baseline=nil,nil
end
function M.begin(encounter)
    if active then M.cancel() end
    if pending then publish(pending);pending=nil end
    if not encounter or not encounter.encounter or not M.available() then return end
    local now=encounter.started
    local p={start=now, encounter=encounter.encounter, name=encounter.name, clock=F.text(call(date,"%H:%M:%S")),
        life=1, rise=0, matched=0, pre={}, preIndex=0, spending={},
        max=maximum(), bags={}, losses={}, uses={}, last={}, seen={}, seenCount=0, sources={}, changes={}, windows={}, open={}}
    p.set,p.dragon,p.stone,p.passives=equipped()
    p.spirit=spirit()
    if not p.spirit and baseline and now-baseline.time<=120 then p.spirit=baseline.value end
    baseline=nil
    active=p
    listen(true)
    power(p,now)
    bags(p,now)
    readBuffs(p,now)
    if p.open[23684] or p.open[1299796] then p.spirit=nil end
end
function M.finish(outcome)
    local p=active
    if not p then return end
    M.cancel()
    if not outcome or outcome.encounter~=p.encounter or not outcome.duration then return end
    p.stop,p.result,p.outcome=outcome.finished,outcome.result,outcome
    power(p,p.stop)
    bags(p,p.stop)
    -- The client can send a start/end pair on the same frame. A real
    -- segment, a cast, an item, a power change or a death keeps a short
    -- attempt. Existing gear and pre-pull buffs alone are not activity.
    if outcome.result=="wipe" and outcome.duration<=.05 and not outcome.segment
        and not p.acted and not p.death and #p.uses==0 and #p.changes==0 then
        return false
    end
    pending=p
end
function M.settle()
    if not pending or active or F.locked() then return end
    -- If a buff remains public after the boss, its visible lifetime
    -- can cover (part of) this pull. Never use a later bag or cast.
    local p=pending
    pending=nil
    readBuffs(p,GetTime())
    publish(p)
    M.prepare()
end
-- Refresh the pre-pull baseline when a stat buff or equipment changes.
-- No timer or per-frame samples. In combat only the attempt listens.
if events.RegisterUnitEvent then pcall(events.RegisterUnitEvent,events,"UNIT_STATS","player") end
events:SetScript("OnEvent",function(_,event,unit,a,b,c)
    if event=="UNIT_STATS" then
        if not active and plain(unit)=="player" then M.prepare() end
        return
    end
    local p=active
    if not p then return end
    local now=GetTime()
    if event=="BAG_UPDATE_DELAYED" then bags(p,now);return end
    if event=="BAG_UPDATE_COOLDOWN" then cooldowns(p,now);return end
    if event=="PLAYER_DEAD" then
        for id in pairs(p.open) do close(p,id,now) end
        p.innervates,p.death,p.dead,p.lastPower=nil,now,true,nil
        p.pre,p.life={},p.life+1
        return
    elseif event=="PLAYER_ALIVE" or event=="PLAYER_UNGHOST" then
        if p.dead and call(UnitIsDeadOrGhost,"player")==false then
            p.dead=nil
            power(p,now)
        end
        return
    end
    if plain(unit)~="player" then return end
    if event=="UNIT_POWER_UPDATE" or event=="UNIT_POWER_FREQUENT" or event=="UNIT_MANA" then
        if event=="UNIT_MANA" or plain(a)=="MANA" then power(p,now) end
    elseif event=="UNIT_MAXPOWER" then
        if plain(a)=="MANA" then power(p,now) end
    elseif event=="UNIT_AURA" then
        local prior=#p.windows
        readBuffs(p,now)
        if #p.windows>prior then power(p,now) end
    elseif event=="UNIT_SPELLCAST_SENT" then
        power(p,now)
        prepareCast(p,now,num(c),F.text(b))
        if num(c)==29166 then
            local guid = F.text(b)
            local secretTarget = issecretvalue and issecretvalue(a)
            local target = not secretTarget and F.text(a) or nil
            if guid and not secretTarget and (target == nil or target == F.text(call(UnitName,"player"))
                or target == F.text(call(GetUnitName,"player",true))) then
                p.innervates = p.innervates or {}
                p.innervateIndex = (p.innervateIndex or 0) % 4 + 1
                p.innervates[p.innervateIndex] = {guid=guid, at=now}
            end
        end
    elseif event=="UNIT_SPELLCAST_CHANNEL_STOP" then
        if num(b)==12051 then close(p,12051,now) end
    elseif event=="UNIT_SPELLCAST_SUCCEEDED" then
        p.acted=true
        local id, guid=num(b),F.text(a)
        power(p,now)
        spending(p,now,id,guid)
        if not id or not (items[id] or procs[id] or gearUses[id] or lifeTaps[id] or unmeasured[id] or id==29166 or id==12051 or id==23684) then return end
        if guid then
            local key=guid..":"..id
            if p.seen[key] then return end
            if p.seenCount>=768 then p.partial=true;return end
            p.seen[key],p.seenCount=true,p.seenCount+1
        end
        if lifeTaps[id] then use(p,31818,now)
        elseif items[id] or procs[id] or unmeasured[id] or id==18385 then use(p,id,now)
        elseif id==29166 then
            -- A druid casting Innervate on somebody else gains nothing.
            if p.innervates then
                for i=1,4 do
                    local sent = p.innervates[i]
                    if sent and sent.guid==guid and now-sent.at<=3 then
                        window(p,id,now,now+20)
                        p.innervates[i]=nil
                        break
                    end
                end
            end
        else window(p,id,now,now+buffs[id]) end
    end
end)
