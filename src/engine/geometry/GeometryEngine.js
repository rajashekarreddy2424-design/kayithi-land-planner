import {
    area,
    centroid,
    distance,
    buffer,
    booleanPointInPolygon,
    booleanIntersects,
    lineString
} from "@turf/turf";

/**
 * Geometry utilities used by the agricultural
 * land analysis and partition engines.
 *
 * IMPORTANT:
 * All calculations are performed from GeoJSON geometry.
 * Leaflet layers are not used by the planning engine.
 */

class GeometryEngine {

    /**
     * Calculate polygon area in acres.
     */
    areaAcres(feature) {

        if (!feature || !feature.geometry) {
            return 0;
        }

        try {

            const squareMeters = area(feature);

            return squareMeters / 4046.8564224;

        } catch (error) {

            console.warn(
                "Unable to calculate area:",
                feature,
                error
            );

            return 0;
        }
    }

    /**
     * Calculate area in square metres.
     */
    areaSquareMeters(feature) {

        if (!feature || !feature.geometry) {
            return 0;
        }

        try {
            return area(feature);
        } catch {
            return 0;
        }
    }

    /**
     * Calculate centroid.
     */
    centroid(feature) {

        if (!feature || !feature.geometry) {
            return null;
        }

        try {
            return centroid(feature);
        } catch {
            return null;
        }
    }

    /**
     * Check whether a point is inside a polygon.
     */
    pointInsidePolygon(point, polygon) {

        try {

            return booleanPointInPolygon(
                point,
                polygon
            );

        } catch {

            return false;
        }
    }

    /**
     * Check whether two geometries intersect.
     */
    intersects(featureA, featureB) {

        try {

            return booleanIntersects(
                featureA,
                featureB
            );

        } catch {

            return false;
        }
    }

    /**
     * Calculate distance between two point features.
     */
    distanceKm(pointA, pointB) {

        try {

            return distance(
                pointA,
                pointB,
                {
                    units: "kilometers"
                }
            );

        } catch {

            return Infinity;
        }
    }

    /**
     * Create a buffer around a geometry.
     */
    buffer(feature, distanceMeters) {

        try {

            return buffer(
                feature,
                distanceMeters / 1000,
                {
                    units: "kilometers"
                }
            );

        } catch {

            return null;
        }
    }

    /**
     * Test whether a point is close to a polygon.
     *
     * Used for road-access analysis.
     */
    isPointNearPolygon(
        point,
        polygon,
        distanceMeters = 30
    ) {

        try {

            const buffered =
                this.buffer(
                    polygon,
                    distanceMeters
                );

            if (!buffered) {
                return false;
            }

            return booleanPointInPolygon(
                point,
                buffered
            );

        } catch {

            return false;
        }
    }

}

export default new GeometryEngine();