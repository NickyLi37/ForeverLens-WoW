-- Small WoW surface for testing the real TOC and UI outside the client.
-- The shapes follow what the Forever client was seen to write (1.60.1): boss
-- fights are named "(!) Boss", the list keeps 30 segments, a recap lists the
-- newest event first with the health before it and an extra word behind each
-- creature's name, falls and lava have no spell, and members who left the group
-- become unreadable.
UIObjects, Chats, Subscriptions, Queued = {}, {}, {}, {}
Clock, Combat, Restriction, Logging, LogWrites, ApiCalls, Violations = 200, false, false, false, {}, 0, 0
Zone, InstanceID, Advanced, WallClock = "none", 0, "1", "21:42"
Sessions, Data, Details, Recaps, Available, Pulled = {}, {}, {}, {}, true, {}
ACTION_ENVIRONMENTAL_DAMAGE_FALLING, ACTION_ENVIRONMENTAL_DAMAGE_LAVA = "Falling", "Lava"
Enum = {DamageMeterType={DamageDone=0,HealingDone=2,Absorbs=4,Interrupts=5,Dispels=6,DamageTaken=7,AvoidableDamageTaken=8,Deaths=9},
    AddOnRestrictionType={Combat=1,Encounter=2}}
WOW_PROJECT_CAMELOT = 18
UISpecialFrames, SlashCmdList = {}, {}
DisabledAddOns, LoadedAddOns = {}, {}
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
function InCombatLockdown() return Combat end
function UnitAffectingCombat() return Combat end
function IsEncounterInProgress() return false end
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
C_CVar = {GetCVar=function(key) assert(key=="advancedCombatLogging"); return Advanced end,
    SetCVar=function(key,value) assert(key=="advancedCombatLogging" and not Combat); Advanced=value; return true end}
-- Reading the state has no quota. The running file keeps the format it was started with.
C_ChatInfo = {IsLoggingCombat=function() return Logging, Logging and LogFormat=="1" end}
C_RestrictedActions = {IsAddOnRestrictionActive=function() return Restriction end}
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
        total = total+1; assert(total<100, "timer loop")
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
    if Combat or Restriction or F.encounter then Violations=Violations+1; error("in combat") end
end
C_DamageMeter = {
    IsDamageMeterAvailable=function() checkApi(); return Available, "Unavailable" end,
    -- The one call that stays readable in combat.
    GetAvailableCombatSessions=function() return Sessions end,
    GetCombatSessionFromID=function(sid,k)
        checkApi()
        if BrokenMetric==k then error("read failed") end
        return Data[sid] and Data[sid][k]
    end,
    GetCombatSessionSourceFromID=function(sid,k,g,c)
        checkApi()
        return Details[sid] and Details[sid][k] and Details[sid][k][g]
    end,
}
C_Spell = {GetSpellName=function(id)
    return id==1294728 and "星辰坠落" or "Spell " .. id
end, GetSpellTexture=function(id) return 12000+id end}
C_DeathRecap = {
    GetRecapEvents=function(r) checkApi();return Recaps[r] end,
    GetRecapMaxHealth=function() checkApi();return 400 end,
}

local obj = {}
local function object(kind, parent, name, strata)
    local t = setmetatable({kind=kind, parent=parent, scripts={}, shown=true, enabled=true,
        nameID=name, layer=strata, scale=1, w=0,h=0,x=0,y=0, id=#UIObjects+1}, {__index=obj})
    if name then _G[name]=t end
    UIObjects[#UIObjects+1]=t
    return t
end
function obj:RegisterEvent(e) Subscriptions[e] = self end
function obj:RegisterUnitEvent(e,unit)
    assert(e:match("^UNIT_") and unit=="player")
    Subscriptions[e]=self
end
function obj:UnregisterEvent(e) if Subscriptions[e]==self then Subscriptions[e]=nil end end
function obj:SetScript(k,fn) self.scripts[k]=fn end
function obj:Show() self.shown=true end
function obj:Hide() self.shown=false; if self.scripts.OnHide then self.scripts.OnHide(self) end end
function obj:SetShown(shown)
    if self.shown and not shown and self.scripts.OnHide then self.scripts.OnHide(self) end
    self.shown=shown
end
function obj:IsShown() return self.shown end
function obj:IsVisible() return self.shown and (not self.parent or self.parent:IsVisible()) end
function obj:SetSize(w,h) self.w,self.h=w,h end
function obj:SetScale(s) self.scale=s end
function obj:GetScale() return self.scale end
function obj:SetWidth(w) self.w=w end
function obj:SetHeight(h) self.h=h end
function obj:GetWidth() return self.w end
function obj:GetHeight() return self.h end
function obj:GetCenter() return self.w/2,self.h/2 end
function obj:GetFrameLevel() return self.level or 1 end
function obj:SetFrameLevel(level) self.level=level end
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
function obj:SetFocus() self.focused=true end
function obj:ClearFocus() self.focused=false end
function obj:SetMultiLine(value) self.multiline=value end
function obj:HighlightText() self.selected=self.text end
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
    "EnableMouseWheel","ClearAllPoints","RegisterForClicks",
    "StartMoving","StopMovingOrSizing","AddLine"}) do obj[method]=function() end end
function CreateFrame(kind,name,parent) return object(kind,parent,name) end
GameFontNormal, GameTooltipText=object("font"),object("font")
GameTooltip, UIParent, Minimap=object("tooltip"),object("frame"),object("map")
UIParent:SetSize(1280,720)
function fire(event,...)
    local f=assert(Subscriptions[event],event)
    if event=="ENCOUNTER_START" then Pulled[select(2,...)]=true end
    f.scripts.OnEvent(f,event,...)
end
function click(button,mouse)
    assert(button.enabled and button.shown, "button disabled")
    button.scripts.OnClick(button,mouse or "LeftButton")
end
-- Shorthands for the panel's own controls.
function tab(key) click(F.ui.report.tabs[key]) end
function variant(key,i) click(F.ui.report.variants[key].items[i]) end
function wheel(frame,notches) frame.scripts.OnMouseWheel(frame,notches) end
function setup()
    fire("ADDON_LOADED","OtherAddon")
    assert(not F.db)
    fire("ADDON_LOADED","ForeverLens")
    fire("PLAYER_LOGIN")
    fire("PLAYER_ENTERING_WORLD")
    advance(7)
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
function start(name)
    Combat=true
    fire("PLAYER_REGEN_DISABLED")
    fire("ENCOUNTER_START",3341,name,242,20)
end
function finish(name,success)
    fire("ENCOUNTER_END",3341,name,242,20,success)
    Combat=false
    fire("PLAYER_REGEN_ENABLED")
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
