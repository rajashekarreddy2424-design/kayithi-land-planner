import L from "leaflet";
import "leaflet/dist/leaflet.css";

import { loadProject } from "./KmlLoader";
import { updateSummary } from "../components/Sidebar";
import ProjectManager from "../core/ProjectManager";
import LandAnalysisEngine
    from "../engine/LandAnalysisEngine";

export async function createMap(containerId = "map") {

    // Create map
    const map = L.map(containerId);

    // Street layer
    const street = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            maxZoom: 22,
            attribution: "© OpenStreetMap"
        }
    );

    street.addTo(map);

    // Default location
    map.setView([17.39, 78.48], 11);

    // Fix map sizing after page render
    setTimeout(() => {
        map.invalidateSize();
    }, 200);

    // Load KML and calculate summary
    const summary = await loadProject(map);
    const landAnalysis =
    LandAnalysisEngine.analyze();

    LandAnalysisEngine.printReport(
    landAnalysis
    );

    // Update Sidebar
    updateSummary(summary);

    // Initialize Project Manager
    ProjectManager.initialize(summary);

    // Fit map to loaded features
    setTimeout(() => {
        if (map.getBounds().isValid()) {
            map.fitBounds(map.getBounds());
        }

        map.invalidateSize();
    }, 500);

    // Refresh button
    const refreshBtn = document.getElementById("refreshBtn");

    if (refreshBtn) {
        refreshBtn.onclick = () => {
            location.reload();
        };
    }
}