(() => {
  "use strict";

  const MONTHS = [
    { name:"Yennayer", local:"Innayr", gregorian:"January", season:"Tagrest · Winter" },
    { name:"Furar", local:"Brayr", gregorian:"February", season:"Tagrest · Winter" },
    { name:"Meɣres", local:"Marṣ", gregorian:"March", season:"Tafsut · Spring" },
    { name:"Ibrir", local:"Ibrir", gregorian:"April", season:"Tafsut · Spring" },
    { name:"Mayyu", local:"Mayyu", gregorian:"May", season:"Tafsut · Spring" },
    { name:"Yunyu", local:"Yunyu", gregorian:"June", season:"Anebdu · Summer" },
    { name:"Yulyuz", local:"Yulyuz", gregorian:"July", season:"Anebdu · Summer" },
    { name:"Ɣuct", local:"Ghusht", gregorian:"August", season:"Anebdu · Summer" },
    { name:"Ctember", local:"Shutambir", gregorian:"September", season:"Amewan · Autumn" },
    { name:"Ktuber", local:"Kṭubr", gregorian:"October", season:"Amewan · Autumn" },
    { name:"Nuwanbir", local:"Nuwambir", gregorian:"November", season:"Amewan · Autumn" },
    { name:"Dujanbir", local:"Dujanbir", gregorian:"December", season:"Tagrest · Winter" }
  ];
  const $ = (id) => document.getElementById(id);
  const today = new Date();
  const todayUTC = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const current = getAmazighDate(todayUTC);
  let viewYear = current.year;
  let viewMonth = current.month;
  let selected = { ...current };

  function utcDate(year, month, day) { return new Date(Date.UTC(year, month, day)); }
  function getAmazighDate(date) {
    const y = date.getUTCFullYear();
    const startsThisGregorianYear = date >= utcDate(y, 0, 14);
    const year = y + (startsThisGregorianYear ? 950 : 949);
    const anchorYear = year - 950;
    let month = date.getUTCMonth();
    if (date.getUTCDate() < 14) month -= 1;
    if (month < 0) month = 11;
    return { year, month, day: date.getUTCDate() >= 14 ? date.getUTCDate() - 13 : daysInMonth(anchorYear, month) - 13 + date.getUTCDate() };
  }
  function daysInMonth(anchorYear, month) {
    const start = utcDate(anchorYear, month, 14);
    const end = utcDate(anchorYear, month + 1, 14);
    return Math.round((end - start) / 86400000);
  }
  function monthStart(year, month) { return utcDate(year - 950, month, 14); }
  function dateFor(year, month, day) { return utcDate(year - 950, month, 13 + day); }
  function sameDate(a,b) { return a.getTime() === b.getTime(); }
  function formatGregorian(date, options) {
    return new Intl.DateTimeFormat("en-GB", { day:"numeric", month:"long", year:"numeric", timeZone:"UTC", ...options }).format(date);
  }
  function render() {
    const month = MONTHS[viewMonth];
    const start = monthStart(viewYear, viewMonth);
    const total = daysInMonth(viewYear - 950, viewMonth);
    const mondayOffset = (start.getUTCDay() + 6) % 7;
    $("year-stamp").textContent = String(viewYear);
    $("month-title").textContent = month.name;
    $("month-subtitle").textContent = month.local + " · " + month.gregorian + " · " + month.season;
    $("calendar-grid").setAttribute("aria-label", month.name + " " + viewYear);
    const grid = $("calendar-grid");
    grid.replaceChildren();

    for (let i = 0; i < mondayOffset; i++) {
      const blank = document.createElement("span");
      blank.className = "calendar-day is-outside";
      blank.setAttribute("aria-hidden", "true");
      grid.append(blank);
    }
    for (let day = 1; day <= total; day++) {
      const date = dateFor(viewYear, viewMonth, day);
      const isToday = sameDate(date, todayUTC);
      const isSelected = selected.year === viewYear && selected.month === viewMonth && selected.day === day;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-day" + (isToday ? " is-today" : "") + (isSelected ? " is-selected" : "");
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-pressed", String(isSelected));
      button.setAttribute("aria-label", MONTHS[viewMonth].name + " " + day + ", " + viewYear + " — " + formatGregorian(date));
      button.innerHTML = '<span class="calendar-day-number">' + day + '</span><span class="calendar-day-gregorian">' + date.getUTCDate() + ' ' + new Intl.DateTimeFormat("en", { month:"short", timeZone:"UTC" }).format(date) + '</span>';
      button.addEventListener("click", () => {
        selected = { year:viewYear, month:viewMonth, day };
        render();
      });
      grid.append(button);
    }
    const trailing = (7 - ((mondayOffset + total) % 7)) % 7;
    for (let i = 0; i < trailing; i++) {
      const blank = document.createElement("span");
      blank.className = "calendar-day is-outside";
      blank.setAttribute("aria-hidden", "true");
      grid.append(blank);
    }

    $("detail-month").textContent = month.name.toUpperCase();
    $("detail-day").textContent = String(selected.day).padStart(2,"0");
    $("detail-year").textContent = String(selected.year);
    const selectedDate = dateFor(selected.year, selected.month, selected.day);
    $("gregorian-date").textContent = formatGregorian(selectedDate);
    $("weekday-name").textContent = new Intl.DateTimeFormat("en", { weekday:"long", timeZone:"UTC" }).format(selectedDate);
    $("detail-status").textContent = sameDate(selectedDate, todayUTC) ? "TODAY" : "SELECTED";
    $("detail-note").textContent = sameDate(selectedDate, todayUTC)
      ? "This is today in the Moroccan Amazigh calendar."
      : "The corresponding Gregorian date is " + formatGregorian(selectedDate) + ".";
    renderMonthList();
  }
  function renderMonthList() {
    const list = $("month-list");
    list.replaceChildren();
    MONTHS.forEach((month, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "calendar-month-item" + (index === viewMonth ? " is-current" : "");
      button.innerHTML = '<span class="calendar-month-index">0' + (index + 1) + ' / MONTH</span><span class="calendar-month-name">' + month.name + '</span><span class="calendar-month-meta">' + month.local + ' · ' + month.gregorian + '</span>';
      button.addEventListener("click", () => { viewMonth = index; selected = { year:viewYear, month:index, day:1 }; render(); });
      list.append(button);
    });
  }
  function moveMonth(amount) {
    viewMonth += amount;
    if (viewMonth < 0) { viewMonth = 11; viewYear--; }
    if (viewMonth > 11) { viewMonth = 0; viewYear++; }
    selected = { year:viewYear, month:viewMonth, day:1 };
    render();
  }
  $("previous-month").addEventListener("click", () => moveMonth(-1));
  $("next-month").addEventListener("click", () => moveMonth(1));
  $("today-button").addEventListener("click", () => {
    viewYear = current.year; viewMonth = current.month; selected = { ...current }; render();
  });
  render();
})();
