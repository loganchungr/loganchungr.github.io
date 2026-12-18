// Rewrites the blog's calendar page as plain HTML from the two Google Calendars.
// Setup steps are in blogger/README.md, under "Calendar page, written by a script".

var BLOG_ID = "4239488820183103562";
var PAGE_PATH = "/p/calendar.html";   // the calendar page's address on the blog
var ZONE = "America/New_York";
var DAYS_AHEAD = 120;                 // how far ahead to list events

var CALENDARS = [
  {id: "ddd7087ca46c0ed6a1093e107a0533299cabb504c3723cdc64848ac2f0db43fa@group.calendar.google.com", color: "#7aa6f2"},
  {id: "775c94df85e59d08e12d84b6bf7a3a9da8e3848e132e991e08d9a21f3d7b2571@group.calendar.google.com", color: "#f08a84"}
];

var INTRO = 'This is a calendar of upcoming events I find during my scrolls or strolls. ' +
  'It is maintained with some help from <a href="https://gunkyard.substack.com/">GUNK</a> and ' +
  '<a href="https://emdashnyc.substack.com/">\u2014EMDASH</a>. ' +
  'Sometimes a personal event will find its way onto this. Oops!';

var MUTED = "#8b95a7", CORAL = "#ff948f";


// Run this once by hand: it writes the page now and then every hour.
function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "updateCalendarPage") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("updateCalendarPage").timeBased().everyHours(1).create();
  updateCalendarPage();
}

function updateCalendarPage() {
  var body = buildPage(new Date());
  var props = PropertiesService.getScriptProperties();
  var digest = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, body));
  if (props.getProperty("lastDigest " + PAGE_PATH) === digest) return;   // nothing changed since the last run

  var stamp = Utilities.formatDate(new Date(), ZONE, "MMM d, h:mm a").replace("AM", "am").replace("PM", "pm");
  var html = body + '\n<p style="color:' + MUTED + '"><i>Updated ' + stamp + '.</i></p>\n';
  blogger("PATCH", "/blogs/" + BLOG_ID + "/pages/" + pageId() + "?publish=true", {content: html});
  props.setProperty("lastDigest " + PAGE_PATH, digest);
}


// ---- Building the page ----

function buildPage(now) {
  var today = dayKey(now);
  var until = new Date(now.getTime() + DAYS_AHEAD * 864e5);
  var events = [];

  CALENDARS.forEach(function (c) {
    CalendarApp.getCalendarById(c.id).getEvents(now, until).forEach(function (e) {
      var title = e.getTitle() || "(untitled)";
      var allDay = e.isAllDayEvent();
      var s = allDay ? e.getAllDayStartDate() : e.getStartTime();
      var end = allDay ? e.getAllDayEndDate() : e.getEndTime();
      var key = dayKey(s) < today ? today : dayKey(s);   // something already under way goes under today
      events.push({
        key: key, s: s, end: end, allDay: allDay, color: c.color,
        mine: /^\s*\*/.test(title),
        title: title.replace(/^\s*\*+\s*/, "") || "(untitled)",
        where: e.getLocation() || ""
      });
    });
  });

  events.sort(function (a, b) {
    return a.key < b.key ? -1 : a.key > b.key ? 1 : (a.allDay === b.allDay ? a.s - b.s : a.allDay ? -1 : 1);
  });

  var out = [];
  out.push('<style>');
  out.push('.main-inner .column-left-outer,.main-inner .column-right-outer,.sidebar-container{display:none!important}');
  out.push('.main-inner .columns{padding-left:0!important;padding-right:0!important}');
  out.push('.main-inner .fauxcolumn-left-outer,.main-inner .fauxcolumn-right-outer{display:none!important}');
  out.push('</style>');
  out.push('<p>' + INTRO + '</p>');
  out.push('<p>' + dot("#7aa6f2") + ' music &nbsp; ' + dot("#f08a84") + ' not necessarily music &nbsp; ' +
    mark('<b>ft. me!</b>') + '</p>');

  if (!events.length) out.push('<p>Nothing on the calendar right now.</p>');
  var last = "";
  events.forEach(function (e) {
    if (e.key !== last) {
      out.push('<h3>' + longDay(e.key) + '</h3>');
      last = e.key;
    }
    var what = esc(e.title);
    if (e.mine) what = mark('<b>' + what + '</b>');
    var line = dot(e.color) + ' <span style="color:' + MUTED + '">' + when(e) + '</span> &nbsp;' + what;
    if (e.where) line += ' <span style="color:' + MUTED + '">\u00b7</span> <a href="https://www.google.com/maps/search/?api=1&amp;query=' +
      encodeURIComponent(e.where) + '">' + esc(e.where.split(",")[0]) + '</a>';
    line += ' <span style="color:' + MUTED + '">\u00b7</span> <a href="' + addLink(e) + '">add</a>';
    out.push('<p>' + line + '</p>');
  });

  return out.join("\n");
}

function dot(color) { return '<span style="color:' + color + '">\u25cf</span>'; }
function mark(html) { return '<span style="color:' + CORAL + '">[</span>' + html + '<span style="color:' + CORAL + '">]</span>'; }

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function dayKey(d) { return Utilities.formatDate(d, ZONE, "yyyy-MM-dd"); }

function longDay(key) {
  var p = key.split("-");
  return Utilities.formatDate(new Date(Date.UTC(+p[0], p[1] - 1, +p[2], 12)), "UTC", "EEEE, MMMM d");
}

function clock(d) {
  return Utilities.formatDate(d, ZONE, "h:mm a").replace(":00", "").replace("AM", "am").replace("PM", "pm");
}

function when(e) {
  if (e.allDay) {
    var lastDay = new Date(e.end.getTime() - 864e5);
    return dayKey(lastDay) > dayKey(e.s) ? "all day, through " + Utilities.formatDate(lastDay, ZONE, "EEE, MMM d") : "all day";
  }
  var a = clock(e.s), b = clock(e.end);
  if (e.s.getTime() === e.end.getTime()) return a;
  if (dayKey(e.s) === dayKey(e.end)) return (a + "\u2013" + b).replace(/ (am|pm)\u2013(.*) \1$/, "\u2013$2 $1");
  return a + " to " + Utilities.formatDate(e.end, ZONE, "EEE, MMM d") + ", " + b;
}

function addLink(e) {
  var dates = e.allDay
    ? Utilities.formatDate(e.s, ZONE, "yyyyMMdd") + "/" + Utilities.formatDate(e.end, ZONE, "yyyyMMdd")
    : Utilities.formatDate(e.s, "UTC", "yyyyMMdd'T'HHmmss'Z'") + "/" + Utilities.formatDate(e.end, "UTC", "yyyyMMdd'T'HHmmss'Z'");
  return "https://calendar.google.com/calendar/render?action=TEMPLATE&amp;text=" + encodeURIComponent(e.title) +
    "&amp;dates=" + dates + (e.where ? "&amp;location=" + encodeURIComponent(e.where) : "");
}


// ---- Talking to Blogger ----

function pageId() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("pageId " + PAGE_PATH);
  if (id) return id;
  var pages = blogger("GET", "/blogs/" + BLOG_ID + "/pages?fetchBodies=false&status=live&status=draft").items || [];
  var found = pages.filter(function (p) { return p.url && p.url.split("?")[0].slice(-PAGE_PATH.length) === PAGE_PATH; })[0];
  if (!found) throw new Error("No page at " + PAGE_PATH + ". Pages found: " + pages.map(function (p) { return p.url; }).join(", "));
  props.setProperty("pageId " + PAGE_PATH, found.id);
  return found.id;
}

function blogger(method, path, payload) {
  var options = {method: method, headers: {Authorization: "Bearer " + ScriptApp.getOAuthToken()}, muteHttpExceptions: true};
  if (payload) { options.contentType = "application/json"; options.payload = JSON.stringify(payload); }
  var res = UrlFetchApp.fetch("https://www.googleapis.com/blogger/v3" + path, options);
  if (res.getResponseCode() >= 300) throw new Error("Blogger said " + res.getResponseCode() + ": " + res.getContentText());
  return JSON.parse(res.getContentText() || "{}");
}
