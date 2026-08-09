import {
    point,
    distance,
    lineString,
    featureCollection
} from "@turf/turf";


class RoadGeometryCleanupEngine {

    constructor() {

        /*
         * Segments shorter than this are treated as
         * accidental/invalid geometry.
         *
         * This is NOT the final road width.
         */

        this.MIN_SEGMENT_LENGTH_METERS = 0.5;


        /*
         * Endpoints within this distance are considered
         * the same physical node.
         */

        this.SNAP_DISTANCE_METERS = 5;

    }


    /*
     * ============================================================
     * COORDINATE HELPERS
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
     * SEGMENT COORDINATES
     * ============================================================
     */

    getCoordinates(
        segment
    ) {

        const coordinates =
            segment
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            !Array.isArray(
                coordinates
            )
        ) {

            return [];

        }


        return coordinates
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
     * ============================================================
     * SEGMENT LENGTH
     * ============================================================
     */

    calculateLengthMeters(
        coordinates
    ) {

        if (
            !Array.isArray(
                coordinates
            ) ||
            coordinates.length < 2
        ) {

            return 0;

        }


        let total = 0;


        for (
            let index = 1;
            index < coordinates.length;
            index++
        ) {

            total +=
                this.coordinateDistance(
                    coordinates[index - 1],
                    coordinates[index]
                );

        }


        return total;

    }


    /*
     * ============================================================
     * REMOVE CONSECUTIVE DUPLICATE POINTS
     * ============================================================
     */

    cleanCoordinates(
        coordinates
    ) {

        const cleaned = [];


        coordinates.forEach(
            coordinate => {

                if (
                    cleaned.length === 0
                ) {

                    cleaned.push(
                        coordinate
                    );

                    return;

                }


                const previous =
                    cleaned[
                        cleaned.length - 1
                    ];


                if (
                    this.coordinateDistance(
                        previous,
                        coordinate
                    ) >
                    0.01
                ) {

                    cleaned.push(
                        coordinate
                    );

                }

            }
        );


        return cleaned;

    }


    /*
     * ============================================================
     * NORMALIZE SEGMENT
     * ============================================================
     */

    normalizeSegment(
        segment,
        index
    ) {

        const originalCoordinates =
            this.getCoordinates(
                segment
            );


        const coordinates =
            this.cleanCoordinates(
                originalCoordinates
            );


        if (
            coordinates.length < 2
        ) {

            return {

                valid:
                    false,

                reason:
                    "INSUFFICIENT_COORDINATES",

                segment

            };

        }


        const lengthMeters =
            this.calculateLengthMeters(
                coordinates
            );


        if (
            lengthMeters <
            this.MIN_SEGMENT_LENGTH_METERS
        ) {

            return {

                valid:
                    false,

                reason:
                    "SEGMENT_TOO_SHORT",

                segment,

                lengthMeters

            };

        }


        const properties =
            {
                ...(
                    segment
                        ?.geometry
                        ?.properties ||
                    {}
                ),

                ...(
                    segment
                        ?.properties ||
                    {}
                ),

                id:
                    segment?.id ??
                    `V26-CLEAN-${index + 1}`,

                type:
                    "CLEAN_ROAD_SEGMENT",

                regionId:
                    segment?.regionId ??
                    segment
                        ?.geometry
                        ?.properties
                        ?.regionId,

                originalLengthMeters:
                    Number(
                        segment?.lengthMeters || 0
                    ),

                lengthMeters

            };


        return {

            valid:
                true,

            feature:
                lineString(
                    coordinates,
                    properties
                ),

            properties,

            coordinates,

            lengthMeters

        };

    }


    /*
     * ============================================================
     * DUPLICATE DETECTION
     * ============================================================
     */

    sameEndpointPair(
        first,
        second
    ) {

        const firstCoordinates =
            first.coordinates;


        const secondCoordinates =
            second.coordinates;


        if (
            firstCoordinates.length < 2 ||
            secondCoordinates.length < 2
        ) {

            return false;

        }


        const firstStart =
            firstCoordinates[0];


        const firstEnd =
            firstCoordinates[
                firstCoordinates.length - 1
            ];


        const secondStart =
            secondCoordinates[0];


        const secondEnd =
            secondCoordinates[
                secondCoordinates.length - 1
            ];


        const sameDirection =
            this.coordinateDistance(
                firstStart,
                secondStart
            ) <=
                this.SNAP_DISTANCE_METERS &&
            this.coordinateDistance(
                firstEnd,
                secondEnd
            ) <=
                this.SNAP_DISTANCE_METERS;


        const reverseDirection =
            this.coordinateDistance(
                firstStart,
                secondEnd
            ) <=
                this.SNAP_DISTANCE_METERS &&
            this.coordinateDistance(
                firstEnd,
                secondStart
            ) <=
                this.SNAP_DISTANCE_METERS;


        return (
            sameDirection ||
            reverseDirection
        );

    }


    findDuplicateSegments(
        segments
    ) {

        const duplicates = [];


        for (
            let i = 0;
            i < segments.length;
            i++
        ) {

            for (
                let j = i + 1;
                j < segments.length;
                j++
            ) {

                if (
                    this.sameEndpointPair(
                        segments[i],
                        segments[j]
                    )
                ) {

                    duplicates.push({

                        segmentA:
                            segments[i]
                                .properties
                                .id,

                        segmentB:
                            segments[j]
                                .properties
                                .id

                    });

                }

            }

        }


        return duplicates;

    }


    /*
     * ============================================================
     * BUILD GRAPH
     * ============================================================
     */

    getOrCreateNode(
        coordinate,
        nodes
    ) {

        const existing =
            nodes.find(
                node =>
                    this.coordinateDistance(
                        node.coordinate,
                        coordinate
                    ) <=
                    this.SNAP_DISTANCE_METERS
            );


        if (
            existing
        ) {

            return existing;

        }


        const node = {

            id:
                `CLEAN-NODE-${nodes.length + 1}`,

            coordinate,

            degree:
                0

        };


        nodes.push(
            node
        );


        return node;

    }


    buildGraph(
        segments
    ) {

        const nodes = [];

        const edges = [];


        segments.forEach(
            segment => {

                const coordinates =
                    segment.coordinates;


                const start =
                    coordinates[0];


                const end =
                    coordinates[
                        coordinates.length - 1
                    ];


                const startNode =
                    this.getOrCreateNode(
                        start,
                        nodes
                    );


                const endNode =
                    this.getOrCreateNode(
                        end,
                        nodes
                    );


                startNode.degree++;


                endNode.degree++;


                edges.push({

                    id:
                        segment
                            .properties
                            .id,

                    startNode:
                        startNode.id,

                    endNode:
                        endNode.id,

                    segment

                });

            }
        );


        return {

            nodes,

            edges

        };

    }


    /*
     * ============================================================
     * CONNECTED COMPONENTS
     * ============================================================
     */

    findConnectedComponents(
        graph
    ) {

        const adjacency =
            new Map();


        graph.nodes.forEach(
            node => {

                adjacency.set(
                    node.id,
                    new Set()
                );

            }
        );


        graph.edges.forEach(
            edge => {

                adjacency
                    .get(
                        edge.startNode
                    )
                    ?.add(
                        edge.endNode
                    );


                adjacency
                    .get(
                        edge.endNode
                    )
                    ?.add(
                        edge.startNode
                    );

            }
        );


        const visited =
            new Set();


        const components = [];


        graph.nodes.forEach(
            node => {

                if (
                    visited.has(
                        node.id
                    )
                ) {

                    return;

                }


                const component =
                    [];


                const queue =
                    [
                        node.id
                    ];


                visited.add(
                    node.id
                );


                while (
                    queue.length
                ) {

                    const current =
                        queue.shift();


                    component.push(
                        current
                    );


                    const neighbours =
                        adjacency.get(
                            current
                        ) || [];


                    neighbours.forEach(
                        neighbour => {

                            if (
                                !visited.has(
                                    neighbour
                                )
                            ) {

                                visited.add(
                                    neighbour
                                );

                                queue.push(
                                    neighbour
                                );

                            }

                        }
                    );

                }


                components.push(
                    component
                );

            }
        );


        return components;

    }


    /*
     * ============================================================
     * SHARE COVERAGE
     * ============================================================
     */

    getCoveredShares(
        segments
    ) {

        const shares =
            new Set();


        segments.forEach(
            segment => {

                const regionId =
                    segment
                        ?.properties
                        ?.regionId;


                if (
                    regionId !==
                    undefined &&
                    regionId !==
                    null
                ) {

                    shares.add(
                        String(
                            regionId
                        )
                    );

                }

            }
        );


        return [
            ...shares
        ];

    }


    /*
     * ============================================================
     * BUILD
     * ============================================================
     */

    build(
        networkGeometry
    ) {

        const sourceSegments =
            networkGeometry
                ?.segments || [];


        if (
            sourceSegments.length === 0
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_NETWORK_SEGMENTS",

                inputSegmentCount:
                    0,

                validSegmentCount:
                    0,

                removedSegmentCount:
                    0,

                duplicateSegmentCount:
                    0,

                nodeCount:
                    0,

                connectedComponents:
                    0,

                coveredShares:
                    [],

                removedSegments:
                    [],

                duplicateSegments:
                    [],

                segments:
                    [],

                nodes:
                    [],

                featureCollection:
                    featureCollection([])

            };

        }


        /*
         * --------------------------------------------------------
         * NORMALIZE
         * --------------------------------------------------------
         */

        const validSegments = [];

        const removedSegments = [];


        sourceSegments.forEach(
            (
                segment,
                index
            ) => {

                const normalized =
                    this.normalizeSegment(
                        segment,
                        index
                    );


                if (
                    !normalized.valid
                ) {

                    removedSegments.push({

                        id:
                            segment?.id ??
                            `SEGMENT-${index + 1}`,

                        reason:
                            normalized.reason,

                        lengthMeters:
                            normalized.lengthMeters ??
                            0

                    });

                    return;

                }


                validSegments.push(
                    normalized
                );

            }
        );


        /*
         * --------------------------------------------------------
         * DUPLICATES
         * --------------------------------------------------------
         */

        const duplicateSegments =
            this.findDuplicateSegments(
                validSegments
            );


        const duplicateIds =
            new Set();


        duplicateSegments.forEach(
            duplicate => {

                /*
                 * Keep the first segment and remove
                 * the second one.
                 */

                duplicateIds.add(
                    duplicate.segmentB
                );

            }
        );


        const cleanedSegments =
            validSegments.filter(
                segment =>
                    !duplicateIds.has(
                        segment
                            .properties
                            .id
                    )
            );


        /*
         * --------------------------------------------------------
         * GRAPH
         * --------------------------------------------------------
         */

        const graph =
            this.buildGraph(
                cleanedSegments
            );


        const components =
            this.findConnectedComponents(
                graph
            );


        /*
         * --------------------------------------------------------
         * SHARE COVERAGE
         * --------------------------------------------------------
         */

        const coveredShares =
            this.getCoveredShares(
                cleanedSegments
            );


        /*
         * --------------------------------------------------------
         * TOTAL LENGTH
         * --------------------------------------------------------
         */

        const totalLengthMeters =
            cleanedSegments.reduce(
                (
                    total,
                    segment
                ) =>
                    total +
                    Number(
                        segment
                            .lengthMeters ||
                        0
                    ),
                0
            );


        /*
         * --------------------------------------------------------
         * VALIDATION
         * --------------------------------------------------------
         */

        const hasSegments =
            cleanedSegments.length > 0;


        const noDuplicates =
            duplicateSegments.length === 0;


        /*
         * Multiple components are reported but are NOT
         * automatically treated as invalid here.
         *
         * Existing-road entry connectivity is handled by
         * the V2.5 topology validator.
         */

        const valid =
            hasSegments &&
            noDuplicates;


        return {

            valid,

            status:
                valid
                    ? "ROAD_GEOMETRY_CLEAN"
                    : "ROAD_GEOMETRY_INVALID",

            inputSegmentCount:
                sourceSegments.length,

            validSegmentCount:
                cleanedSegments.length,

            removedSegmentCount:
                removedSegments.length,

            duplicateSegmentCount:
                duplicateSegments.length,

            nodeCount:
                graph.nodes.length,

            connectedComponents:
                components.length,

            coveredShareCount:
                coveredShares.length,

            coveredShares,

            totalLengthMeters,

            removedSegments,

            duplicateSegments,

            nodes:
                graph.nodes,

            segments:
                cleanedSegments,

            components,

            featureCollection:
                featureCollection(
                    cleanedSegments.map(
                        segment =>
                            segment.feature
                    )
                )

        };

    }


    clean(
        networkGeometry
    ) {

        return this.build(
            networkGeometry
        );

    }


    validate(
        networkGeometry
    ) {

        return this.build(
            networkGeometry
        );

    }

}


export default
    new RoadGeometryCleanupEngine();