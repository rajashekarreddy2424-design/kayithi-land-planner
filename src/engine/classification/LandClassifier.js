class LandClassifier {

    normalize(value) {

        if (value === null || value === undefined) {
            return "";
        }

        return String(value)
            .trim()
            .toLowerCase();
    }

    classify(feature) {

        const properties = feature?.properties || {};

        const values = [
            properties.name,
            properties.Name,
            properties.NAME,
            properties.description,
            properties.Description,
            properties.type,
            properties.Type,
            properties.category,
            properties.Category,
            properties.owner,
            properties.Owner
        ]
            .filter(Boolean)
            .map(value => this.normalize(value));

        const text = values.join(" ");
        // HOUSE / BUILDING
if (
    text.includes("house") ||
    text.includes("houses") ||
    text.includes("building") ||
    text.includes("home") ||
    text.includes("residence")
) {
    return "HOUSE";
}   
        // ROAD
        if (
            text.includes("road") ||
            text.includes("roadway") ||
            text.includes("internal road") ||
            text.includes("main road")
        ) {
            return "ROAD";
        }

        // BOREWELL
        if (
            text.includes("borewell") ||
            text.includes("bore well") ||
            text.includes("bore-water")
        ) {
            return "BOREWELL";
        }

        // WELL
        if (
            text.includes("well") &&
            !text.includes("borewell") &&
            !text.includes("bore well")
        ) {
            return "WELL";
        }

        // TREE
        if (
            text.includes("tree") ||
            text.includes("mango") ||
            text.includes("coconut") ||
            text.includes("neem")
        ) {
            return "TREE";
        }

        // OTHER OWNER
        if (
            text.includes("other owner") ||
            text.includes("others") ||
            text.includes("outside owner") ||
            text.includes("third party")
        ) {
            return "OTHER_OWNER";
        }

        // UNDIVIDED
        if (
            text.includes("undivided") ||
            text.includes("un divided") ||
            text.includes("common land") ||
            text.includes("remaining land")
        ) {
            return "UNDIVIDED";
        }

        // FAMILY SHARE
        if (
            text.includes("share") ||
            text.includes("family") ||
            text.includes("rajas") ||
            text.includes("person")
        ) {
            return "SHARE";
        }

        // BOUNDARY
        if (
            text.includes("boundary") ||
            text.includes("total land") ||
            text.includes("property boundary")
        ) {
            return "BOUNDARY";
        }

        // Geometry fallback
        const geometryType = feature?.geometry?.type;

        if (
            geometryType === "LineString" ||
            geometryType === "MultiLineString"
        ) {
            return "ROAD";
        }

        if (
            geometryType === "Point" ||
            geometryType === "MultiPoint"
        ) {
            return "UNKNOWN_POINT";
        }

        if (
            geometryType === "Polygon" ||
            geometryType === "MultiPolygon"
        ) {
            return "UNKNOWN_POLYGON";
        }

        return "UNKNOWN";
    }
}

export default new LandClassifier();