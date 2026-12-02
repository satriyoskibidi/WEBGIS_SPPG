function dbHeaders(extraHeaders) {
  return Object.assign(
    {
      apikey: SUPABASE_KEY,
      "Content-Type": "application/json",
    },
    extraHeaders || {}
  );
}

async function dbRequest(path, options) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, options);

  if (!response.ok) {
    const message = await response.text();
    throw new Error("HTTP " + response.status + " - " + message);
  }

  return response;
}

async function dbSelect(table, query) {
  const response = await dbRequest(
    table + "?" + (query || "select=*"),
    { headers: dbHeaders() }
  );

  return response.json();
}

async function dbInsert(table, row) {
  const response = await dbRequest(table, {
    method: "POST",
    headers: dbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(row),
  });
  const rows = await response.json();

  if (!rows.length) {
    throw new Error("Supabase tidak mengembalikan data setelah insert.");
  }

  return rows[0];
}

async function dbUpdate(table, column, value, patch) {
  const query = column + "=eq." + encodeURIComponent(value);
  const response = await dbRequest(table + "?" + query, {
    method: "PATCH",
    headers: dbHeaders({ Prefer: "return=representation" }),
    body: JSON.stringify(patch),
  });
  const rows = await response.json();

  if (!rows.length) {
    throw new Error("Tidak ada baris yang berubah. Periksa data dan policy RLS.");
  }

  return rows[0];
}

async function dbDelete(table, column, value) {
  const query = column + "=eq." + encodeURIComponent(value);
  const response = await dbRequest(table + "?" + query, {
    method: "DELETE",
    headers: dbHeaders({ Prefer: "return=representation" }),
  });
  const rows = await response.json();

  if (!rows.length) {
    throw new Error("Tidak ada baris yang terhapus. Periksa data dan policy RLS.");
  }
}

function dbPointFeatureCollection(rows, propertiesForRow) {
  return {
    type: "FeatureCollection",
    features: rows.map(function (row) {
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [row.lng, row.lat],
        },
        properties: propertiesForRow(row),
      };
    }),
  };
}

async function loadAll() {
  if (/XXXX/.test(SUPABASE_URL) || /ISI_KUNCI/.test(SUPABASE_KEY)) {
    throw new Error("config.js belum diisi (SUPABASE_URL / SUPABASE_KEY).");
  }

  const [sppgRows, kecamatanRows, sekolahRows] = await Promise.all([
    dbSelect("sppg", "select=*&order=sppg_id"),
    dbSelect("kecamatan", "select=adm3_name,geojson&order=adm3_name"),
    dbSelect("sekolah", "select=*&limit=5000"),
  ]);

  window.DATA_SPPG = dbPointFeatureCollection(sppgRows, function (row) {
    return {
      sppg_id: row.sppg_id,
      nama: row.nama,
      kecamatan: row.kecamatan,
      beban_pct: row.beban_pct,
      tgl_operasi: row.tgl_operasi,
      kapasitas: row.kapasitas,
      status: row.status,
    };
  });

  window.DATA_KEC = {
    type: "FeatureCollection",
    features: kecamatanRows.map(function (row) {
      return row.geojson;
    }),
  };

  window.DATA_SEKOLAH = dbPointFeatureCollection(sekolahRows, function (row) {
    return {
      nama: row.nama,
      kecamatan: row.kecamatan,
      jenjang: row.jenjang,
      murid_est: row.murid_est,
    };
  });
}
