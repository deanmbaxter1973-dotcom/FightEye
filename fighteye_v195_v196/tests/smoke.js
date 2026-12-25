const fs=require('fs');const path=require('path');const assert=require('assert');const vm=require('vm');const root=path.join(__dirname,'..');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');const app=fs.readFileSync(path.join(root,'app.js'),'utf8');const data=fs.readFileSync(path.join(root,'data/events-api.json'),'utf8');const events=JSON.parse(data);
assert(html.includes('app.js'),'index references app.js');assert(app.includes('analyticsView'),'analytics view present');assert(app.includes('productionView'),'production view present');
assert(events.length>=25,'expanded event dataset present');assert.strictEqual(new Set(events.map(e=>e.id)).size,events.length,'event IDs unique');
for(const e of events){for(const k of ['id','name','org','start','end'])assert(e[k],`missing ${k}`);assert(e.start<=e.end,`invalid dates: ${e.id}`);if(e.source)assert(e.sourceUrl?.startsWith('https://'),`missing listing: ${e.id}`);}
assert(events.filter(e=>e.country==='United Kingdom').length>=15,'UK competition coverage');
assert.strictEqual(events.find(e=>e.id==='peterborough-series-3-2026').closing,'2026-10-25','Peterborough published closing date');
assert.strictEqual(events.find(e=>e.id==='wku-english-open-2027').start,'2027-01-30','WKU 2027 date');
assert(app.includes('seriesFilter'),'organiser filter present');
assert(app.includes('kindFilter'),'activity filter present');
assert(app.includes('refreshPublishedEvents();'),'weekly client refresh present');
assert(app.includes('Subscribe in Calendar')&&app.includes('ICLOUD_FEED'),'iCloud subscription action present');
assert.strictEqual(events.find(e=>e.id==='gb-grand-slam-2-2026').start,'2026-07-11','Crawley Grand Slam corrected');
assert.strictEqual(events.filter(e=>e.series==='GB Grand Slam').length,4,'four dated GB Grand Slams');
assert.strictEqual(events.find(e=>e.id==='ico-england-squad-oct-2026').access,'Open','ICO squad is open');
assert.strictEqual(events.find(e=>e.id==='kbgb-tatami-squad-nov-2026').access,'Eligibility to confirm','GB eligibility not assumed');
assert.strictEqual(events.find(e=>e.id==='bristol-open-2026').start,'2026-10-23','Bristol Open uses published date');
const store=new Map();
const context={window:{FIGHTEYE_EVENTS:events,FIGHTEYE_ATHLETES:[{id:'test-athlete',name:'Test Athlete',ranking:'Cadet',weight:'42 kg'}],addEventListener:()=>{},webkit:{messageHandlers:{fighteyeHealth:{postMessage:()=>{}}}}},document:{getElementById:()=>({}),querySelector:()=>null,querySelectorAll:()=>[]},localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)},URLSearchParams,navigator:{userAgent:'Mozilla/5.0 (iPhone) AppleWebKit Safari',standalone:false},URL,setTimeout:()=>1,clearTimeout:()=>{}};
vm.runInNewContext(app.replace('})();','globalThis.__events={athleteMatches,athleteCard,athletePortrait,bindAthleteDirectory,eventCard,timelineMonthNeighbours,timelineListedSummary,timelineMonthContext,timelineCompactEntry,openTimelineSeason,openTimelineMonth,timelineSeasonGroups,timelineSeasonView,timelineVisibleCards,timelineSearchWords,statusFor,eventsView,travelAmount,normaliseTravelBudget,travelPlanFor,readTravelPlans,travelBudgetTotal,updateTravelPlan,updateTravelTemplate,profileSnapshot,eventDates,eventLocation,eventDetailContent,travelChoices,travelSelection,travelView,openTravelForEvent,toggleSavedEvent,timelineScopeDefaults,timelineScopeCount,timelineQuickView,timelinePlanningSummary,openPlanningDestination,clearTimelineScope,timelineCalendarDays,adjacentTimelineMonth,timelineDayAgenda,readTimelinePlans,timelinePlannerRows,timelinePlannerDeadlines,timelinePlannerClashes,timelinePlannerShown,timelinePlannerReview,timelinePlannerReport,bind,timelineEventLinks,timelineComparison,timelineChangeGroups,eventDeadlineCalendarText,timelineQuickRange,savedTimelineConflicts,shareTimelineUrl,readSharedTimeline,timelineMatches,timelineSelection,eventCalendarText,timelineMonthGroups,timelineEntryLabel,ukTimelineDay,timelinePreferences,readTimelinePreferences,saveTimelinePreferences,settingsView,clubView,passportView,nav,moreView,header,registrationOpen,calendarText,installGuide,sportdataId,parseSportdataLink,buildSportdataEvent,competitionSchedule,filterFightDayBouts,fightResultsSummary,fightResultsReport,priorityFightBouts,fightDayBriefing,saveStore,events,shiftBoutTime,markBoutChecked,fightDayGroup,boutCheckText,clubWebsite,parseHealthWeightXML,receiveHealthResult,validateWeightBackup,visibleWeights,weightText,state};})();'),context);
const official='https://www.sportdata.org/kickboxing/sportsid/veranstaltung_info_main.php?vernr=2488';
const timetable='https://www.sportdata.org/setglinc/dtm/dtm_timetable.php?eventid=2488&system=kickboxing';
assert.strictEqual(context.__events.parseSportdataLink(official).id,'2488','official event URL accepted');
assert.strictEqual(context.__events.parseSportdataLink(timetable).id,'2488','official timetable URL accepted');
assert.strictEqual(context.__events.parseSportdataLink('https://www.sportdata.org.evil.example/kickboxing/event?vernr=2488'),null,'lookalike host rejected');
assert.strictEqual(context.__events.parseSportdataLink('https://www.sportdata.org/setglinc/dtm/dtm_timetable.php?eventid=2488&system=karate'),null,'other sport rejected');
assert.strictEqual(context.__events.buildSportdataEvent(timetable,'Test Open','2027-04-03','2027-04-04').id,'sportdata-manual-2488','new event created');
assert.throws(()=>context.__events.buildSportdataEvent(official,'Test Open','2027-04-04','2027-04-03'),'reverse dates rejected');
assert(context.__events.clubView().includes('id="addSportdataEvent"'),'Sportdata add form visible');
const custom=context.__events.buildSportdataEvent(timetable,'Test Open','2027-04-03','2027-04-04');
context.__events.state.adminEvents.push(custom);context.__events.events.push(custom);
context.__events.state.competitionEventId=custom.id;
assert(context.__events.clubView().includes('id="editSportdataEvent"'),'added event can be edited');
assert(context.__events.clubView().includes('id="watchClubRoster"'),'club roster watch action visible');
assert(context.__events.clubView().includes('id="exportFightDay"'),'fight day export action visible');
assert(context.__events.clubView().includes('id="fightDayDate"'),'fight day date filter visible');
assert(context.__events.clubView().includes('id="fightDayArea"'),'fight day area filter visible');
assert(context.__events.clubView().includes('id="selectAllEventFighters"'),'bulk fighter selection visible');
const sampleBouts=[{date:'2027-04-03',area:'Tatami 1',athleteId:'test-athlete'},{date:'2027-04-04',area:'Tatami 2',athleteId:'test-athlete'}];
assert.strictEqual(context.__events.filterFightDayBouts(sampleBouts,'2027-04-03','','','Test Club').length,1,'date filter selects one day');
assert.strictEqual(context.__events.filterFightDayBouts(sampleBouts,'','Tatami 2','','Test Club').length,1,'area filter selects one ring');
assert.strictEqual(context.__events.filterFightDayBouts(sampleBouts,'2027-04-03','Tatami 2','','Test Club').length,0,'date and ring combine');
assert.strictEqual(context.__events.filterFightDayBouts([...sampleBouts,{date:'2027-04-03',area:'Tatami 1',athleteId:'other'}],'2027-04-03','','','Test Club','test-athlete').length,1,'fighter filter combines with day');
const results=context.__events.fightResultsSummary([{athleteId:'test-athlete',result:'Win'},{athleteId:'test-athlete',result:'Loss'},{athleteId:'test-athlete',result:''}],['test-athlete']);
assert.strictEqual(results[0].wins,1,'win counted once');assert.strictEqual(results[0].losses,1,'loss counted once');assert.strictEqual(results[0].pending,1,'pending fight counted');
assert(context.__events.fightResultsReport(custom,{name:'Test Club'},results,Date.parse('2027-04-03T10:00:00Z')).includes('1 wins, 1 losses'),'results report includes fighter totals');
assert(app.includes('id="fightDayAthlete"')&&app.includes('id="downloadResultsReport"'),'fighter filter and report controls present');
const now=Date.parse('2027-04-03T10:00:00Z'),queueBouts=[
 {date:'2027-04-03',time:'10:15',startAt:now+15*60000,status:'Scheduled',athleteId:'test-athlete',area:'Tatami 2'},
 {date:'2027-04-03',time:'',status:'Called to ring',athleteId:'test-athlete',area:'Tatami 1'},
 {date:'2027-04-03',time:'09:45',startAt:now-15*60000,status:'In progress',athleteId:'test-athlete'},
 {date:'2027-04-03',time:'10:05',startAt:now+5*60000,status:'Finished',athleteId:'test-athlete'}];
assert.strictEqual(context.__events.priorityFightBouts(queueBouts,now).length,3,'finished fight omitted from queue');
assert.strictEqual(context.__events.priorityFightBouts(queueBouts,now)[0].status,'In progress','live fight prioritised');
assert.strictEqual(context.__events.priorityFightBouts(queueBouts,now)[1].status,'Called to ring','called fight follows live');
const brief=context.__events.fightDayBriefing(custom,{name:'Test Club',memberIds:['test-athlete']},{fighterIds:['test-athlete'],checkIns:{'test-athlete':'Ready'}},queueBouts.slice(0,2),'2027-04-03','Tatami 1',now);
assert(brief.includes('Test Athlete: Ready'),'check-in appears in briefing');
assert(brief.includes('View: 2027-04-03 · Tatami 1'),'briefing describes filters');
context.__events.state.competitionPlans[`${context.__events.state.selectedGroup}:${custom.id}`]={fighterIds:['test-athlete'],bouts:[]};
assert(context.__events.clubView().includes('data-fighter-checkin'),'fighter check-in controls visible');
assert(context.__events.clubView().includes('id="downloadFightBriefing"'),'briefing download visible');


context.__events.saveStore();
assert.strictEqual(JSON.parse(store.get('fighteye-v192')).competitionEventId,custom.id,'selected event persists');

assert.strictEqual(context.__events.statusFor({start:'2099-01-01',end:'2099-01-02',closing:null}),'Date confirmed • entry TBC');
// v295: core features remain visible or available through accessible disclosures.
const presentation=context.__events;
const snapshot={eventPeriod:presentation.state.eventPeriod,eventLayout:presentation.state.eventLayout,
  filter:presentation.state.filter,sourceFilter:presentation.state.sourceFilter,seriesFilter:presentation.state.seriesFilter,kindFilter:presentation.state.kindFilter,countryFilter:presentation.state.countryFilter};
Object.assign(presentation.state,{eventPeriod:'all',eventLayout:'cards',filter:'All',sourceFilter:'All sources',seriesFilter:'All organisers',kindFilter:'All activities',countryFilter:''});
const redesign= presentation.eventsView();
for(const id of ['search','filter','sourceFilter','seriesFilter','kindFilter','countryFilter','timelineMonth','timelineLayout','timelineFrom','timelineTo','exportTimelineCalendar','exportTimelineReminders','timelineShareLink','timelinePrevious','timelineNext']) {
  assert(redesign.includes('id="'+id+'"'),'redesign retains '+id);
}
assert(redesign.indexOf('id="timelineTrack"')<redesign.indexOf('id="exportTimelineCalendar"'),'competition cards precede export controls');
assert(redesign.includes('Swipe to explore'),'swipe assistance visible');
assert(redesign.includes('data-disclosure-key="event-filters"'),'advanced filters reachable');
assert(redesign.includes('data-disclosure-key="timeline-dates"'),'date controls reachable');
assert(redesign.includes('data-disclosure-key="timeline-exports"'),'exports and reminders reachable');
presentation.state.disclosures.add('event-filters');
assert(presentation.eventsView().includes('data-disclosure-key="event-filters" open'),'filter disclosure retains its open state');
presentation.state.disclosures.delete('event-filters');
for(const route of ['events','club','passport','travel','more','settings']) assert(presentation.nav().includes('data-tab="'+route+'"'),'navigation retains '+route);
for(const route of ['analytics','rankings','replay','parent','sync','integrations','admin','backend','production']) assert(presentation.moreView().includes('data-tab="'+route+'"'),'specialist module retained: '+route);
assert(presentation.nav().includes('<svg'),'clear navigation icons included');
assert(presentation.header().includes('assets/icon-192.png'),'existing brand image retained');
Object.assign(presentation.state,snapshot);
console.log('Phase 295 checks passed: calendar first, filters, exports and complete navigation retained.');
assert(context.__events.eventsView().includes('data-event-period="past"'),'past events tab present');
assert(context.__events.eventsView().includes('data-event-period="open"'),'registration tab present');
assert(context.__events.eventsView().includes('data-calendar='),'calendar action on event cards');
assert(!context.__events.eventsView().includes('Subscribe in Calendar'),'subscription moved off Events');
assert(context.__events.settingsView().includes('Subscribe in Calendar'),'subscription in Settings');
assert(context.__events.state.installGuideVisible,'first iPhone Safari visit shows installation guide');
assert(context.__events.installGuide().includes('Add to Home Screen'),'Safari installation steps shown');
assert(context.__events.settingsView().includes('Install on iPhone'),'instructions available later in Settings');
assert(context.__events.settingsView().includes('Apple Health privacy notice'),'Health privacy link in Settings');
assert(context.__events.nav().includes('data-tab="settings"'),'Settings in bottom navigation');
assert(context.__events.clubView().includes('Injury tracker'),'injury option in ClubOS');
assert(context.__events.clubView().includes('Live competition tracker'),'club competition tracker shown');
assert(context.__events.clubView().includes('Find a team or athlete')&&context.__events.clubView().includes('competitionWatchForm'),'team and athlete tracker available');
assert(context.__events.clubView().includes('Fight day')&&context.__events.clubView().includes('Due soon'),'fight day board visible');
assert(context.__events.clubView().includes('Match list ↗')&&context.__events.clubView().includes('Draws &amp; results ↗'),'Sportdata views linked');
const selectedEvent=context.__events.state.competitionEventId;
assert(selectedEvent,'Sportdata event selected');
const demoBout={id:'demo',athleteId:'test-athlete',date:'2026-10-19',time:'12:00',startAt:Date.parse('2026-10-19T12:00:00'),status:'Scheduled',changes:[]};
assert(context.__events.shiftBoutTime(demoBout,15,{start:'2026-10-19',end:'2026-10-20'}),'time shift succeeds');
assert.strictEqual(demoBout.time,'12:15','shifted time saved');
assert.strictEqual(demoBout.changes.length,1,'time adjustment logged');
context.__events.markBoutChecked(demoBout);
assert(context.__events.boutCheckText(demoBout).includes('reviewed'),'manual source check recorded');
assert.strictEqual(context.__events.fightDayGroup({...demoBout,result:'Win'}),'finished','result moves fight to finished');
const competitionKey=`prestige-martial-arts:${selectedEvent}`;
context.__events.state.competitionPlans[competitionKey]={fighterIds:[],bouts:[],watched:[{id:'watch-1',team:'Prestige Martial Arts',athlete:'Charlie Baxter'},{id:'watch-2',team:'Other Team',athlete:'Jane'}]};
context.__events.state.competitionSearch='Charlie';
assert(context.__events.clubView().includes('Charlie Baxter')&&!context.__events.clubView().includes('data-remove-watch="watch-2"'),'tracked athlete search filters by name');
context.__events.state.competitionSearch='';
context.__events.state.competitionPlans[competitionKey]={fighterIds:['test-athlete'],bouts:[{id:'b1',athleteId:'test-athlete',date:'2026-10-11',time:'14:00',area:'Tatami 3',category:'OC -42 kg PF',phase:'Final',opponent:'Opponent',result:'Win'}]};
context.__events.state.fightView='all';
assert(context.__events.clubView().includes('Tatami 3')&&context.__events.clubView().includes('data-bout-result="b1"'),'fighter fight schedule and result controls shown');
context.__events.state.fightView='active';
assert.strictEqual(context.__events.sportdataId({sourceUrl:'https://evil.example/kickboxing/?vernr=123'}),'','untrusted Sportdata host rejected');
delete context.__events.state.competitionPlans[competitionKey];
assert(context.__events.clubView().includes('data-injury-athlete="test-athlete"'),'injury action on club athlete card');
assert(context.__events.passportView().includes('data-injury-athlete="test-athlete"'),'injury action on Passport card');
assert(context.__events.passportView().includes('athlete-affiliations'),'club and nationality marks on Passport');
context.__events.state.clubForm='injury';context.__events.state.injuryAthleteId='test-athlete';
assert(context.__events.passportView().includes('Private injury tracker'),'selected athlete opens private tracker inline');
context.__events.state.injuryKey={};
assert(context.__events.passportView().includes('name="severity"'),'injury severity field present');
assert(context.__events.passportView().includes('name="treatment"'),'treatment field present');
assert(context.__events.passportView().includes('name="duration"'),'expected injury length field present');
context.__events.state.clubForm='';context.__events.state.injuryAthleteId='';context.__events.state.injuryKey=null;
assert(context.__events.clubView().includes('Edit club details'),'club title edit present');
assert(context.__events.clubView().includes('assets/prestige-martial-arts.webp'),'verified Prestige logo shown');
assert(context.__events.clubView().includes('Radford Road, Nottingham NG7 7AB'),'verified address shown');
assert(context.__events.clubView().includes('07533 713584')&&context.__events.clubView().includes('prestigemartialart@icloud.com'),'verified contacts shown');
assert(context.__events.passportView().includes('assets/prestige-martial-arts.webp'),'athlete affiliation shows club logo');
context.__events.state.groups[0].email='custom@example.org';
assert(context.__events.clubView().includes('custom@example.org'),'edited club contact overrides official listing');
delete context.__events.state.groups[0].email;
assert(context.__events.clubView().includes('data-edit-athlete="test-athlete"'),'athlete edit present');
context.__events.state.editAthlete='test-athlete';
assert(context.__events.clubView().includes('name="photo" type="file"'),'athlete photo upload present');
assert(context.__events.clubView().includes('name="emergencyPhone"'),'emergency contact editable');
assert(context.__events.clubView().includes('name="groups"'),'club membership editable');
assert(context.__events.passportView().includes('Edit profile'),'passport profile editing present');
assert(context.__events.clubView().includes('data-result-form="test-athlete"'),'annual record editor in ClubOS');
context.window.FIGHTEYE_ATHLETES[0].annualResults=[{year:2026,organisation:'WAKO',gold:2,silver:1,bronze:3}];
assert(context.__events.passportView().includes('2026 • WAKO'),'organisation and year shown in Passport');
assert(context.__events.passportView().includes('🥇 2 · 🥈 1 · 🥉 3'),'medal totals shown in Passport');
assert(context.__events.clubView().includes('data-weight-form="test-athlete"'),'manual weight entry in ClubOS');
assert(context.__events.clubView().includes('data-weight-range="30"'),'weight history ranges present');
assert(context.__events.clubView().includes('data-export-weight="test-athlete"'),'weight-only backup action present');
assert(context.__events.clubView().includes('data-import-weight="test-athlete"'),'weight backup restore present');
assert.strictEqual(context.__events.validateWeightBackup({schema:'fighteye-weight-v1',athlete:{name:'Test Athlete'},records:[{date:'2026-09-20',kg:43,source:'Manual'}]}).length,1,'valid weight backup accepted');
assert.throws(()=>context.__events.validateWeightBackup({schema:'fighteye-weight-v1',athlete:{name:'Test Athlete'},records:[{date:'2026-09-20',kg:43,source:'Manual'},{date:'2026-09-20',kg:44,source:'Manual'}]}),'duplicate backup dates rejected');
assert(context.__events.passportView().includes('data-health-import="test-athlete"'),'Health XML import in Passport');
assert(context.__events.passportView().includes('Connect Apple Health'),'native Health connection offered');
context.__events.receiveHealthResult({athleteId:'test-athlete',status:'syncing'});
assert(context.__events.passportView().includes('Syncing body mass'),'sync progress shown');
context.__events.receiveHealthResult({athleteId:'test-athlete',status:'synced',backgroundEnabled:true,lastSync:'2026-09-27T17:00:00Z',samples:[{date:'2026-09-26',kg:42.4},{date:'2026-09-27',kg:43.1}]});
assert.strictEqual(context.__events.state.weightRecords['test-athlete'].length,2,'native weight samples stored');
assert(context.__events.passportView().includes('43.1 kg'),'latest Health weight displayed');
assert(context.__events.passportView().includes('last read'),'last Health read shown');
assert(context.__events.passportView().includes('Health changes can notify'),'background delivery status shown');
context.__events.state.weightRecords['test-athlete'].push({date:'2026-09-28',kg:44,source:'Manual'});
context.__events.receiveHealthResult({athleteId:'test-athlete',samples:[{date:'2026-09-28',kg:50},{date:'2026-09-27',kg:43.5},{date:'2026-09-27',kg:41}]});
assert.strictEqual(context.__events.state.weightRecords['test-athlete'].find(r=>r.date==='2026-09-28').kg,44,'manual weight takes precedence');
assert.strictEqual(context.__events.state.weightRecords['test-athlete'].find(r=>r.date==='2026-09-27').kg,43.5,'newest Health sample for a date wins');
context.__events.receiveHealthResult({athleteId:'test-athlete',status:'synced',complete:true,windowStart:'2026-09-01',samples:[{date:'2026-09-27',kg:43.5}]});
assert(!context.__events.state.weightRecords['test-athlete'].some(r=>r.date==='2026-09-26'),'deleted Health date reconciled');
assert.strictEqual(context.__events.state.weightRecords['test-athlete'].find(r=>r.date==='2026-09-28').kg,44,'manual date survives reconciliation');
context.__events.state.weightUnit='lb';
assert.strictEqual(context.__events.weightText(50),'110.2 lb','pounds display conversion');
context.__events.receiveHealthResult({athleteId:'unknown',samples:[{date:'2026-09-27',kg:99}]});
assert(!context.__events.state.weightRecords.unknown,'unknown athlete ignored');
context.__events.receiveHealthResult({athleteId:'',status:'disconnected'});
assert(context.__events.passportView().includes('Connect Apple Health'),'disconnect restores connect action');
const weights=context.__events.parseHealthWeightXML('<HealthData><Record type="HKQuantityTypeIdentifierBodyMass" startDate="2026-09-20 07:00:00 +0100" unit="lb" value="110"/><Record type="HKQuantityTypeIdentifierHeartRate" startDate="2026-09-20 07:00:00 +0100" unit="count/min" value="70"/></HealthData>');
assert.strictEqual(weights.length,1,'only body mass records imported');
assert.strictEqual(weights[0].kg,49.9,'pounds converted to kilograms');
context.window.FIGHTEYE_ATHLETES[0].photo='data:image/jpeg;base64,YWJj';
assert(context.__events.passportView().includes('class="avatar athlete-photo"'),'passport shows athlete photo');
context.__events.state.editAthlete='';
context.__events.state.clubForm='details';
assert(context.__events.clubView().includes('name="logo"'),'club logo upload present');
assert.strictEqual(context.__events.clubWebsite('javascript:alert(1)'),'','unsafe website rejected');
context.__events.state.clubForm='injury';
assert(context.__events.clubView().includes('injuryUnlock'),'injury records locked by default');
const ics=context.__events.calendarText({id:'test',name:'Open, Finals',org:'Test',city:'Leeds',country:'United Kingdom',venue:'Arena',start:'2027-07-10',end:'2027-07-11',sourceUrl:'https://example.org/event'});
assert(ics.includes('DTSTART;VALUE=DATE:20270710'),'calendar starts on event date');
assert(ics.includes('DTEND;VALUE=DATE:20270712'),'calendar includes final day');
assert(ics.includes('SUMMARY:Open\\, Finals'),'calendar text escaped');
assert(ics.includes('URL:https://example.org/event'),'calendar links to organiser');
const future=new Date(Date.now()+40*86400000).toISOString().slice(0,10), closing=new Date(Date.now()+20*86400000).toISOString().slice(0,10), expired=new Date(Date.now()-86400000).toISOString().slice(0,10);
assert(context.__events.registrationOpen({start:future,end:future,closing},new Date().toISOString().slice(0,10)),'future competition accepting entries');
assert(!context.__events.registrationOpen({start:future,end:future,closing:expired},new Date().toISOString().slice(0,10)),'closed registration excluded');
assert(!context.__events.registrationOpen({kind:'Squad training',start:future,end:future,closing},new Date().toISOString().slice(0,10)),'training excluded');
for(const f of ['styles.css','sw.js','manifest.json','netlify.toml','netlify/functions/analytics.js','netlify/functions/metrics.js'])assert(fs.existsSync(path.join(root,f)),`missing ${f}`);
console.log(`Smoke tests passed: ${events.length} events, unique IDs, analytics and production modules present.`);

const timeline=context.__events;
const filters={query:'',eventPeriod:'upcoming',saved:new Set(['old']),filter:'All',sourceFilter:'All sources',seriesFilter:'All organisers',kindFilter:'All activities'};
const timelineRows=[
 {id:'old',name:'Old cup',start:'2026-08-01',end:'2026-08-01'},
 {id:'recent',name:'Recent cup',start:'2026-10-01',end:'2026-10-02'},
 {id:'live',name:'Live cup',start:'2026-11-11',end:'2026-11-12',venue:'River Hall'},
 {id:'future',name:'Future cup',start:'2026-11-15',end:'2026-11-15',closing:'2026-11-12'}
];
const ids=(changes)=>Array.from(timeline.timelineMatches(timelineRows,{...filters,...changes},'2026-11-12'),e=>e.id);
assert.deepEqual(ids({}),['live','future']);
assert.deepEqual(ids({eventPeriod:'past'}),['recent','old']);
assert.deepEqual(ids({eventPeriod:'saved'}),['old']);
assert.deepEqual(ids({eventPeriod:'open'}),['future']);
assert.deepEqual(ids({query:' river hall '}),['live']);
timeline.state.eventPeriod='all';timeline.state.eventLayout='list';
assert(timeline.eventsView().includes('class="timeline-row"'));
assert(timeline.eventsView().includes('id="timelineMonth"'));
console.log('Timeline checks passed: UK day boundaries, saved events, past ordering and venue search.');

assert.equal(timeline.ukTimelineDay(new Date('2026-07-01T23:30:00Z')),'2026-07-02');
const locations=[{...timelineRows[2],country:'United Kingdom'}, {...timelineRows[3],country:'Netherlands'}];
assert.deepEqual(Array.from(timeline.timelineMatches(locations,{...filters,countryFilter:'Netherlands'},'2026-11-12'),e=>e.id),['future']);
assert.equal(timeline.statusFor({...timelineRows[3],status:'Registration Closed'},'2026-11-12'),'Closing Soon');
assert.equal(timeline.timelineEntryLabel(timelineRows[3],'2026-11-12'),'Closes today');
assert.deepEqual(Array.from(timeline.timelineMonthGroups(timelineRows),([key])=>key),['2026-08','2026-10','2026-11']);
timeline.state.countryFilter='United Kingdom';timeline.state.eventLayout='list';
timeline.saveTimelinePreferences();
assert.equal(timeline.readTimelinePreferences().eventLayout,'list');
assert.equal(timeline.readTimelinePreferences().countryFilter,'United Kingdom');
assert.equal(timeline.timelinePreferences({eventLayout:'broken',countryFilter:42}).countryFilter,'');
assert(timeline.eventsView().includes('id="countryFilter"'));
console.log('Timeline phases 267–269 passed: country filters, registration day, month grouping and preferences.');

const planningRows=[
 {id:'weekend',name:'Weekend',start:'2026-11-20',end:'2026-11-22',closing:'2026-11-15'},
 {id:'later',name:'Later',start:'2026-12-02',end:'2026-12-02',closing:'2026-11-13'},
 {id:'closed',name:'Closed',start:'2026-11-23',end:'2026-11-23',closing:'2026-11-10'},
 {id:'unknown',name:'Unknown',start:'2026-11-24',end:'2026-11-24'}
];
const select=(changes)=>timeline.timelineSelection(planningRows,{...filters,...changes},'2026-11-13');
assert.deepEqual(Array.from(select({eventFrom:'2026-11-22',eventTo:'2026-11-22'}).list,e=>e.id),['weekend']);
assert(select({eventFrom:'2026-11-22',eventTo:'2026-11-20'}).invalidRange);
assert(select({eventFrom:'2026-02-30'}).invalidRange);
assert.deepEqual(Array.from(select({eventLayout:'deadlines'}).list,e=>e.id),['later','weekend']);
assert.deepEqual(Array.from(select({eventLayout:'deadlines',eventMonth:'2026-11'}).list,e=>e.id),['weekend']);
const exported=timeline.eventCalendarText([...select({eventLayout:'deadlines'}).list,planningRows[0],{...planningRows[0],id:'bad',end:'2026-02-30'}],new Date('2026-11-13T12:00:00Z'));
assert.equal((exported.match(/BEGIN:VEVENT/g)||[]).length,2);
assert(exported.includes('DTEND;VALUE=DATE:20261123'));
assert(exported.includes('DTSTAMP:20261113T120000Z'));
assert(!exported.includes('UID:closed')&&!exported.includes('UID:unknown')&&!exported.includes('UID:bad'));
const folded=timeline.eventCalendarText([{...planningRows[0],name:'É'.repeat(80)+', final',sourceUrl:'https://example.test/\rATTENDEE:fake'}]);
assert(folded.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
assert(!folded.includes('\r\nATTENDEE:'));
assert(folded.replace(/\r\n /g,'').includes('\\, final'));
console.log('Timeline phases 270–272 passed: inclusive dates, deadline ordering and scoped calendar export.');

const quick=timeline.timelineQuickRange(7,'2026-12-29');
assert.equal(quick.eventFrom,'2026-12-29');
assert.equal(quick.eventTo,'2027-01-04');
assert.equal(quick.eventPeriod,'upcoming');
const clashRows=[
 {id:'a',start:'2026-11-13',end:'2026-11-15'},
 {id:'b',start:'2026-11-15',end:'2026-11-16'},
 {id:'c',start:'2026-11-17',end:'2026-11-17'},
 {id:'training',start:'2026-11-15',end:'2026-11-15',kind:'Squad training'},
 {id:'unsaved',start:'2026-11-15',end:'2026-11-15'}
];
assert.deepEqual(Array.from(timeline.savedTimelineConflicts(clashRows,new Set(['a','b','c','training']),'2026-11-14'),pair=>Array.from(pair,e=>e.id)),[['a','b']]);
assert.equal(timeline.savedTimelineConflicts(clashRows,new Set(['a','b']),'2026-11-17').length,0);
const shared=new URL(timeline.shareTimelineUrl('https://example.test/?old=flag',{...filters,eventPeriod:'saved',saved:new Set(['private-id']),query:'Cup & Open',eventLayout:'deadlines',eventFrom:'2026-11-14',eventTo:'2026-02-30',countryFilter:'United Kingdom'}));
const restored=timeline.readSharedTimeline(shared.hash);
assert.equal(restored.query,'Cup & Open');
assert.equal(restored.eventPeriod,'upcoming');
assert.equal(restored.eventLayout,'deadlines');
assert.equal(restored.eventFrom,'2026-11-14');
assert.equal(restored.eventTo,'');
assert(!shared.href.includes('private-id')&&!shared.search);
assert.equal(timeline.readSharedTimeline('#profile'),null);
console.log('Timeline phases 273–275 passed: inclusive shortcuts, saved clashes and privacy-scoped sharing.');

const comparison=timeline.timelineComparison(planningRows.slice(0,2),'2026-11-13');
assert(comparison.includes('Weekend')&&comparison.includes('Later')&&!comparison.includes('Unknown'));
assert(!timeline.timelineComparison([planningRows[0]],'2026-11-13').includes('data-compare-open'));
const changes=timeline.timelineChangeGroups([{id:'later'},{id:'weekend'},{id:'later'}],new Set(['later']));
assert.equal(changes.saved.length,2);
assert.equal(changes.other[0].id,'weekend');
const baseDate='2026-11-13';
const reminders=timeline.eventDeadlineCalendarText([...planningRows,planningRows[0]],baseDate,new Date(baseDate+'T12:00:00Z'));
assert.equal((reminders.match(/BEGIN:VEVENT/g)||[]).length,2);
assert.equal((reminders.match(/TRIGGER:-P2D/g)||[]).length,1,'Same-day closes cannot trigger an alarm in the past');
assert(reminders.includes('UID:entry-deadline/weekend@fighteye.app'));
assert(reminders.includes('DTSTART;VALUE=DATE:20261115'));
assert(reminders.includes('DTEND;VALUE=DATE:20261116'));
assert(!reminders.includes('entry-deadline/closed'));
console.log('Timeline phases 276–278 passed: saved comparison, deadline alarms and saved change grouping.');

const cross={id:'cross',name:'Cross-month cup',start:'2026-11-30',end:'2026-12-02',resultsUrl:'https://example.org/results'};
const range=timeline.timelineSelection([cross],{...filters,eventLayout:'calendar',eventFrom:'2026-12-01'},'2026-11-16');
assert.equal(range.month,'2026-12');assert.equal(range.list.length,1);
const daysInMonth=timeline.timelineCalendarDays(range.list,range.month,{from:'2026-12-02'});
assert.equal(daysInMonth.offset,1);
assert.equal(daysInMonth.days.length,31);
assert.deepEqual(Array.from(daysInMonth.days.filter(d=>d.events.length),d=>d.date),['2026-12-02']);
assert.equal(timeline.timelineCalendarDays([],'2028-02').days.length,29);
const resultView=timeline.timelineSelection([cross,{...cross,id:'unsafe',resultsUrl:'javascript:alert(1)'}],{...filters,eventPeriod:'results'},'2026-12-03');
assert.deepEqual(Array.from(resultView.list,e=>e.id),['cross']);
assert(!timeline.timelineEventLinks(cross,'2026-12-02').includes('Results'));
assert(timeline.timelineEventLinks(cross,'2026-12-03').includes('href="https://example.org/results"'));
assert(events.find(e=>e.id==='oxford-champions-2026')?.resultsUrl.includes('/33395/'));
console.log('Timeline phases 279–281 passed: month boundaries, results filter and direct link validation.');

assert.equal(timeline.adjacentTimelineMonth('2026-12',1),'2027-01');
assert.equal(timeline.adjacentTimelineMonth('2027-01',-1),'2026-12');
const agendaDays=timeline.timelineCalendarDays([cross],'2026-12').days;
assert.equal(timeline.timelineDayAgenda(agendaDays,'2026-12-02','2026-12-01').date,'2026-12-02');
assert.equal(timeline.timelineDayAgenda(agendaDays,'2026-12-30','2026-12-01').date,'2026-12-01');
assert.equal(timeline.timelineDayAgenda(agendaDays,'','2026-11-29').date,'2026-12-01');
timeline.state.eventLayout='calendar';timeline.state.eventMonth='2099-01';
assert(timeline.eventsView().includes('data-timeline-move="1"'),'empty month can still be navigated');
const savedId=custom.id;
timeline.state.eventPeriod='saved';timeline.state.saved.add(savedId);
assert(timeline.eventsView().includes('data-timeline-plan="'+savedId+'"'),'saved future competition appears in planner');
const planSelect={dataset:{timelinePlan:savedId},value:'entered'};
const queryAll=context.document.querySelectorAll;
context.document.querySelectorAll=selector=>selector==='[data-timeline-plan]'?[planSelect]:[];
timeline.bind();planSelect.onchange();
assert.equal(timeline.readTimelinePlans().get(savedId),'entered','entry status persists');
assert(timeline.eventsView().includes('value="entered" selected'),'saved status appears in planner');
assert(!decodeURIComponent(timeline.shareTimelineUrl('https://example.test/',timeline.state)).includes(savedId),'shared view omits tracked entries');
context.document.querySelectorAll=queryAll;
console.log('Timeline phases 282–284 passed: month navigation, day agenda and local entry planner.');

const fixture=(id,closing,extra={})=>({id,name:id,start:'2026-11-29',end:'2026-11-30',closing,...extra});
const plannerFixtures=[
 fixture('seventh','2026-11-22'),fixture('today','2026-11-16'),fixture('eighth','2026-11-23'),
 fixture('entered','2026-11-17'),fixture('skipped','2026-11-17'),fixture('unknown',''),
 fixture('closed','2026-11-15'),fixture('unsaved','2026-11-17'),
 fixture('training','2026-11-17',{kind:'Squad training'}),fixture('past','2026-11-10',{start:'2026-11-12',end:'2026-11-12'}),
 fixture('badDate','2026-11-17',{start:'2026-11-31'}),fixture('badDeadline','2026-11-1x')
];
const plannerSaved=new Set(plannerFixtures.filter(e=>e.id!=='unsaved').map(e=>e.id));
const plannerStages=new Map([['seventh','ready'],['entered','entered'],['skipped','skipping'],['past','entered'],['unsaved','entered'],['training','entered']]);
const plannerDay='2026-11-16',plannerRows=timeline.timelinePlannerRows(plannerFixtures,plannerSaved,plannerStages,plannerDay);
assert.deepEqual(Array.from(timeline.timelinePlannerDeadlines(plannerRows,plannerStages,plannerDay).filter(e=>e.closing<=timeline.timelineQuickRange(7,plannerDay).eventTo),e=>e.id),['today','seventh']);
const enteredRows=timeline.timelinePlannerRows(plannerFixtures,plannerSaved,plannerStages,plannerDay,'entered');
assert.deepEqual(Array.from(enteredRows,e=>e.id),['entered']);
assert.equal(Array.from(timeline.timelinePlannerRows(plannerFixtures,plannerSaved,plannerStages,plannerDay,'ready'),e=>e.id).join(),'seventh');
assert.equal((timeline.eventCalendarText(enteredRows).match(/BEGIN:VEVENT/g)||[]).length,1);
assert(timeline.eventCalendarText(enteredRows).includes('UID:entered@fighteye.app'));
timeline.state.timelinePlanFilter='ready';
assert(!timeline.eventsView().includes('data-timeline-plan="'+savedId+'"'),'status filter hides entered row');
assert(timeline.eventsView().includes('Export entered competitions (.ics) · 1'),'export count is independent of planner filter');
console.log('Timeline phases 285–287 passed: deadline window, status filter and entered calendar scope.');

const queue=timeline.timelinePlannerDeadlines(plannerRows,plannerStages,plannerDay);
assert.deepEqual(Array.from(queue,e=>e.id),['today','seventh','eighth'],'all open actionable deadlines ordered by closing date');
const plannerReminder=timeline.eventDeadlineCalendarText(queue,plannerDay,new Date('2026-11-16T12:00:00Z'));
assert.equal((plannerReminder.match(/BEGIN:VEVENT/g)||[]).length,3);
assert.equal((plannerReminder.match(/TRIGGER:-P2D/g)||[]).length,2);
assert(!plannerReminder.includes('entry-deadline/entered')&&!plannerReminder.includes('entry-deadline/skipped'));
const overlapRows=[...plannerRows,fixture('second','2026-11-18',{start:'2026-11-30',end:'2026-12-01'}),fixture('third','2026-11-18',{start:'2026-12-02',end:'2026-12-02'})];
plannerStages.set('second','entered');plannerStages.set('third','entered');
assert.deepEqual(Array.from(timeline.timelinePlannerClashes(overlapRows,plannerStages,plannerDay),pair=>Array.from(pair,e=>e.id)),[['entered','second']],'only overlapping entered competitions trigger a warning');
plannerStages.set('second','ready');
assert.equal(timeline.timelinePlannerClashes(overlapRows,plannerStages,plannerDay).length,0);
console.log('Timeline phases 288–290 passed: actionable deadline queue, scoped reminders and entered date clashes.');

const reviewRows=[
 fixture('river','2026-11-15',{name:'River Open',city:'Nottingham',org:'WKU'}),
 fixture('missing','',{name:'Future Cup',city:'Leeds',org:'WAKO'}),
 fixture('current','2026-11-16',{name:'City Open',venue:'River Hall'}),
 fixture('invalid','2026-02-30')
];
const reviewPlans=new Map([['river','ready'],['missing','entered']]);
const visibleReview=options=>Array.from(timeline.timelinePlannerShown(reviewRows,reviewPlans,plannerDay,options),e=>e.id);
assert.deepEqual(visibleReview({query:' RIVER '}),['river','current']);
assert.deepEqual(visibleReview({query:'wku',stage:'ready',review:'closed'}),['river']);
assert.deepEqual(visibleReview({review:'unknown'}),['missing','invalid']);
assert.deepEqual(visibleReview({review:'open'}),['current']);
assert.deepEqual(visibleReview({query:'Leeds',stage:'ready'}),[]);
assert.equal(timeline.timelinePlannerReview(reviewRows[0],plannerDay),'closed');
const report=timeline.timelinePlannerReport([reviewRows[0]],reviewPlans,plannerDay);
assert(report.includes('River Open')&&report.includes('Ready to enter')&&report.includes('Nottingham'));
assert(!report.includes('Future Cup')&&!report.includes('undefined'));
assert(!report.includes('javascript:'));
timeline.state.timelinePlanQuery='not-a-real-competition';
assert(timeline.eventsView().includes('Showing 0 of '));
assert(timeline.eventsView().includes('id="exportPlannerSummary" disabled'));
assert(!decodeURIComponent(timeline.shareTimelineUrl('https://example.test/',timeline.state)).includes('not-a-real-competition'));
console.log('Timeline phases 291–293 passed: combined planner search, deadline review and scoped summary export.');

// Phase 296 — direct planning destinations, valid open-deadline summary, and scoped clearing.
const summary=timeline.timelinePlanningSummary(plannerFixtures,plannerSaved,plannerStages,plannerDay);
assert.equal(summary.savedUpcoming,plannerRows.length,'upcoming saved competitions match the planner');
assert.equal(summary.dueSoon,2,'only actionable saved entries due in the next seven days');
assert.equal(summary.nextDeadline,'2026-11-16','today is included in the open deadline summary');
assert.equal(summary.openCount,timeline.timelineSelection(plannerFixtures,timeline.timelineQuickView('deadlines'),plannerDay).list.length,'all open deadlines match the displayed deadline view');
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelinePlanningSummary([],new Set(),new Map(),plannerDay))),{savedUpcoming:0,dueSoon:0,openCount:0,nextDeadline:''});
const deadlineScope=timeline.timelineQuickView('deadlines');
assert.equal(deadlineScope.eventPeriod,'upcoming');assert.equal(deadlineScope.eventLayout,'deadlines');
assert.equal(timeline.timelineScopeCount(deadlineScope),0);
assert.equal(timeline.timelineQuickView('invalid'),null);
assert.equal(timeline.timelineScopeCount({...deadlineScope,query:'  ',countryFilter:'United Kingdom',eventMonth:'2027-01',eventFrom:'2027-01-01',eventTo:'2027-01-31'}),3);
Object.assign(timeline.state,{query:'nothing',filter:'UK',countryFilter:'France',eventMonth:'2027-07',eventFrom:'2027-01-01',eventPeriod:'past',eventLayout:'calendar',timelinePlanFilter:'entered',timelinePlanQuery:'old',timelinePlanReview:'closed'});
assert(timeline.eventsView().includes('id="clearTimelineScope"'),'active filters show a clear action');
const beforeSaved=Array.from(timeline.state.saved),beforePlans=Array.from(timeline.state.timelinePlans);
const plannerButton={dataset:{planningDestination:'planner'}};
context.document.querySelectorAll=selector=>selector==='[data-planning-destination]'?[plannerButton]:[];
timeline.bind();plannerButton.onclick();
context.document.querySelectorAll=queryAll;
assert.equal(timeline.state.eventPeriod,'saved');
assert.equal(timeline.state.eventLayout,'cards');
assert.equal(timeline.timelineScopeCount(timeline.state),0);
assert.equal(timeline.state.timelinePlanFilter,'');assert.equal(timeline.state.timelinePlanQuery,'');assert.equal(timeline.state.timelinePlanReview,'');
assert(timeline.state.entryPlannerOpen);
const planningPage=timeline.eventsView();
assert(planningPage.includes('id="timelineEntryPlanner" class="panel timeline-entry-planner" open'),'planner expanded directly');
assert(planningPage.indexOf('id="timelineEntryPlanner"')<planningPage.indexOf('id="timelineTrack"'),'planner is above saved-event cards');
assert(planningPage.includes('data-planning-destination="deadlines"'));
timeline.openPlanningDestination('deadlines');
assert.equal(timeline.state.eventPeriod,'upcoming');assert.equal(timeline.state.eventLayout,'deadlines');
Object.assign(timeline.state,{query:'test',eventMonth:'2027-01',countryFilter:'France',eventPeriod:'open'});
timeline.clearTimelineScope();
assert.equal(timeline.timelineScopeCount(timeline.state),0);
assert.equal(timeline.state.eventPeriod,'open');assert.equal(timeline.state.eventLayout,'deadlines');
assert.deepEqual(Array.from(timeline.state.saved),beforeSaved,'shortcuts and scope clearing retain saved events');
assert.deepEqual(Array.from(timeline.state.timelinePlans),beforePlans,'shortcuts retain entry stages');
console.log('Phase 296 checks passed: shortcut scope, saved entry planning, urgent deadlines and non-destructive filter clearing.');

// Phase 297 — event-specific details and travel selection.
const active1={id:'one',name:'One',start:'2027-01-08',end:'2027-01-09',closing:'2027-01-01',org:'Test',country:'UK',city:'Nottingham',venue:'Arena',travel:'Train',hotel:'TBC',sourceUrl:'https://example.com/event',verifiedAt:'2026-12-21',rule:'PF',athletes:2};
const active2={...active1,id:'two',name:'Two',start:'2027-02-15',end:'2027-02-16'};
const past={...active1,id:'past',name:'Past',start:'2026-01-01',end:'2026-01-02'};
const travelToday='2026-12-21',tripRows=[past,active2,active1],savedTrips=new Set(['past','two']);
assert.equal(timeline.travelSelection(tripRows,savedTrips,'',travelToday).id,'two','next saved upcoming wins over past saved');
assert.equal(timeline.travelSelection(tripRows,new Set(['past']),'',travelToday).id,'one','next upcoming wins over past saved');
assert.equal(timeline.travelSelection(tripRows,savedTrips,'past',travelToday).id,'past','explicit past selection remains possible');
assert.equal(timeline.travelSelection([past],new Set(),'missing',travelToday).id,'past');
assert.equal(timeline.travelSelection([],new Set(),'missing',travelToday),null);
assert.deepEqual(Array.from(timeline.travelChoices([...tripRows,{...active1,id:'invalid',end:'2027-01-99'}],travelToday),e=>e.id),['one','two','past']);
const eventDetail=timeline.eventDetailContent(active1,false,travelToday);
for(const id of ['sheetSave','sheetCalendar','sheetTravel','eventDetailTitle','close'])assert(eventDetail.includes('id="'+id+'"'));
assert(eventDetail.includes('https://example.com/event')&&eventDetail.includes('noopener noreferrer'));
assert(eventDetail.includes('Entry deadline: 1 Jan 2027'));
assert(eventDetail.includes('8 Jan 2027 – 9 Jan 2027'));
assert(eventDetail.includes('Arena · Nottingham · UK')&&eventDetail.includes('Checked 21 Dec 2026'));
assert(eventDetail.includes('aria-pressed="false"'));
assert(timeline.eventDetailContent(active1,true,travelToday).includes('aria-pressed="true"'));
const bad=timeline.eventDetailContent({...active1,name:'<script>alert(1)</script>',sourceUrl:'javascript:alert(1)',registration:'#',start:'bad',closing:null},false,travelToday);
assert(!bad.includes('<script>')&&!bad.includes('javascript:'));assert(bad.includes('Dates TBC'));assert(bad.includes('Entry deadline: TBC'));
assert(bad.includes('id="sheetTravel" disabled'));
assert(timeline.eventDetailContent({...past,resultsUrl:'https://example.com/results'},false,travelToday).includes('https://example.com/results'));
assert(!timeline.eventDetailContent({...active1,resultsUrl:'https://example.com/results'},false,travelToday).includes('https://example.com/results'));
const actual=events.find(e=>e.id==='wku-english-open-2027');
const oldSaved=new Set(timeline.state.saved),wasActualSaved=oldSaved.has(actual.id);
timeline.toggleSavedEvent(actual.id);
assert.equal(timeline.state.saved.has(actual.id),!wasActualSaved);
assert.equal(JSON.parse(store.get('fighteye-v192')).saved.includes(actual.id),!wasActualSaved);
timeline.toggleSavedEvent(actual.id);
assert.equal(timeline.state.saved.has(actual.id),wasActualSaved);
const oldWrite=context.localStorage.setItem;
context.localStorage.setItem=()=>{throw Error('storage blocked')};
timeline.toggleSavedEvent(actual.id);
assert.equal(timeline.state.saved.has(actual.id),wasActualSaved,'failed save rolls back');
context.localStorage.setItem=oldWrite;
timeline.openTravelForEvent(actual.id);
assert.equal(timeline.state.tab,'travel');assert.equal(timeline.state.travelEventId,actual.id);
assert(timeline.travelView().includes('value="'+actual.id+'" selected'));
assert(timeline.travelView().includes('data-open="'+actual.id+'"'));
assert(timeline.travelView().includes('Budget planner')&&timeline.travelView().includes('Packing checklist'));
console.log('Phase 297 checks passed: safe event detail links, date display, save rollback, and precise travel selection.');

// Phase 298 — each competition owns a local budget and packing list.
const tripId=actual.id,otherTrip=events.find(e=>e.id!==tripId&&e.start>'2026-12-21').id;
assert.equal(timeline.travelAmount('1.235'),1.24);
for(const badAmount of ['',null,-1,Infinity,'not-money',1000001,true])assert.equal(timeline.travelAmount(badAmount),null);
assert.equal(timeline.travelBudgetTotal({travel:0.1,hotel:0.2}),0.3);
assert.equal(timeline.travelPlanFor(tripId).packed.length,0,'unchecked by default rather than assuming items packed');
const originalTemplate=timeline.state.budget.travel;
assert(timeline.updateTravelPlan(tripId,'budget','travel','125.50'));
assert(timeline.updateTravelPlan(tripId,'packing','uniform',true));
assert.equal(timeline.travelPlanFor(tripId).budget.travel,125.5);
assert.equal(timeline.travelPlanFor(otherTrip).budget.travel,originalTemplate);
assert.deepEqual(Array.from(timeline.travelPlanFor(otherTrip).packed),[]);
assert(timeline.updateTravelTemplate('travel',222));
assert.equal(timeline.travelPlanFor(tripId).budget.travel,125.5,'saved trip does not change when template changes');
assert.equal(timeline.travelPlanFor(otherTrip).budget.travel,222,'new trip uses latest template');
const disk=JSON.parse(store.get('fighteye-v192'));
assert.equal(disk.travelPlans[tripId].budget.travel,125.5);
assert.deepEqual(disk.travelPlans[tripId].packed,['uniform']);
const restoredTrips=timeline.readTravelPlans(disk.travelPlans,disk.budget);
assert.deepEqual(Array.from(timeline.travelPlanFor(tripId,restoredTrips,disk.budget).packed),['uniform']);
assert.equal(timeline.profileSnapshot().profile.travelPlans[tripId].budget.travel,125.5,'encrypted profile snapshot includes plans');
assert.deepEqual(Array.from(timeline.readTravelPlans({bad:{budget:{travel:-5},packed:['uniform','uniform','unknown',null,{}]}}).get('bad').packed),['uniform']);
assert(!timeline.updateTravelPlan(tripId,'budget','travel','-1'));
assert(!timeline.updateTravelPlan(tripId,'packing','not-a-checklist-item',true));
context.localStorage.setItem=()=>{throw Error('storage blocked')};
assert(!timeline.updateTravelPlan(tripId,'budget','travel',500));
assert.equal(timeline.travelPlanFor(tripId).budget.travel,125.5,'storage failure rolls trip back');
assert(!timeline.updateTravelTemplate('travel',999));
assert.equal(timeline.state.budget.travel,222,'template failure rolls back');
context.localStorage.setItem=oldWrite;
timeline.openTravelForEvent(tripId);
const tripMarkup=timeline.travelView();
assert(tripMarkup.includes('1 of 6 packed')&&tripMarkup.includes('data-travel-pack="uniform" checked'));
assert(tripMarkup.includes('data-travel-budget="travel"')&&tripMarkup.includes('value="125.5"'));
assert(tripMarkup.includes('Default budget for new competitions')&&tripMarkup.includes('data-budget="travel"'));
assert(timeline.updateTravelPlan(tripId,'packing','uniform',false));
assert.equal(timeline.travelPlanFor(tripId).packed.length,0);
console.log('Phase 298 checks passed: separate travel plans, persistent checklist, template isolation, precise totals and storage rollback.');


// Phase 299 — season overview, scoped month counts, and smarter discovery.
const seasonToday='2026-12-22';
const seasonRows=[
 {id:'jan',name:'Élite Open',org:'WKU',city:'Coventry',source:'Kihapp',start:'2027-01-30',end:'2027-02-02',closing:'2027-01-25'},
 {id:'feb',name:'Danish Open',org:'WAKO',city:'Aalborg',source:'Sportdata',start:'2027-02-05',end:'2027-02-06',closing:'2027-01-22'},
 {id:'feb2',name:'Western League',org:'GB Grand Slam',city:'Bath',start:'2027-02-06',end:'2027-02-07'},
 {id:'year2',name:'Next season',start:'2028-04-01',end:'2028-04-01',closing:'2028-03-30'}
];
const scopedSeason={...filters,eventLayout:'season',eventMonth:'2027-02',eventPeriod:'upcoming',saved:new Set(['jan','feb2'])};
const seasonSelect=timeline.timelineSelection(seasonRows,scopedSeason,seasonToday);
assert.equal(seasonSelect.month,'','season always shows all matching months');
assert.equal(seasonSelect.list.length,4);
const years=timeline.timelineSeasonGroups(seasonSelect.list,scopedSeason.saved,seasonToday);
assert.deepEqual(Array.from(years,([y])=>y),['2027','2028']);
assert.equal(years[0][1].length,12);
assert.deepEqual(JSON.parse(JSON.stringify(years[0][1][0])),{month:'2027-01',count:1,saved:1,open:1});
assert.deepEqual(JSON.parse(JSON.stringify(years[0][1][1])),{month:'2027-02',count:2,saved:1,open:1});
assert.equal(years[0][1][2].count,0);
assert.equal(timeline.timelineSeasonGroups(seasonRows,scopedSeason.saved,seasonToday,true)[0][0],'2028');
const searchSeason=timeline.timelineSelection(seasonRows,{...scopedSeason,query:'coventry ELITE wku KIHAPP'},seasonToday);
assert.deepEqual(Array.from(searchSeason.list,e=>e.id),['jan'],'search terms match across fields in any order and ignore accents');
assert.equal(timeline.timelineSelection(seasonRows,{...scopedSeason,query:'elite Aalborg'},seasonToday).list.length,0,'all terms required');
const monthCountCheck=timeline.timelineSelection(seasonRows,{...scopedSeason,eventLayout:'deadlines',eventMonth:''},seasonToday);
assert.equal(monthCountCheck.monthCounts.get('2027-02'),1,'deadline month counts omit TBC entries');
const calendarCountCheck=timeline.timelineSelection(seasonRows,{...scopedSeason,eventLayout:'calendar',eventMonth:'',eventFrom:'2027-02-01',eventTo:'2027-02-02'},seasonToday);
assert.deepEqual(Array.from(calendarCountCheck.months),['2027-02'],'month counts exclude months outside date scope');
assert.equal(calendarCountCheck.monthCounts.get('2027-02'),1,'multi-day event is present in overlapping month once');
assert.equal(timeline.timelineQuickRange(90,'2026-12-22').eventTo,'2027-03-21');
const sharedSeason=timeline.readSharedTimeline(new URL(timeline.shareTimelineUrl('https://example.test/',scopedSeason)).hash);
assert.equal(sharedSeason.eventLayout,'season');assert.equal(sharedSeason.eventMonth,'');
assert.equal(timeline.timelinePreferences({eventLayout:'season'}).eventLayout,'season');
const pastView=timeline.timelineSeasonGroups(seasonRows,scopedSeason.saved,seasonToday,true);
assert.equal(pastView[0][0],'2028');
const offsets=[{left:0,right:340},{left:350,right:690},{left:700,right:1040},{left:1050,right:1390}];
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineVisibleCards(offsets,0,365))),{first:1,last:1},'peek of next card does not count');
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineVisibleCards(offsets,0,1050))),{first:1,last:3});
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineVisibleCards(offsets,690,700))),{first:3,last:4});
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineVisibleCards([],0,300))),{first:0,last:0});
Object.assign(timeline.state,{...timeline.timelineScopeDefaults(),eventLayout:'season',eventPeriod:'all',tab:'events'});
const seasonMarkup=timeline.eventsView();
assert(seasonMarkup.includes('Season overview')&&seasonMarkup.includes('data-season-month='));
assert(seasonMarkup.includes('Events are counted by start date'));
assert(!seasonMarkup.includes('id="timelineTrack"'));
assert(seasonMarkup.includes('data-timeline-days="90"'));
const monthBtn={dataset:{seasonMonth:'2027-02'}};
const originalQueryAll=context.document.querySelectorAll;
context.document.querySelectorAll=selector=>selector==='[data-season-month]'?[monthBtn]:[];
timeline.bind();monthBtn.onclick();
assert.equal(timeline.state.eventLayout,'list');assert.equal(timeline.state.eventMonth,'2027-02');
assert(timeline.eventsView().includes('February 2027'));
assert(!timeline.eventsView().includes('class="season-overview"'));
assert.equal(timeline.timelineSelection(events,timeline.state,seasonToday).list.every(e=>e.start.startsWith('2027-02')),true);
context.document.querySelectorAll=originalQueryAll;
console.log('Phase 299 checks passed: season month summaries, filtered counts, search normalisation, 90-day range, direct month navigation and carousel position.');


// Phase 300 — season drill-down, scope preservation and truthful deadlines.
const p300Counts=new Map([['2028-04',1],['2027-02',2],['2027-03',0],['2027-01',1]]);
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineMonthNeighbours('2027-02',p300Counts))),{previous:'2027-01',next:'2028-04'},'skip unlisted months, even across years');
assert.deepEqual(JSON.parse(JSON.stringify(timeline.timelineMonthNeighbours('2027-01',p300Counts))),{previous:'',next:'2027-02'});
const monthSummary=timeline.timelineListedSummary(seasonRows.slice(1,3),scopedSeason.saved,seasonToday);
assert.deepEqual(JSON.parse(JSON.stringify(monthSummary)),{count:2,saved:1,open:1,nextDeadline:'2027-01-22'});
assert.equal(timeline.timelineListedSummary([{...seasonRows[0],closing:'2026-02-30'}],new Set(),seasonToday).open,0,'invalid closing dates never included in open summary');
assert.equal(timeline.timelineCompactEntry(seasonRows[0],seasonToday).tone,'open');
assert.equal(timeline.timelineCompactEntry(seasonRows[0],'2027-01-20').tone,'soon');
assert.equal(timeline.timelineCompactEntry(seasonRows[0],'2027-01-25').label,'Entry closes today');
assert.equal(timeline.timelineCompactEntry(seasonRows[0],'2027-01-26').tone,'closed');
assert.equal(timeline.timelineCompactEntry(seasonRows[0],'2027-01-30'),null,'entry information omitted after competition begins');
assert.equal(timeline.timelineCompactEntry({...seasonRows[0],kind:'Squad training'},seasonToday),null);
assert.equal(timeline.timelineCompactEntry({...seasonRows[0],closing:'2027-02-30'},seasonToday).label,'Entry deadline TBC');
Object.assign(timeline.state,{...timeline.timelineScopeDefaults(),eventLayout:'cards',eventPeriod:'all',countryFilter:'United Kingdom',query:'open',eventFrom:'2027-01-01',eventTo:'2027-12-31'});
const savedSnapshot=Array.from(timeline.state.saved),entrySnapshot=Array.from(timeline.state.timelinePlans);
assert(timeline.eventsView().includes('id="openSeasonOverview"'));
timeline.openTimelineSeason();
assert.equal(timeline.state.eventLayout,'season');assert.equal(timeline.state.countryFilter,'United Kingdom');assert.equal(timeline.state.query,'open');
assert.equal(timeline.state.eventFrom,'2027-01-01');assert.equal(timeline.state.eventTo,'2027-12-31');
assert(!timeline.eventsView().includes('id="timelineMonth"'),'no disabled redundant control on season overview');
assert(timeline.eventsView().includes('class="season-year-stats"'));
timeline.openTimelineMonth('2027-01');
assert.equal(timeline.state.eventLayout,'list');assert.equal(timeline.state.eventMonth,'2027-01');
const p300MonthMarkup=timeline.eventsView();
assert(p300MonthMarkup.includes('id="returnToSeason"')&&p300MonthMarkup.includes('id="timelineMonthTitle"'));
assert(timeline.timelineMonthContext(seasonRows.slice(1,3),'2027-02',p300Counts,seasonToday).includes('Next published entry deadline'));
assert(p300MonthMarkup.includes('id="clearEventSearch"'));
const previousPhaseView=timeline.state.eventLayout;
timeline.openTimelineMonth('invalid');
assert.equal(timeline.state.eventLayout,previousPhaseView);assert.equal(timeline.state.eventMonth,'2027-01');
const monthJump={dataset:{monthJump:'2027-02'}};
context.document.querySelectorAll=selector=>selector==='[data-month-jump]'?[monthJump]:[];
timeline.bind();monthJump.onclick();
assert.equal(timeline.state.eventMonth,'2027-02');assert.equal(timeline.state.eventLayout,'list');
context.document.querySelectorAll=originalQueryAll;
timeline.openTimelineSeason('2027-02');
assert.equal(timeline.state.eventMonth,'');assert.equal(timeline.state.eventLayout,'season');
assert.equal(timeline.state.countryFilter,'United Kingdom');assert.equal(timeline.state.query,'open');
assert.deepEqual(Array.from(timeline.state.saved),savedSnapshot);assert.deepEqual(Array.from(timeline.state.timelinePlans),entrySnapshot);
const clearSearchBtn={},searchInput={focus:()=>{}};
const initialQuerySelector=context.document.querySelector;
context.document.querySelector=selector=>selector==='#clearEventSearch'?clearSearchBtn:selector==='#search'?searchInput:null;
timeline.bind();clearSearchBtn.onclick();
assert.equal(timeline.state.query,'');assert.equal(timeline.state.countryFilter,'United Kingdom');
assert.equal(timeline.state.eventLayout,'season');assert.equal(timeline.state.eventFrom,'2027-01-01');
context.document.querySelector=initialQuerySelector;
console.log('Phase 300 checks passed: scope-preserving season access, month neighbours, entry deadline states, annual summary, clear search and retained saved data.');

// Phase 301: profile discovery, opening details and the competition rail.
{
 const ui=context.__events;
 const profile={id:'profile-test',name:'Éva Taylor',category:'Junior PF',ranking:'A',nationality:'GB'};
 const team={id:'new-team',name:'City Kickboxing',memberIds:[profile.id]};
 ui.state.groups.push(team);
 assert(ui.athleteMatches(profile,'taylor eva','new-team'),'search ignores accents and word order');
 assert(ui.athleteMatches(profile,'city pf',''),'search matches group and category together');
 assert(!ui.athleteMatches(profile,'eva','other'),'team scope is respected');
 assert(!ui.athleteMatches({...profile,id:'unlinked',club:'City Kickboxing'},'city',''),'stale club text is not a linked team');
 assert(ui.athletePortrait(profile).includes('ÉT'),'initials replace missing photos');
 const plain=ui.athleteCard(profile);
 assert(plain.includes('<details class="panel athlete profile-card"'));
 assert(!plain.includes('data-disclosure-key="athlete-profile:profile-test" open'));
 ui.state.disclosures.add('athlete-profile:profile-test');
 const expanded=ui.athleteCard(profile);
 assert(expanded.includes('data-disclosure-key="athlete-profile:profile-test" open'));
 for(const attr of ['data-pass','data-edit-athlete','data-injury-athlete','data-health-import','data-result-form','data-weight-form'])
  assert(expanded.includes(attr+'="profile-test"'),'profile retains '+attr);
 assert(!ui.athleteCard({...profile,name:'<img src=x onerror=alert(1)>'}).includes('<img src=x'));
 ui.state.disclosures.delete('athlete-profile:profile-test');
 ui.state.groups.pop();
 const directory=ui.passportView();
 for(const id of ['athleteSearch','athleteGroup','athleteCount','clearAthleteSearch','noAthletes'])assert(directory.includes('id="'+id+'"'));
 const search={value:'unknown',focus(){}},group={value:''},clear={},count={},empty={},card={dataset:{profileId:'test-athlete'}};
 const selectors={'#athleteSearch':search,'#athleteGroup':group,'#clearAthleteSearch':clear,'#athleteCount':count,'#noAthletes':empty};
 const oldQuery=context.document.querySelector,oldQueryAll=context.document.querySelectorAll;
 context.document.querySelector=key=>selectors[key]||null;
 context.document.querySelectorAll=key=>key==='[data-profile-id]'?[card]:[];
 ui.bindAthleteDirectory();assert(card.hidden);assert(!empty.hidden);assert.equal(count.textContent,'0 athletes');
 search.value='test';search.oninput();assert(!card.hidden);assert(empty.hidden);assert.equal(count.textContent,'1 athlete');
 group.value='other';group.onchange();assert(card.hidden);clear.onclick();assert(!card.hidden);assert(clear.hidden);
 context.document.querySelector=oldQuery;context.document.querySelectorAll=oldQueryAll;
 const sample=events.find(e=>e.id==='wku-english-open-2027');
 const rendered=ui.eventCard({...sample,status:'Registration Open'});
 assert(rendered.includes('30 Jan 2027'));assert(rendered.includes('25 Jan 2027'));
 for(const attr of ['data-open','data-save','data-calendar'])assert(rendered.includes(attr+'="'+sample.id+'"'));
 assert(rendered.includes('aria-label="Organiser: '));
 assert(!ui.eventCard({...sample,name:'<script>',sourceUrl:'javascript:alert(1)',registration:'',closing:null}).includes('<script>'));
 assert(!ui.eventCard({...sample,sourceUrl:'javascript:alert(1)',registration:''}).includes('href="javascript:'));
 assert.equal((ui.header().match(/aria-current="page"/g)||[]).length,1);
 assert.equal((ui.header().match(/class="ui-icon"/g)||[]).length,7);
 assert.equal((ui.eventsView().match(/<h2>Competitions<\/h2>/g)||[]).length,1);
 assert.equal((ui.eventsView().match(/id="refreshEvents"/g)||[]).length,1);
 assert.equal((ui.eventsView().match(/id="timelineResults"/g)||[]).length,1);
 const version=JSON.parse(fs.readFileSync(path.join(root,'package.json'),'utf8')).version.split('.')[0];
 assert(html.includes('FightEye v'+version));assert(app.includes("const VERSION='v"+version+"'"));
 console.log('Phase 301 checks passed: profile search, team filters, photo fallback, profile controls, event actions, escaping and release consistency.');
}
