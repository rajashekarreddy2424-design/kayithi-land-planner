import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { loadProject } from "./KmlLoader";
import { updateSummary } from "../components/Sidebar";

export async function createMap(containerId = "map") {

    const map = L.map(containerId);

    const street = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 22,
            attribution: "© OpenStreetMap"
        }
    );

    street.addTo(map);

    map.setView([17.39, 78.48], 11);

    // Give the layout time to finish rendering
    setTimeout(() => {
        map.invalidateSize();
    }, 200);

    const summary = await loadProject(map);

    updateSummary(summary);

    setTimeout(() => {
        map.fitBounds(map.getBounds());
        map.invalidateSize();
    }, 500);

    // Toolbar buttons
    document.getElementById("refreshBtn").onclick = () => {
        location.reload();
    };
}