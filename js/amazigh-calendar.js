// Moroccan Amazigh calendar: Yennayer 1 is fixed to 14 January.
(() => {
  const monthNames = ["Yennayer","Furar","Meɣres","Ibrir","Mayyu","Yunyu","Yulyuz","Ɣuct","Ctember","Ktuber","Nuwanbir","Dujanbir"];
  const monthNative = ["ⵢⵏⵏⴰⵢⵔ","ⴼⵓⵕⴰⵕ","ⵎⵖⵔⵙ","ⵉⴱⵔⵉⵔ","ⵎⴰⵢⵢⵓ","ⵢⵓⵏⵢⵓ","ⵢⵓⵍⵢⵓⵣ","ⵖⵓⵛⵜ","ⴽⵜⵓⴱⵔ","ⵏⵓⵡⴰⵏⴱⵉⵔ","ⴷⵓⵊⴰⵏⴱⵉⵔ","ⵉⵏⵏⴰⵢⵔ"];
  const $ = (id) => document.getElementById(id);
  const monthTitle = $("month-title");
  const monthSubtitle = $("month-subtitle");
  const daysNode = $("calendar-days");
  const detailDate = $("detail-date");
  const detailGregorian = $("detail-gregorian");
  const detailYear = $("detail-year");
  const currentYearNode = $("current-amazigh-year");
  const currentDateNode = $("current-amazigh-date");
  const monthIndex = $("month-index");
  if (!daysNode) return;

  const today = new Date();
  today.setHours(12,0,0,0);
  const yearStart = (date) => new Date(date.getFullYear() - (date < new Date(date.getFullYear(),0,14) ? 1 : 0),0,14,12);
  const amazighYearFor = (date) => date.getFullYear() - (date < new Date(date.getFullYear(),0,14,12) ? 951 : 950);
  const startFor = (year,index) => new Date(year + Math.floor((index) / 12), (index % 12), 14, 12);
  const monthIndexFor = (date) => {
    let idx = date.getMonth();
    if (date.getDate() < 14) idx -= 1;
    return idx < 0 ? 11 : idx;
  };
  const calendarYearFor = (date) => date.getFullYear() - (date < new Date(date.getFullYear(),0,14,12) ? 1 : 0);
  let shownStart = yearStart(today);
  let selected = new Date(today);

  const formatDate = (date, options) => new Intl.DateTimeFormat("en-GB", options).format(date);
  const sameDay = (a,b) => a.getFullYear()===b.getFullYear() && a.getMonth()===b.getMonth() && a.getDate()===b.getDate();
  const dateForCell = (year,index,day) => {
    const start = startFor(year,index);
    return new Date(start.getFullYear(),start.getMonth(),14 + day,12);
  };
  const getMonthDetails = (date) => {
    const year = calendarYearFor(date);
    const index = monthIndexFor(date);
    const start = startFor(year,index);
    const end = new Date(start.getFullYear(),start.getMonth()+1,13,12);
    return {year,index,start,end,day:Math.floor((date-start)/86400000)+1};
  };

  function render() {
    const info = getMonthDetails(selected);
    const {year,index,start,end} = info;
    monthTitle.textContent = monthNames[index];
    monthSubtitle.textContent = formatDate(start,{day:"numeric",month:"long"})+" — "+formatDate(end,{day:"numeric",month:"long",year:"numeric"});
    const firstOffset = (start.getDay()+6)%7;
    const totalDays = Math.round((end-start)/86400000)+1;
    const prevStart = new Date(start.getFullYear(),start.getMonth(),13-totalDays+1,12);
    const cells = Math.ceil((firstOffset+totalDays)/7)*7;
    daysNode.replaceChildren();
    for(let cell=0;cell<cells;cell++){
      const dayNum=cell-firstOffset+1;
      let date, outside=false, amazighDay;
      if(dayNum<1){ date=new Date(start.getFullYear(),start.getMonth(),14+dayNum-1,12); outside=true; }
      else if(dayNum>totalDays){ date=new Date(end.getFullYear(),end.getMonth(),13+(dayNum-totalDays),12); outside=true; }
      else { date=dateForCell(year,index,dayNum-1); }
      const dInfo=getMonthDetails(date);
      amazighDay=dInfo.day;
      const button=document.createElement("button");
      button.type="button";
      button.className="calendar-day"+(outside?" is-outside":"")+(sameDay(date,today)?" is-today":"")+(sameDay(date,selected)?" is-selected":"");
      button.setAttribute("aria-label",monthNames[dInfo.index]+" "+amazighDay+", "+formatDate(date,{weekday:"long",day:"numeric",month:"long",year:"numeric"}));
      button.setAttribute("aria-pressed",String(sameDay(date,selected)));
      button.innerHTML='<span class="day-number"></span><span class="day-gregorian"></span>';
      button.querySelector(".day-number").textContent=String(amazighDay);
      button.querySelector(".day-gregorian").textContent=formatDate(date,{day:"numeric",month:"short"});
      button.addEventListener("click",()=>{selected=date;render();});
      daysNode.append(button);
    }
    detailDate.textContent=monthNames[info.index]+" "+info.day;
    detailGregorian.textContent=formatDate(selected,{weekday:"long",day:"numeric",month:"long",year:"numeric"});
    detailYear.textContent=String(info.year+950);
    currentYearNode.textContent=String(amazighYearFor(today));
    const current=getMonthDetails(today);
    currentDateNode.textContent=monthNames[current.index]+" · "+current.day;
    monthIndex.replaceChildren();
    monthNames.forEach((name,i)=>{
      const monthStart=startFor(year,i);
      const monthEnd=new Date(monthStart.getFullYear(),monthStart.getMonth()+1,13,12);
      const button=document.createElement("button");
      button.type="button";
      button.className=i===index?"is-current":"";
      button.innerHTML='<strong></strong><span></span><small></small>';
      button.children[0].textContent=name;
      button.children[1].textContent=monthNative[i];
      button.children[2].textContent=formatDate(monthStart,{day:"numeric",month:"short"})+" — "+formatDate(monthEnd,{day:"numeric",month:"short"});
      button.addEventListener("click",()=>{selected=new Date(monthStart);render();});
      monthIndex.append(button);
    });
  }
  $("previous-month").addEventListener("click",()=>{const d=getMonthDetails(selected);selected=new Date(d.start.getFullYear(),d.start.getMonth()-1,14,12);render();});
  $("next-month").addEventListener("click",()=>{const d=getMonthDetails(selected);selected=new Date(d.start.getFullYear(),d.start.getMonth()+1,14,12);render();});
  $("today-button").addEventListener("click",()=>{selected=new Date(today);render();});
  render();
})();