import fs from 'fs'
import path from 'path'
import AdmZip from 'adm-zip'
import { PDFDocument } from 'pdf-lib'

const IMG_RE = /\.(jpe?g|png)$/i
const READER_IMG_RE = /\.(jpe?g|png|webp|gif)$/i

/**
 * Construye un lector HTML autocontenido (imágenes embebidas en base64)
 * para ver un CBZ dentro de la app, sin Kindle ni visores externos.
 * @returns {string} ruta del .html generado
 */
export function cbzToReaderHtml(cbzPath, outDir, title = 'Vista previa') {
  if (!fs.existsSync(cbzPath)) throw new Error('No se encontró el archivo: ' + cbzPath)
  fs.mkdirSync(outDir, { recursive: true })

  const zip = new AdmZip(cbzPath)
  const entries = zip
    .getEntries()
    .filter((e) => !e.isDirectory && READER_IMG_RE.test(e.entryName))
    .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true, sensitivity: 'base' }))
  if (entries.length === 0) throw new Error('El archivo no contiene imágenes.')

  const pages = entries.map((e) => {
    const ext = path.extname(e.entryName).slice(1).toLowerCase()
    const mime = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'gif' ? 'image/gif' : 'image/jpeg'
    return `data:${mime};base64,${e.getData().toString('base64')}`
  })

  const safeTitle = String(title).replace(/[<&>"]/g, '')
  const html = READER_HTML
    .split('__TITLE__').join(safeTitle)
    .replace('__PAGES__', JSON.stringify(pages))

  const outPath = path.join(outDir, `reader-${path.basename(cbzPath, path.extname(cbzPath))}.html`)
  fs.writeFileSync(outPath, html, 'utf-8')
  return outPath
}

/**
 * Plantilla del lector de manga paginado (autocontenido). Marcadores:
 *   __TITLE__  título de la obra
 *   __PAGES__  array JSON de data-URLs
 * Sin backticks ni ${} en el <script> para no colisionar con este archivo.
 */
const READER_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>__TITLE__</title>
<style>
:root{--bg:#14110c;--panel:#1b160f;--bd:#33291b;--txt:#f2ecdf;--muted:#978c7a;--primary:#d9492b;--serif:'Yu Mincho','Hiragino Mincho ProN',Georgia,serif;--ui:'Segoe UI',system-ui,sans-serif}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--bg);overflow:hidden;font-family:var(--ui);color:var(--txt);user-select:none}
#stage{position:absolute;inset:44px 0 52px;display:flex;align-items:center;justify-content:center;gap:2px;overflow:auto}
#stage.fit-original{align-items:flex-start}
#stage img{display:block;box-shadow:0 8px 30px rgba(0,0,0,.6);background:#0d0a06}
.fit-height img{height:100%;width:auto;max-width:none}
.fit-width img{width:100%;height:auto;max-height:none}
.fit-original img{max-width:none;height:auto}
.fit-width,.fit-original{align-items:flex-start}
#stage.two img{height:100%;width:auto}
.anim-r{animation:inR .22s ease}.anim-l{animation:inL .22s ease}
@keyframes inR{from{transform:translateX(44px);opacity:.25}to{transform:none;opacity:1}}
@keyframes inL{from{transform:translateX(-44px);opacity:.25}to{transform:none;opacity:1}}
#zoneL,#zoneR{position:absolute;top:44px;bottom:52px;width:32%;z-index:5;cursor:pointer}
#zoneL{left:0}#zoneR{right:0}
#zoneL:hover,#zoneR:hover{background:linear-gradient(90deg,rgba(217,73,43,.08),transparent)}
#zoneR:hover{background:linear-gradient(-90deg,rgba(217,73,43,.08),transparent)}
.topbar,.bottombar{position:absolute;left:0;right:0;z-index:10;display:flex;align-items:center;gap:10px;padding:0 16px;background:var(--panel);border-color:var(--bd)}
.topbar{top:0;height:44px;border-bottom:1px solid var(--bd)}
.bottombar{bottom:0;height:52px;border-top:1px solid var(--bd)}
.mark{width:20px;height:20px;border-radius:2px;background:var(--primary);display:grid;place-items:center;font-family:var(--serif);font-weight:800;font-size:12px;color:#fdf0e8;transform:rotate(-4deg)}
.title{font-family:var(--serif);font-size:14px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:1}
.spacer{flex:1}
.tbtn{height:28px;padding:0 11px;background:transparent;border:1px solid var(--bd);color:var(--muted);border-radius:2px;font-family:var(--ui);font-size:10px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;transition:all .12s}
.tbtn:hover{color:var(--txt);border-color:#4a3c2b}
.tbtn.on{background:var(--primary);border-color:var(--primary);color:#fdf0e8;font-weight:700}
.nav{width:38px;height:34px;font-size:16px;display:grid;place-items:center;padding:0}
.pageinfo{font-family:var(--ui);font-size:12px;color:var(--muted);min-width:74px;text-align:center;letter-spacing:.04em}
#slider{flex:1;-webkit-appearance:none;appearance:none;height:4px;background:var(--bd);border-radius:2px;outline:none;cursor:pointer}
#slider::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;border-radius:50%;background:var(--primary);cursor:pointer;box-shadow:0 0 0 3px rgba(217,73,43,.2)}
.hint{position:absolute;bottom:60px;left:50%;transform:translateX(-50%);z-index:20;background:rgba(13,10,6,.92);border:1px solid var(--bd);border-radius:3px;padding:14px 18px;font-size:12px;color:var(--muted);line-height:1.8;display:none;max-width:420px}
.hint.show{display:block}
.hint b{color:var(--txt);font-family:var(--serif)}
kbd{font-family:var(--ui);background:#0d0a06;border:1px solid var(--bd);border-radius:2px;padding:1px 6px;color:var(--txt);font-size:11px}
.end{position:absolute;inset:44px 0 52px;display:none;align-items:center;justify-content:center;flex-direction:column;gap:8px;color:var(--muted);font-family:var(--serif);font-size:16px}
.end.show{display:flex}
</style></head>
<body>
<div class="topbar">
  <span class="mark">K</span>
  <span class="title" id="title">__TITLE__</span>
  <button class="tbtn" id="btnDir" title="Dirección de lectura">→ Occidental</button>
  <button class="tbtn" id="btnMode" title="Una o dos páginas">1 página</button>
  <button class="tbtn" id="btnFit" title="Ajuste de imagen">Ajustar alto</button>
  <button class="tbtn" id="btnHelp" title="Atajos">?</button>
</div>
<div id="zoneL"></div>
<div id="stage" class="fit-height"><img id="imgA"><img id="imgB" style="display:none"></div>
<div id="zoneR"></div>
<div class="end" id="end"><div>― 終 ―</div><div style="font-size:12px">Fin del capítulo</div></div>
<div class="hint" id="hint">
  <b>Atajos</b><br>
  <kbd>←</kbd> <kbd>→</kbd> pasar página &nbsp; <kbd>espacio</kbd> avanzar<br>
  <kbd>↑</kbd> <kbd>↓</kbd> también pasan &nbsp; <kbd>Inicio</kbd> <kbd>Fin</kbd><br>
  Clic en los bordes de la página también pasa<br>
  <kbd>F</kbd> pantalla completa &nbsp; <kbd>D</kbd> dirección &nbsp; <kbd>2</kbd> doble
</div>
<div class="bottombar">
  <button class="tbtn nav" id="btnPrev">‹</button>
  <span class="pageinfo" id="pageinfo">1 / 1</span>
  <input type="range" id="slider" min="0" value="0">
  <button class="tbtn nav" id="btnNext">›</button>
</div>
<script>
var PAGES=__PAGES__;
var idx=0,rtl=false,two=false,fit='height';
var stage=document.getElementById('stage'),imgA=document.getElementById('imgA'),imgB=document.getElementById('imgB');
var info=document.getElementById('pageinfo'),slider=document.getElementById('slider'),endEl=document.getElementById('end');
slider.max=PAGES.length-1;
try{var p=JSON.parse(localStorage.getItem('kh-reader')||'{}');if(p.rtl)rtl=true;if(p.two)two=true;if(p.fit)fit=p.fit;}catch(e){}
function save(){try{localStorage.setItem('kh-reader',JSON.stringify({rtl:rtl,two:two,fit:fit}));}catch(e){}}
function preload(i){[i-1,i+1,i+2].forEach(function(n){if(n>=0&&n<PAGES.length){var im=new Image();im.src=PAGES[n];}});}
function render(dir){
  endEl.classList.remove('show');
  stage.className=(two?'two ':'')+'fit-'+fit;
  var cls=dir===0?'':(dir>0?(rtl?'anim-l':'anim-r'):(rtl?'anim-r':'anim-l'));
  if(two){
    imgB.style.display='';
    var a=idx,b=idx+1;
    if(rtl){imgA.src=PAGES[b]||'';imgB.src=PAGES[a]||'';imgB.style.visibility=PAGES[b]?'visible':'hidden';imgA.style.visibility=PAGES[b]?'visible':'hidden';if(!PAGES[b]){imgA.src=PAGES[a];imgB.style.display='none';}}
    else{imgA.src=PAGES[a]||'';imgB.src=PAGES[b]||'';if(!PAGES[b])imgB.style.display='none';}
  }else{
    imgB.style.display='none';imgA.src=PAGES[idx];
  }
  imgA.className=cls;imgB.className=cls;
  if(cls){setTimeout(function(){imgA.className='';imgB.className='';},240);}
  var human=two?((idx+1)+(PAGES[idx+1]?'–'+(idx+2):'')):(idx+1);
  info.textContent=human+' / '+PAGES.length;
  slider.value=idx;
  stage.scrollTop=0;stage.scrollLeft=0;
  preload(idx);
}
function step(){return two?2:1;}
function go(delta){
  var d=delta>0?1:-1;
  var ni=idx+d*step();
  if(ni>=PAGES.length){endEl.classList.add('show');return;}
  if(ni<0)ni=0;
  idx=ni;render(d);
}
function next(){go(1);}
function prev(){go(-1);}
function setDir(v){rtl=v;document.getElementById('btnDir').textContent=rtl?'← Manga':'→ Occidental';document.getElementById('btnDir').classList.toggle('on',rtl);save();render(0);}
function setTwo(v){two=v;document.getElementById('btnMode').textContent=two?'2 páginas':'1 página';document.getElementById('btnMode').classList.toggle('on',two);if(two&&idx%2)idx--;save();render(0);}
function cycleFit(){fit=fit==='height'?'width':fit==='width'?'original':'height';document.getElementById('btnFit').textContent=fit==='height'?'Ajustar alto':fit==='width'?'Ajustar ancho':'Tamaño real';save();render(0);}
document.getElementById('btnPrev').onclick=prev;
document.getElementById('btnNext').onclick=next;
document.getElementById('btnDir').onclick=function(){setDir(!rtl);};
document.getElementById('btnMode').onclick=function(){setTwo(!two);};
document.getElementById('btnFit').onclick=cycleFit;
document.getElementById('btnHelp').onclick=function(){document.getElementById('hint').classList.toggle('show');};
document.getElementById('zoneL').onclick=function(){rtl?next():prev();};
document.getElementById('zoneR').onclick=function(){rtl?prev():next();};
slider.oninput=function(){idx=parseInt(slider.value,10);if(two&&idx%2)idx--;render(0);};
document.addEventListener('keydown',function(e){
  var k=e.key;
  if(k==='ArrowRight'){rtl?prev():next();e.preventDefault();}
  else if(k==='ArrowLeft'){rtl?next():prev();e.preventDefault();}
  else if(k==='ArrowDown'||k===' '||k==='PageDown'){next();e.preventDefault();}
  else if(k==='ArrowUp'||k==='PageUp'){prev();e.preventDefault();}
  else if(k==='Home'){idx=0;render(0);}
  else if(k==='End'){idx=(PAGES.length-1);if(two&&idx%2)idx--;render(0);}
  else if(k==='d'||k==='D'){setDir(!rtl);}
  else if(k==='2'){setTwo(!two);}
  else if(k==='f'||k==='F'){if(!document.fullscreenElement)document.documentElement.requestFullscreen();else document.exitFullscreen();}
  else if(k==='Escape'){document.getElementById('hint').classList.remove('show');}
});
document.getElementById('btnDir').textContent=rtl?'← Manga':'→ Occidental';
document.getElementById('btnDir').classList.toggle('on',rtl);
document.getElementById('btnMode').textContent=two?'2 páginas':'1 página';
document.getElementById('btnMode').classList.toggle('on',two);
document.getElementById('btnFit').textContent=fit==='height'?'Ajustar alto':fit==='width'?'Ajustar ancho':'Tamaño real';
render(0);
</script></body></html>`

/**
 * Conversor integrado (sin Calibre ni KCC): convierte un CBZ a PDF.
 * El Kindle lee PDF por USB, así que esto funciona "llave en mano".
 * @returns {Promise<string>} ruta del PDF generado
 */
export async function cbzToPdf(cbzPath, outDir) {
  if (!fs.existsSync(cbzPath)) {
    throw new Error('No se encontró el archivo a convertir: ' + cbzPath)
  }
  const dir = outDir || path.dirname(cbzPath)
  fs.mkdirSync(dir, { recursive: true })

  let entries
  try {
    const zip = new AdmZip(cbzPath)
    entries = zip
      .getEntries()
      .filter((e) => !e.isDirectory && IMG_RE.test(e.entryName))
      .sort((a, b) => a.entryName.localeCompare(b.entryName, undefined, { numeric: true, sensitivity: 'base' }))
  } catch {
    throw new Error('No se pudo leer el CBZ (¿formato CBR? El conversor integrado solo soporta CBZ).')
  }
  if (entries.length === 0) {
    throw new Error('El archivo no contiene imágenes.')
  }

  const pdf = await PDFDocument.create()
  let added = 0
  for (const entry of entries) {
    try {
      const buf = entry.getData()
      const isPng = /\.png$/i.test(entry.entryName)
      const img = isPng ? await pdf.embedPng(buf) : await pdf.embedJpg(buf)
      const page = pdf.addPage([img.width, img.height])
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
      added++
    } catch {
      // Si una imagen concreta falla (formato raro), intentamos el otro decodificador.
      try {
        const buf = entry.getData()
        const isPng = /\.png$/i.test(entry.entryName)
        const img = isPng ? await pdf.embedJpg(buf) : await pdf.embedPng(buf)
        const page = pdf.addPage([img.width, img.height])
        page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height })
        added++
      } catch {
        /* página ilegible: se omite */
      }
    }
  }

  if (added === 0) {
    throw new Error('No se pudo incrustar ninguna página en el PDF.')
  }

  const bytes = await pdf.save()
  const out = path.join(dir, path.basename(cbzPath, path.extname(cbzPath)) + '.pdf')
  fs.writeFileSync(out, bytes)
  return out
}
