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
    [15701]={11952,394,456,"plant"}, [18832]={14894,900,1500,"plant"},
    -- A periodic item can end early. Track the use without matching its full
    -- tooltip value against one rise, even if the player has an Alchemist's Stone.
    [15822]={12190}, [24360]={20002}, [21955]={17747,nil,nil,"plant"},
    [16666]={12662,900,1500,"rune"}, [27869]={20520,900,1500,"rune"},
    [5405]={5514,375,425,"gem"}, [10052]={5513,550,650,"gem"},
    [10057]={8007,775,925,"gem"}, [10058]={8008,1000,1200,"gem"},
}
local gearUses = {[18385]=14152, [15604]=11819, [9253]=7515, [1294025]=9397, [28760]=23027,
    [24865]=20512, [17447]=11808, [24884]=20525, [1302205]=18371, [17252]=13143,
    [1291103]=272439, [1321504]=284042}
local wisdom = {[19742]=12, [19850]=18, [19852]=24, [19853]=30, [19854]=36,
    [25894]=36, [25290]=40, [25918]=40}
local buffs = {
    [15604]=10, [17447]=10, [24884]=10, [1302205]=10, [17252]=1800,
    [16190]=12, [16191]=12, [17354]=12, [17355]=12, [17359]=12, [17360]=12, [1325257]=12,
    [5677]=300, [10491]=300, [10493]=300, [10494]=300, [408510]=600, [24853]=24,
    [18792]=7200, [1277324]=15, [1277325]=15, [1277326]=15, [1277327]=15, [1277328]=15,
}
for id,duration in pairs(F.manaDurations) do buffs[id]=duration end
for id in pairs(wisdom) do buffs[id]=3600 end
-- An energize in a log need not raise a player cast event. In particular,
-- wearing a set never establishes a proc. Missing sources remain unknown.
local procs = {[450554]=200, [27782]=200, [27786]=200, [26975]=100, [28753]=50,
    [20268]=33, [20352]=46, [20353]=59, [1306613]=40, [24405]=50, [28760]=500}
local lifeTaps = {[1454]=true, [1455]=true, [1456]=true, [11687]=true, [11688]=true, [11689]=true, [31818]=true}
local unmeasured = {[31818]=true, [1317007]=true, [1310908]=true, [1310925]=true, [1311077]=true,
    [408511]=true, [1323420]=true, [29442]=true, [29077]=true, [20168]=true, [20350]=true, [20351]=true,
    [1297672]=true, [24865]=true, [1322305]=true, [1219708]=true}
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
-- One word for a whole kind, where the name of the item has no room. Also returns true for such a
-- word: it is ours and stays whole, while a name of the game may be cut.
local kinds = {potion=T("药水","Potion"), rune=T("符文","Rune"), gem=T("法力宝石","Mana gem"), plant=T("草药","Herb")}
function M.short(row)
    local item = items[row.id]
    if item then return kinds[item[4] or "potion"], true end
    return labels[row.id] or F.manaNames[row.id] or M.label(row, {})
end
function M.label(row, fight)
    if row.items then return T("开战装备 · 每 5 秒回蓝","Opening gear · MP5") end
    if row.fixed then return row.fixed end
    if row.mp5 then return F.text(call(C_Item and C_Item.GetItemNameByID,row.id)) or ("#"..row.id) end
    if row.bonus then return (labels[row.id] or F.manaNames[row.id] or F.spell(row.id)).." · "..row.bonus end
    if row.id==450554 and row.bonus==nil and fight.set then return T("刹那洞见 · 坚贞 4 件","Sudden Insight · Virtuous 4pc") end
    local itemID = gearUses[row.id] or items[row.id] and items[row.id][1]
    local item = itemID and F.text(call(C_Item and C_Item.GetItemNameByID,itemID))
    return item or labels[row.id] or F.manaNames[row.id] or F.spell(row.id)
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
    if s.demo then return s.personal end
    local record = s.id and F.results[s.id]
    for _,fight in ipairs(M.fights) do
        if (s.personal and fight == s.personal) or (record and fight.record == record) or (s.retry and fight == s.retry.personal) then
            return fight
        end
    end
end
-- Every way to the mana page. "me" and "team" ask for one half of it. Without a wish the last one
-- stays, unless the class has no mana. M.auto is true for the player's own half, which records by
-- itself, and false for the import. While it is nil the page decides by class. A button that calls
-- this passes itself, which is no wish.
function M.openReport(half)
    if not F.locked() then M.settle() end
    if half=="team" then M.auto=false elseif half=="me" then M.auto=true
    elseif M.noMana() then M.auto=nil end
    F.open("mana")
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
    local dragon, stone, passives = false, false, {}
    local sets, seen, gains = {}, {}, {}
    for slot=1,18 do
        local id = num(call(GetInventoryItemID,"player",slot))
        local set = id and F.manaSets[id]
        if set and slot~=4 and not seen[id] then
            seen[id]=true
            local s = sets[set] or {count=0,id=id}
            s.count=s.count+1
            sets[set]=s
        end
        if slot>=13 and id==19288 then dragon=true end
        if slot>=13 and id==13503 then stone=true end
        local mp5 = id and F.manaGear[id]
        if mp5 then passives[#passives+1]={id=id,slot=slot,count=0,mp5=mp5} end
    end
    for set,s in pairs(sets) do
        local rule=F.manaBonuses[set]
        if rule.minimum and s.count>=rule.minimum then
            passives[#passives+1]={id=s.id,slot=18+set,count=0,mp5=rule.mp5,fixed=rule.fixed}
        end
        if rule.pieces and s.count>=rule.pieces then
            -- Two possible origins cannot be told apart from the shared gain alone.
            if gains[rule.gain]~=nil then gains[rule.gain]=false else gains[rule.gain]=rule.bonus end
        end
    end
    return sets[1675] and sets[1675].count>=4 or false,dragon,stone,passives,gains
end

local function source(p,id)
    local s=p.sources[id]
    if not s then
        s={id=id, count=0}
        p.sources[id]=s
    end
    return s
end
-- A gap in the record: a maximum that changed, items that went at once, or a full table.
local function gap(p,why,at)
    p.gaps = p.gaps or {}
    local last=p.gaps[#p.gaps]
    -- Two events of one moment are one gap.
    if last and last.why==why and at-p.start-last.at<1 then return end
    p.gaps[#p.gaps+1] = {why=why,at=at-p.start}
end
-- Past a limit nothing more is taken, so one time says what is missing. What was read stays.
local function full(p,at)
    if p.full then return end
    p.full = at
    p.level[#p.level+1] = {at=at}
    gap(p,"full",at)
end
local function use(p,id,at,bag)
    if p.full then return end
    local item,last=items[id],p.last[id]
    -- A cast and a bag notification can arrive in either order. For
    -- consumables the true cooldown is much longer than this window.
    if item and last and math.abs(at-last.at)<3 then
        if last.bag and not bag then last.bag=nil;last.at=at end
        return
    end
    if id==31818 and last and math.abs(at-last.at)<.5 then return end
    if #p.uses>=512 then full(p,at);return end
    local low, high = procs[id],procs[id]
    if item then low,high=item[2],item[3] end
    if id==18385 then low,high=375,625 end -- Robe of the Archmage
    if id==9253 then low,high=400,1200 end
    if id==1294025 then low,high=300,340 end
    if id==1312702 then
        local n=maximum()
        if n and n>0 then low,high=n/5,n/5 end
    end
    -- The Alchemist's Stone adds a fifth to potions, says its own text. Runes, plants and gems are none.
    if low and item and not item[4] and p.stone then low,high=low*6/5,high*6/5 end
    if low then low,high=math.floor(low),math.ceil(high) end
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
    p.hidden,p.lastPower,p.held,p.changes,p.level,p.spending,p.pre=true,nil,nil,{},{},{},nil
end
local function changeCap(p,now,cap)
    -- A stat buff or a resurrection can change max and current mana in
    -- either event order. Keep the rest of the fight, never the transition.
    p.max,p.lastPower,p.pre,p.hold=cap,nil,{},math.max(p.hold or 0,now+.20)
    gap(p,"max",now)
    for i=#p.changes,1,-1 do
        local c=p.changes[i]
        if c.at<now-.20 or c.life~=p.life then break end
        if c.delta>0 then p.rise=p.rise-c.delta end
        p.changes[i]=nil
    end
    for i=#p.level,1,-1 do
        if p.level[i].at<now-.20 then break end
        p.level[i]=nil
    end
end
local function power(p,now)
    if p.hidden or p.dead or p.full then return end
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
    local share = current/cap
    if transition then p.held={at=now,share=share}
    else
        -- Of a transition only its last reading belongs to the curve.
        if p.held then p.level[#p.level+1],p.held=p.held,nil end
        if not p.lastPower then p.level[#p.level+1]={at=now,share=share}
        elseif current~=p.lastPower then
            local delta,last=current-p.lastPower,p.changes[#p.changes]
            -- A client that reports every point of regeneration would fill the table.
            -- Such steps share an entry for half a second, too small for any source here.
            if delta>0 and delta<=cap*.002 and last and last.delta>0 and last.life==p.life
                and now-last.from<=.5 and last.delta+delta<=cap*.005 then
                last.at,last.delta,last.share,last.cap=now,last.delta+delta,share,current==cap
            elseif #p.changes>=4096 then full(p,now);return
            else
                local c={from=p.lastAt,at=now,delta=delta,cap=current==cap,life=p.life,share=share}
                p.changes[#p.changes+1],p.level[#p.level+1]=c,c
            end
            if delta>0 then p.rise=p.rise+delta end
        end
    end
    p.lastPower,p.lastAt=current,now
end
-- What a resurrection gives back is no gain. The client may report it a moment after the player is up.
local function revive(p,now)
    p.gone,p.dead=p.gone+now-p.dead,nil
    p.hold=now+.5
    power(p,now)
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
    if p.hidden or p.dead or p.full or not guid or not id or items[id] or gearUses[id] or procs[id] or lifeTaps[id] or unmeasured[id] then return end
    -- Keep a few overlapping requests (queue, instant casts). The success
    -- event, never a sent/failed spell by itself, establishes the timestamp.
    p.preIndex=p.preIndex%8+1
    p.pre[p.preIndex]={at=now,id=id,guid=guid,cost=fixedCost(id)}
end
local function spending(p,now,id,guid)
    if p.hidden or p.dead or p.full or items[id] or gearUses[id] or procs[id] or lifeTaps[id] or unmeasured[id] or id==23684 or id==29166 or id==12051 then return end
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
    if #p.spending>=2048 then full(p,now);return end
    -- Unknown or variable cost still prevents clean attribution.
    p.spending[#p.spending+1]={at=now,cost=cost,life=p.life}
end
-- The rise that belongs to a use, and the price of a cast that was settled in the same update.
-- Without one the third value says why: another gain, a cast, or nothing was read.
local function netRise(p,u)
    for _,other in ipairs(p.uses) do
        if other~=u and other.life==u.life and math.abs(u.at-other.at)<=.4 then return nil,nil,"gain" end
    end
    local found,fits,charge,debit,castAt
    local total=0
    for _,change in ipairs(p.changes) do
        if change.life==u.life and math.abs(change.at-u.at)<=.20 then
            if change.delta<0 then
                if debit then return nil,nil,"cast" end
                debit=change
            else
                -- The rise inside the range of the source, else the largest.
                local inside=change.delta>=u.low and change.delta<=u.high
                if not found or inside and not fits or inside==fits and change.delta>found.delta then
                    found,fits=change,inside
                end
                total=total+change.delta
            end
        end
    end
    if not found then return nil,nil,"none" end
    -- A tick of regeneration next to the rise proves nothing. A second gain of any size does,
    -- and a use that only the bags tell of has to stand alone.
    local rest=total-found.delta
    if found.matched or found.delta>u.high or rest>math.max(u.low*.1,p.max*.01) or u.bag and rest>0 then
        return nil,nil,"gain"
    end
    for _,cast in ipairs(p.spending) do
        if cast.life==u.life and math.abs(cast.at-u.at)<=.4 then
            if charge or not cast.cost or math.abs(found.at-cast.at)>.20 then return nil,nil,"cast" end
            charge,castAt=cast.cost,cast.at
        end
    end
    -- The cooldown start plus a single item loss gives a fallback timestamp
    -- when a public cast is missing. Accept only an isolated, uncapped,
    -- in-range rise. Its association with the item remains inferred.
    if u.bag and (charge or debit) then return nil,nil,"cast" end
    if u.bag and (found.cap or not fits) then return nil,nil,"none" end
    if debit then
        -- Two distinct updates: a known cast has already paid its full
        -- cost. The positive update needs no correction, in either order.
        if charge ~= -debit.delta or math.abs(debit.at-castAt)>.20 or
            (found.delta<u.low and not found.cap) then return nil,nil,"cast" end
        charge=nil
    elseif charge then
        -- A cost might be settled on a later update. Only show a separate
        -- estimate if the raw rise cannot explain the use, the gap can be
        -- accounted for and neither a cap nor another debit confounds it.
        if found.cap or found.delta>=u.low or found.delta+charge<u.low or found.delta+charge>u.high then return nil,nil,"cast" end
        for _,change in ipairs(p.changes) do
            if change.life==u.life and math.abs(change.at-found.at)<=.4 and change.delta<0 then return nil,nil,"cast" end
        end
    elseif found.delta<u.low and not found.cap then return nil,nil,"none" end
    found.matched=true
    return found,charge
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
        if ambiguous(p,u) then gap(p,"twin",u.at)
        else
            local s=source(p,u.id)
            s.count=s.count+1
            s.times=s.times or {}
            s.times[s.count]=u.at-p.start
            if u.bag then s.inferred=(s.inferred or 0)+1 end
            if u.low then
                s.low,s.high=(s.low or 0)+u.low,(s.high or 0)+u.high
            else s.unknown=true end
            -- "matched" is a number only where a rise could be told to be this source's.
            if u.low and not p.hidden then
                local rise,charge,why=netRise(p,u)
                s.matched=(s.matched or 0)+(rise and 1 or 0)
                if rise then
                    if u.bag then s.inferredNet=true end
                    if rise.cap then s.capped=(s.capped or 0)+1 end
                    if charge then s.charge=(s.charge or 0)+charge end
                    s.net=(s.net or 0)+rise.delta
                    p.matched=p.matched+rise.delta
                else
                    s.missed=s.missed or {}
                    s.missed[#s.missed+1]={at=u.at-p.start,why=why}
                end
            end
        end
    end
end

local function close(p,id,t)
    local w=p.open[id]
    if w then w.stop=math.min(w.stop,t);p.open[id]=nil end
end
local function window(p,id,first,last,seen)
    if p.full or last<=p.start or p.stop and first>=p.stop then return end
    if first<=p.start and F.manaDurations[id] then p.spirit=nil end
    -- A surviving aura can become readable again after combat. Do not
    -- reopen a window that was already closed at death or a channel stop.
    if p.death and first<p.death then return end
    local old=p.open[id]
    if old and (math.abs(old.first-first)<.45 or not seen and first<old.stop and old.seen) then
        if seen then old.first,old.stop,old.seen=first,last,true end
        return
    end
    if #p.windows>=200 then full(p,math.max(first,p.start));return end
    close(p,id,first)
    local w={id=id,first=first,stop=last,seen=seen}
    p.open[id]=w
    p.windows[#p.windows+1]=w
    return w
end
local function readBuffs(p,now)
    if not C_UnitAuras then return end
    for id in pairs(buffs) do
        local first, last=aura(id)
        local w=p.open[id]
        if first and first<=now+.1 and last>now then
            window(p,id,first,last,true)
        elseif first==false and w then
            if w.seen then close(p,id,now)
            elseif w.guess and now>=w.first+.5 and now<w.stop then
                -- The cast named no target. A readable aura that is not there went to somebody else.
                p.open[id]=nil
                for i,other in ipairs(p.windows) do
                    if other==w then table.remove(p.windows,i);break end
                end
            end
        end
    end
end
local function spiritRate(n) return math.min(n/4,6.25+n/8) end
local function spiritEffect(id) return F.manaDurations[id]~=nil end
local function windows(p)
    for _,w in ipairs(p.windows) do
        local a,b=math.max(w.first,p.start),math.min(w.stop,p.stop)
        if b>a then
            local s, seconds=source(p,w.id),b-a
            s.seconds=(s.seconds or 0)+seconds
            s.spans=s.spans or {}
            s.spans[#s.spans+1]={from=a-p.start,length=seconds}
            if w.first>=p.start-.05 then s.count=s.count+1 end
            if not w.seen then s.expected,s.guess=true,s.guess or w.guess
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
    local alive=p.stop-p.start-p.gone-(p.dead and p.stop-p.dead or 0)
    for id,s in pairs(p.sources) do
        -- What was up nearly all the time saw every rise of the fight. That is no figure of its own.
        if s.seconds and s.seconds>=alive*.8 then s.steady,s.during,s.duringOther=true,nil,nil end
        if s.overlap or s.guess or id==12051 and s.expected then s.low,s.high=nil,nil
        elseif s.seconds and p.spirit and (id==29166 or id==23684 or id==1299796 or id==12051) then
            local normal=spiritRate(p.spirit)
            if id==29166 or id==12051 then
                local rate=id==29166 and 5 or 16
                s.low,s.high=(rate-1)*normal*s.seconds,rate*normal*s.seconds
            else
                local boosted=id==23684 and p.spirit+150 or p.spirit*2
                s.low,s.high=0,(spiritRate(boosted)-normal)*s.seconds
            end
        end
    end
end

-- The curve and its three figures: how low the bar went and when, where it stood at the end,
-- and for how long it was below a fifth. A reading holds until the next one.
local function trace(p,report)
    local level,low=p.level,nil
    if p.held then level[#level+1]=p.held end
    report.under=0
    for i,r in ipairs(level) do
        if r.share then
            if not low or r.share<low.share then low=r end
            if r.share<.2 then report.under=report.under+(level[i+1] and level[i+1].at or p.stop)-r.at end
            if not p.full then report.last=r.share end
        end
    end
    if not low then return end
    report.low,report.lowAt=low.share,low.at-p.start
    -- The page draws level runs. A new one begins with each step of the clock and with a rise
    -- worth seeing. The lowest reading always has its own. Readings that come in pairs need two
    -- runs a step, so the step grows until the page has room for all of them.
    local step=math.max(report.duration,1)/130
    repeat
        local runs,jumps,kept,late={},0,nil,nil
        local function keep(r)
            kept=r
            runs[#runs+1]={at=r.at-p.start,share=r.share}
        end
        for _,r in ipairs(level) do
            if late and (r.at-late.at>=step or not r.share) then keep(late) end
            late=nil
            local jump=kept and kept.share and r.share and r.share-kept.share>=.03 and jumps<40
            if not kept or not kept.share or not r.share or r==low or jump or r.at-kept.at>=step then
                if jump then jumps=jumps+1 end
                keep(r)
            else late=r end
        end
        if late then keep(late) end
        report.level,step=runs,step*1.25
    until #runs<=180 or step>report.duration
end

local function publish(p)
    matchChanges(p)
    windows(p)
    -- Show an equipped source without claiming any unobserved procs.
    for id,bonus in pairs(p.gains) do source(p,id).bonus=bonus end
    if p.dragon then source(p,23684) end
    local report={name=p.name, encounter=p.encounter, clock=p.clock, result=p.result, duration=p.stop-p.start,
        rows={}, set=p.set, hidden=p.hidden, gaps=p.gaps, deaths=p.deaths, fallen=p.dead~=nil}
    if p.gaps then table.sort(p.gaps,function(a,b) return a.at<b.at end) end
    if not p.hidden then
        trace(p,report)
        if #p.changes>0 or report.low and not p.gaps then report.rise,report.other=p.rise,p.rise-p.matched end
    end
    for _,s in pairs(p.sources) do
        if s.unknown then s.low,s.high=nil,nil end
        if s.low then s.low,s.high=math.floor(s.low+.5),math.floor(s.high+.5) end
        report.rows[#report.rows+1]=s
    end
    if #p.passives >= 2 then
        local total,hasSet = 0,false
        for _,item in ipairs(p.passives) do
            total = total + item.mp5
            if item.fixed then hasSet=true end
        end
        report.rows[#report.rows+1] = {id=p.passives[1].id, slot=0, count=0, mp5=total, items=p.passives, hasSet=hasSet}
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
    M.latest=report
    -- Remember the exact end event for the glance card, never match by
    -- translated name, clock, meter order or a later combat session.
    if p.outcome then
        p.outcome.personal=report
        report.record=p.outcome.record
    end
    -- A new record is what the page is opened for next.
    M.auto=nil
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
    if pending and not pending.quiet then publish(pending) end
    pending=nil
    if not encounter or not encounter.encounter or not M.available() then return end
    local now=encounter.started
    local p={start=now, encounter=encounter.encounter, name=encounter.name, clock=F.text(call(date,"%H:%M")),
        life=1, gone=0, rise=0, matched=0, pre={}, preIndex=0, spending={}, level={}, deaths={},
        max=maximum(), bags={}, losses={}, uses={}, last={}, seen={}, seenCount=0, sources={}, changes={}, windows={}, open={}}
    if call(UnitIsDeadOrGhost,"player")==true then p.dead=now end
    p.set,p.dragon,p.stone,p.passives,p.gains=equipped()
    p.spirit=spirit()
    if not p.spirit and baseline and now-baseline.time<=120 then p.spirit=baseline.value end
    baseline=nil
    active=p
    listen(true)
    power(p,now)
    bags(p,now)
    readBuffs(p,now)
end
-- Of two bosses that were pulled at once the record is that of the later one. It began with the first.
function M.follow(outcome)
    if active then active.encounter,active.name=outcome.encounter,outcome.name end
end
function M.finish(outcome)
    local p=active
    if not p then return end
    M.cancel()
    if not outcome or outcome.encounter~=p.encounter or not outcome.duration then return end
    p.stop,p.result,p.outcome=outcome.finished,outcome.result,outcome
    power(p,p.stop)
    bags(p,p.stop)
    -- An empty reset looks like a pull that ended at once. A real
    -- segment, a cast, an item, a power change or a death keeps a short
    -- attempt. Existing gear and pre-pull buffs alone are not activity.
    if outcome.result=="wipe" and not p.acted and not p.death and #p.uses==0 and #p.changes==0 then
        if outcome.duration<=F.instant and not outcome.segment then return false end
        -- Over within seconds: it waits until the numbers say whether this was a pull at all.
        p.quiet=outcome.doubt
    end
    pending=p
end
function M.settle()
    if not pending or active or F.locked() or pending.quiet and pending.outcome.doubt then return end
    -- If a buff remains public after the boss, its visible lifetime
    -- can cover (part of) this pull. Never use a later bag or cast.
    local p=pending
    pending=nil
    if p.quiet and p.outcome.reset then return end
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
        if p.dead then return end
        for id in pairs(p.open) do close(p,id,now) end
        if p.held then p.level[#p.level+1]=p.held end
        -- An entry without a share ends the curve until the next reading.
        p.level[#p.level+1]={at=now}
        p.deaths[#p.deaths+1]=now-p.start
        p.innervates,p.death,p.dead,p.lastPower,p.held=nil,now,now,nil,nil
        p.pre,p.life={},p.life+1
        return
    elseif event=="PLAYER_ALIVE" or event=="PLAYER_UNGHOST" then
        if p.dead and call(UnitIsDeadOrGhost,"player")==false then revive(p,now) end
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
                p.innervates[p.innervateIndex] = {guid=guid, at=now, guess=target==nil}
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
            if p.seenCount>=768 then full(p,now);return end
            p.seen[key],p.seenCount=true,p.seenCount+1
        end
        if lifeTaps[id] then use(p,31818,now)
        elseif items[id] or procs[id] or unmeasured[id] or gearUses[id] and not buffs[id] then use(p,id,now)
        elseif id==29166 then
            -- A druid casting Innervate on somebody else gains nothing.
            if p.innervates then
                for i=1,4 do
                    local sent = p.innervates[i]
                    if sent and sent.guid==guid and now-sent.at<=3 then
                        local w=window(p,id,now,now+20)
                        if w then w.guess=sent.guess end
                        p.innervates[i]=nil
                        break
                    end
                end
            end
        else window(p,id,now,now+buffs[id]) end
    end
end)
