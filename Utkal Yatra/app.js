/* Utkal Yatra — front-end app (Google Maps + Places + Wikipedia) */

let map, placesService, infoWindow;
let markerCluster, allMarkers = [];
let activeDistrict = null;

const ODISHA_CENTER = { lat: 20.30, lng: 85.80 };

// District name → approximate center + search radius (meters)
const DISTRICTS = {
  "Angul": { lat: 20.840, lng: 85.100, r: 35000 },
  "Balangir": { lat: 20.707, lng: 83.490, r: 35000 },
  "Balasore": { lat: 21.492, lng: 86.933, r: 35000 },
  "Bargarh": { lat: 21.334, lng: 83.613, r: 35000 },
  "Bhadrak": { lat: 21.059, lng: 86.519, r: 35000 },
  "Boudh": { lat: 20.837, lng: 84.328, r: 35000 },
  "Cuttack": { lat: 20.463, lng: 85.879, r: 35000 },
  "Deogarh": { lat: 21.538, lng: 84.729, r: 35000 },
  "Dhenkanal": { lat: 20.667, lng: 85.600, r: 35000 },
  "Gajapati": { lat: 19.193, lng: 84.185, r: 35000 },
  "Ganjam": { lat: 19.354, lng: 84.983, r: 45000 },
  "Jagatsinghpur": { lat: 20.258, lng: 86.170, r: 30000 },
  "Jajpur": { lat: 20.852, lng: 86.338, r: 30000 },
  "Jharsuguda": { lat: 21.860, lng: 84.017, r: 30000 },
  "Kalahandi": { lat: 19.913, lng: 83.160, r: 45000 },
  "Kandhamal": { lat: 20.145, lng: 84.033, r: 45000 },
  "Kendrapara": { lat: 20.498, lng: 86.422, r: 35000 },
  "Kendujhar": { lat: 21.628, lng: 85.580, r: 45000 },
  "Khordha": { lat: 20.185, lng: 85.620, r: 35000 },
  "Koraput": { lat: 18.811, lng: 82.712, r: 50000 },
  "Malkangiri": { lat: 18.356, lng: 81.890, r: 50000 },
  "Mayurbhanj": { lat: 21.593, lng: 86.722, r: 50000 },
  "Nabarangpur": { lat: 19.232, lng: 82.548, r: 40000 },
  "Nayagarh": { lat: 20.127, lng: 85.096, r: 35000 },
  "Nuapada": { lat: 20.830, lng: 82.540, r: 40000 },
  "Puri": { lat: 19.813, lng: 85.831, r: 35000 },
  "Rayagada": { lat: 19.171, lng: 83.416, r: 45000 },
  "Sambalpur": { lat: 21.466, lng: 83.981, r: 40000 },
  "Sonepur": { lat: 20.835, lng: 83.889, r: 30000 },
  "Sundargarh": { lat: 22.109, lng: 84.035, r: 50000 }
};

// Optional curated “hidden gems” supplement (fill as you discover more)
const HIDDEN_GEMS = {
  "Koraput": [
    { name: "Deomali Viewpoints (quiet edges)", lat: 18.788, lng: 82.947,
      note: "Less-frequented edges near the main peak; serene sunrise spots." }
  ],
  "Kandhamal": [
    { name: "Mandasaru Gorge Silent Points", lat: 19.795, lng: 84.337,
      note: "Sit-out points away from the main viewpoint, great for stillness." }
  ],
  "Puri": [
    { name: "Balukhand-Konark Sea Forest Inner Trail", lat: 19.889, lng: 85.989,
      note: "Shaded casuarina trails parallel to the sea; very low crowd." }
  ]
};

/* ------------------ BOOT ------------------ */
window.initUtkalYatra = () => {
  map = new google.maps.Map(document.getElementById("map"), {
    center: ODISHA_CENTER,
    zoom: 7,
    mapId: "utkal-yatra-map"
  });
  placesService = new google.maps.places.PlacesService(map);
  infoWindow = new google.maps.InfoWindow();

  // Build district dropdown
  const select = document.getElementById("districtSelect");
  Object.keys(DISTRICTS).forEach(name => {
    const opt = document.createElement("option");
    opt.value = name; opt.textContent = name;
    select.appendChild(opt);
  });

  // Tabs
  const tabs = document.querySelectorAll(".tab");
  const popularList = document.getElementById("popularList");
  const hiddenList  = document.getElementById("hiddenList");
  tabs.forEach(t => t.addEventListener("click", () => {
    tabs.forEach(x => x.classList.remove("active"));
    t.classList.add("active");
    if (t.dataset.tab === "popular") {
      popularList.classList.remove("hidden");
      hiddenList.classList.add("hidden");
    } else {
      hiddenList.classList.remove("hidden");
      popularList.classList.add("hidden");
    }
  }));

  document.getElementById("searchBtn").addEventListener("click", () => {
    const d = select.value;
    if (!d) { alert("Select a district first."); return; }
    const kw = (document.getElementById("keywordInput").value || "").trim();
    runSearch(d, kw);
  });
};

/* ------------------ SEARCH ------------------ */
async function runSearch(districtName, keyword) {
  activeDistrict = districtName;
  const cfg = DISTRICTS[districtName];

  map.panTo({ lat: cfg.lat, lng: cfg.lng });
  map.setZoom(cfg.r >= 48000 ? 9 : 10);

  clearMarkers();
  setStatus("popularList", `Searching ${districtName}…`);

  const request = {
    location: new google.maps.LatLng(cfg.lat, cfg.lng),
    radius: cfg.r,
    keyword: keyword || undefined,
    type: keyword ? undefined : "tourist_attraction"
  };

  // Paginated nearbySearch
  const results = await new Promise((resolve) => {
    let all = [];
    const handle = (res, status, pagination) => {
      if (status === google.maps.places.PlacesServiceStatus.OK && res) {
        all = all.concat(res);
        if (pagination && pagination.hasNextPage) {
          // slight delay required by API
          setTimeout(() => pagination.nextPage(), 1000);
        } else resolve(all);
      } else {
        resolve(all);
      }
    };
    placesService.nearbySearch(request, handle);
  });

  renderPopular(results);
  renderHidden(results, districtName);
}

/* ------------------ RENDERERS ------------------ */
function renderPopular(places) {
  const list = document.getElementById("popularList");
  list.innerHTML = "";
  if (!places.length) { setStatus("popularList", "No places found."); return; }

  const bounds = new google.maps.LatLngBounds();
  const markers = [];

  places.forEach(p => {
    const pos = p.geometry && p.geometry.location;
    if (!pos) return;

    const marker = new google.maps.Marker({
      position: pos,
      title: p.name
    });
    marker.addListener("click", () => openInfo(marker, p));
    markers.push(marker);
    bounds.extend(pos);

    list.appendChild(placeCard(p, "popular"));
  });

  markerCluster = new markerClusterer.MarkerClusterer({ map, markers });
  allMarkers = markers;
  if (!bounds.isEmpty()) map.fitBounds(bounds, 64);
}

function renderHidden(places, districtName) {
  const list = document.getElementById("hiddenList");
  list.innerHTML = "";

  // Rule-based: low review count & not mega-famous keywords
  const filtered = places.filter(p => {
    const count = p.user_ratings_total || 0;
    const name = (p.name || "").toLowerCase();
    const notBuzz =
      !/konark|puri beach|jagannath|laxmi|lingaraj|chilika|nandankanan|udayagiri|khandagiri/.test(name);
    return count > 0 && count < 80 && notBuzz;
  });

  // Add curated extras (if any)
  const curated = (HIDDEN_GEMS[districtName] || []).map(c => ({
    name: c.name, vicinity: c.note || "Quiet spot",
    geometry: { location: new google.maps.LatLng(c.lat, c.lng) },
    user_ratings_total: 0, rating: undefined, curated: true
  }));

  const gems = [...curated, ...filtered];

  if (!gems.length) {
    setStatus("hiddenList", "No hidden gems yet—add some curated entries!");
    return;
  }

  gems.forEach(p => {
    const pos = p.geometry.location;
    const marker = new google.maps.Marker({
      position: pos,
      title: p.name,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 6,
        fillColor: "#10b981",
        fillOpacity: 1,
        strokeWeight: 1,
      }
    });
    marker.addListener("click", () => openInfo(marker, p));
    allMarkers.push(marker);
    marker.setMap(map);

    list.appendChild(placeCard(p, "hidden"));
  });
}

/* ------------------ UI HELPERS ------------------ */
function setStatus(listId, text) {
  const el = document.getElementById(listId);
  el.innerHTML = `<li class="card"><div class="meta"><div class="small">${text}</div></div></li>`;
}

function placeCard(place, bucket) {
  const li = document.createElement("li");
  li.className = "card";
  const imgSrc = place.photos && place.photos.length
    ? place.photos[0].getUrl({ maxWidth: 300, maxHeight: 300 })
    : "https://maps.gstatic.com/tactile/pane/default_geocode-2x.png";

  li.innerHTML = `
    <img src="${imgSrc}" alt="${place.name}" />
    <div class="meta">
      <h3 class="title">${place.name || "Unknown"}</h3>
      <div class="small">${place.vicinity || place.formatted_address || ""}</div>
      <div class="small">
        ${place.rating ? `<span class="rating">★ ${place.rating.toFixed(1)}</span>` : ""}
        ${place.user_ratings_total ? `<span class="badge">${place.user_ratings_total} reviews</span>` : ""}
        ${place.curated ? `<span class="badge">Curated</span>` : ""}
      </div>
      <div class="actions">
        <button class="btn" data-act="wiki">Wikipedia</button>
        <a class="btn" target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((place.name||"")+" "+(place.vicinity||""))}">Directions</a>
        ${bucket === "popular" ? `<button class="btn" data-act="less">Mark as Hidden</button>` : ""}
      </div>
    </div>
  `;

  // Click on card focuses the marker
  li.addEventListener("click", (e) => {
    // avoid stealing click of buttons
    if ((e.target.dataset && e.target.dataset.act) || e.target.tagName === "A") return;
    const pos = place.geometry && place.geometry.location;
    if (pos) {
      map.panTo(pos);
      map.setZoom(Math.max(map.getZoom(), 13));
      openInfo(new google.maps.Marker({ position: pos }), place, false);
    }
  });

  // Wikipedia fetch
  li.querySelector('[data-act="wiki"]').addEventListener("click", async (e) => {
    e.stopPropagation();
    const summary = await fetchWikipediaSummary(place.name);
    const msg = summary ? `<strong>${summary.title}</strong><br>${summary.extract}` : "No Wikipedia article found.";
    alert(msg);
  });

  // Mark as hidden (adds a green marker temporarily)
  const lessBtn = li.querySelector('[data-act="less"]');
  if (lessBtn) {
    lessBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const pos = place.geometry && place.geometry.location;
      if (!pos) return;
      const marker = new google.maps.Marker({
        position: pos,
        title: place.name,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 6, fillColor: "#10b981", fillOpacity: 1, strokeWeight: 1
        },
        map
      });
      allMarkers.push(marker);
      document.querySelector('[data-tab="hidden"]').click(); // switch tab
      document.getElementById("hiddenList").prepend(placeCard({ ...place, curated: true }, "hidden"));
    });
  }

  return li;
}

function openInfo(marker, place, attachToMap = true) {
  const imgSrc = place.photos && place.photos.length
    ? place.photos[0].getUrl({ maxWidth: 400, maxHeight: 300 })
    : "";

  const content = `
    <div style="max-width:260px">
      <h3 style="margin:0 0 6px 0">${place.name || ""}</h3>
      ${imgSrc ? `<img src="${imgSrc}" alt="${place.name}" style="width:100%;border-radius:8px;margin-bottom:6px" />` : ""}
      <div style="font-size:12px;color:#6b7280">${place.vicinity || place.formatted_address || ""}</div>
      ${place.rating ? `<div style="margin-top:6px">★ ${place.rating.toFixed(1)} (${place.user_ratings_total||0})</div>` : ""}
      <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
        <a target="_blank" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}" class="btn">Open in Maps</a>
        <a target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent((place.name||"")+" "+(place.vicinity||""))}" class="btn">Directions</a>
      </div>
    </div>
  `;
  infoWindow.setContent(content);
  if (attachToMap) marker.setMap(map);
  infoWindow.open({ anchor: marker, map });
}

/* ------------------ UTIL ------------------ */
function clearMarkers() {
  if (markerCluster) markerCluster.setMap(null);
  allMarkers.forEach(m => m.setMap(null));
  allMarkers = [];
}

async function fetchWikipediaSummary(title) {
  if (!title) return null;
  try {
    // Try exact match first
    let r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
    if (r.ok) return await r.json();
    // Fallback: search and take the first result
    const s = await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(title+" Odisha")}&format=json&origin=*`);
    const data = await s.json();
    const hit = data?.query?.search?.[0];
    if (!hit) return null;
    r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`);
    if (r.ok) return await r.json();
  } catch (e) {
    console.warn("Wikipedia fetch failed", e);
  }
  return null;
}
