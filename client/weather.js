// Weather phrase parser (Open-Meteo, no key): "what's the weather in Bled", "weather in Bled",
// "weather for Bled", "forecast for Bled", and a bare place: "weather Bled", "Bled weather". Matched word by word, case-insensitive; the place keeps the casing
// it was typed with. Every command starts with a fixed phrase, so a question about the weather API or a request
// to build a weather app never matches, and there is no regex to backtrack.
// Apps call the gateway's weather.find_place and weather.forecast with the place this returns.
import { words } from './words.js';

// Drops trailing . , ! ? with a loop, not a regex, so a long run of them cannot cost super-linear time.
const trimEnd = (s) => {
  let e = s.length;
  while (e > 0 && '.,!?'.includes(s[e - 1])) e--;
  return s.slice(0, e);
};

// {cmd: 'forecast', place} for a weather command, or null for anything else.
export function parseWeatherCommand(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 200) return null;
  const w = words(raw);
  const l = w.map((x) => x.toLowerCase().replace(/’/g, "'"));
  let i = 0;
  if ((l[0] === "what's" || l[0] === 'whats') && l[1] === 'the' && (l[2] === 'weather' || l[2] === 'forecast')) i = 3;
  else if (l[0] === 'what' && l[1] === 'is' && l[2] === 'the' && (l[3] === 'weather' || l[3] === 'forecast')) i = 4;
  else if (l[0] === 'weather' || l[0] === 'forecast') i = 1;
  else return placeFirst(w, l);
  if (l[i] === 'in' || l[i] === 'for' || l[i] === 'at') i++;
  else if (i === 1 && bare(l.slice(1))) {} // "weather Ljubljana": a short place right after the word
  else return null; // "what's the weather like" or "weather app" is not a place
  const place = trimEnd(w.slice(i).join(' ').trim()).trim();
  return place ? { cmd: 'forecast', place } : null;
}

// Words that make "weather X" a request about something else ("weather app", "weather api"), not a place.
const NOT_PLACE = new Set(['app', 'apps', 'api', 'widget', 'website', 'site', 'like', 'data', 'station', 'report', 'map', 'code', 'script', 'bot', 'service', 'today', 'tomorrow', 'now', 'forecast', 'is', 'was', 'will', 'and', 'or', 'of', 'for', 'my', 'a', 'the']);
// A bare place: one to four words, none of them a NOT_PLACE word.
const bare = (l) => l.length >= 1 && l.length <= 4 && l.every((x) => !NOT_PLACE.has(trimEnd(x)));

// "Ljubljana weather" / "Bled forecast": the place first, then the word.
function placeFirst(w, l) {
  const last = trimEnd(l[l.length - 1] || '');
  if (l.length < 2 || l.length > 5 || (last !== 'weather' && last !== 'forecast') || !bare(l.slice(0, -1))) return null;
  return { cmd: 'forecast', place: w.slice(0, -1).join(' ') };
}
