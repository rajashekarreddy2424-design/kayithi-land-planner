import {
    booleanIntersects,
    booleanPointInPolygon,
    centroid,
    distance
} from "@turf/turf";


class TopologyEngine {

    /*
     * ============================================================
     * NORMALIZE GEOJSON
     * ============================================================
     *
     * KML loader data can arrive as:
     *
     * 1. Feature
     * 2. { geometry: Feature }
     * 3. { feature: Feature }
     * 4. raw geometry
     *
     * Turf works most reliably with a GeoJSON Feature.
     */

    normalizeFeature(item) {

        if (!item) {
            return null;
        }


        /*
         * Already a GeoJSON Feature
         */
        if (
            item.type === "Feature" &&
            item.geometry
        ) {
            return item;
        }


        /*
         * Wrapper:
         *
         * {
         *   feature: {
         *      type: "Feature",
         *      geometry: ...
         *   }
         * }
         */

        if (
            item.feature &&
            item.feature.type === "Feature" &&
            item.feature.geometry
        ) {
            return item.feature;
        }


        /*
         * Wrapper containing geometry.
         */

        if (
            item.geometry &&
            item.geometry.type
        ) {

            return {

                type: "Feature",

                properties:
                    item.properties || {},

                geometry:
                    item.geometry

            };

        }


        /*
         * Raw geometry.
         */

        if (
            item.type === "Polygon" ||
            item.type === "MultiPolygon"
        ) {

            return {

                type: "Feature",

                properties: {},

                geometry: item

            };

        }


        return null;
    }


    /*
     * ============================================================
     * GET GEOMETRY
     * ============================================================
     */

    getGeometry(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return null;
        }

        return feature.geometry || null;
    }


    /*
     * ============================================================
     * POLYGON CHECK
     * ============================================================
     */

    isPolygon(item) {

        const geometry =
            this.getGeometry(item);

        if (!geometry) {
            return false;
        }

        return (
            geometry.type === "Polygon" ||
            geometry.type === "MultiPolygon"
        );

    }


    /*
     * ============================================================
     * VALID COORDINATE CHECK
     * ============================================================
     */

    hasValidCoordinates(item) {

        const geometry =
            this.getGeometry(item);

        if (!geometry) {
            return false;
        }


        if (
            geometry.type !== "Polygon" &&
            geometry.type !== "MultiPolygon"
        ) {
            return false;
        }


        try {

            const coordinates =
                geometry.coordinates;


            if (
                !Array.isArray(
                    coordinates
                ) ||
                coordinates.length === 0
            ) {
                return false;
            }


            /*
             * Basic recursive coordinate
             * validation.
             */

            const validate =
                value => {

                    if (
                        typeof value?.[0] ===
                            "number" &&
                        typeof value?.[1] ===
                            "number"
                    ) {

                        return (
                            Number.isFinite(
                                value[0]
                            ) &&
                            Number.isFinite(
                                value[1]
                            )
                        );

                    }


                    if (
                        Array.isArray(value)
                    ) {

                        return value.every(
                            validate
                        );

                    }


                    return false;

                };


            return validate(
                coordinates
            );

        } catch {

            return false;

        }

    }


    /*
     * ============================================================
     * CREATE TURF FEATURE
     * ============================================================
     */

    toTurfFeature(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return null;
        }


        if (
            !this.isPolygon(feature)
        ) {
            return null;
        }


        if (
            !this.hasValidCoordinates(
                feature
            )
        ) {
            return null;
        }


        return feature;

    }


    /*
     * ============================================================
     * ADJACENCY
     * ============================================================
     */

    areAdjacent(
        itemA,
        itemB
    ) {

        const a =
            this.toTurfFeature(
                itemA
            );

        const b =
            this.toTurfFeature(
                itemB
            );


        if (!a || !b) {
            return false;
        }


        try {

            return booleanIntersects(
                a,
                b
            );

        } catch {

            /*
             * Invalid polygon.
             *
             * Do not flood the console.
             *
             * The invalid feature is simply not
             * considered adjacent.
             */

            return false;

        }

    }


    /*
     * ============================================================
     * ADJACENCY GRAPH
     * ============================================================
     */

    buildAdjacencyGraph(
        parcels = []
    ) {

        const validParcels =
            parcels.filter(
                parcel =>
                    this.toTurfFeature(
                        parcel
                    ) !== null
            );


        const graph = {};


        validParcels.forEach(
            parcel => {

                graph[parcel.id] = {

                    id:
                        parcel.id,

                    name:
                        parcel.name,

                    adjacent: []

                };

            }
        );


        let comparisonCount = 0;

        let failedComparisonCount = 0;


        /*
         * Compare every unique pair.
         */

        for (
            let i = 0;
            i < validParcels.length;
            i++
        ) {

            for (
                let j = i + 1;
                j < validParcels.length;
                j++
            ) {

                const a =
                    validParcels[i];

                const b =
                    validParcels[j];


                /*
                 * Never compare an object with itself.
                 */

                if (
                    a.id === b.id
                ) {
                    continue;
                }


                comparisonCount++;


                try {

                    const adjacent =
                        this.areAdjacent(
                            a,
                            b
                        );


                    if (adjacent) {

                        graph[a.id]
                            .adjacent
                            .push(
                                b.id
                            );

                        graph[b.id]
                            .adjacent
                            .push(
                                a.id
                            );

                    }

                } catch {

                    failedComparisonCount++;

                }

            }

        }


        /*
         * Remove duplicate adjacency IDs.
         */

        Object.values(
            graph
        ).forEach(
            node => {

                node.adjacent =
                    [
                        ...new Set(
                            node.adjacent
                        )
                    ];

            }
        );


        return {

            graph,

            comparisonCount,

            failedComparisonCount,

            validParcelCount:
                validParcels.length

        };

    }


    /*
     * ============================================================
     * CENTROID
     * ============================================================
     */

    getCentroid(item) {

        const feature =
            this.toTurfFeature(
                item
            );

        if (!feature) {
            return null;
        }


        try {

            return centroid(
                feature
            );

        } catch {

            return null;

        }

    }


    /*
     * ============================================================
     * RESOURCE INSIDE PARCEL
     * ============================================================
     */

    resourceInsideParcel(
        resource,
        parcel
    ) {

        const resourceFeature =
            this.normalizeFeature(
                resource
            );

        const parcelFeature =
            this.toTurfFeature(
                parcel
            );


        if (
            !resourceFeature ||
            !parcelFeature
        ) {
            return false;
        }


        if (
            resourceFeature
                .geometry
                ?.type !== "Point"
        ) {
            return false;
        }


        try {

            return booleanPointInPolygon(
                resourceFeature,
                parcelFeature
            );

        } catch {

            return false;

        }

    }


    /*
     * ============================================================
     * RESOURCE DISTANCE
     * ============================================================
     */

    resourceDistanceKm(
        resource,
        parcel
    ) {

        const resourceFeature =
            this.normalizeFeature(
                resource
            );

        const parcelCentroid =
            this.getCentroid(
                parcel
            );


        if (
            !resourceFeature ||
            !parcelCentroid
        ) {
            return Infinity;
        }


        if (
            resourceFeature
                .geometry
                ?.type !== "Point"
        ) {
            return Infinity;
        }


        try {

            return distance(
                resourceFeature,
                parcelCentroid,
                {
                    units: "kilometers"
                }
            );

        } catch {

            return Infinity;

        }

    }


    /*
     * ============================================================
     * RESOURCE GRAPH
     * ============================================================
     */

    buildResourceGraph(
        parcels = [],
        resources = []
    ) {

        const validParcels =
            parcels.filter(
                parcel =>
                    this.toTurfFeature(
                        parcel
                    ) !== null
            );


        return validParcels.map(
            parcel => {

                const relationships =
                    resources
                        .map(
                            resource => {

                                const inside =
                                    this.resourceInsideParcel(
                                        resource,
                                        parcel
                                    );


                                const distanceKm =
                                    inside
                                        ? 0
                                        : this.resourceDistanceKm(
                                            resource,
                                            parcel
                                        );


                                return {

                                    resourceId:
                                        resource.id,

                                    resourceName:
                                        resource.name,

                                    resourceType:
                                        resource.type,

                                    insideParcel:
                                        inside,

                                    distanceKm

                                };

                            }
                        )
                        .sort(
                            (
                                a,
                                b
                            ) =>
                                a.distanceKm -
                                b.distanceKm
                        );


                return {

                    parcelId:
                        parcel.id,

                    parcelName:
                        parcel.name,

                    resources:
                        relationships

                };

            }
        );

    }


    /*
     * ============================================================
     * COMPLETE TOPOLOGY
     * ============================================================
     */

    buildTopology({

        parcels = [],

        roads = [],

        resources = []

    }) {

        const validParcels =
            parcels.filter(
                parcel =>
                    this.toTurfFeature(
                        parcel
                    ) !== null
            );


        const adjacencyResult =
            this.buildAdjacencyGraph(
                validParcels
            );


        const resourceGraph =
            this.buildResourceGraph(
                validParcels,
                resources
            );


        return {

            adjacencyGraph:
                adjacencyResult.graph,

            resourceGraph,

            parcelCount:
                validParcels.length,

            ignoredParcelCount:
                parcels.length -
                validParcels.length,

            comparisonCount:
                adjacencyResult.comparisonCount,

            failedComparisonCount:
                adjacencyResult.failedComparisonCount,

            roadCount:
                roads.length,

            resourceCount:
                resources.length

        };

    }

}


export default new TopologyEngine();