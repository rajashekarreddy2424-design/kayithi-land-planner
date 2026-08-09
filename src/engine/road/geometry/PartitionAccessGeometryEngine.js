import {
    point,
    lineString,
    distance,
    featureCollection,
    booleanIntersects,
    booleanPointInPolygon,
    lineIntersect,
    polygonToLine,
    nearestPointOnLine
} from "@turf/turf";


class PartitionAccessGeometryEngine {

    constructor() {

        /*
         * Maximum distance between a road endpoint
         * and a partition boundary candidate.
         *
         * This is an access-detection tolerance,
         * NOT road width.
         */

        this.ACCESS_DISTANCE_METERS = 25;

    }


    /*
     * ============================================================
     * BASIC HELPERS
     * ============================================================
     */

    normalizeCoordinate(
        coordinate
    ) {

        if (
            !Array.isArray(
                coordinate
            ) ||
            coordinate.length < 2
        ) {

            return null;

        }


        const longitude =
            Number(
                coordinate[0]
            );


        const latitude =
            Number(
                coordinate[1]
            );


        if (
            !Number.isFinite(
                longitude
            ) ||
            !Number.isFinite(
                latitude
            )
        ) {

            return null;

        }


        return [
            longitude,
            latitude
        ];

    }


    coordinateDistance(
        a,
        b
    ) {

        if (
            !a ||
            !b
        ) {

            return Infinity;

        }


        try {

            return distance(
                point(a),
                point(b),
                {
                    units:
                        "kilometers"
                }
            ) * 1000;

        } catch {

            return Infinity;

        }

    }


    /*
     * ============================================================
     * REGION EXTRACTION
     * ============================================================
     */

    getRegions(
        source
    ) {

        if (
            Array.isArray(
                source
            )
        ) {

            return source;

        }


        if (
            Array.isArray(
                source?.regions
            )
        ) {

            return source.regions;

        }


        if (
            Array.isArray(
                source?.best?.regions
            )
        ) {

            return source.best.regions;

        }


        return [];

    }


    getRegionId(
        region,
        index
    ) {

        return (
            region?.regionId ??
            region?.share ??
            region?.id ??
            index + 1
        );

    }


    /*
     * ============================================================
     * REGION GEOMETRY
     * ============================================================
     */

    getRegionGeometry(
        region
    ) {

        /*
         * Standard GeoJSON Feature.
         */

        if (
            region?.geometry?.type ===
            "Polygon"
        ) {

            return region.geometry;

        }


        if (
            region?.geometry?.type ===
            "MultiPolygon"
        ) {

            return region.geometry;

        }


        /*
         * Region itself may be a Feature.
         */

        if (
            region?.type ===
                "Feature" &&
            (
                region?.geometry?.type ===
                    "Polygon" ||
                region?.geometry?.type ===
                    "MultiPolygon"
            )
        ) {

            return region.geometry;

        }


        /*
         * Nested feature.
         */

        if (
            region?.geometry?.geometry?.type ===
                "Polygon" ||
            region?.geometry?.geometry?.type ===
                "MultiPolygon"
        ) {

            return region.geometry.geometry;

        }


        return null;

    }


    /*
     * ============================================================
     * REGION BOUNDARY COORDINATES
     * ============================================================
     */

    getBoundaryCoordinates(
        geometry
    ) {

        if (
            !geometry
        ) {

            return [];

        }


        if (
            geometry.type ===
            "Polygon"
        ) {

            return (
                geometry.coordinates?.[0] ||
                []
            )
                .map(
                    coordinate =>
                        this.normalizeCoordinate(
                            coordinate
                        )
                )
                .filter(
                    Boolean
                );

        }


        if (
            geometry.type ===
            "MultiPolygon"
        ) {

            const coordinates = [];

            (
                geometry.coordinates ||
                []
            ).forEach(
                polygon => {

                    (
                        polygon?.[0] ||
                        []
                    ).forEach(
                        coordinate => {

                            const normalized =
                                this.normalizeCoordinate(
                                    coordinate
                                );


                            if (
                                normalized
                            ) {

                                coordinates.push(
                                    normalized
                                );

                            }

                        }
                    );

                }
            );


            return coordinates;

        }


        return [];

    }


    /*
     * ============================================================
     * ROAD SEGMENT COORDINATES
     * ============================================================
     */

   getRoadCoordinates(
    segment
) {

    /*
     * V2.6 Step 3 clean segments store coordinates
     * directly on the segment.
     */

    if (
        Array.isArray(
            segment?.coordinates
        )
    ) {

        return segment
            .coordinates
            .map(
                coordinate =>
                    this.normalizeCoordinate(
                        coordinate
                    )
            )
            .filter(
                Boolean
            );

    }


    /*
     * Clean segment may also contain the
     * GeoJSON Feature generated by Step 3.
     */

    if (
        Array.isArray(
            segment
                ?.feature
                ?.geometry
                ?.coordinates
        )
    ) {

        return segment
            .feature
            .geometry
            .coordinates
            .map(
                coordinate =>
                    this.normalizeCoordinate(
                        coordinate
                    )
            )
            .filter(
                Boolean
            );

    }


    /*
     * Support the original V2.6 network geometry
     * shape as a fallback.
     */

    if (
        Array.isArray(
            segment
                ?.geometry
                ?.geometry
                ?.coordinates
        )
    ) {

        return segment
            .geometry
            .geometry
            .coordinates
            .map(
                coordinate =>
                    this.normalizeCoordinate(
                        coordinate
                    )
            )
            .filter(
                Boolean
            );

    }


    if (
        Array.isArray(
            segment
                ?.geometry
                ?.coordinates
        )
    ) {

        return segment
            .geometry
            .coordinates
            .map(
                coordinate =>
                    this.normalizeCoordinate(
                        coordinate
                    )
            )
            .filter(
                Boolean
            );

    }


    return [];

}


    /*
     * ============================================================
     * FIND CLOSEST ROAD POINT TO REGION BOUNDARY
     * ============================================================
     */

  findClosestRoadBoundaryPair(
    segment,
    region
) {

    const roadCoordinates =
        this.getRoadCoordinates(
            segment
        );


    const regionGeometry =
        this.getRegionGeometry(
            region
        );


    if (
        roadCoordinates.length < 2 ||
        !regionGeometry
    ) {

        return null;

    }


    let roadLine;


    try {

        roadLine =
            lineString(
                roadCoordinates
            );

    } catch {

        return null;

    }


    /*
     * ============================================================
     * CASE 1
     * ROAD ACTUALLY INTERSECTS THE PARTITION
     * ============================================================
     */

    try {

        if (
            booleanIntersects(
                roadLine,
                regionGeometry
            )
        ) {

            /*
             * Convert polygon boundary into line geometry.
             */

            const boundary =
                polygonToLine(
                    {
                        type:
                            "Feature",

                        properties:
                            {},

                        geometry:
                            regionGeometry

                    }
                );


            const intersections =
                lineIntersect(
                    roadLine,
                    boundary
                );


            if (
                intersections
                    ?.features
                    ?.length
            ) {

                const intersection =
                    intersections
                        .features[0];


                return {

                    roadCoordinate:
                        intersection
                            .geometry
                            .coordinates,

                    boundaryCoordinate:
                        intersection
                            .geometry
                            .coordinates,

                    roadIndex:
                        intersection
                            ?.properties
                            ?.index ??
                        0,

                    boundaryIndex:
                        intersection
                            ?.properties
                            ?.index ??
                        0,

                    distanceMeters:
                        0,

                    detection:
                        "ROAD_BOUNDARY_INTERSECTION"

                };

            }


            /*
             * If the road is already inside the polygon,
             * one of its endpoints may be inside it.
             */

            const startPoint =
                point(
                    roadCoordinates[0]
                );


            const endPoint =
                point(
                    roadCoordinates[
                        roadCoordinates.length - 1
                    ]
                );


            if (
                booleanPointInPolygon(
                    startPoint,
                    regionGeometry
                )
            ) {

                return {

                    roadCoordinate:
                        roadCoordinates[0],

                    boundaryCoordinate:
                        roadCoordinates[0],

                    roadIndex:
                        0,

                    boundaryIndex:
                        0,

                    distanceMeters:
                        0,

                    detection:
                        "ROAD_ENDPOINT_INSIDE_REGION"

                };

            }


            if (
                booleanPointInPolygon(
                    endPoint,
                    regionGeometry
                )
            ) {

                return {

                    roadCoordinate:
                        roadCoordinates[
                            roadCoordinates.length - 1
                        ],

                    boundaryCoordinate:
                        roadCoordinates[
                            roadCoordinates.length - 1
                        ],

                    roadIndex:
                        roadCoordinates.length - 1,

                    boundaryIndex:
                        0,

                    distanceMeters:
                        0,

                    detection:
                        "ROAD_ENDPOINT_INSIDE_REGION"

                };

            }

        }

    } catch (
        error
    ) {

        console.warn(
            "V2.6 access intersection check failed:",
            error
        );

    }


    /*
     * ============================================================
     * CASE 2
     * ROAD DOES NOT CROSS THE POLYGON.
     *
     * Find the nearest actual point on the polygon boundary.
     * ============================================================
     */

    let boundary;


    try {

        boundary =
            polygonToLine(
                {
                    type:
                        "Feature",

                    properties:
                        {},

                    geometry:
                        regionGeometry

                }
            );

    } catch {

        return null;

    }


    let best = null;


    roadCoordinates.forEach(
        (
            roadCoordinate,
            roadIndex
        ) => {

            try {

                const nearest =
                    nearestPointOnLine(
                        boundary,
                        point(
                            roadCoordinate
                        ),
                        {
                            units:
                                "kilometers"
                        }
                    );


                const distanceMeters =
                    Number(
                        nearest
                            ?.properties
                            ?.dist ||
                        Infinity
                    ) * 1000;


                if (
                    !best ||
                    distanceMeters <
                    best.distanceMeters
                ) {

                    best = {

                        roadCoordinate,

                        boundaryCoordinate:
                            nearest
                                ?.geometry
                                ?.coordinates,

                        roadIndex,

                        boundaryIndex:
                            nearest
                                ?.properties
                                ?.index ??
                            0,

                        distanceMeters,

                        detection:
                            "NEAREST_BOUNDARY_POINT"

                    };

                }

            } catch (
                error
            ) {

                console.warn(
                    "V2.6 nearest boundary calculation failed:",
                    error
                );

            }

        }
    );


    if (
        !best
    ) {

        return null;

    }


    /*
     * Only accept a nearby boundary.
     */

    if (
        best.distanceMeters >
        this.ACCESS_DISTANCE_METERS
    ) {

        return null;

    }


    return best;

}


    /*
     * ============================================================
     * DETERMINE ACCESS TYPE
     * ============================================================
     */

    getAccessType(
        segment,
        regionId
    ) {

        const segmentRegionId =
            segment
                ?.properties
                ?.regionId ??
            segment
                ?.regionId;


        if (
            String(
                segmentRegionId
            ) ===
            String(
                regionId
            )
        ) {

            return "DIRECT";

        }


        return "SHARED";

    }


    /*
     * ============================================================
     * BUILD SHARE ACCESS
     * ============================================================
     */

    buildShareAccess(
        region,
        regionIndex,
        segments
    ) {

        const regionId =
            this.getRegionId(
                region,
                regionIndex
            );

        const shareNumber =
            regionIndex + 1;

        const candidates = [];


        segments.forEach(
            segment => {

                const match =
                    this.findClosestRoadBoundaryPair(
                        segment,
                        region
                    );


                if (
                    !match
                ) {

                    return;

                }


                if (
                    match.distanceMeters >
                    this.ACCESS_DISTANCE_METERS
                ) {

                    return;

                }


                candidates.push({

                    regionId,

                    segmentId:
                        segment
                            ?.properties
                            ?.id ??
                        segment?.id,

                    accessType:
                        this.getAccessType(
                            segment,
                            regionId
                        ),

                    distanceMeters:
                        match.distanceMeters,

                    roadCoordinate:
                        match.roadCoordinate,

                    boundaryCoordinate:
                        match.boundaryCoordinate,

                    roadRegionId:
                        segment
                            ?.properties
                            ?.regionId ??
                        segment
                            ?.regionId

                });

            }
        );


        candidates.sort(
            (
                a,
                b
            ) =>
                a.distanceMeters -
                b.distanceMeters
        );


        const best =
            candidates[0] ||
            null;


        return {

            regionId,
            shareNumber,
            accessible:
                Boolean(
                    best
                ),

            candidateCount:
                candidates.length,

            bestDistanceMeters:
                best
                    ?.distanceMeters ??
                null,

            bestSegmentId:
                best
                    ?.segmentId ??
                null,

            bestAccessType:
                best
                    ?.accessType ??
                null,

            bestRoadCoordinate:
                best
                    ?.roadCoordinate ??
                null,

            bestBoundaryCoordinate:
                best
                    ?.boundaryCoordinate ??
                null,

            candidates

        };

    }


    /*
     * ============================================================
     * FUTURE SHARE 6 ANALYSIS
     * ============================================================
     */

  analyzeFutureShare(
    accessRecord,
    shareNumber
) {

    /*
     * Share 6 is identified by its position in the
     * six-share plan, NOT by regionId.
     */

    if (
        Number(
            shareNumber
        ) !== 6
    ) {

        return {

            applicable:
                false,

            accessible:
                false,

            status:
                "NOT_SHARE_6",

            shareNumber

        };

    }


    if (
        !accessRecord
    ) {

        return {

            applicable:
                true,

            accessible:
                false,

            status:
                "SHARE_6_NOT_FOUND",

            shareNumber:
                6,

            regionId:
                null

        };

    }


    if (
        !accessRecord.accessible
    ) {

        return {

            applicable:
                true,

            accessible:
                false,

            status:
                "SHARE_6_NO_ACCESS",

            shareNumber:
                6,

            regionId:
                accessRecord.regionId

        };

    }


    return {

        applicable:
            true,

        accessible:
            true,

        status:
            "SHARE_6_FUTURE_ACCESS_AVAILABLE",

        shareNumber:
            6,

        regionId:
            accessRecord.regionId,

        preferredPieceCount:
            1,

        maximumPieceCount:
            2,

        accessSegmentId:
            accessRecord.bestSegmentId,

        accessDistanceMeters:
            accessRecord.bestDistanceMeters

    };

}


    /*
     * ============================================================
     * BUILD ACCESS CONNECTOR
     * ============================================================
     */

    buildAccessConnector(
        accessRecord,
        index
    ) {

        if (
            !accessRecord
                ?.accessible
        ) {

            return null;

        }


        const roadCoordinate =
            accessRecord
                .bestRoadCoordinate;


        const boundaryCoordinate =
            accessRecord
                .bestBoundaryCoordinate;


        if (
            !roadCoordinate ||
            !boundaryCoordinate
        ) {

            return null;

        }


        /*
 * A zero-length connector is valid when the road
 * itself reaches/intersects the partition boundary.
 *
 * The access point is still useful to the UI and
 * to downstream analysis.
 */

if (
    !roadCoordinate ||
    !boundaryCoordinate
) {

    return null;

}


        return lineString(
            [
                roadCoordinate,
                boundaryCoordinate
            ],
            {

                id:
                    `ACCESS-${accessRecord.regionId}-${index + 1}`,

                type:
                    "PARTITION_ACCESS_CONNECTOR",

                regionId:
                    accessRecord.regionId,
                shareNumber:
                    accessRecord.shareNumber,    

                accessType:
                    accessRecord.bestAccessType,

                roadSegmentId:
                    accessRecord.bestSegmentId,

                distanceMeters:
                    accessRecord.bestDistanceMeters,    
                detection:
                 accessRecord.detection ??
                    "ACCESS_POINT"    

            }
        );

    }


    /*
     * ============================================================
     * BUILD
     * ============================================================
     */

    build(
        networkGeometry,
        regionSource
    ) {

        const segments =
            networkGeometry
                ?.segments || [];

                console.log(
    "V2.6 ACCESS ROAD SEGMENT SHAPE:",
    segments[0]
);


        const regions =
            this.getRegions(
                regionSource
            );
console.log(
    "========== V2.6 ACCESS GEOMETRY CHECK =========="
);

console.log(
    "Region count:",
    regions.length
);

console.log(
    "Region 0:",
    regions[0]
);

console.log(
    "Region 0 geometry:",
    this.getRegionGeometry(
        regions[0]
    )
);

console.log(
    "Segment 0:",
    segments[0]
);

console.log(
    "Segment 0 coordinates:",
    this.getRoadCoordinates(
        segments[0]
    )
);

console.log(
    "==============================================="
);

console.log(
    "V2.6 ACCESS ROAD SEGMENT SHAPE:",
    segments[0]
);

console.log(
    "V2.6 ACCESS ROAD COORDINATES:",
    this.getRoadCoordinates(
        segments[0]
    )
);

console.log(
    "V2.6 ACCESS REGION GEOMETRY:",
    this.getRegionGeometry(
        regions[0]
    )
);

        if (
            segments.length === 0
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_CLEAN_ROAD_SEGMENTS",

                shareCount:
                    0,

                accessibleShareCount:
                    0,

                inaccessibleShareCount:
                    0,

                shares: [],

                accessConnectors: [],

                featureCollection:
                    featureCollection([])

            };

        }


        const shareAccess = [];


        regions.forEach(
            (
                region,
                regionIndex
            ) => {

                const access =
                    this.buildShareAccess(
                        region,
                        regionIndex,
                        segments
                    );


                shareAccess.push(
                    access
                );

            }
        );


        const accessConnectors = [];


        shareAccess.forEach(
            (
                access,
                index
            ) => {

                const connector =
                    this.buildAccessConnector(
                        access,
                        index
                    );


                if (
                    connector
                ) {

                    accessConnectors.push(
                        connector
                    );

                }

            }
        );


        const accessibleShares =
            shareAccess.filter(
                access =>
                    access.accessible
            );


        const inaccessibleShares =
            shareAccess.filter(
                access =>
                    !access.accessible
            );


     const share6Access =
    shareAccess[5] ||
    null;


const futureShare6 =
    this.analyzeFutureShare(
        share6Access,
        6
    );


        return {

            valid:
                inaccessibleShares.length === 0,

            status:
                inaccessibleShares.length === 0
                    ? "PARTITION_ACCESS_GEOMETRY_GENERATED"
                    : "PARTITIONS_WITHOUT_ACCESS",

            shareCount:
                shareAccess.length,

            accessibleShareCount:
                accessibleShares.length,

            inaccessibleShareCount:
                inaccessibleShares.length,

            shares:
                shareAccess,

            accessibleShares,

            inaccessibleShares,

            futureShare6,

            accessConnectors,

            featureCollection:
                featureCollection(
                    accessConnectors
                )

        };

    }


    analyze(
        networkGeometry,
        regionSource
    ) {

        return this.build(
            networkGeometry,
            regionSource
        );

    }

}


export default
    new PartitionAccessGeometryEngine();