
const state = { airports: [], perf: null };

// Simple debounce
function debounce(fn, delay=200){ let t; return (...args)=>{ clearTimeout(t); t=setTimeout(()=>fn(...args), delay); } }

async function loadData(){
  const [air, perf] = await Promise.all([
    fetch('airports.json').then(r=>r.json()),
    fetch('performance.json').then(r=>r.json())
  ]);
  state.airports = air;
  state.perf = perf;
}

function airportToString(a){
  const code = a.code || a.icao || a.gps || a.iata || '';
  const muni = a.municipality ? ` – ${a.municipality}` : '';
  return `${code ? '['+code+'] ' : ''}${a.name}${muni} · ${a.elev_ft} ft`;
}

function setupSearch(){
  const input = document.getElementById('airportSearch');
  const elev = document.getElementById('elev');
  const suggWrap = document.getElementById('suggestions');
  const box = document.createElement('div');
  suggWrap.appendChild(box);
  const render = debounce(()=>{
    const q = input.value.trim().toLowerCase();
    box.innerHTML = '';
    if(!q) return;
    const matches = state.airports.filter(a=>{
      return [a.name, a.icao, a.gps, a.iata, a.municipality].filter(Boolean).some(v=>String(v).toLowerCase().includes(q));
    }).slice(0,30);
    if(matches.length===0) return;
    matches.forEach(a=>{
      const item = document.createElement('div');
      item.className = 'suggestion-item';
      item.textContent = airportToString(a);
      item.addEventListener('click', ()=>{
        input.value = airportToString(a);
        elev.value = a.elev_ft || '';
        box.innerHTML='';
      });
      box.appendChild(item);
    });
  }, 120);
  input.addEventListener('input', render);
  document.addEventListener('click', (e)=>{ if(!suggWrap.contains(e.target)) box.innerHTML=''; });
}

function pickBand(elevFt){
  const bands = state.perf.bands;
  // Convert band label "lo-hi" to numeric range and pick matching
  const entries = Object.entries(bands).filter(([k,v])=>v && !v.error);
  for(const [label, data] of entries){
    const parts = label.split('-');
    const lo = parseInt(parts[0],10), hi = parseInt(parts[1],10);
    if(elevFt >= lo && elevFt <= hi) return label;
  }
  // Fallback lowest
  return entries.length? entries[0][0] : null;
}

function bilerp(x, x0, x1, y, y0, y1, f00, f10, f01, f11){
  // Bilinear interpolation on rectangle (x0,y0)-(x1,y1)
  if(x0===x1 && y0===y1) return f00;
  if(x0===x1) { // linear in y
    const t=(y-y0)/(y1-y0); return f00 + t*(f01-f00);
  }
  if(y0===y1) { // linear in x
    const t=(x-x0)/(x1-x0); return f00 + t*(f10-f00);
  }
  const tx=(x-x0)/(x1-x0), ty=(y-y0)/(y1-y0);
  return f00*(1-tx)*(1-ty) + f10*tx*(1-ty) + f01*(1-tx)*ty + f11*tx*ty;
}

function interpValue(band, weight, temp, key){
  const data = state.perf.bands[band];
  const W = data.weights; const T = data.temps;
  // Clamp
  const w = Math.min(Math.max(weight, W[0]), W[W.length-1]);
  const t = Math.min(Math.max(Math.round(temp), T[0]), T[T.length-1]);
  // Find neighbors
  const w0 = W.reduce((a,b)=> b<=w? b : a, W[0]);
  const w1 = W.find(b=> b>=w) ?? W[W.length-1];
  const t0 = T.reduce((a,b)=> b<=t? b : a, T[0]);
  const t1 = T.find(b=> b>=t) ?? T[T.length-1];
  const g = data.grid;
  const get = (Wv,Tv)=> (g[String(Wv)] && g[String(Wv)][String(Tv)] ? g[String(Wv)][String(Tv)][key] : null);
  const f00 = get(w0,t0), f10=get(w1,t0), f01=get(w0,t1), f11=get(w1,t1);
  // If missing any corner, fall back progressively
  const vals=[f00,f10,f01,f11].filter(v=>v!=null);
  if(vals.length===0) return null;
  if(vals.length<4){ return vals.reduce((a,b)=>a+b,0)/vals.length; }
  return bilerp(w, w0, w1, t, t0, t1, f00,f10,f01,f11);
}

function format(n, decimals=0){ if(n==null || isNaN(n)) return '—'; return Number(n).toFixed(decimals); }

function calculate(){
  const elev = parseFloat(document.getElementById('elev').value);
  const weight = parseFloat(document.getElementById('weight').value);
  const temp = parseFloat(document.getElementById('temp').value);
  if(!state.perf) return;
  if(isNaN(elev) || isNaN(weight) || isNaN(temp)) { alert('Please enter elevation, weight and temperature.'); return; }
  const band = pickBand(elev);
  if(!band){ alert('No performance band available for this elevation.'); return; }
  const keys = ['fan_rpm','v1_zero','v1_20','vr','v2','tofl_zero','tofl_20','se_speed','se_fan','me_fan','vref','lfl_zero','lfl_20'];
  const out = {};
  keys.forEach(k=>{ out[k] = interpValue(band, weight, temp, k); });
  // Render
  document.getElementById('results').hidden = false;
  document.getElementById('bandUsed').textContent = band;
  document.getElementById('fan').textContent = format(out.fan_rpm,1);
  document.getElementById('v1z').textContent = format(out.v1_zero,0);
  document.getElementById('v120').textContent = format(out.v1_20,0);
  document.getElementById('vr').textContent = format(out.vr,0);
  document.getElementById('v2').textContent = format(out.v2,0);
  document.getElementById('tofl0').textContent = format(out.tofl_zero,0);
  document.getElementById('tofl20').textContent = format(out.tofl_20,0);
  document.getElementById('ses').textContent = format(out.se_speed,0);
  document.getElementById('sefan').textContent = format(out.se_fan,1);
  document.getElementById('mefan').textContent = format(out.me_fan,1);
  document.getElementById('vref').textContent = format(out.vref,0);
  document.getElementById('lfl0').textContent = format(out.lfl_zero,0);
  document.getElementById('lfl20').textContent = format(out.lfl_20,0);
}

function registerSW(){
  if('serviceWorker' in navigator){ navigator.serviceWorker.register('service-worker.js'); }
}

window.addEventListener('load', async()=>{
  await loadData();
  setupSearch();
  document.getElementById('calcBtn').addEventListener('click', calculate);
  registerSW();
});
