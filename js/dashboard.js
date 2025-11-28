// --- CONFIGURACIÓN ---
const basePath = `${window.location.origin}/assets`;
const CSV_PRECIOS = `${basePath}/precios-historicos.csv`;
const CSV_DOLAR   = `${basePath}/datos-tipo-cambio-usd-futuro-dolar-frecuencia-diaria.csv`;

const rawPrices = [];
const rawDollar = [];

const productsSet = new Set();
const companiesSet = new Set();
const brandsSet = new Set();
const stationsMap = new Map();

// Para exportaciones
let lastLineSeries = { months: [], fuelAvg: [], usdAvg: [] };
let lastPie = { labels: [], values: [] };

function safeNum(v){
  if(v === null || v === undefined) return null;
  const n = parseFloat(String(v).replace(',', '.'));
  return isNaN(n) ? null : n;
}
function parseDateFlexible(s){
  if(!s) return null;
  if(/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(s);
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if(m) return new Date(+m[3], +m[2]-1, +m[1]);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
function monthKeyFromDate(d){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }

// ---------- PARSEO ----------
Papa.parse(CSV_PRECIOS,{
  download:true,
  header:true,
  skipEmptyLines:true,
  step: r=>{
    const row=r.data;
    const precio=safeNum(row.precio);
    const date=parseDateFlexible(row.fecha_vigencia);
    if(!precio||!date) return;

    const mk=monthKeyFromDate(date);
    const empresa=row.empresa?.trim()||'SIN_EMPRESA';
    const producto=row.producto||'SIN_PRODUCTO';
    const marca=row.empresabandera||'SIN_MARCA';
    const id=row.idempresa||'0';
    const lat=safeNum(row.latitud);
    const lng=safeNum(row.longitud);
    const dir=row.direccion||'';

    rawPrices.push({idempresa:id,empresa,producto,marca,price:precio,date,monthKey:mk,lat,lng,direccion:dir});
    productsSet.add(producto);
    companiesSet.add(empresa);
    brandsSet.add(marca);

    if(lat && lng && !stationsMap.has(id)){
      stationsMap.set(id,{empresa,marca,lat,lng,direccion:dir,price:precio});
    }
  },
  complete:()=>Papa.parse(CSV_DOLAR,{
    download:true,
    header:true,
    skipEmptyLines:true,
    step: r=>{
      const d=parseDateFlexible(r.data.indice_tiempo);
      if(!d)return;
      const v=safeNum(r.data.tipo_cambio_a3500);
      if(!v)return;
      rawDollar.push({date:d,monthKey:monthKeyFromDate(d),value:v});
    },
    complete:initUIAfterData
  })
});

// ---------- UI ----------
let mapObj, markersLayer, lineChart, doughnutChart;
let globalDoughnutData = null;

function initUIAfterData(){
  fillSelect('selProduct',productsSet);
  fillSelect('selCompany',companiesSet);
  fillSelect('selBrand',brandsSet);

  // Mapa base
  mapObj=L.map('map').setView([-34.6,-58.4],5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'}).addTo(mapObj);
  markersLayer=L.layerGroup().addTo(mapObj);

  // Gráfico línea
  const ctx=document.getElementById('lineChart').getContext('2d');
  lineChart=new Chart(ctx,{
    type:'line',
    data:{labels:[],datasets:[
      {label:'Precio Promedio Combustible (ARS)',data:[],borderColor:'#0056b3',yAxisID:'y1',tension:0.3},
      {label:'Dólar A3500 (USD)',data:[],borderColor:'#ff6600',yAxisID:'y2',tension:0.3}
    ]},
    options:{
      responsive:true,
      maintainAspectRatio:false,
      scales:{
        x:{type:'time',time:{unit:'month',displayFormats:{month:'yyyy-MM-dd'}}},
        y1:{type:'linear',position:'left'},
        y2:{type:'linear',position:'right',grid:{drawOnChartArea:false}}
      },
      plugins:{
        title:{
          display:true,
          text:'Comparación entre precio de combustible y dólar',
          color:'#0072bb',
          font:{size:18,weight:'bold'},
          align:'center',
          padding:{bottom:15}
        },
        legend:{
          position:'bottom',
          labels:{ color:'#333', font:{size:13} }
        }
      },
      layout:{padding:{top:20,bottom:10}}
    }
  });

  // Gráfico de torta
  const ctx2=document.getElementById('doughnutChart').getContext('2d');
  doughnutChart=new Chart(ctx2,{
    type:'doughnut',
    data:{labels:[],datasets:[{data:[],backgroundColor:[]}]},
    options:{
      responsive:true,
      maintainAspectRatio:false,
      plugins:{
        title:{
          display:true,
          text:'Porcentaje de participación de empresas',
          color:'#0072bb',
          font:{size:18,weight:'bold'},
          align:'center',
          padding:{bottom:15}
        },
        legend:{
          position:'bottom',
          labels:{ color:'#333', font:{size:13} }
        }
      }
    }
  });

  // Eventos de filtros
  document.getElementById('selBrand').addEventListener('change',()=>{ resetFiltersExcept('selBrand'); updateAll(false); });
  document.getElementById('selCompany').addEventListener('change',()=>{ resetFiltersExcept('selCompany'); updateAll(false); });
  document.getElementById('selProduct').addEventListener('change',()=>{ updateAll(true, true); });

  document.getElementById('resetBtn').addEventListener('click',()=>{
    ['selProduct','selCompany','selBrand'].forEach(id=>document.getElementById(id).value='ALL');
    updateAll(true);
  });

  // Exportaciones
  wireExportButtons();

  updateAll(true);
}

function resetFiltersExcept(idKeep){
  ['selProduct','selCompany','selBrand'].forEach(id=>{
    if(id!==idKeep) document.getElementById(id).value='ALL';
  });
}
function fillSelect(id,set){
  const sel=document.getElementById(id);
  Array.from(set).sort().forEach(v=>{
    const o=document.createElement('option');
    o.value=v; o.textContent=v;
    sel.appendChild(o);
  });
}

function updateAll(rebuildDoughnut, skipMap=false){
  const summary=document.getElementById('summary');
  const selP=document.getElementById('selProduct').value;
  const selC=document.getElementById('selCompany').value;
  const selB=document.getElementById('selBrand').value;

  const filtered=rawPrices.filter(r=>
    (selP==='ALL'||r.producto===selP)&&
    (selC==='ALL'||r.empresa===selC)&&
    (selB==='ALL'||r.marca===selB)
  );

  const prices={},dollars={};
  filtered.forEach(r=>{
    if(!r.monthKey)return;
    if(!prices[r.monthKey])prices[r.monthKey]=[];
    prices[r.monthKey].push(r.price);
  });
  rawDollar.forEach(d=>{
    if(!d.monthKey)return;
    if(!dollars[d.monthKey])dollars[d.monthKey]=[];
    dollars[d.monthKey].push(d.value);
  });

  const months=Object.keys(prices).filter(m=>dollars[m]).sort();
  const labels=months.map(m=>new Date(m+'-01'));
  const avgP=months.map(m=>avg(prices[m]));
  const avgD=months.map(m=>avg(dollars[m]));

  lastLineSeries = { months: months, fuelAvg: avgP, usdAvg: avgD };

  if(lineChart){
    lineChart.data.labels=labels;
    lineChart.data.datasets[0].data=avgP;
    lineChart.data.datasets[1].data=avgD;
    lineChart.update();
  }

  if(rebuildDoughnut || !globalDoughnutData){
    const base = selP === 'ALL' ? rawPrices : rawPrices.filter(r => r.producto === selP);
    const count={};
    base.forEach(r=>{ count[r.marca]=(count[r.marca]||0)+1; });
    const top=Object.entries(count).sort((a,b)=>b[1]-a[1]).slice(0,6);
    const labelsPie=top.map(t=>t[0]);
    const dataPie=top.map(t=>t[1]);
    const colorsPie=labelsPie.map((_,i)=>`hsl(${i*60},70%,55%)`);

    const total=dataPie.reduce((a,b)=>a+b,0);
    const labelsWithPct=labelsPie.map((l,i)=>`${l} – ${((dataPie[i]/total)*100).toFixed(1)}%`);

    doughnutChart.data.labels=labelsWithPct;
    doughnutChart.data.datasets[0].data=dataPie;
    doughnutChart.data.datasets[0].backgroundColor=colorsPie;
    doughnutChart.update();

    globalDoughnutData={labels:labelsWithPct,data:dataPie,colors:colorsPie};
  } else {
    doughnutChart.update();
  }

  lastPie = {
    labels: doughnutChart.data.labels.slice(),
    values: doughnutChart.data.datasets[0].data.slice()
  };

  if(!skipMap){
    markersLayer.clearLayers();
    const markers=[];
    const addMarker=(lat,lng,popup)=>{
      if(!isFinite(lat)||!isFinite(lng))return;
      const m=L.circleMarker([lat,lng],{radius:6}).bindPopup(popup);
      markersLayer.addLayer(m);markers.push([lat,lng]);
    };

    if(selC!=='ALL'){
      for(const s of stationsMap.values()){
        if(s.empresa===selC)addMarker(s.lat,s.lng,`<b>${s.empresa}</b><br>${s.direccion}<br>Precio: ${s.price}`);
      }
    }else if(selB!=='ALL'){
      for(const s of stationsMap.values()){
        if(s.marca===selB)addMarker(s.lat,s.lng,`<b>${s.empresa}</b><br>${s.marca}<br>Precio: ${s.price}`);
      }
    }

    if(markers.length===1) mapObj.setView(markers[0],14);
    else if(markers.length>1) mapObj.fitBounds(L.latLngBounds(markers),{maxZoom:10});
  }

  if(months.length>1){
    const lastMonth=months[months.length-1];
    const firstMonth=months[0];
    const currentFuel=avgP[avgP.length-1].toFixed(2);
    const currentUsd=avgD[avgD.length-1].toFixed(2);
    const variationFuel=((avgP[avgP.length-1]-avgP[0])/avgP[0]*100).toFixed(2);
    const variationUsd=((avgD[avgD.length-1]-avgD[0])/avgD[0]*100).toFixed(2);
    const diff=variationFuel-variationUsd;

    let icon='', color='', relation='';
    if(Math.abs(diff)<5){ icon='⏺️'; color='#777'; relation='Evolución similar'; }
    else if(diff>0){ icon='🔺'; color='red'; relation='El combustible sube más que el dólar'; }
    else { icon='🔻'; color='green'; relation='El combustible sube menos que el dólar'; }

    summary.innerHTML = `
      <b>Periodo analizado:</b> ${firstMonth} → ${lastMonth}<br>
      <b>Precio promedio actual de combustible:</b> $${currentFuel} ARS<br>
      <b>Tipo de cambio actual (A3500):</b> $${currentUsd} ARS/USD<br>
      <b>Variación combustible:</b> ${variationFuel}%<br>
      <b>Variación dólar:</b> ${variationUsd}%<br>
      <b style="color:${color}">${icon} ${relation}</b>
    `;
  } else {
    summary.innerHTML='Datos insuficientes para análisis temporal.';
  }
}

function avg(arr){return arr.reduce((a,b)=>a+b,0)/arr.length;}

// ======== MODAL “SOBRE EL PROYECTO” ========
const modal = document.getElementById('aboutModal');
const overlay = document.getElementById('modalOverlay');
const openBtn = document.getElementById('aboutProjectBtn');
const closeBtn = document.getElementById('closeModal');
const tabButtons = document.querySelectorAll('.tab-btn');
const tabs = document.querySelectorAll('.tab');

openBtn.addEventListener('click', e => {
  e.preventDefault();
  modal.classList.add('active');
  overlay.classList.add('active');
  document.body.style.overflow = 'hidden';
});
function closeModal() {
  modal.classList.remove('active');
  overlay.classList.remove('active');
  document.body.style.overflow = '';
}
closeBtn.addEventListener('click', closeModal);
overlay.addEventListener('click', closeModal);
tabButtons.forEach(btn => {
  btn.addEventListener('click', () => {
    tabButtons.forEach(b => b.classList.remove('active'));
    tabs.forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

// ================== EXPORTACIONES (CSV + PDF) ==================
function wireExportButtons(){
  document.getElementById('btnCsvLine').addEventListener('click', exportCsvLine);
  document.getElementById('btnCsvPie').addEventListener('click', exportCsvPie);
  document.getElementById('btnPdfPage').addEventListener('click', exportPdfPage);
}

function downloadCSV(filename, rows){
  const csv = rows.map(r => r.map(x => {
    const s = (x ?? '').toString();
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g,'""')}"` : s;
  }).join(';')).join('\n');
  const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function exportCsvLine(){
  const rows = [['mes','precio_promedio_combustible_ars','dolar_a3500']];
  for(let i=0;i<lastLineSeries.months.length;i++){
    rows.push([lastLineSeries.months[i], lastLineSeries.fuelAvg[i].toFixed(2), lastLineSeries.usdAvg[i].toFixed(2)]);
  }
  downloadCSV('comparacion_precios_vs_dolar.csv', rows);
}

function exportCsvPie(){
  const rows = [['empresa','cantidad']];
  for(let i=0;i<lastPie.labels.length;i++){
    const raw = lastPie.labels[i];
    const empresa = (raw.split('–')[0] || raw).trim();
    rows.push([empresa, lastPie.values[i]]);
  }
  downloadCSV('participacion_empresas.csv', rows);
}

async function exportPdfPage(){
  const captureEl = document.getElementById('captureArea');
  document.body.classList.add('exporting');
  await new Promise(r => setTimeout(r, 150));

  const canvas = await html2canvas(captureEl, {
    scale: 2,
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#ffffff'
  });

  document.body.classList.remove('exporting');

  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF('p','mm','a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  if (imgHeight <= pageHeight) {
    pdf.addImage(imgData, 'JPEG', 0, 0, imgWidth, imgHeight);
  } else {
    const pxPerMM = canvas.width / imgWidth;
    const pageHeightPx = pageHeight * pxPerMM;
    let remaining = canvas.height;
    let position = 0;
    const pageCanvas = document.createElement('canvas');
    const pageCtx = pageCanvas.getContext('2d');

    while (remaining > 0) {
      pageCanvas.width = canvas.width;
      pageCanvas.height = Math.min(pageHeightPx, remaining);
      pageCtx.drawImage(
        canvas, 0, position, canvas.width, pageCanvas.height,
        0, 0, canvas.width, pageCanvas.height
      );

      const imgPage = pageCanvas.toDataURL('image/jpeg', 0.95);
      if (position === 0)
        pdf.addImage(imgPage, 'JPEG', 0, 0, imgWidth, (pageCanvas.height * imgWidth) / canvas.width);
      else
        pdf.addPage().addImage(imgPage, 'JPEG', 0, 0, imgWidth, (pageCanvas.height * imgWidth) / canvas.width);

      remaining -= pageHeightPx;
      position += pageHeightPx;
    }
  }

  pdf.save('dashboard_gobierno_electronico.pdf');
}
