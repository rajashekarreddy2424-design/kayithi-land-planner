import {
    point,
    centroid,
    nearestPointOnLine,
    distance
} from "@turf/turf";


class RoadNetworkEngine {

    /*
     * ============================================================
     * NORMALIZE GEOJSON FEATURE
     * ============================================================
     *
     * Supports:
     *
     * 1. Feature
     * 2. { feature: Feature }
     * 3. { geometry: Geometry }
     * 4. { feature: { geometry: Geometry } }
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
         * Wrapped feature
         */

        if (
            item.feature
        ) {

            const nested =
                this.normalizeFeature(
                    item.feature
                );

            if (nested) {
                return nested;
            }

        }


        /*
         * Raw geometry wrapper
         */

        if (
            item.geometry &&
            item.geometry.type
        ) {

            /*
             * geometry itself may already
             * be a Feature.
             */

            if (
                item.geometry.type ===
                    "Feature"
            ) {

                return this.normalizeFeature(
                    item.geometry
                );

            }


            return {

                type:
                    "Feature",

                properties:
                    item.properties || {},

                geometry:
                    item.geometry

            };

        }


        return null;
    }


    /*
     * ============================================================
     * IS ROAD
     * ============================================================
     */

    isRoad(item) {

        const feature =
            this.normalizeFeature(
                item
            );

        if (!feature) {
            return false;
        }


        const geometryType =
            feature.geometry?.type;


        return (
            geometryType ===
                "LineString" ||
            geometryType ===
                "MultiLineString"
        );

    }


    /*
     * ============================================================
     * IS REGION
     * ============================================================
     */

    isRegion(item) {

        const feature =
            this.normalizeFeature(
                item
            );

        if (!feature) {
            return false;
        }


        const geometryType =
            feature.geometry?.type;


        return (
            geometryType ===
                "Polygon" ||
            geometryType ===
                "MultiPolygon"
        );

    }


    /*
     * ============================================================
     * REGION CENTROID
     * ============================================================
     */

    getRegionCentroid(region) {

        const feature =
            this.normalizeFeature(
                region
            );

        if (!feature) {
            return null;
        }


        try {

            return centroid(
                feature
            );

        } catch (error) {

            console.warn(
                "V2.4 centroid calculation failed:",
                error
            );

            return null;
        }
    }


    /*
     * ============================================================
     * ROAD ID
     * ============================================================
     */

    getRoadId(
        road,
        index
    ) {

        return (
            road?.id ||
            road?.properties?.id ||
            road?.feature?.id ||
            road?.feature?.properties?.id ||
            `road-${index + 1}`
        );

    }


    /*
     * ============================================================
     * ROAD NAME
     * ============================================================
     */

    getRoadName(
        road,
        index
    ) {

        return (
            road?.name ||
            road?.properties?.name ||
            road?.properties?.Name ||
            road?.feature?.name ||
            road?.feature?.properties?.name ||
            `Road ${index + 1}`
        );

    }


    /*
     * ============================================================
     * CREATE ENTRY POINT
     * ============================================================
     */

    createEntryPoint({
        coordinate,
        region,
        road,
        roadIndex,
        type,
        distanceToRegionKm
    }) {

        if (
            !Array.isArray(
                coordinate
            ) ||
            coordinate.length < 2
        ) {
            return null;
        }


        const regionFeature =
            this.normalizeFeature(
                region
            );


        const regionId =
            region?.id ||
            region?.properties?.id ||
            regionFeature?.id ||
            regionFeature?.properties?.id ||
            null;


        return {

            id:
                `entry-${roadIndex}-${type}-${Math.random()
                    .toString(36)
                    .slice(2, 8)}`,

            roadId:
                this.getRoadId(
                    road,
                    roadIndex
                ),

            roadName:
                this.getRoadName(
                    road,
                    roadIndex
                ),

            regionId,

            type,

            coordinate,

            distanceToRegionKm:
                distanceToRegionKm ??
                null,

            distanceToRegionMeters:
                distanceToRegionKm !== null &&
                distanceToRegionKm !== undefined
                    ? distanceToRegionKm * 1000
                    : null

        };
    }


    /*
     * ============================================================
     * NEAREST ROAD ENTRY
     * ============================================================
     */

    createNearestEntryPoint({
        region,
        road,
        roadIndex
    }) {

        const regionCenter =
            this.getRegionCentroid(
                region
            );


        const roadFeature =
            this.normalizeFeature(
                road
            );


        if (
            !regionCenter ||
            !roadFeature ||
            !this.isRoad(
                roadFeature
            )
        ) {

            return null;
        }


        try {

            const nearest =
                nearestPointOnLine(
                    roadFeature,
                    regionCenter
                );


            const distanceKm =
                distance(
                    regionCenter,
                    nearest,
                    {
                        units:
                            "kilometers"
                    }
                );


            return this.createEntryPoint({

                coordinate:
                    nearest.geometry
                        .coordinates,

                region,

                road,

                roadIndex,

                type:
                    "NEAREST",

                distanceToRegionKm:
                    distanceKm

            });

        } catch (error) {

            console.warn(
                "V2.4 nearest road calculation failed:",
                error
            );

            return null;
        }
    }


    /*
     * ============================================================
     * ENDPOINT ENTRIES
     * ============================================================
     */

    createEndpointEntries({
        region,
        road,
        roadIndex
    }) {

        const roadFeature =
            this.normalizeFeature(
                road
            );


        if (
            !roadFeature ||
            !this.isRoad(
                roadFeature
            )
        ) {

            return [];

        }


        const geometry =
            roadFeature.geometry;


        /*
         * LineString
         */

        if (
            geometry.type ===
                "LineString"
        ) {

            return this.createLineEndpoints({

                coordinates:
                    geometry.coordinates,

                region,

                road,

                roadIndex

            });

        }


        /*
         * MultiLineString
         */

        if (
            geometry.type ===
                "MultiLineString"
        ) {

            const results = [];


            geometry.coordinates.forEach(
                coordinates => {

                    results.push(
                        ...this.createLineEndpoints({

                            coordinates,

                            region,

                            road,

                            roadIndex

                        })
                    );

                }
            );


            return results;
        }


        return [];
    }


    /*
     * ============================================================
     * LINE ENDPOINT HELPER
     * ============================================================
     */

    createLineEndpoints({
        coordinates,
        region,
        road,
        roadIndex
    }) {

        if (
            !Array.isArray(
                coordinates
            ) ||
            coordinates.length < 2
        ) {

            return [];
        }


        const regionCenter =
            this.getRegionCentroid(
                region
            );


        const endpoints = [

            {
                coordinate:
                    coordinates[0],

                type:
                    "ROAD_START"
            },

            {
                coordinate:
                    coordinates[
                        coordinates.length - 1
                    ],

                type:
                    "ROAD_END"
            }

        ];


        return endpoints
            .map(
                endpoint => {

                    let distanceKm =
                        null;


                    if (
                        regionCenter
                    ) {

                        try {

                            distanceKm =
                                distance(
                                    regionCenter,
                                    point(
                                        endpoint.coordinate
                                    ),
                                    {
                                        units:
                                            "kilometers"
                                    }
                                );

                        } catch {

                            distanceKm =
                                null;

                        }

                    }


                    return this.createEntryPoint({

                        coordinate:
                            endpoint.coordinate,

                        region,

                        road,

                        roadIndex,

                        type:
                            endpoint.type,

                        distanceToRegionKm:
                            distanceKm

                    });

                }
            )
            .filter(
                Boolean
            );
    }


    /*
     * ============================================================
     * SAMPLE ROAD VERTICES
     * ============================================================
     */

    createSampleEntries({
        region,
        road,
        roadIndex,
        sampleCount = 5
    }) {

        const roadFeature =
            this.normalizeFeature(
                road
            );


        if (
            !roadFeature ||
            roadFeature.geometry?.type !==
                "LineString"
        ) {

            return [];
        }


        const coordinates =
            roadFeature
                .geometry
                .coordinates;


        if (
            !Array.isArray(
                coordinates
            ) ||
            coordinates.length < 2
        ) {

            return [];
        }


        const regionCenter =
            this.getRegionCentroid(
                region
            );


        const results = [];


        const total =
            coordinates.length;


        const step =
            Math.max(
                1,
                Math.floor(
                    (total - 1) /
                    sampleCount
                )
            );


        for (
            let index = 0;
            index < total;
            index += step
        ) {

            const coordinate =
                coordinates[index];


            let distanceKm =
                null;


            if (
                regionCenter
            ) {

                try {

                    distanceKm =
                        distance(
                            regionCenter,
                            point(
                                coordinate
                            ),
                            {
                                units:
                                    "kilometers"
                            }
                        );

                } catch {

                    distanceKm =
                        null;

                }

            }


            const entry =
                this.createEntryPoint({

                    coordinate,

                    region,

                    road,

                    roadIndex,

                    type:
                        "SAMPLE",

                    distanceToRegionKm:
                        distanceKm

                });


            if (entry) {
                results.push(
                    entry
                );
            }

        }


        return results;
    }


    /*
     * ============================================================
     * GENERATE CANDIDATES FOR ONE REGION
     * ============================================================
     */

    generateEntryCandidates({
        region,
        roads = []
    }) {

        if (
            !this.isRegion(
                region
            )
        ) {

            console.warn(
                "V2.4 region geometry rejected:",
                region
            );

            return [];
        }


        const candidates = [];


        roads.forEach(
            (
                road,
                roadIndex
            ) => {

                if (
                    !this.isRoad(
                        road
                    )
                ) {

                    return;
                }


                /*
                 * Nearest point
                 */

                const nearest =
                    this.createNearestEntryPoint({

                        region,

                        road,

                        roadIndex

                    });


                if (nearest) {

                    candidates.push(
                        nearest
                    );

                }


                /*
                 * Road endpoints
                 */

                candidates.push(
                    ...this.createEndpointEntries({

                        region,

                        road,

                        roadIndex

                    })
                );


                /*
                 * Sample points
                 */

                candidates.push(
                    ...this.createSampleEntries({

                        region,

                        road,

                        roadIndex,

                        sampleCount:
                            5

                    })
                );

            }
        );


        return this.removeDuplicateEntries(
            candidates
        );
    }


    /*
     * ============================================================
     * REMOVE DUPLICATES
     * ============================================================
     */

    removeDuplicateEntries(
        entries
    ) {

        const seen =
            new Set();


        const results = [];


        for (
            const entry of entries
        ) {

            const coordinate =
                entry.coordinate;


            if (
                !Array.isArray(
                    coordinate
                )
            ) {

                continue;
            }


            const key =
                `${Number(
                    coordinate[0]
                ).toFixed(6)},` +
                `${Number(
                    coordinate[1]
                ).toFixed(6)}`;


            if (
                seen.has(key)
            ) {

                continue;
            }


            seen.add(key);

            results.push(
                entry
            );
        }


        return results;
    }


    /*
     * ============================================================
     * RANK CANDIDATES
     * ============================================================
     */

    rankEntryCandidates(
        candidates
    ) {

        return [
            ...candidates
        ].sort(
            (
                a,
                b
            ) => {

                const distanceA =
                    Number.isFinite(
                        a.distanceToRegionKm
                    )
                        ? a.distanceToRegionKm
                        : Infinity;


                const distanceB =
                    Number.isFinite(
                        b.distanceToRegionKm
                    )
                        ? b.distanceToRegionKm
                        : Infinity;


                return (
                    distanceA -
                    distanceB
                );

            }
        );
    }


    /*
     * ============================================================
     * ANALYZE PLAN
     * ============================================================
     */

    analyzePlan({
        plan,
        roads = []
    }) {

        if (
            !plan ||
            !Array.isArray(
                plan.regions
            )
        ) {

            return {

                valid:
                    false,

                regions:
                    [],

                regionCount:
                    0,

                totalCandidates:
                    0

            };
        }


        /*
         * Normalize road input once.
         *
         * This is important because V2.3 uses
         * both raw road features and road records.
         */

        const validRoads =
            roads.filter(
                road =>
                    this.isRoad(
                        road
                    )
            );


        console.log(
            "V2.4 Road Network Input:",
            {
                regions:
                    plan.regions.length,

                roadsReceived:
                    roads.length,

                validRoads:
                    validRoads.length
            }
        );


        /*
         * Diagnostic if roads are present
         * but none were recognized.
         */

        if (
            roads.length > 0 &&
            validRoads.length === 0
        ) {

            console.warn(
                "V2.4: Roads were supplied but none have LineString/MultiLineString geometry."
            );

            console.table(
                roads.slice(
                    0,
                    10
                ).map(
                    (
                        road,
                        index
                    ) => {

                        const feature =
                            this.normalizeFeature(
                                road
                            );

                        return {

                            index,

                            id:
                                road?.id,

                            name:
                                road?.name,

                            rawType:
                                road?.type,

                            geometryType:
                                feature
                                    ?.geometry
                                    ?.type || "UNKNOWN"

                        };

                    }
                )
            );
        }


        const regions =
            plan.regions.map(
                (
                    region,
                    index
                ) => {

                    const regionFeature =
                        this.normalizeFeature(
                            region
                        );


                    const regionId =
                        region?.id ||
                        region?.properties?.id ||
                        regionFeature?.id ||
                        regionFeature?.properties?.id ||
                        `share-${index + 1}`;


                    const candidates =
                        this.generateEntryCandidates({

                            region,

                            roads:
                                validRoads

                        });


                    const ranked =
                        this.rankEntryCandidates(
                            candidates
                        );


                    return {

                        share:
                            index + 1,

                        regionId,

                        candidateCount:
                            ranked.length,

                        candidates:
                            ranked

                    };

                }
            );


        const totalCandidates =
            regions.reduce(
                (
                    total,
                    region
                ) =>
                    total +
                    region.candidateCount,
                0
            );


        return {

            valid:
                true,

            regionCount:
                regions.length,

            totalCandidates,

            validRoadCount:
                validRoads.length,

            regions

        };
    }


    /*
     * ============================================================
     * SUMMARY
     * ============================================================
     */

    summarize(
        analysis
    ) {

        if (
            !analysis?.valid
        ) {

            return null;
        }


        return {

            regionCount:
                analysis.regionCount,

            totalCandidates:
                analysis.totalCandidates,

            validRoadCount:
                analysis.validRoadCount,

            averageCandidatesPerRegion:
                analysis.regionCount > 0
                    ? analysis.totalCandidates /
                        analysis.regionCount
                    : 0

        };
    }

}


/*
 * ============================================================
 * DEFAULT EXPORT
 * ============================================================
 */

export default
    new RoadNetworkEngine();