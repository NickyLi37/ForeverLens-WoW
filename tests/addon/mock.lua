-- Small WoW surface for testing the real TOC and UI outside the client.
-- The shapes follow what the Forever client was seen to write (1.60.1): boss
-- fights are named "(!) Boss", the list keeps 30 segments, a recap lists the
-- newest event first with the health before it and an extra word behind each
-- creature's name, falls and lava have no spell, and members who left the group
-- become unreadable.
UIObjects, Chats, Subscriptions, Listeners, Queued = {}, {}, {}, {}, {}
Clock, Combat, Restriction, Logging, LogWrites, ApiCalls, Violations = 200, false, false, false, {}, 0, 0
Zone, InstanceID, Advanced, WallClock = "none", 0, "1", "21:42"
Sessions, Data, Details, Recaps, Available, Pulled = {}, {}, {}, {}, true, {}
ACTION_ENVIRONMENTAL_DAMAGE_FALLING, ACTION_ENVIRONMENTAL_DAMAGE_LAVA = "Falling", "Lava"
Enum = {DamageMeterType={DamageDone=0,HealingDone=2,Absorbs=4,Interrupts=5,Dispels=6,DamageTaken=7,AvoidableDamageTaken=8,Deaths=9},
    AddOnRestrictionType={Combat=0,Encounter=1,ChallengeMode=2,PvPMatch=3,Map=4,Chat=5}}
-- Restriction=true is all at once: combat, encounter and chat. Held[1]=true is the encounter alone,
-- which stays on until the instance is left when a boss never reports its end. Underway is what the
-- client says to the question whether a boss fight is going on.
Held, Underway = {}, false
WOW_PROJECT_CAMELOT = 18
UISpecialFrames, SlashCmdList = {}, {}
-- MissingFiles["Loot.lua"]=true leaves a file out of its folder. AddOnTitles is what the AddOns list shows.
DisabledAddOns, LoadedAddOns, MissingFiles, AddOnTitles = {}, {}, {}, {}
local function addonExists(name)
    return name == "ForeverLens" or name == "ForeverLens_Journal" or name == "ForeverLens_BiS"
end
local function isAddOnLoaded(name)
    if name == "ForeverLens" then return true end
    return LoadedAddOns[name] == true
end
local function addOnEnableState(name)
    if not addonExists(name) or DisabledAddOns[name] then return 0 end
    return 2
end
local function loadAddOn(name)
    if isAddOnLoaded(name) then return true end
    if not addonExists(name) then return false, "MISSING" end
    if DisabledAddOns[name] then return false, "DISABLED" end
    if SubAddonLoader then
        SubAddonLoader(name)
        LoadedAddOns[name] = true
        return true
    end
    return false, "MISSING"
end
C_AddOns = {
    IsAddOnLoaded = isAddOnLoaded,
    DoesAddOnExist = addonExists,
    GetAddOnEnableState = function(name) return addOnEnableState(name) end,
    LoadAddOn = loadAddOn,
    GetAddOnMetadata = function(name, field) assert(field=="Title"); return AddOnTitles[name] end,
}
IsAddOnLoaded = isAddOnLoaded
GetAddOnEnableState = function(_, name) return addOnEnableState(name) end
LoadAddOn = loadAddOn
RAID_CLASS_COLORS = {MAGE={r=.25,g=.78,b=.92},PRIEST={r=1,g=1,b=1},WARRIOR={r=.78,g=.61,b=.43},
  DRUID={r=1,g=.49,b=.04},ROGUE={r=1,g=.96,b=.41},HUNTER={r=.67,g=.83,b=.45}}
function print(msg) Chats[#Chats+1] = msg end
function GetLocale() return LOCALE end
function GetTime() return Clock end
function date() return WallClock end
function time() return 1767441600+math.floor(Clock) end
function InCombatLockdown() return Combat end
function UnitAffectingCombat() return Combat end
function IsEncounterInProgress() return Underway end
function GetInstanceInfo() return "Test",Zone,nil,nil,nil,nil,nil,InstanceID end
function LoggingCombat(...)
    if select("#",...)>0 then
        if Combat then Violations=Violations+1 end
        if not Logging and (...) then LogFormat=Advanced end
        Logging = (...) and true or false
        LogWrites[#LogWrites+1] = Logging
    end
    return Logging
end
local function poison() Violations=Violations+1; error("secret data used") end
SECRET = setmetatable({}, {__tostring=poison,__index=poison,__add=poison,__concat=poison,__lt=poison,__le=poison,__eq=poison})
function issecretvalue(v) return rawequal(v,SECRET) end
-- The client's damage meter is an option: "1" on, "0" off (what a new character has), nil on a client
-- without it. The client tells everybody of a change before SetCVar returns. If its list of options
-- hears of one that an addon made, its meter does its part on behalf of the addon and fails in the
-- next fight. MeterStuck is a client that refuses the change.
MeterOption, MeterWindow, MeterStuck = "1", true, false
CVarCallbackRegistry = {hears=true}
function CVarCallbackRegistry:IsEventRegistered(e) return e=="CVAR_UPDATE" and self.hears end
function CVarCallbackRegistry:RegisterEvent(e) assert(e=="CVAR_UPDATE" and not self.hears); self.hears=true end
function CVarCallbackRegistry:UnregisterEvent(e) assert(e=="CVAR_UPDATE" and self.hears); self.hears=false end
-- As the player changes it in the game's options, also in a fight.
function meterOption(value, addon)
    if MeterOption==value then return end
    MeterOption=value
    if CVarCallbackRegistry.hears then
        if addon then Violations=Violations+1 end
        MeterWindow=value=="1"
    end
    fire("CVAR_UPDATE","damageMeterEnabled",value)
end
C_CVar = {GetCVar=function(key)
        if key=="damageMeterEnabled" then return MeterOption end
        assert(key=="advancedCombatLogging"); return Advanced
    end,
    SetCVar=function(key,value)
        assert(not Combat)
        if key=="damageMeterEnabled" then
            if MeterStuck or MeterOption==nil then return false end
            meterOption(value,true)
            return true
        end
        assert(key=="advancedCombatLogging"); Advanced=value; return true
    end,
    GetCVarDefault=function(key) return key=="damageMeterEnabled" and "0" or nil end}
-- Reading the state has no quota. The running file keeps the format it was started with.
C_ChatInfo = {IsLoggingCombat=function() return Logging, Logging and LogFormat=="1" end,
    InChatMessagingLockdown=function() return Restriction or Held[5] or false end}
C_RestrictedActions = {IsAddOnRestrictionActive=function(kind)
    assert(type(kind)=="number","restriction type")
    return Held[kind] or Restriction and (kind<2 or kind==5) or false
end}
C_Timer = {After=function(delay, fn) Queued[#Queued+1] = {t=Clock+delay,fn=fn} end}
function advance(seconds)
    local untilTime = Clock+seconds
    local total = 0
    while true do
        local idx, t = 0, math.huge
        for i, item in ipairs(Queued) do if item.t<t then t=item.t; idx=i end end
        if idx==0 or t>untilTime then break end
        Clock = t
        local job = table.remove(Queued,idx)
        total = total+1; assert(total<1000, "timer loop")
        job.fn()
    end
    Clock = untilTime
end
-- A shift-click on an item anywhere runs this. Hooks run after it.
Linked = {}
ChatFrameUtil = {InsertLink=function(link) Linked[#Linked+1]=link; return false end}
ChatEdit_InsertLink = ChatFrameUtil.InsertLink
function hooksecurefunc(owner,name,hook)
    if type(owner)=="string" then owner,name,hook=_G,owner,name end
    local original=owner[name]
    owner[name]=function(...) local result=original(...); hook(...); return result end
end
local function checkApi()
    ApiCalls=ApiCalls+1
    -- The numbers are secret under the combat restriction alone. While the addon knows of a fight it
    -- does not ask either.
    if Combat or Restriction or Held[0] or F.encounter then Violations=Violations+1; error("in combat") end
end
C_DamageMeter = {
    IsDamageMeterAvailable=function() checkApi(); return Available, Available and "" or "Unavailable" end,
    -- The one call that stays readable in combat.
    GetAvailableCombatSessions=function() return Sessions end,
    GetCombatSessionFromID=function(sid,k)
        checkApi()
        if BrokenMetric==k then error("read failed") end
        return Data[sid] and Data[sid][k]
    end,
    -- An addon may not hand over a secret. Until the time in Lag the client answers without spells.
    GetCombatSessionSourceFromID=function(sid,k,g,c)
        checkApi()
        assert(not rawequal(g,SECRET) and not rawequal(c,SECRET), "secret argument")
        if Lag and Clock<Lag then return {combatSpells={},maxAmount=0,totalAmount=0} end
        return Details[sid] and Details[sid][k] and Details[sid][k][g]
    end,
}
Lag=nil
-- A client that names the members of a fight and keeps their GUIDs to itself. The group still knows them.
function hideGUIDs(sid)
    for _,metric in pairs(Data[sid]) do for _,src in ipairs(metric.combatSources) do src.sourceGUID=SECRET end end
end
-- names[i] is the raid's member with the GUID "A"..i, as session() has them, "me" is the player.
function formGroup(names, me)
    function IsInRaid() return true end
    function GetNumGroupMembers() return #names end
    function UnitGUID(unit) return "A"..(unit=="player" and me or unit:match("^raid(%d+)$")) end
    function UnitName(unit) local name=names[tonumber(unit:match("^raid(%d+)$"))]; return name and name:match("^[^-]+"),name and name:match("-(.+)$") end
end
C_Spell = {GetSpellName=function(id)
    return id==1294728 and (LOCALE=="enUS" and "Starfall" or "星辰坠落") or "Spell " .. id
end, GetSpellTexture=function(id) return 12000+id end}
C_DeathRecap = {
    GetRecapEvents=function(r) checkApi();return Recaps[r] end,
    GetRecapMaxHealth=function(r) checkApi();return Recaps[r] and Recaps[r].top or 400 end,
}

local obj = {}
local function object(kind, parent, name, strata)
    local t = setmetatable({kind=kind, parent=parent, scripts={}, shown=true, enabled=true,
        nameID=name, layer=strata, scale=1, w=0,h=0,x=0,y=0, id=#UIObjects+1}, {__index=obj})
    if name then _G[name]=t end
    if parent then
        parent.inside=parent.inside or {}
        parent.inside[#parent.inside+1]=t
    end
    UIObjects[#UIObjects+1]=t
    return t
end
-- A frame and everything in it that can be seen.
local function within(frame,list)
    list[#list+1]=frame
    for _,t in ipairs(frame.inside or {}) do if t.shown then within(t,list) end end
    return list
end
-- Everybody who asked for an event gets it, in the order in which they asked. Subscriptions has the last one.
function obj:RegisterEvent(e)
    local all=Listeners[e] or {}
    Listeners[e],Subscriptions[e]=all,self
    for _,f in ipairs(all) do if f==self then return end end
    all[#all+1]=self
end
function obj:RegisterUnitEvent(e,unit)
    assert(e:match("^UNIT_") and unit=="player")
    self:RegisterEvent(e)
end
function obj:UnregisterEvent(e)
    local all=Listeners[e] or {}
    for i=#all,1,-1 do if all[i]==self then table.remove(all,i) end end
    Subscriptions[e]=all[#all]
end
function obj:SetScript(k,fn) self.scripts[k]=fn end
function obj:Show() self.shown=true end
function obj:Hide() self:SetShown(false) end
-- Whatever disappears with a frame is told so as well, as in the client.
function obj:SetShown(shown)
    local leaving=not shown and self:IsVisible() and within(self,{}) or {}
    self.shown=shown
    for _,t in ipairs(leaving) do if t.scripts.OnHide then t.scripts.OnHide(t) end end
end
function obj:IsShown() return self.shown end
function obj:IsVisible() return self.shown and (not self.parent or self.parent:IsVisible()) end
function obj:SetSize(w,h) self.w,self.h=w,h end
function obj:SetScale(s) self.scale=s end
function obj:GetScale() return self.scale end
function obj:GetEffectiveScale() return self.scale*(self.parent and self.parent:GetEffectiveScale() or 1) end
function obj:GetParent() return self.parent end
function obj:SetWidth(w) self.w=w end
function obj:SetHeight(h) self.h=h end
function obj:GetWidth() return self.w end
function obj:GetHeight() return self.h end
function obj:GetCenter() return self.w/2,self.h/2 end
-- A frame lies one above its parent until it gets a level of its own.
function obj:GetFrameLevel() return self.level or self.parent and self.parent.GetFrameLevel and self.parent:GetFrameLevel()+1 or 1 end
function obj:SetFrameLevel(level) self.level=level end
function obj:SetDrawLayer(layer,sub) assert(not sub or sub>=-8 and sub<=7);self.layer,self.sublevel=layer,sub end
function obj:SetPoint(at,rel,point,x,y)
    -- Everything here is placed inside its parent. The client would use the
    -- frame named in the call, so a different one must not pass unnoticed.
    assert(type(rel)~="table" or rel==self.parent, "anchored to a frame that is not its parent")
    self.at,self.x,self.y=at,x,-y
end
function obj:CreateFontString(_,layer) return object("text",self,nil,layer) end
function obj:CreateTexture(_,layer) return object("texture",self,nil,layer) end
function obj:CreateMaskTexture() return object("mask",self) end
function obj:AddMaskTexture(mask) self.mask=mask end
function obj:SetAllPoints(relative)
    self.x,self.y,self.w,self.h=relative.x,relative.y,relative.w,relative.h
    if relative==self.parent then self.x,self.y=0,0 end
end
function obj:SetColorTexture(r,g,b,a) self.fill={r,g,b,a}; self.grad=nil end
function CreateColor(r,g,b,a) return {r=r,g=g,b=b,a=a or 1} end
function obj:SetGradient(way,lo,hi) self.grad={way=="VERTICAL" and 1 or 0,lo.r,lo.g,lo.b,lo.a,hi.r,hi.g,hi.b,hi.a} end
function obj:SetTextColor(r,g,b) self.color={r,g,b} end
function obj:SetTexture(id) self.iconID=id end
function obj:SetTexCoord(...) self.uv={...} end
function obj:SetDesaturated(v) self.desaturated=v end
function obj:SetVertexColor(r,g,b,a) self.vertex={r,g,b,a} end
function obj:SetAutoFocus(value) self.autoFocus=value end
-- One field has the keys, and the client tells both of a change.
local keys
function obj:SetFocus()
    if keys==self then return end
    if keys then keys:ClearFocus() end
    keys,self.focused=self,true
    if self.scripts.OnEditFocusGained then self.scripts.OnEditFocusGained(self) end
end
function obj:ClearFocus()
    if keys~=self then return end
    keys,self.focused=nil,false
    if self.scripts.OnEditFocusLost then self.scripts.OnEditFocusLost(self) end
end
function obj:SetMultiLine(value) self.multiline=value end
function obj:SetHighlightColor(r,g,b,a) self.marker={r,g,b,a} end
function obj:HighlightText(from,to) self.selected=(not to or to>from) and self.text or nil end
function obj:SetText(text)
    assert(not issecretvalue(text))
    local old=self.text
    self.text=tostring(text)
    if old~=self.text and self.scripts.OnTextChanged then
        if Late then Late[self]=true else self.scripts.OnTextChanged(self,false) end
    end
end
-- The client tells of a changed text with the next frame, and of a hidden box only once it is
-- seen again. A scenario that sets Late={} gets this rule and lets the frames pass itself.
function frame()
    local boxes=Late
    Late={}
    for box in pairs(boxes) do
        if box:IsVisible() then box.scripts.OnTextChanged(box,false) else Late[box]=true end
    end
end
function obj:GetText() return self.text or "" end
function obj:SetMaxLetters(n) self.limit=n end
function obj:SetFont(face,size) self.face,self.size=face,size end
function obj:GetFont() return self.face or "Font",self.size or 12,"" end
-- The client keeps one file for each alphabet. A family holds one size of all of them.
function obj:GetFontObjectForAlphabet(alphabet)
    local font=object("font")
    font.face="Fonts\\"..alphabet..".ttf"
    return font
end
function CreateFontFamily(name,members)
    assert(#members==5 and not _G[name], "font family")
    local font=object("font",nil,name)
    font.face,font.size=members[1].file,members[1].height
    return font
end
function obj:SetFontObject(font) self.face,self.size,self.color=font.face,font.size,{1,.82,0} end
function obj:SetShadowOffset(x,y) self.shadowX,self.shadowY=x,y end
function obj:SetShadowColor(r,g,b,a) self.shadow=a end
function obj:SetAtlas(name) self.iconID=nil; self.atlas=name end
function obj:HasFocus() return self.focused or false end
function obj:SetJustifyH(horizontal) self.align=horizontal end
function obj:SetJustifyV(vertical) self.valign=vertical end
function obj:SetMaxLines(lines) self.maxLines=lines end
function obj:SetWordWrap(wrap) self.wrap=wrap end
function obj:SetEnabled(enabled) self.enabled=enabled end
function obj:IsEnabled() return self.enabled end
function obj:SetAlpha(a) self.alpha=a end
function obj:SetOwner(owner) self.owner=owner end
function obj:IsOwned(owner) return self.shown and self.owner==owner end
function obj:GetOwner() return self.owner end
function obj:EnableMouse(enabled) self.mouseEnabled=enabled end
for _, method in ipairs({"RegisterForDrag","SetFrameStrata","SetClampedToScreen","SetMovable",
    "EnableMouseWheel","ClearAllPoints","RegisterForClicks","SetHighlightTexture",
    "StartMoving","StopMovingOrSizing","AddLine"}) do obj[method]=function() end end
function CreateFrame(kind,name,parent) return object(kind,parent,name) end
GameFontNormal, GameTooltipText=object("font"),object("font")
GameTooltip, UIParent, Minimap=object("tooltip"),object("frame"),object("map")
UIParent:SetSize(1280,720)
function fire(event,...)
    assert(Subscriptions[event],event)
    if event=="ENCOUNTER_START" then Pulled[select(2,...)]=true end
    local all={}
    for i,f in ipairs(Listeners[event]) do all[i]=f end
    for _,f in ipairs(all) do if f.scripts.OnEvent then f.scripts.OnEvent(f,event,...) end end
end
function click(button,mouse)
    assert(button.enabled and button.shown, "button disabled")
    button.scripts.OnClick(button,mouse or "LeftButton")
end
-- Shorthands for the panel's own controls.
function tab(key) click(F.ui.report.tabs[key]) end
-- The date of a guide with the doubt about it, on one line or on two. Neither may be cut.
function dated(p)
    local note=p.note.text or ""
    for _,t in ipairs({p.code,p.note}) do assert(F.kit.measure(t.text or "",12)<=t.w,t.text) end
    return p.code.text..(note~="" and "  ·  "..note or "")
end
function variant(key,i) click(F.ui.report.variants[key].items[i]) end
function wheel(frame,notches) frame.scripts.OnMouseWheel(frame,notches) end
-- A line made of words and icons, as it reads.
function words(line)
    local list={}
    for _,word in ipairs(line.words) do if word.shown and word.text~="" then list[#list+1]=word.text end end
    return table.concat(list," ")
end
-- The page of the evening's fights, one line for each row from top to bottom: an instance in
-- brackets, a boss with what became of it and a letter for each attempt (w wipe, k kill, x
-- unknown, in capitals when its report can be opened), the fold with its number, other fights.
function listed()
    local v,rows=F.pages.evening.frame,{}
    for _,b in ipairs(v.bosses) do
        if b.shown then
            local line=b.name.text.." "..words(b.outcome).." "..b.plus.text
            for _,m in ipairs(b.blocks) do
                local letter=m.shown and (m.fight.r.result or "x"):sub(1,1) or ""
                line=line..(m.shown and m.fight.index and letter:upper() or letter)
            end
            rows[#rows+1]={b.y,line}
        end
    end
    for _,b in ipairs(v.small) do
        if b.shown then
            local line="["..b.name.text.."]"
            rows[#rows+1]={b.y,line}
        end
    end
    table.sort(rows,function(a,b) return a[1]<b[1] end)
    for i,row in ipairs(rows) do rows[i]=row[2]:gsub("%s+$","") end
    return table.concat(rows,"\n")
end
-- The control of a listed fight, by its place in the list of the client.
function entry(index)
    local v=F.pages.evening.frame
    for _,b in ipairs(v.bosses) do
        for _,m in ipairs(b.shown and b.blocks or {}) do if m.shown and m.fight.index==index then return m end end
    end
    for _,b in ipairs(v.rows) do if b.shown and b.fight.index==index then return b end end
end
-- Opens it as a player does. An attempt is shown by the first click and opened by the next one.
function pick(index)
    local b=assert(entry(index),"fight not on the page")
    click(b)
    if b.fight and F.ui.view=="evening" then click(b) end
end
-- The colour and the sign of a mark, by the names the code has for them.
local probe
function marked(region,colours,signs)
    local K,out=F.kit,{}
    probe=probe or UIParent:CreateTexture()
    local function same(a,b) for i=1,3 do if math.abs(a[i]-b[i])>.001 then return false end end return true end
    for key in colours:gmatch("%S+") do
        K.tint(probe,key)
        if same(probe.vertex,region.vertex or region.fill) then out[#out+1]=key break end
    end
    for name in (signs or ""):gmatch("%S+") do
        K.reglyph(probe,name)
        if same(probe.uv,region.uv) then out[#out+1]=name break end
    end
    return table.concat(out," ")
end
-- The page in place of a report as it reads: its sign, the title and what is said about it, the
-- buttons below, and the three items of the bottom row, each with its button. "!" is a button
-- that is off.
function started()
    local v,lines=F.sections.Start.frame,{}
    assert(v:IsVisible(),"the start page is not open")
    local function label(b) return b.caption.text..(b.enabled and "" or "!") end
    local sign=v.sign.shown and marked(v.sign,"gold green muted","swords alert refresh help check ban pause") or marked(v.point,"gold green").." dot"
    lines[1]="("..sign..")"
    for _,text in ipairs({v.caption,v.note,v.more,v.last}) do if text.shown and text.text~="" then lines[#lines+1]=text.text:gsub("\n","") end end
    local row={}
    for _,b in ipairs(v.order) do if b.shown then row[#row+1]=label(b) end end
    lines[#lines+1]="> "..table.concat(row," / ")
    for _,c in ipairs(v.checks) do lines[#lines+1]=c.title.text..": "..c.value.text..(c.fix.shown and " > "..label(c.fix) or "") end
    return table.concat(lines,"\n")
end
-- Presses every button in a frame that a player can press and tells where each one led: a popover,
-- the sample, a page, the tab of a report, or "-" for the page without one. "again" brings the
-- state back before each.
function press(page,again)
    local function on(b)
        if not (b.scripts.OnClick and b.enabled and b.mouseEnabled~=false and b:IsVisible()) then return false end
        while b and b~=page do b=b.parent end
        return b~=nil
    end
    again()
    local list,out={},{}
    for _,b in ipairs(UIObjects) do if on(b) then list[#list+1]=b end end
    for i,b in ipairs(list) do
        again()
        assert(on(b),"the state did not come back")
        local name=b.caption and b.caption.text or ""
        if name=="" then name=b.name and b.name.text or b.tip or "?" end
        b.scripts.OnClick(b,"LeftButton")
        local u=F.ui
        out[i]=name:gsub("\n.*","").." > "..(not (u.root and u.root.shown) and "closed" or u.menu or F.demo and "sample"
            or u.view~="report" and u.view or F.current and (F.current.preview or F.current).stats and F.tab or "-")
    end
    return table.concat(out,"\n")
end
-- Most scenarios are about somebody who knows the addon. Newcomer=true starts with an account
-- that has never seen it, and the window opens with the introduction.
-- The window closes itself when a boss is pulled. A scenario that watches it through a fight switches
-- that off (F.db.foldAway=false).
function setup()
    if not Newcomer and ForeverLensAccount==nil then ForeverLensAccount={seen=true} end
    fire("ADDON_LOADED","OtherAddon")
    assert(not F.db)
    fire("ADDON_LOADED","ForeverLens")
    fire("PLAYER_LOGIN")
    fire("PLAYER_ENTERING_WORLD")
    advance(7)
end
-- Only arrival tests install the optional group API. The raid is one the way the client describes
-- it: an offline member has no "online" and a word in place of the zone, the own row can be empty,
-- nobody is drawn who is far away or in another instance, a line comes back a moment after it was
-- sent and so does a word on the addon channel, and a change of place may come without any event.
-- "update" is a change with one. "mail" has every word the addon sent to the other clients.
function formRaid(mode, inside, size)
    local m={locations={"City",inside or "City","Road"},names={"First","Else-Realm","Third"},
        mine=3, posts={}, active=true, checks=0, offline={}, near={}, dead={}, echo=.3, mail={}, radio=.15}
    for i=4,size or 3 do m.names[i],m.locations[i]="Guest"..i,"City" end
    IsInRaid=function() return m.active end
    GetNumGroupMembers=function() return m.active and #m.names or 0 end
    UnitIsUnit=function(unit,who) assert(who=="player");return unit=="raid"..m.mine end
    UnitIsVisible=function(unit) local i=tonumber(unit:match("%d+")) return i==m.mine or m.near[i]==true end
    GetRaidRosterInfo=function(i)
        if Restriction or F.encounter then Violations=Violations+1 end
        m.checks=m.checks+1
        if m.offline[i] then return m.names[i],0,1,0,"Mage","MAGE","离线",nil,nil end
        return m.names[i],0,1,60,"Mage","MAGE",m.locations[i],true,m.dead[i]
    end
    C_ChatInfo.SendChatMessage=function(line,channel)
        assert(F.db.arrival=="raid" and channel=="RAID" and not Combat and not Held[5] and not F.db.hideNames)
        m.posts[#m.posts+1]=line
        if m.echo then C_Timer.After(m.echo,function() fire("CHAT_MSG_RAID",line,m.names[m.mine]) end) end
    end
    C_ChatInfo.SendAddonMessage=function(tag,text,channel)
        assert(tag=="ForeverLens" and channel=="RAID" and F.db.arrival~="off")
        m.mail[#m.mail+1]=text
        if m.radio then C_Timer.After(m.radio,function() fire("CHAT_MSG_ADDON",tag,text,channel,m.names[m.mine]) end) end
        return 0
    end
    function m.update(i,zone)
        m.locations[i]=zone
        fire("GROUP_ROSTER_UPDATE")
        advance(.2)
    end
    -- The own way through a loading screen. The roster learns of it a moment later.
    function m.enter(map,zone,seconds)
        fire("PLAYER_LEAVING_WORLD")
        advance(seconds or 3)
        m.near={}
        Zone,InstanceID=map and "raid" or "none",map or 0
        fire("PLAYER_ENTERING_WORLD",false,false)
        fire("ZONE_CHANGED_NEW_AREA")
        C_Timer.After(1,function() m.locations[m.mine]=zone end)
    end
    function m.wait(seconds) for _=1,seconds/5 do advance(5) end end
    -- How often one of these words was said to the player alone.
    function m.told(text)
        local n=0
        for _,line in ipairs(Chats) do if line:find(text,1,true) then n=n+1 end end
        return n
    end
    -- "private" without the mark is what versions before 1.7.0 saved for everybody.
    ForeverLensDB=mode and {arrival=mode,arrivalMoved=true} or nil
    setup()
    return m
end
-- Fictional players shared by the decoder tests, offline previews and layout checks.
function spiritExample()
    local names = GetLocale()=="zhCN" and "P,星落;P,海棠;P,云岫;P,晚风;P,秋水;P,青岚;"
        or "P,Star;P,Blaze;P,Fern;P,Leaf;P,Amber;P,Storm;"
    return "FLW1,3349,20:16:38,238,34,8,6;"..names..
        "B,1,22100,1,1,1,0;H,1,1389,0;"..
        "B,6,56200,3,1,4,1;H,2,2901,0;H,4,2365,1;H,5,1204,0;H,3,989,0;"..
        "B,12,98200,0,0,0,2;"..
        "B,18,139000,6,1,2,1;H,6,2408,0;H,3,1329,0;"..
        "B,21,150700,2,0,1,0;H,2,1845,0;"..
        "B,22,151300,4,1,1,0;H,4,1031,0;"..
        "B,26,201000,5,1,1,0;H,1,2405,0;"..
        "B,31,223400,1,1,2,0;H,1,2412,0;H,3,1308,0;END"
end
function session(sid,name,duration,size)
    Sessions[#Sessions+1]={sessionID=sid,name=(Pulled[name] and "(!) " or "")..name,durationSeconds=duration}
    if #Sessions>30 then table.remove(Sessions,1) end
    Data[sid],Details[sid]={},{}
    for _, meta in ipairs(F.metrics) do
        local k = meta.index
        local src = {}
        Data[sid][k] = {durationSeconds=duration,combatSources=src}
        Details[sid][k]={}
        for i=1,(k==9 and 3 or size) do
            local who,amount="A"..i,(size-i+1)*1000
            local row = {sourceGUID=who, name="Test"..i, classFilename="MAGE",isLocalPlayer=i==2,
                totalAmount=amount,amountPerSecond=amount/duration,specIconID=SECRET}
            if k==9 then
                row.deathRecapID=i
                row.deathTimeSeconds=60+i*2
                Recaps[i]={
                    {event="SPELL_DAMAGE",timestamp=100,spellId=1294728,spellName="Starfall",amount=90,overkill=10,
                        currentHP=80,sourceName="Eclipse "..({"Nub","Moss","Cauthon"})[i],sourceGUID="Creature-0-1-1-1-250000-0A",hideCaster=false},
                    {event="SPELL_HEAL",timestamp=99.2,spellName="Heal",amount=50,currentHP=30,sourceName="Test4"},
                    {event="SWING_DAMAGE",timestamp=95.3,amount=130,overkill=-1,currentHP=160,sourceName="Night Elf Ghoul "..({"Bubble","Flashs","Mcnugg"})[i],sourceGUID="Creature-0-1-1-1-1002-0B"},
                }
            end
            src[#src+1]=row
            Details[sid][k][who] = {combatSpells={
                {spellID=k==0 and 0 or 1294728,totalAmount=amount*.6},
                {spellID=123,totalAmount=amount*.4, isAvoidable=(k==8)}
            }}
        end
    end
end
-- A report such as the sample as a fight of the meter, with every amount times "factor". Its
-- recaps get numbers that no other fight uses.
function feed(sid,name,s,factor)
    Enum.DamageMeterType.EnemyDamageTaken=10
    session(sid,name,s.duration,0)
    local names=C_Spell.GetSpellName
    local known={}
    C_Spell.GetSpellName=function(id) return known[id] or names(id) end
    local function times(n) return math.floor(n*(factor or 1)+.5) end
    local function guid(row) return "Player-1-"..s.alias[row.person] end
    for _,meta in ipairs(F.metrics) do
        Data[sid][meta.index].combatSources={}
        for i,row in ipairs(s.stats[meta.key].rows) do
            local src={sourceGUID=guid(row),name=row.name,classFilename=row.class,isLocalPlayer=row.mine or nil}
            if meta.key=="Deaths" then
                src.deathRecapID,src.deathTimeSeconds=sid*100+i,row.time
                local events={top=row.top}
                for n,e in ipairs(row.entries) do
                    known[e.spell]=e.name
                    events[n]={event=e.melee and "SWING_DAMAGE" or e.amount and "SPELL_DAMAGE" or "SPELL_INSTAKILL",timestamp=1000-e.delta,spellId=not e.melee and e.spell or nil,
                        amount=e.amount,overkill=e.over or -1,currentHP=e.hp,sourceName=e.by and e.by..(n%2==0 and " Nub" or " Rog"),sourceGUID=e.by and "Creature-0-1-1-1-249787-0"..n%2}
                end
                Recaps[sid*100+i]=events
            else
                local spells,total={},0
                for n,e in ipairs(row.entries) do
                    known[e.spell]=e.name
                    spells[n]={spellID=e.spell==6603 and 0 or e.spell,totalAmount=times(e.amount),creatureName=e.enemyName}
                    total=total+times(e.amount)
                end
                src.totalAmount,src.amountPerSecond=total,total/s.duration
                Details[sid][meta.index][src.sourceGUID]={combatSpells=spells}
            end
            local list=Data[sid][meta.index].combatSources
            list[#list+1]=src
        end
    end
    Data[sid][10],Details[sid][10]={combatSources={}},{}
    for i,row in ipairs(s.stats.EnemyDamageTaken.rows) do
        local id=row.npc or (i==1 and 249787 or 250000+i)
        local who,hits,total=row.guid or "Creature-0-1-1-1-"..id.."-0A",{},0
        for n,e in ipairs(row.entries) do
            local amount=times(e.amount)
            hits[n],total={spellID=133,totalAmount=amount,combatSpellDetails={unitName=e.name,amount=amount,unitClassFilename=e.class}},total+amount
        end
        Data[sid][10].combatSources[i]={name=row.name,sourceGUID=who,sourceCreatureID=id,totalAmount=total,specIconID=row.icon}
        Details[sid][10][who]={combatSpells=hits}
    end
end
-- Whoever leaves the group can no longer be read, in every segment.
function leave(...)
    for _,who in ipairs({...}) do
        for _,metrics in pairs(Data) do
            for _,metric in pairs(metrics) do
                for _,src in ipairs(metric.combatSources) do
                    if rawequal(src.sourceGUID,who) then src.name,src.sourceGUID=SECRET,SECRET end
                end
            end
        end
    end
end
-- Named encounter helpers simulate a raid pull. World/PvP tests drive the
-- raw events directly, so the observed zone is always explicit there.
function raidSession(sid,duration,size)
    Zone,InstanceID="raid",2981
    session(sid,F.encounters[3341].name,duration,size)
end
function start(name,id)
    if Zone=="none" and InstanceID==0 then Zone,InstanceID="raid",2981 end
    Combat=true
    fire("PLAYER_REGEN_DISABLED")
    fire("ENCOUNTER_START",id or 3341,name,242,20)
end
function finish(name,success,id)
    fire("ENCOUNTER_END",id or 3341,name,242,20,success)
    Combat=false
    fire("PLAYER_REGEN_ENABLED")
end

-- Others in the group, who fight on when the player is dead. Squad[i]={combat=…,dead=…,away=…} is
-- everybody but the player. Somebody who is away can be asked about, but the client knows nothing.
-- A hunter who only plays dead is "dead" and "feigned".
function squad(size,raid)
    Squad,Dead={},false
    for i=1,size-1 do Squad[i]={} end
    local function member(unit)
        local kind,i=unit:match("^(%a+)(%d*)$")
        i=tonumber(i)
        if kind=="player" or raid and i==size then return {combat=Combat,dead=Dead} end
        return kind==(raid and "raid" or "party") and Squad[i] or nil
    end
    function IsInRaid() return raid or false end
    function IsInGroup() return true end
    function GetNumGroupMembers() return size end
    function UnitAffectingCombat(unit) local m=member(unit);return m and not m.away and m.combat or false end
    function UnitIsDeadOrGhost(unit) local m=member(unit);return m and m.dead or false end
    function UnitIsVisible(unit) local m=member(unit);return m~=nil and not m.away end
    function UnitIsFeignDeath(unit) local m=member(unit);return m and m.feigned or false end
    return Squad
end
-- The order in which the client tells of a boss fight (1.60.1), from logs and from what other addons
-- measured. The start comes some three seconds before the group is in combat and turns on the
-- encounter and the chat restriction. The end comes in combat or up to six seconds after it and
-- lifts them. Summoned dungeon bosses have no end: both stay on until the instance is left.
function engage(id,name,size)
    fire("ADDON_RESTRICTION_STATE_CHANGED",1,1);fire("ADDON_RESTRICTION_STATE_CHANGED",5,1)
    Held[1],Held[5],Underway=true,true,true
    fire("ENCOUNTER_START",id,name,size>5 and 242 or 1,size)
    advance(3);combat(true)
end
function combat(on)
    Combat=on
    for _,m in ipairs(Squad or {}) do m.combat=on and not m.dead end
    fire(on and "PLAYER_REGEN_DISABLED" or "PLAYER_REGEN_ENABLED")
end
function conclude(id,name,size,success)
    fire("ENCOUNTER_END",id,name,size>5 and 242 or 1,size,success)
    lift()
end
-- The lines in the chat about one boss, without the name of the addon.
function told(name)
    local list={}
    for _,line in ipairs(Chats) do if line:find(name.." · ",1,true) then list[#list+1]=line:gsub("^.-|r%s*","") end end
    return table.concat(list,"\n")
end
function lift()
    Held[1],Held[5],Underway=nil,nil,false
    fire("ADDON_RESTRICTION_STATE_CHANGED",1,0);fire("ADDON_RESTRICTION_STATE_CHANGED",5,0)
end

-- Opt-in player surface. By default combat hides mana and auras, and
-- asking for a restricted field fails the fixture even inside a pcall.
function manaSurface()
    local m={power=1200,max=5000,spirit=250,items={},cooldowns={},gear={},buffs={},class="PRIEST"}
    function UnitClassBase(unit) assert(unit=="player");return m.class end
    function UnitPowerMax(unit,kind) assert(unit=="player" and kind==0);return m.max end
    function UnitName(unit) assert(unit=="player");return "Caster" end
    function GetInventoryItemID(unit,slot) assert(unit=="player");return m.gear[slot] end
    C_Secrets={
        ShouldUnitPowerBeSecret=function(unit,kind) assert(unit=="player" and kind==0);return m.allowPower~=true end,
        ShouldUnitStatsBeSecret=function() return Combat or Restriction end,
        ShouldSpellAuraBeSecret=function() return (Combat or Restriction) and not m.allowBuffs end,
    }
    function UnitPower(unit,kind)
        assert(unit=="player" and kind==0)
        if not m.allowPower then poison() end
        return m.power
    end
    function UnitStat(unit,index)
        assert(unit=="player" and index==5)
        if Combat or Restriction then poison() end
        return 100,m.spirit
    end
    C_Item={GetItemCount=function(id,bank,uses,reagents,account)
        assert(not (bank or uses or reagents or account))
        return m.items[id] or 0
    end}
    C_Container={GetItemCooldown=function(id) return m.cooldowns[id] or 0,120,1 end}
    C_UnitAuras={GetPlayerAuraBySpellID=function(id)
        if C_Secrets.ShouldSpellAuraBeSecret(id) then poison() end
        return m.buffs[id]
    end}
    return m
end
function manaRow(id,report)
    for _,s in ipairs((report or F.personalMana.latest).rows) do if s.id==id then return s end end
end
function manaCast(id,guid) fire("UNIT_SPELLCAST_SUCCEEDED","player",guid or ("Cast-"..Clock),id) end
-- A pull of 178 seconds whose bar the client lets an addon read: potions merged with a cast, a
-- rune, four procs of which one brings nothing, two buffs, the ticks between them, and a death.
function manaPull(name)
    local m = manaSurface()
    m.allowPower,m.allowBuffs = true,true
    m.power,m.max = 9000,9000
    m.gear = {[1]=226947,[3]=226951,[5]=226945,[7]=226946,[6]=18327,[13]=18371}
    C_Spell.GetSpellPowerCost = function(id)
        return id==2061 and {{type=0,cost=300,minCost=300,costPerSec=0,costPercent=0,requiredAuraID=0}} or nil
    end
    fire("UNIT_STATS","player")
    start(name)
    local began,jobs = Clock,{}
    local function at(t,fn) jobs[#jobs+1] = {t=t,n=#jobs,fn=fn} end
    local function gain(n) m.power=m.power+n;fire("UNIT_POWER_UPDATE","player","MANA") end
    local function use(t,id,n) at(t,function() manaCast(id);if n then gain(n) end end) end
    for _,t in ipairs({37,162.5}) do
        at(t-.5,function() fire("UNIT_SPELLCAST_SENT","player","target","heal"..t,2061) end)
        at(t,function() manaCast(2061,"heal"..t) end)
        use(t,17531,1080)
    end
    use(83.5,27869,1050)
    for t,n in pairs({[19.5]=200,[50.5]=200,[73.5]=200,[132.5]=false}) do use(t,450554,n) end
    for _,buff in ipairs({{23684,60,15},{29166,77,20}}) do
        local id,first,length = buff[1],buff[2],buff[3]
        at(first,function()
            m.buffs[id]={spellId=id,duration=length,expirationTime=Clock+length};fire("UNIT_AURA","player")
        end)
        at(first+length,function() m.buffs[id]=nil;fire("UNIT_AURA","player") end)
    end
    -- Every second tick is regeneration. The other seconds pay for a cast.
    local plain,dragon = 0,0
    for t=2,170,2 do
        local n
        if t>76 and t<97 then n=184
        elseif t>60 and t<75 then dragon=dragon+1;n=dragon<7 and 39 or 38
        else plain=plain+1;n=plain<=62 and 23 or 22 end
        at(t+(t==60 and -.25 or .75),function() gain(n) end)
    end
    local extra = {[19]=200,[37]=1080,[50]=200,[73]=200,[83]=1050,[162]=1080}
    for t=1,171 do
        if t~=37 and t~=162 then at(t,function()
            local level = 9000-78.75*t
            for s,n in pairs(extra) do if s<t then level=level+n end end
            for s=62,t-1,2 do if s<75 then level=level+39 end end
            for s=78,t-1,2 do if s<97 then level=level+184 end end
            level=math.floor(level)
            if level<m.power then m.power=level;fire("UNIT_POWER_UPDATE","player","MANA") end
        end) end
    end
    at(171,function() fire("PLAYER_DEAD") end)
    table.sort(jobs,function(a,b) if a.t~=b.t then return a.t<b.t end return a.n<b.n end)
    for _,job in ipairs(jobs) do advance(began+job.t-Clock);job.fn() end
    advance(began+178-Clock)
    return m
end
