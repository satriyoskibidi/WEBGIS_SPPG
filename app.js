async function main() {
  try {
    await loadAll();
  } catch (error) {
    const warning = document.getElementById("warn");
    warning.textContent = "Gagal memuat data dari database: " + error.message;
    warning.style.display = "block";
    throw error;
  }

  const RADIUS_M = 6000;
  const MONTHS = [
    ["2025-09", "Sep 2025"],
    ["2025-10", "Okt 2025"],
    ["2025-11", "Nov 2025"],
    ["2025-12", "Des 2025"],
    ["2026-01", "Jan 2026"],
    ["2026-02", "Feb 2026"],
    ["2026-03", "Mar 2026"],
    ["2026-04", "Apr 2026"],
    ["2026-05", "Mei 2026"],
    ["2026-06", "Jun 2026"],
    ["2026-07", "Jul 2026"],
    ["2026-08", "Agu 2026"],
    ["2026-09", "Sep 2026"],
    ["2026-10", "Okt 2026"],
  ];

  function showWarn(message) {
    const warning = document.getElementById("warn");
    warning.textContent = message;
    warning.style.display = "block";
  }

  function escapeHtml(value) {
    const replacements = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return replacements[char];
    });
  }

  if (
    typeof L === "undefined" ||
    typeof DATA_SPPG === "undefined" ||
    typeof DATA_KEC === "undefined" ||
    typeof DATA_SEKOLAH === "undefined"
  ) {
    showWarn(
      "Ada file yang gagal dimuat (Leaflet / data). Pastikan folder lib/ tersedia dan konfigurasi Supabase sudah benar."
    );
    throw new Error("Dependency aplikasi tidak tersedia.");
  }

  const HAS_CHART = typeof Chart !== "undefined";
  if (!HAS_CHART) {
    showWarn("Chart.js tidak termuat. Peta tetap berjalan, grafik dinonaktifkan.");
  }

  /* ---------- peta + basemap ---------- */
  const map = L.map("map", { zoomControl: true }).setView([-4.2, 105.45], 9);
  const baseEsri = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 18, attribution: "Tiles &copy; Esri" }
  );
  const baseOsm = L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }
  );
  const baseSat = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 18, attribution: "Tiles &copy; Esri, Maxar, Earthstar Geographics" }
  );
  baseEsri.addTo(map);
  L.control
    .layers(
      {
        "Esri Street": baseEsri,
        OpenStreetMap: baseOsm,
        "Citra Satelit": baseSat,
      },
      null,
      { position: "topleft" }
    )
    .addTo(map);
  L.control.scale({ imperial: false }).addTo(map);

  [
    ["paneKec", 300],
    ["paneRad", 350],
    ["paneSek", 450],
    ["paneSppg", 500],
  ].forEach(function (pane) {
    map.createPane(pane[0]);
    map.getPane(pane[0]).style.zIndex = pane[1];
  });

  /* ---------- warna koroplet ---------- */
  function colFor(value) {
    if (value == null) {
      return "#f1f5f9";
    }

    if (value > 80) return "#08519c";
    if (value > 60) return "#3182bd";
    if (value > 40) return "#6baed6";
    if (value > 20) return "#bdd7e7";
    return "#eff3ff";
  }

  function renderLegend() {
    const ranges = [
      ["80 - 100", "#08519c"],
      ["60 - 80", "#3182bd"],
      ["40 - 60", "#6baed6"],
      ["20 - 40", "#bdd7e7"],
      ["0 - 20", "#eff3ff"],
    ];
    const legend = document.getElementById("legend");

    ranges.forEach(function (range) {
      const row = document.createElement("div");
      const swatch = document.createElement("span");

      row.className = "legend-row";
      swatch.className = "swatch";
      swatch.style.backgroundColor = range[1];
      row.append(swatch, document.createTextNode(range[0] + " %"));
      legend.append(row);
    });

    const emptyRow = document.createElement("div");
    const emptySwatch = document.createElement("span");
    emptyRow.className = "legend-row";
    emptySwatch.className = "swatch";
    emptySwatch.style.backgroundColor = "#f1f5f9";
    emptyRow.append(emptySwatch, document.createTextNode("tidak ada sekolah"));
    legend.append(emptyRow);
  }

  renderLegend();

  /* ---------- data terurai ---------- */
  const SEK = DATA_SEKOLAH.features.map(function (feature) {
    const properties = feature.properties;
    return {
      c: feature.geometry.coordinates,
      kec: properties.kecamatan,
      nama: properties.nama || "(tanpa nama)",
      jenjang: properties.jenjang || "-",
      murid: properties.murid_est,
    };
  });
  var BASE_SPPG = DATA_SPPG.features.map(function (feature) {
    const properties = feature.properties;
    return {
      c: feature.geometry.coordinates,
      id: properties.sppg_id,
      nama: properties.nama,
      kec: properties.kecamatan,
      beban: properties.beban_pct,
      tgl: properties.tgl_operasi,
    };
  });
  const kecList = DATA_KEC.features
    .map(function (feature) {
      return feature.properties.adm3_name;
    })
    .sort();
  const KEC_N = DATA_KEC.features.reduce(function (counts, feature) {
    counts[feature.properties.adm3_name] = 0;
    return counts;
  }, {});
  SEK.forEach(function (school) {
    KEC_N[school.kec] += 1;
  });

  /* ---------- geometri ---------- */
  function haversineDistance(first, second) {
    const earthRadius = 6371000;
    const toRadians = Math.PI / 180;
    const lat1 = first[1] * toRadians;
    const lat2 = second[1] * toRadians;
    const deltaLat = (second[1] - first[1]) * toRadians;
    const deltaLng = (second[0] - first[0]) * toRadians;
    const haversine =
      Math.sin(deltaLat / 2) ** 2 +
      Math.cos(lat1) *
        Math.cos(lat2) *
        Math.sin(deltaLng / 2) ** 2;

    return 2 * earthRadius * Math.asin(Math.sqrt(haversine));
  }

  function pointInRing(point, ring) {
    const x = point[0];
    const y = point[1];
    let isInside = false;

    for (
      let current = 0, previous = ring.length - 1;
      current < ring.length;
      previous = current++
    ) {
      const currentX = ring[current][0];
      const currentY = ring[current][1];
      const previousX = ring[previous][0];
      const previousY = ring[previous][1];
      const crossesHorizontalLine =
        (currentY > y) !== (previousY > y);
      const crossesRing =
        crossesHorizontalLine &&
        x <
          ((previousX - currentX) * (y - currentY)) /
            (previousY - currentY) +
            currentX;

      if (crossesRing) {
        isInside = !isInside;
      }
    }

    return isInside;
  }

  function kecAt(longitude, latitude) {
    const point = [longitude, latitude];

    for (const feature of DATA_KEC.features) {
      const geometry = feature.geometry;
      const polygons =
        geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;

      for (const polygon of polygons) {
        if (!pointInRing(point, polygon[0])) {
          continue;
        }

        const isInHole = polygon
          .slice(1)
          .some(function (hole) {
            return pointInRing(point, hole);
          });

        if (!isInHole) {
          return feature.properties.adm3_name;
        }
      }
    }

    return null;
  }

  /* ---------- mesin hitung (dinamis) ---------- */
  function monthEnd(index) {
    return MONTHS[index][0] + "-31";
  }

  function activeSppg(index) {
    const endOfMonth = monthEnd(index);
    return BASE_SPPG.filter(function (sppg) {
      return sppg.tgl <= endOfMonth;
    });
  }

  function isSchoolServed(school, sppgList) {
    return sppgList.some(function (sppg) {
      return haversineDistance(school.c, sppg.c) <= RADIUS_M;
    });
  }

  function coverage(index) {
    const sppgList = activeSppg(index);
    const totalsByDistrict = {};
    let servedCount = 0;

    kecList.forEach(function (name) {
      totalsByDistrict[name] = { served: 0, total: 0 };
    });

    SEK.forEach(function (school) {
      const isServed = isSchoolServed(school, sppgList);
      const district = totalsByDistrict[school.kec];

      if (district) {
        district.total += 1;
        if (isServed) {
          district.served += 1;
        }
      }

      if (isServed) {
        servedCount += 1;
      }
    });

    const coverageByDistrict = {};
    kecList.forEach(function (name) {
      const district = totalsByDistrict[name];
      coverageByDistrict[name] = district.total
        ? Math.round((district.served / district.total) * 1000) / 10
        : null;
    });

    return {
      per: coverageByDistrict,
      served: servedCount,
      total: SEK.length,
      pct: SEK.length ? Math.round((servedCount / SEK.length) * 1000) / 10 : 0,
      nSppg: sppgList.length,
      list: sppgList,
    };
  }

  var COV_BASE = [];
  function recomputeAll() {
    COV_BASE = MONTHS.map(function (_, index) {
      return coverage(index);
    });
  }

  function cur() {
    return COV_BASE[curIdx];
  }

  var curIdx = 0;
  recomputeAll();

  /* ---------- layer kecamatan ---------- */
  function kecStyle(feature) {
    const name = feature.properties.adm3_name;
    return {
      color: "#475569",
      weight: 1,
      fillColor: colFor(cur().per[name]),
      fillOpacity: 0.72,
    };
  }

  var kecLayer = L.geoJSON(DATA_KEC, {
    pane: "paneKec",
    style: kecStyle,
    onEachFeature: function (feature, layer) {
      const name = feature.properties.adm3_name;

      layer.on("click", function () {
        if (!dbMode) {
          toggleKec(name);
        }
      });

      layer.bindTooltip(
        function () {
          const value = cur().per[name];
          return (
            "<b>" +
            escapeHtml(name) +
            "</b><br>" +
            (value == null
              ? "tidak ada sekolah"
              : value + "% terlayani (" + KEC_N[name] + " sekolah)")
          );
        },
        { sticky: true }
      );
    },
  }).addTo(map);

  function restyleKec() {
    kecLayer.setStyle(kecStyle);
  }

  /* ---------- layer sekolah ---------- */
  var sekLayer = L.layerGroup().addTo(map);

  function drawSekolah() {
    sekLayer.clearLayers();
    const sppgList = cur().list;

    SEK.forEach(function (school) {
      const isServed = isSchoolServed(school, sppgList);
      const color = isServed ? "#1d4ed8" : "#dc2626";
      const studentEstimate = school.murid
        ? " &middot; est. murid " + escapeHtml(school.murid)
        : "";
      const popup =
        "<b>" +
        escapeHtml(school.nama) +
        "</b><br>Jenjang: " +
        escapeHtml(school.jenjang) +
        studentEstimate +
        "<br>Kec: " +
        escapeHtml(school.kec) +
        "<br>Status 6 km (" +
        MONTHS[curIdx][1] +
        "): <b>" +
        (isServed ? "Terlayani" : "Belum terlayani") +
        "</b>";

      L.circleMarker([school.c[1], school.c[0]], {
        pane: "paneSek",
        radius: 3.4,
        color: "#fff",
        weight: 0.6,
        fillOpacity: 0.95,
        fillColor: color,
      })
        .bindPopup(popup)
        .addTo(sekLayer);
    });
  }

  /* ---------- layer SPPG + radius ---------- */
  var sppgLayer = L.layerGroup().addTo(map);

  function drawSppg() {
    sppgLayer.clearLayers();
    const endOfMonth = monthEnd(curIdx);

    BASE_SPPG.forEach(function (sppg) {
      const isActive = sppg.tgl <= endOfMonth;
      const color = isActive ? "#1e293b" : "#94a3b8";
      const radius = Math.max(5, Math.min(16, 4 + (sppg.beban || 0) / 22));

      if (isActive) {
        L.circle([sppg.c[1], sppg.c[0]], {
          pane: "paneRad",
          radius: RADIUS_M,
          color: "#2563eb",
          weight: 1.3,
          dashArray: "6 4",
          fillColor: "#2563eb",
          fillOpacity: 0.05,
          interactive: false,
        }).addTo(sppgLayer);
      }

      const popup =
        "<b>" +
        escapeHtml(sppg.nama) +
        "</b><br>Kec: " +
        escapeHtml(sppg.kec) +
        "<br>Beban: " +
        (sppg.beban != null ? escapeHtml(sppg.beban) + "%" : "-") +
        "<br>Mulai operasi: " +
        escapeHtml(sppg.tgl) +
        " (SIMULASI)<br>Status periode ini: <b>" +
        (isActive ? "Aktif" : "Belum beroperasi") +
        "</b>";

      L.circleMarker([sppg.c[1], sppg.c[0]], {
        pane: "paneSppg",
        radius: radius,
        color: "#fff",
        weight: 1.2,
        fillColor: color,
        fillOpacity: 0.95,
      })
        .bindPopup(popup)
        .addTo(sppgLayer);
    });
  }

  /* ---------- KPI ---------- */
  function updateKpi() {
    const current = cur();
    document.getElementById("kSppg").textContent = current.nSppg;
    document.getElementById("kServed").textContent =
      current.served + "/" + current.total;
    document.getElementById("kPct").textContent = current.pct + "%";
  }

  /* ---------- Chart ---------- */
  var chart = null;
  const kecOnChart = {};
  const kecColors = ["#7c3aed", "#ea580c", "#0891b2", "#db2777", "#4d7c0f", "#475569"];

  if (HAS_CHART) {
    chart = new Chart(document.getElementById("chart"), {
      type: "line",
      data: {
        labels: MONTHS.map(function (month) {
          return month[1];
        }),
        datasets: [
          {
            key: "kab",
            label: "Kabupaten",
            data: [],
            borderColor: "#b91c1c",
            backgroundColor: "#b91c1c",
            tension: 0.25,
            pointRadius: 2,
          },
          {
            key: "mark",
            label: "Periode aktif",
            data: [],
            borderColor: "#0ea5e9",
            pointBackgroundColor: "#0ea5e9",
            pointRadius: 0,
            showLine: false,
          },
        ],
      },
      options: {
        responsive: true,
        animation: false,
        scales: {
          y: {
            min: 0,
            max: 100,
            title: { display: true, text: "% sekolah terlayani" },
          },
        },
        plugins: {
          legend: {
            labels: { boxWidth: 10, font: { size: 10 } },
          },
        },
      },
    });
  }

  function datasetByKey(key) {
    return chart.data.datasets.find(function (dataset) {
      return dataset.key === key;
    });
  }

  function updateChart() {
    if (!chart) {
      return;
    }

    const districtDataset = datasetByKey("kab");
    const currentMarker = datasetByKey("mark");
    districtDataset.data = COV_BASE.map(function (item) {
      return item.pct;
    });

    const activePeriod = MONTHS.map(function () {
      return null;
    });
    activePeriod[curIdx] = districtDataset.data[curIdx];
    currentMarker.data = activePeriod;

    chart.data.datasets.forEach(function (dataset) {
      if (dataset.key === "kec") {
        dataset.data = MONTHS.map(function (_, index) {
          return COV_BASE[index].per[dataset.kecName];
        });
      }
    });

    chart.update("none");
  }

  function toggleKec(name) {
    if (!chart) {
      return;
    }

    if (kecOnChart[name]) {
      const index = chart.data.datasets.indexOf(kecOnChart[name]);
      chart.data.datasets.splice(index, 1);
      delete kecOnChart[name];
      updateChart();
      return;
    }

    const color = kecColors[Object.keys(kecOnChart).length % kecColors.length];
    const dataset = {
      key: "kec",
      kecName: name,
      label: name,
      data: [],
      borderColor: color,
      backgroundColor: color,
      borderDash: [4, 3],
      tension: 0.25,
      pointRadius: 1,
      spanGaps: true,
    };

    chart.data.datasets.push(dataset);
    kecOnChart[name] = dataset;
    updateChart();
  }

  /* ---------- render pusat ---------- */
  function renderAll() {
    restyleKec();
    drawSppg();
    drawSekolah();
    updateKpi();
    updateChart();
  }

  /* ---------- slider ---------- */
  const slider = document.getElementById("slider");
  const monthLabel = document.getElementById("monthLabel");

  function setMonth(index) {
    curIdx = index;
    slider.value = index;
    monthLabel.textContent = MONTHS[index][1];
    renderAll();
  }

  slider.addEventListener("input", function () {
    setMonth(Number(this.value));
  });

  let timer = null;
  const playButton = document.getElementById("playBtn");

  function stopPlay() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    playButton.innerHTML = "&#9654;";
  }

  playButton.addEventListener("click", function () {
    if (timer) {
      stopPlay();
      return;
    }

    playButton.innerHTML = "&#10073;&#10073;";
    if (curIdx >= MONTHS.length - 1) {
      setMonth(0);
    }

    timer = setInterval(function () {
      if (curIdx >= MONTHS.length - 1) {
        stopPlay();
        return;
      }

      setMonth(curIdx + 1);
      if (curIdx >= MONTHS.length - 1) {
        stopPlay();
      }
    }, 800);
  });

  /* ---------- toggle layer ---------- */
  function bindToggle(id, layer) {
    document.getElementById(id).addEventListener("change", function () {
      if (this.checked) {
        map.addLayer(layer);
      } else {
        map.removeLayer(layer);
      }
    });
  }

  bindToggle("tgKec", kecLayer);
  bindToggle("tgSppg", sppgLayer);
  bindToggle("tgSek", sekLayer);


/* ---------- CRUD ke database (Supabase) ---------- */
var dbMode = false;
var dbPending = null;
var dbTemp = null;
var dbAddButton = document.getElementById("dbAdd");
var dbBadge = document.getElementById("dbBadge");
var dbForm = document.getElementById("dbForm");
var dbList = document.getElementById("dbList");

function sppgFromRow(row) {
  return {
    c: [row.lng, row.lat],
    id: row.sppg_id,
    nama: row.nama,
    kec: row.kecamatan,
    beban: row.beban_pct,
    tgl: row.tgl_operasi,
  };
}

function sppgToFeature(row) {
  return {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: [row.lng, row.lat],
    },
    properties: {
      sppg_id: row.sppg_id,
      nama: row.nama,
      kecamatan: row.kecamatan,
      beban_pct: row.beban_pct,
      tgl_operasi: row.tgl_operasi,
      kapasitas: row.kapasitas,
      status: row.status,
    },
  };
}

function syncSppgRows(rows) {
  DATA_SPPG.features = rows.map(sppgToFeature);
  BASE_SPPG = rows.map(sppgFromRow);
  recomputeAll();
  renderAll();
  renderDbList();
}

async function refreshSppg() {
  const rows = await dbSelect("sppg", "select=*&order=sppg_id");
  syncSppgRows(rows);
}

function setDbMode(enabled) {
  dbMode = enabled;
  dbBadge.style.display = enabled ? "block" : "none";

  if (enabled) {
    map.closePopup();
  }

  map.getContainer().style.cursor = enabled ? "crosshair" : "";
  map.getContainer().classList.toggle("adding", enabled);
}

function closeDbForm() {
  dbForm.style.display = "none";
  dbPending = null;

  if (dbTemp) {
    map.removeLayer(dbTemp);
    dbTemp = null;
  }
}

function openDbForm(pending, title) {
  dbPending = pending;
  document.getElementById("dbTitle").textContent = title;
  document.getElementById("dNama").value = pending.nama || "SPPG Baru";
  document.getElementById("dKec").value = pending.kec;
  document.getElementById("dKap").value =
    pending.kapasitas == null ? 3000 : pending.kapasitas;
  document.getElementById("dTgl").value = pending.tgl || "2026-10-01";
  document.getElementById("dStatus").value = pending.status || "Beroperasi";
  dbForm.style.display = "block";
}

dbAddButton.addEventListener("click", function () {
  setDbMode(!dbMode);

  if (!dbMode) {
    closeDbForm();
  }
});

map.on("click", function (event) {
  if (!dbMode) {
    return;
  }

  const kecamatan = kecAt(event.latlng.lng, event.latlng.lat);

  if (!kecamatan) {
    alert("Titik di luar batas Kabupaten Tulang Bawang. Klik di dalam wilayah.");
    return;
  }

  const pending = {
    editId: null,
    lng: event.latlng.lng,
    lat: event.latlng.lat,
    kec: kecamatan,
  };

  if (dbTemp) {
    map.removeLayer(dbTemp);
  }

  dbTemp = L.circleMarker(event.latlng, {
    radius: 9,
    color: "#16a34a",
    weight: 2,
    fillColor: "#bbf7d0",
    fillOpacity: 0.8,
    pane: "paneSppg",
  }).addTo(map);

  setDbMode(false);
  openDbForm(pending, "SPPG baru");
});

function startEdit(sppgId) {
  const sppg = BASE_SPPG.find(function (item) {
    return item.id === sppgId;
  });

  if (!sppg) {
    return;
  }

  const feature = DATA_SPPG.features.find(function (item) {
    return item.properties.sppg_id === sppgId;
  });

  if (!feature) {
    return;
  }

  const properties = feature.properties;

  setDbMode(false);
  closeDbForm();
  openDbForm(
    {
      editId: sppgId,
      kec: sppg.kec,
      nama: sppg.nama,
      kapasitas: properties.kapasitas,
      tgl: sppg.tgl,
      status: properties.status,
    },
    "Ubah " + sppg.id
  );
  map.panTo([sppg.c[1], sppg.c[0]]);
}

document.getElementById("dCancel").addEventListener("click", closeDbForm);

document.getElementById("dSave").addEventListener("click", async function () {
  if (!dbPending) {
    return;
  }

  const tgl = document.getElementById("dTgl").value;
  const nama = document.getElementById("dNama").value.trim();
  const kapasitas = Number(document.getElementById("dKap").value);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) {
    alert("Tanggal operasi tidak valid.");
    return;
  }

  if (!nama) {
    alert("Nama wajib diisi.");
    return;
  }

  if (!Number.isInteger(kapasitas) || kapasitas < 0) {
    alert("Kapasitas harus berupa bilangan bulat minimal 0.");
    return;
  }

  const pending = dbPending;
  const body = {
    nama: nama,
    kapasitas: kapasitas,
    tgl_operasi: tgl,
    tgl_operasi_status: "INPUT",
    status: document.getElementById("dStatus").value,
  };
  const button = this;
  let saved = false;
  button.disabled = true;

  try {
    if (pending.editId) {
      await dbUpdate("sppg", "sppg_id", pending.editId, body);
    } else {
      body.kecamatan = pending.kec;
      body.lng = pending.lng;
      body.lat = pending.lat;
      await dbInsert("sppg", body);
    }

    saved = true;
    closeDbForm();
    await refreshSppg();
  } catch (error) {
    const action = saved
      ? "Data tersimpan, tetapi gagal memuat ulang daftar SPPG"
      : "Gagal menyimpan";
    alert(action + ": " + error.message);
  } finally {
    button.disabled = false;
  }
});

function createSppgAction(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = className;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

function renderDbList() {
  const fragment = document.createDocumentFragment();
  dbList.replaceChildren();

  BASE_SPPG.forEach(function (sppg) {
    const item = document.createElement("div");
    const name = document.createElement("span");
    const actions = document.createElement("span");

    item.className = "sppgItem";
    name.className = "sppgItem-name";
    name.textContent = sppg.id + " · " + sppg.nama;
    name.title = sppg.nama;
    actions.className = "sppgItem-actions";
    actions.append(
      createSppgAction("ubah", "btn-ghost", function () {
        startEdit(sppg.id);
      }),
      createSppgAction("hapus", "btn-x", async function () {
        if (!confirm("Hapus " + sppg.id + " dari database? Tindakan ini permanen.")) {
          return;
        }

        let deleted = false;

        try {
          await dbDelete("sppg", "sppg_id", sppg.id);
          deleted = true;
          await refreshSppg();
        } catch (error) {
          const action = deleted
            ? "Data terhapus, tetapi gagal memuat ulang daftar SPPG"
            : "Gagal menghapus SPPG";
          alert(action + ": " + error.message);
        }
      })
    );
    item.append(name, actions);
    fragment.append(item);
  });

  dbList.append(fragment);
}

/* ---------- init ---------- */
recomputeAll();setMonth(0);renderDbList();
map.fitBounds(kecLayer.getBounds(),{padding:[20,20]});
}
main();
