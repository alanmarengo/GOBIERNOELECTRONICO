<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Dashboard — Gobierno Electrónico UNAJ</title>

  <!-- Chart.js + date adapter -->
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns@3.0.0/dist/chartjs-adapter-date-fns.bundle.min.js"></script>

  <!-- PapaParse -->
  <script src="https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js"></script>

  <!-- Leaflet -->
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>

  <!-- html2canvas + jsPDF -->
  <script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js"></script>

  <!-- Google Fonts -->
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@300;400;500;700&display=swap" rel="stylesheet">

  <!-- Estilos -->
  <link rel="stylesheet" href="styles.css" />
</head>
<body>

  <!-- 🟦 BARRA SUPERIOR -->
  <div class="topbar">
    <div class="topbar-container">
      <div class="logo-text">Gobierno Electrónico UNAJ</div>
      <nav class="navbar">
        <a href="#" id="aboutProjectBtn" class="nav-link">Sobre el Proyecto</a>
      </nav>
    </div>
  </div>

  <!-- 🟦 HEADER -->
  <header class="hero-header">
    <div class="header-container">
      <h1>Dashboard — Precios Históricos & Tipo de Cambio</h1>
      <div class="controls">
        <select id="selProduct"><option value="ALL">-- Producto (todos) --</option></select>
        <select id="selCompany"><option value="ALL">-- Razón Social (todas) --</option></select>
        <select id="selBrand"><option value="ALL">-- Marca (todas) --</option></select>
        <button id="resetBtn">Reset filtros</button>
      </div>
    </div>
  </header>

  <!-- 🔲 CONTENIDO CAPTURABLE -->
  <div id="captureArea">
    <main class="page">
      <!-- 📎 SIDEBAR -->
      <aside class="sidebar">
        <h3 class="sidebar-title">📤 Exportaciones</h3>
        <p class="sidebar-note">Exporta los datos y visualizaciones actuales.</p>

        <button id="btnCsvLine" class="export-btn">📊 Exportar CSV — Comparación</button>
        <button id="btnCsvPie" class="export-btn">🥧 Exportar CSV — Participación</button>

        <hr class="sidebar-sep"/>

        <button id="btnPdfPage" class="export-btn primary">🖨️ Exportar PDF — Dashboard</button>

        <small class="sidebar-hint">
          * El mapa puede mostrarse como vista representativa en PDF por restricciones CORS.
        </small>
      </aside>

      <!-- 🟩 GRID -->
      <section class="grid-wrap">
        <div class="grid">
          <div class="card chart-card"><canvas id="lineChart"></canvas></div>
          <div class="card chart-card"><canvas id="doughnutChart"></canvas></div>
          <div class="card chart-card">
            <div id="map" class="map-exportable">
              <div class="map-overlay-for-pdf">Mapa (vista representativa)</div>
            </div>
          </div>
          <div class="card chart-card" id="analysisPanel">
            <h3>Panel de análisis</h3>
            <div id="summary">Cargando datos...</div>
          </div>
        </div>
      </section>
    </main>

    <footer>
      <p>Fuente de datos: <a href="https://datos.gob.ar/" target="_blank">datos.gob.ar</a></p>
    </footer>
  </div>

  <!-- 🔹 MODAL “SOBRE EL PROYECTO” -->
  <div id="modalOverlay" class="modal-overlay hidden"></div>

  <div id="aboutModal" class="modal hidden">
    <div class="modal-header">
      <h2>Sobre el Proyecto</h2>
      <button class="close-btn" id="closeModal">&times;</button>
    </div>
    <div class="modal-tabs">
      <button class="tab-btn active" data-tab="tab1">Proyecto</button>
      <button class="tab-btn" data-tab="tab2">Dataset Surtidor</button>
      <button class="tab-btn" data-tab="tab3">Dataset Tipo de Cambio</button>
      <button class="tab-btn" data-tab="tab4">Manipulación de Datos</button>
      <button class="tab-btn" data-tab="tab5">Tecnologías</button>
    </div>

    <div class="modal-content">
      <!-- 🔹 TAB 1 -->
      <div id="tab1" class="tab active">
        <h3>Proyecto</h3>
        <p>
          Este proyecto forma parte de la cátedra de <b>Gobierno Electrónico (UNAJ)</b> y busca analizar la relación entre el
          <b>precio histórico de los combustibles en Argentina</b> y la <b>evolución del tipo de cambio dólar A3500</b>,
          mediante el uso de <b>datos públicos abiertos</b>, tecnologías libres y visualización estadística.
        </p>
      </div>

      <!-- 🔹 TAB 2 -->
      <div id="tab2" class="tab">
        <h3>Dataset — Precios históricos de surtidor</h3>
        <p><b>Fuente:</b> 
          <a href="https://datos.gob.ar/dataset/energia-precios-surtidor---resolucion-3142016/archivo/energia_f8dda0d5-2a9f-4d34-b79b-4e63de3995df" target="_blank">
            https://datos.gob.ar/dataset/energia-precios-surtidor---resolucion-3142016/archivo/energia_f8dda0d5-2a9f-4d34-b79b-4e63de3995df
          </a>
        </p>
        <ul>
          <li><b>Descripción:</b> Precios anteriores de naftas, gasoil y GNC, según declaraciones realizadas por EESS en el marco de la Resolución 314/2016.</li>
          <li><b>Responsable:</b> Secretaría de Energía — Subsecretaría de Transición y Planeamiento Energético. Dirección Nacional de Escenarios y Evaluación de Proyectos. Dirección de Información Energética.</li>
          <li><b>Formato:</b> CSV</li>
          <li><b>Temas:</b> Energía</li>
          <li><b>Frecuencia de actualización:</b> Cada hora</li>
          <li><b>Fecha de creación:</b> 21 de marzo de 2018</li>
          <li><b>Último cambio:</b> (día de la fecha)</li>
        </ul>
      </div>

      <!-- 🔹 TAB 3 -->
      <div id="tab3" class="tab">
        <h3>Dataset — Tipo de Cambio USD Futuro Dólar</h3>
        <p><b>Fuente:</b>
          <a href="https://datos.gob.ar/dataset/sspm-tipo-cambio--usd---futuro-dolar/archivo/sspm_168.1" target="_blank">
            https://datos.gob.ar/dataset/sspm-tipo-cambio--usd---futuro-dolar/archivo/sspm_168.1
          </a>
        </p>
        <ul>
          <li><b>Descripción:</b> Tipo de cambio $-USD - Futuro Dólar. Valores diarios.</li>
          <li><b>Responsable:</b> Subsecretaría de Programación Macroeconómica.</li>
          <li><b>Formato:</b> CSV</li>
          <li><b>Temas:</b> Economía y Finanzas</li>
          <li><b>Frecuencia de actualización:</b> Diario</li>
          <li><b>Fecha de creación:</b> 27 de septiembre de 2017</li>
          <li><b>Último cambio:</b> (día de la fecha)</li>
        </ul>
      </div>

      <!-- 🔹 TAB 4 -->
      <div id="tab4" class="tab">
        <h3>Manipulación y análisis de datos</h3>
        <p>
          Los datasets fueron procesados mediante <b>PapaParse</b> para la lectura eficiente de archivos CSV,
          <b>Chart.js</b> para la representación gráfica de la evolución temporal y <b>Leaflet.js</b> para la georreferenciación
          de estaciones de servicio en un mapa interactivo. Se realizaron normalizaciones de fechas, agrupaciones mensuales y
          correlaciones entre el precio del combustible y el tipo de cambio, garantizando coherencia entre ambos conjuntos.
        </p>
      </div>

      <!-- 🔹 TAB 5 -->
      <div id="tab5" class="tab">
        <h3>Tecnologías utilizadas</h3>
        <ul>
          <li>HTML5, CSS3 y JavaScript (Vanilla)</li>
          <li>Chart.js — Visualización gráfica</li>
          <li>PapaParse — Procesamiento de CSV</li>
          <li>Leaflet.js — Mapa interactivo</li>
          <li>OpenStreetMap — Fuente geográfica</li>
          <li>Datos.gob.ar — Datasets públicos abiertos</li>
        </ul>
      </div>
    </div>
  </div>

  <script src="js/dashboard.js"></script>
</body>
</html>
