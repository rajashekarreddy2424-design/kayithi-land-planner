import {
    lineString,
    centroid,
    distance,
    length
} from "@turf/turf";


class RoadCorridorEngine {

    /*
     * ============================================================
     * NORMALIZE FEATURE
     * ============================================================
     */

normalizeFeature(item) {

    if (!item) {
        return null;
    }


    /*
     * Already a proper GeoJSON Feature
     */

    if (
        item.type === "Feature" &&
        item.geometry
    ) {

        /*
         * Sometimes geometry itself is
         * incorrectly wrapped as another Feature.
         *
         * Unwrap it.
         */

        if (
            item.geometry.type ===
                "Feature"
        ) {

            return this.normalizeFeature(
                item.geometry
            );

        }


        return item;
    }


    /*
     * Wrapped feature
     *
     * Example:
     *
     * {
     *   feature: {
     *      type: "Feature",
     *      geometry: {...}
     *   }
     * }
     */

    if (item.feature) {

        const feature =
            this.normalizeFeature(
                item.feature
            );

        if (feature) {
            return feature;
        }
    }


    /*
     * Region wrapper
     */

    if (item.region) {

        const feature =
            this.normalizeFeature(
                item.region
            );

        if (feature) {
            return feature;
        }
    }


    /*
     * Object containing geometry
     */

    if (
        item.geometry &&
        item.geometry.type
    ) {

        /*
         * IMPORTANT:
         *
         * geometry itself may be a Feature.
         */

        if (
            item.geometry.type ===
                "Feature"
        ) {

            return this.normalizeFeature(
                item.geometry
            );

        }


        /*
         * Normal raw geometry:
         *
         * Polygon
         * MultiPolygon
         * LineString
         * etc.
         */

        return {

            type:
                "Feature",

            properties:
                item.properties || {},

            geometry:
                item.geometry

        };
    }


    /*
     * Raw geometry directly supplied
     */

    if (
        item.type === "Polygon" ||
        item.type === "MultiPolygon"
    ) {

        return {

            type:
                "Feature",

            properties:
                {},

            geometry:
                item

        };
    }


    return null;
}


    /*
     * ============================================================
     * GET REGION CENTROID
     * ============================================================
     */

 getRegionCentroid(region) {

    const feature =
        this.normalizeFeature(
            region
        );


    if (!feature) {

        console.warn(
            "V2.4 Corridor: Unable to normalize region",
            region
        );

        return null;
    }


    const geometryType =
        feature.geometry?.type;


    if (
        geometryType !== "Polygon" &&
        geometryType !== "MultiPolygon"
    ) {

        console.warn(
            "V2.4 Corridor: Region is not polygon geometry",
            geometryType
        );

        return null;
    }


    try {

        const center =
            centroid(
                feature
            );


        if (
            center?.geometry?.coordinates
                ?.length >= 2
        ) {

            return center;
        }


    } catch (error) {

        console.warn(
            "V2.4 Corridor: Turf centroid failed:",
            error
        );

    }


    /*
     * Fallback centroid
     */

    try {

        const coordinates =
            feature
                .geometry
                .coordinates;


        const points = [];


        if (
            geometryType === "Polygon"
        ) {

            const outerRing =
                coordinates?.[0] || [];


            outerRing.forEach(
                coordinate => {

                    if (
                        this.isValidCoordinate(
                            coordinate
                        )
                    ) {

                        points.push(
                            coordinate
                        );

                    }

                }
            );

        }


        if (
            geometryType ===
                "MultiPolygon"
        ) {

            coordinates.forEach(
                polygon => {

                    const outerRing =
                        polygon?.[0] || [];


                    outerRing.forEach(
                        coordinate => {

                            if (
                                this.isValidCoordinate(
                                    coordinate
                                )
                            ) {

                                points.push(
                                    coordinate
                                );

                            }

                        }
                    );

                }
            );

        }


        if (
            points.length === 0
        ) {

            return null;

        }


        let longitude = 0;
        let latitude = 0;


        points.forEach(
            coordinate => {

                longitude +=
                    Number(
                        coordinate[0]
                    );

                latitude +=
                    Number(
                        coordinate[1]
                    );

            }
        );


        longitude /=
            points.length;

        latitude /=
            points.length;


        return {

            type:
                "Feature",

            properties:
                {},

            geometry: {

                type:
                    "Point",

                coordinates: [

                    longitude,
                    latitude

                ]

            }

        };

    } catch (error) {

        console.warn(
            "V2.4 Corridor: Fallback centroid failed:",
            error
        );

        return null;
    }
}


    /*
     * ============================================================
     * VALID COORDINATE
     * ============================================================
     */

    isValidCoordinate(
        coordinate
    ) {

        return (
            Array.isArray(
                coordinate
            ) &&
            coordinate.length >= 2 &&
            Number.isFinite(
                Number(
                    coordinate[0]
                )
            ) &&
            Number.isFinite(
                Number(
                    coordinate[1]
                )
            )
        );

    }


    /*
     * ============================================================
     * CREATE CORRIDOR
     * ============================================================
     */

    createCorridor({
        region,
        entry
    }) {

        if (!entry) {
            return null;
        }


        /*
         * Candidate entry point
         */

        const start =
            entry.coordinate;


        if (
            !this.isValidCoordinate(
                start
            )
        ) {

            return null;
        }


        /*
         * Destination = region centroid
         */

        const destination =
            this.getRegionCentroid(
                region
            );


        if (
            !destination
        ) {

            return null;
        }


        const end =
            destination
                .geometry
                .coordinates;


        if (
            !this.isValidCoordinate(
                end
            )
        ) {

            return null;
        }


        /*
         * Don't create a zero-length road.
         */

        const samePoint =
            Math.abs(
                Number(
                    start[0]
                ) -
                Number(
                    end[0]
                )
            ) < 0.0000001 &&
            Math.abs(
                Number(
                    start[1]
                ) -
                Number(
                    end[1]
                )
            ) < 0.0000001;


        if (samePoint) {

            return null;

        }


        /*
         * Create candidate road.
         */

        let corridor;


        try {

            corridor =
                lineString(
                    [
                        [
                            Number(
                                start[0]
                            ),
                            Number(
                                start[1]
                            )
                        ],

                        [
                            Number(
                                end[0]
                            ),
                            Number(
                                end[1]
                            )
                        ]
                    ],
                    {

                        type:
                            "CANDIDATE_INTERNAL_ROAD",

                        regionId:
                            entry.regionId,

                        roadId:
                            entry.roadId,

                        entryType:
                            entry.type,

                        generated:
                            true

                    }
                );

        } catch (error) {

            console.warn(
                "V2.4 Corridor: Failed to create line:",
                error
            );

            return null;

        }


        /*
         * Calculate corridor length.
         */

        let lengthKm = 0;


        try {

            lengthKm =
                length(
                    corridor,
                    {
                        units:
                            "kilometers"
                    }
                );

        } catch (error) {

            console.warn(
                "V2.4 Corridor: Length calculation failed:",
                error
            );

            return null;

        }


        return {

            id:
                `corridor-${entry.id}`,

            type:
                "CANDIDATE_INTERNAL_ROAD",

            regionId:
                entry.regionId,

            roadId:
                entry.roadId,

            entryType:
                entry.type,

            entryCoordinate:
                [
                    Number(
                        start[0]
                    ),
                    Number(
                        start[1]
                    )
                ],

            destinationCoordinate:
                [
                    Number(
                        end[0]
                    ),
                    Number(
                        end[1]
                    )
                ],

            geometry:
                corridor,

            lengthKm,

            lengthMeters:
                lengthKm * 1000,

            entryDistanceKm:
                entry.distanceToRegionKm,

            entryDistanceMeters:
                entry.distanceToRegionMeters,

            score:
                this.calculateBaseScore(
                    lengthKm
                )

        };

    }


    /*
     * ============================================================
     * BASE SCORE
     * ============================================================
     */

    calculateBaseScore(
        lengthKm
    ) {

        if (
            !Number.isFinite(
                lengthKm
            )
        ) {

            return 0;

        }


        return Math.max(
            0,
            100 -
                (
                    lengthKm * 10
                )
        );

    }


    /*
     * ============================================================
     * GENERATE FOR REGION
     * ============================================================
     */

    generateForRegion({
        region,
        candidates = []
    }) {

        if (
            !region
        ) {

            console.warn(
                "V2.4 Corridor: Missing region"
            );

            return [];

        }


        if (
            !Array.isArray(
                candidates
            )
        ) {

            return [];

        }


        const corridors = [];


        candidates.forEach(
            candidate => {

                const corridor =
                    this.createCorridor({

                        region,

                        entry:
                            candidate

                    });


                if (
                    corridor
                ) {

                    corridors.push(
                        corridor
                    );

                }

            }
        );


        return corridors.sort(
            (
                a,
                b
            ) =>
                b.score -
                a.score
        );

    }


    /*
     * ============================================================
     * GENERATE FOR COMPLETE ANALYSIS
     * ============================================================
     */

    generateForAnalysis(
        analysis
    ) {

        if (
            !analysis?.valid
        ) {

            return {

                valid:
                    false,

                regionCount:
                    0,

                totalCorridors:
                    0,

                regions:
                    []

            };

        }


        if (
            !Array.isArray(
                analysis.regions
            )
        ) {

            return {

                valid:
                    false,

                regionCount:
                    0,

                totalCorridors:
                    0,

                regions:
                    []

            };

        }


        const regions =
            analysis.regions.map(
                (
                    regionAnalysis,
                    index
                ) => {

                    /*
                     * Region geometry is supplied
                     * by LandAnalysisEngine.
                     */

                    const region =
                        regionAnalysis.region ||
                        regionAnalysis.geometry;


                    const candidates =
                        Array.isArray(
                            regionAnalysis
                                .candidates
                        )
                            ? regionAnalysis
                                .candidates
                            : [];


                    /*
                     * Diagnostic information.
                     */

                    console.log(
                        "V2.4 Corridor Region:",
                        {
                            share:
                                regionAnalysis.share,

                            regionAvailable:
                                Boolean(
                                    region
                                ),

                            candidateCount:
                                candidates.length,

                            geometryType:
                                this.normalizeFeature(
                                    region
                                )
                                    ?.geometry
                                    ?.type || "UNKNOWN"

                        }
                    );


                    const corridors =
                        this.generateForRegion({

                            region,

                            candidates

                        });


                    return {

                        share:
                            regionAnalysis.share,

                        regionId:
                            regionAnalysis.regionId,

                        corridorCount:
                            corridors.length,

                        corridors

                    };

                }
            );


        const totalCorridors =
            regions.reduce(
                (
                    total,
                    region
                ) =>
                    total +
                    region.corridorCount,
                0
            );


        return {

            valid:
                true,

            regionCount:
                regions.length,

            totalCorridors,

            regions

        };

    }


    /*
     * ============================================================
     * KEEP BEST N
     * ============================================================
     */

    keepBest(
        corridors,
        count = 5
    ) {

        if (
            !Array.isArray(
                corridors
            )
        ) {

            return [];

        }


        return [
            ...corridors
        ]
            .sort(
                (
                    a,
                    b
                ) =>
                    b.score -
                    a.score
            )
            .slice(
                0,
                count
            );

    }


    /*
     * ============================================================
     * REDUCE ANALYSIS
     * ============================================================
     */

    reduceCandidates(
        analysis,
        count = 5
    ) {

        if (
            !analysis?.valid
        ) {

            return {

                valid:
                    false,

                regionCount:
                    0,

                totalCorridors:
                    0,

                regions:
                    []

            };

        }


        const regions =
            analysis.regions.map(
                region => {

                    const corridors =
                        this.keepBest(
                            region.corridors,
                            count
                        );


                    return {

                        ...region,

                        corridors,

                        corridorCount:
                            corridors.length

                    };

                }
            );


        const totalCorridors =
            regions.reduce(
                (
                    total,
                    region
                ) =>
                    total +
                    region.corridorCount,
                0
            );


        return {

            ...analysis,

            regions,

            totalCorridors

        };

    }

}


/*
 * ============================================================
 * DEFAULT EXPORT
 * ============================================================
 */

export default
    new RoadCorridorEngine();