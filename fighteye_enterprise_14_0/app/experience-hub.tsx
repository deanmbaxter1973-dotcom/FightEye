"use client";

import AppIcon,{type IconName} from "./app-icon";
import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";

export type ToolItem={id:string;label:string;icon:string;hub:string;description:string};
export type HubItem={id:string;label:string;icon:ReactNode;description:string};
type TodayWindow="Now"|"Today"|"This week";

const hubNames:Record<string,string>={athletes:"Athletes",coaching:"Coaching",events:"Events",live:"Live",club:"Club",manage:"Manage"};

const hubIcons:Record<string,IconName>={athletes:"athletes",coaching:"coaching",events:"events",live:"live",club:"club",manage:"manage"};
const commonTools:Record<string,string[]>={athletes:["profiles","athletes","rankings","progressTracking","training","matchups"],coaching:["coaching","analysis","classPlanner","drillLibrary","liveSessionCommand","sessionRegister"],events:["competitions","entryPlanner","eventPack","eventLaunch","teamItinerary","resultsCentre"],live:["liveSchedule","competitionDay","coachClashes","coachCommand","ringsideWelfare"],club:["clubManager","clubMission","financeControl","equipmentInventory","costSharing"],manage:["consent","processing","incidentLog","permissions","operations"]};

export function ToolHub({hub,tools,favourites,onOpen,onToggleFavourite}:{hub:string;tools:ToolItem[];favourites:string[];onOpen:(id:string)=>void;onToggleFavourite:(id:string)=>void}){
 const [query,setQuery]=useState("");
 const visible=tools.filter(tool=>tool.hub===hub&&[tool.label,tool.description].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
 const preferred=commonTools[hub]||[];
 const main=visible.filter(tool=>preferred.includes(tool.id)||favourites.includes(tool.id)).sort((a,b)=>(preferred.indexOf(a.id)+1||99)-(preferred.indexOf(b.id)+1||99));
 const other=visible.filter(tool=>!main.includes(tool));
 const tile=(tool:ToolItem)=><article className="hubTool" key={tool.id}><button className="hubToolOpen" onClick={()=>onOpen(tool.id)}><i><AppIcon name={hubIcons[tool.hub]||"grid"}/></i><span><b>{tool.label}</b><small>{tool.description}</small></span><AppIcon name="chevron"/></button><button className={favourites.includes(tool.id)?"hubFavourite active":"hubFavourite"} aria-pressed={favourites.includes(tool.id)} aria-label={(favourites.includes(tool.id)?"Remove ":"Add ")+tool.label+" favourite"} onClick={()=>onToggleFavourite(tool.id)}><AppIcon name="star"/></button></article>;
 return <div className="experienceHub clarity-hub"><section className="hubIntro"><div><h2>{hubNames[hub]||"FightEye"} tools</h2><p>Find the workspace you need.</p></div><label className="hub-search"><AppIcon name="search"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search tools" aria-label={`Search ${hubNames[hub]||hub} tools`}/></label></section>{main.length>0&&<><h3>{query?"Matching tools":"Quick access & favourites"}</h3><section className="hubToolGrid">{main.map(tile)}</section></>}{other.length>0&&<><h3>{query?"More matches":"All other tools"}</h3><section className="hubToolGrid">{other.map(tile)}</section></>}{!visible.length&&<p role="status">No matching tools.</p>}</div>
}

export function SmartHome({tools,hubs,favourites,recents,onOpen,onOpenHub,onSearch,onToggleFavourite}:{tools:ToolItem[];hubs:HubItem[];favourites:string[];recents:string[];onOpen:(id:string)=>void;onOpenHub:(id:string)=>void;onSearch:()=>void;onToggleFavourite:(id:string)=>void}){
 const shortcuts=[...favourites,...recents].filter((id,index,list)=>list.indexOf(id)===index).map(id=>tools.find(tool=>tool.id===id)).filter(Boolean).slice(0,4) as ToolItem[];
 return <div className="smartHome"><section className="homeCommand"><div><span className="badge green">READY</span><h2>Your next action,<br/><em>without the searching.</em></h2><p>Open a hub or find any FightEye tool by name.</p></div><button onClick={onSearch}><i>⌕</i><span><b>Find anything</b><small>Athletes, events, coaching and club tools</small></span><kbd>⌘ K</kbd></button></section><section className="homeHubs" aria-label="FightEye hubs">{hubs.filter(hub=>hub.id!=="overview").map(hub=><button key={hub.id} onClick={()=>onOpenHub(hub.id)}><i>{hub.icon}</i><span><b>{hub.label}</b><small>{hub.description}</small></span><em>→</em></button>)}</section><section className="homePriority"><article><span className="priorityFlag">NEXT TEAM CALL</span><div><small>Hungarian World Cup · Point fighting</small><h3>Charlie Baxter</h3><p>Area 3 · adjusted call 14:31</p></div><button onClick={()=>onOpen("liveSchedule")}>Open fight tracker →</button></article><aside><div><span className="eyebrow">QUICK ACCESS</span><button onClick={onSearch}>Edit shortcuts</button></div>{shortcuts.length?shortcuts.map(tool=><div className="quickTool" key={tool.id}><button onClick={()=>onOpen(tool.id)}><i>{tool.icon}</i><span><b>{tool.label}</b><small>{hubNames[tool.hub]}</small></span></button><button className={favourites.includes(tool.id)?"active":""} aria-label={(favourites.includes(tool.id)?"Remove ":"Add ")+tool.label+" favourite"} onClick={()=>onToggleFavourite(tool.id)}>★</button></div>):<button className="emptyShortcut" onClick={onSearch}>Choose favourite tools</button>}</aside></section></div>
}

const todayActions:{id:string;window:TodayWindow;tone:string;title:string;detail:string;target:string;action:string}[]=[
 {id:"call",window:"Now",tone:"urgent",title:"Confirm Charlie’s fight readiness",detail:"Hungarian World Cup · Area 3 · adjusted call 14:31",target:"liveSchedule",action:"Open live tracker"},
 {id:"entries",window:"Today",tone:"gold",title:"Review 2 competition entries",detail:"Eligibility and registration details need checking",target:"entryPlanner",action:"Review entries"},
 {id:"handover",window:"Today",tone:"care",title:"Complete welfare handover",detail:"One open athlete handover needs acknowledgement",target:"welfareHandover",action:"Open handover"},
 {id:"session",window:"This week",tone:"blue",title:"Finish Monday’s class plan",detail:"Add the final drill and assign the coaching team",target:"classPlanner",action:"Continue plan"},
];

export function TodayBoard({onOpen}:{onOpen:(id:string)=>void}){
 const[window,setWindow]=useState<TodayWindow>("Today");const order:TodayWindow[]=["Now","Today","This week"];const visible=todayActions.filter(item=>order.indexOf(item.window)<=order.indexOf(window));
 return <section className="todayBoard"><div className="todayHead"><div><h2>What needs attention</h2></div><div role="group" aria-label="Action timeframe">{order.map(item=><button key={item} className={window===item?"active":""} onClick={()=>setWindow(item)}>{item}</button>)}</div></div><div className="todayList">{visible.map((item,index)=><article key={item.id}><i className={item.tone}>{index+1}</i><span><small>{item.window.toUpperCase()}</small><b>{item.title}</b><p>{item.detail}</p></span><button onClick={()=>onOpen(item.target)}>{item.action}<em>→</em></button></article>)}</div></section>
}

export function ToolContextBar({hub,tool,favourite,onBack,onFind,onToggleFavourite}:{hub:string;tool:string;favourite:boolean;onBack:()=>void;onFind:()=>void;onToggleFavourite:()=>void}){
 return <nav className="toolContext" aria-label="Current tool"><button className="contextBack" onClick={onBack}>← <span>Back to {hubNames[hub]||"FightEye"}</span></button><span><small>{hubNames[hub]}</small><b>{tool}</b></span><div><button onClick={onFind} aria-label="Find another tool">⌕ <span>Find</span></button><button className={favourite?"active":""} onClick={onToggleFavourite} aria-label={(favourite?"Remove ":"Add ")+tool+" favourite"}>★</button></div></nav>
}

export function QuickActionSheet({open,onClose,onAction}:{open:boolean;onClose:()=>void;onAction:(action:string)=>void}){
 useEffect(()=>{if(!open)return;const close=(event:KeyboardEvent)=>{if(event.key==="Escape")onClose()};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[open,onClose]);
 if(!open)return null;const actions=[{id:"athlete",icon:"◎",title:"Add athlete",detail:"Create a club athlete record"},{id:"competition",icon:"◇",title:"Add competition",detail:"Create an event record"},{id:"video",icon:"▶",title:"Upload fight video",detail:"Store footage for review"},{id:"liveSessionCommand",icon:"◷",title:"Run coaching session",detail:"Start the class command screen"},{id:"liveSchedule",icon:"●",title:"Open fight tracker",detail:"Go straight to live operations"},{id:"sessionRegister",icon:"✓",title:"Take attendance",detail:"Open the session register"}];
 return <div className="quickBackdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><section className="quickSheet" role="dialog" aria-modal="true" aria-label="Quick actions"><header><div><h2>Quick actions</h2></div><button onClick={onClose} aria-label="Close quick actions">×</button></header><div>{actions.map(action=><button key={action.id} onClick={()=>onAction(action.id)}><i>{action.icon}</i><span><b>{action.title}</b><small>{action.detail}</small></span><em>→</em></button>)}</div></section></div>
}

export function ToolFinder({open,tools,favourites,onClose,onOpen,onToggleFavourite}:{open:boolean;tools:ToolItem[];favourites:string[];onClose:()=>void;onOpen:(id:string)=>void;onToggleFavourite:(id:string)=>void}){
 const[query,setQuery]=useState("");const input=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(!open)return;requestAnimationFrame(()=>input.current?.focus());const close=(event:KeyboardEvent)=>{if(event.key==="Escape")onClose()};window.addEventListener("keydown",close);return()=>window.removeEventListener("keydown",close)},[open,onClose]);
 const results=useMemo(()=>{const value=query.trim().toLowerCase();return tools.filter(tool=>!value||[tool.label,tool.description,hubNames[tool.hub]].join(" ").toLowerCase().includes(value))},[query,tools]);
 if(!open)return null;
 return <div className="finderBackdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose()}}><section className="toolFinder" role="dialog" aria-modal="true" aria-label="Find a FightEye tool"><label><i>⌕</i><input ref={input} value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search FightEye tools…"/><button onClick={onClose} aria-label="Close search">×</button></label><div className="finderResults">{results.map(tool=><article key={tool.id}><button onClick={()=>onOpen(tool.id)}><i>{tool.icon}</i><span><b>{tool.label}</b><small>{hubNames[tool.hub]} · {tool.description}</small></span><em>→</em></button><button className={favourites.includes(tool.id)?"active":""} aria-label={(favourites.includes(tool.id)?"Remove ":"Add ")+tool.label+" favourite"} onClick={()=>onToggleFavourite(tool.id)}>★</button></article>)}{!results.length&&<div className="finderEmpty"><i>⌕</i><b>No matching tools</b><span>Try a tool name or action.</span></div>}</div><footer><span><kbd>esc</kbd> close</span></footer></section></div>
}

export function MobileHubMenu({tools,hubs,recents,onOpen,onOpenHub,onSearch,onClose}:{tools:ToolItem[];hubs:HubItem[];recents:string[];onOpen:(id:string)=>void;onOpenHub:(id:string)=>void;onSearch:()=>void;onClose:()=>void}){
 const recentTools=recents.map(id=>tools.find(tool=>tool.id===id)).filter(Boolean).slice(0,4) as ToolItem[];
 return <><button className="mobileFind" onClick={onSearch}><i>⌕</i><span>Find anything in FightEye</span></button><div className="mobileHubGrid">{hubs.filter(hub=>hub.id!=="overview").map(hub=><button key={hub.id} onClick={()=>{onOpenHub(hub.id);onClose()}}><i>{hub.icon}</i><span><b>{hub.label}</b><small>{hub.description}</small></span></button>)}</div>{recentTools.length>0&&<div className="mobileRecent"><span>RECENT</span>{recentTools.map(tool=><button key={tool.id} onClick={()=>{onOpen(tool.id);onClose()}}><i>{tool.icon}</i>{tool.label}<em>→</em></button>)}</div>}</>
}
