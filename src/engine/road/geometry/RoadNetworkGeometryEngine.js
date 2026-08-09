import {
    point,
    distance,
    lineString,
    featureCollection
} from "@turf/turf";


class RoadNetworkGeometryEngine {

    constructor() {

        /*
         * Endpoints within this distance are treated
         * as the same physical junction.
         *
         * This is geometry snapping tolerance only.
         * It is NOT the final road width.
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


    coordinatesEqual(
        a,
        b
    ) {

        if (
            !a ||
            !b
        ) {

            return false;

        }


        return (
            this.coordinateDistance(
                a,
                b
            ) <=
            this.SNAP_DISTANCE_METERS
        );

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
     * GET CENTERLINE COORDINATES
     * ============================================================
     */

    getCenterlineCoordinates(
        centerline
    ) {

        const coordinates =
            centerline
                ?.geometry
                ?.coordinates;


        if (
            !Array.isArray(
                coordinates
            ) ||
            coordinates.length < 2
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
     * NODE CREATION
     * ============================================================
     */

    findOrCreateNode(
        coordinate,
        nodes
    ) {

        const existingNode =
            nodes.find(
                node =>
                    this.coordinateDistance(
                        node.coordinate,
                        coordinate
                    ) <=
                    this.SNAP_DISTANCE_METERS
            );


        if (
            existingNode
        ) {

            existingNode.connectionCount =
                Number(
                    existingNode.connectionCount || 0
                ) + 1;


            return existingNode;

        }


        const node = {

            id:
                `JUNCTION-${nodes.length + 1}`,

            coordinate,

            connectionCount:
                1,

            type:
                "ROAD_JUNCTION"

        };


        nodes.push(
            node
        );


        return node;

    }


    /*
     * ============================================================
     * BUILD NODES
     * ============================================================
     */

    buildNodes(
        centerlines
    ) {

        const nodes = [];


        centerlines.forEach(
            centerline => {

                const coordinates =
                    this.getCenterlineCoordinates(
                        centerline
                    );


                if (
                    coordinates.length < 2
                ) {

                    return;

                }


                const startCoordinate =
                    coordinates[0];


                const endCoordinate =
                    coordinates[
                        coordinates.length - 1
                    ];


                const startNode =
                    this.findOrCreateNode(
                        startCoordinate,
                        nodes
                    );


                const endNode =
                    this.findOrCreateNode(
                        endCoordinate,
                        nodes
                    );


                /*
                 * Store references temporarily.
                 */

                centerline.__v26StartNodeId =
                    startNode.id;


                centerline.__v26EndNodeId =
                    endNode.id;

            }
        );


        return nodes;

    }


    /*
     * ============================================================
     * CLASSIFY NODES
     * ============================================================
     */

    classifyNodes(
        nodes,
        centerlines
    ) {

        const nodeUsage =
            new Map();


        centerlines.forEach(
            centerline => {

                const startNodeId =
                    centerline
                        .__v26StartNodeId;


                const endNodeId =
                    centerline
                        .__v26EndNodeId;


                if (
                    startNodeId
                ) {

                    if (
                        !nodeUsage.has(
                            startNodeId
                        )
                    ) {

                        nodeUsage.set(
                            startNodeId,
                            []
                        );

                    }


                    nodeUsage
                        .get(
                            startNodeId
                        )
                        .push(
                            centerline
                        );

                }


                if (
                    endNodeId
                ) {

                    if (
                        !nodeUsage.has(
                            endNodeId
                        )
                    ) {

                        nodeUsage.set(
                            endNodeId,
                            []
                        );

                    }


                    nodeUsage
                        .get(
                            endNodeId
                        )
                        .push(
                            centerline
                        );

                }

            }
        );


        nodes.forEach(
            node => {

                const usage =
                    nodeUsage.get(
                        node.id
                    ) || [];


                node.segmentCount =
                    usage.length;


                /*
                 * One segment:
                 * terminal / entry point.
                 *
                 * Two segments:
                 * normal connection.
                 *
                 * Three or more:
                 * actual junction.
                 */

                if (
                    usage.length >= 3
                ) {

                    node.type =
                        "ROAD_JUNCTION";

                } else if (
                    usage.length === 2
                ) {

                    node.type =
                        "ROAD_CONNECTION";

                } else {

                    node.type =
                        "ROAD_ENDPOINT";

                }

            }
        );


        return nodes;

    }


    /*
     * ============================================================
     * BUILD NETWORK SEGMENTS
     * ============================================================
     */

    buildSegments(
        centerlines
    ) {

        return centerlines.map(
            (
                centerline,
                index
            ) => {

                const coordinates =
                    this.getCenterlineCoordinates(
                        centerline
                    );


                return {

                    id:
                        centerline
                            ?.properties
                            ?.id ??
                        `V26-NETWORK-SEGMENT-${index + 1}`,

                    type:
                        "ROAD_NETWORK_SEGMENT",

                    geometry:
                        lineString(
                            coordinates,
                            {
                                ...(
                                    centerline
                                        ?.properties ||
                                    {}
                                ),

                                startNodeId:
                                    centerline
                                        ?.__v26StartNodeId,

                                endNodeId:
                                    centerline
                                        ?.__v26EndNodeId

                            }
                        ),

                    startNodeId:
                        centerline
                            ?.__v26StartNodeId,

                    endNodeId:
                        centerline
                            ?.__v26EndNodeId,

                    regionId:
                        centerline
                            ?.properties
                            ?.regionId,

                    lengthMeters:
                        Number(
                            centerline
                                ?.properties
                                ?.lengthMeters ||
                            0
                        )

                };

            }
        );

    }


    /*
     * ============================================================
     * DUPLICATE DETECTION
     * ============================================================
     */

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

                const first =
                    segments[i];


                const second =
                    segments[j];


                const sameDirection =
                    first.startNodeId ===
                        second.startNodeId &&
                    first.endNodeId ===
                        second.endNodeId;


                const reverseDirection =
                    first.startNodeId ===
                        second.endNodeId &&
                    first.endNodeId ===
                        second.startNodeId;


                if (
                    sameDirection ||
                    reverseDirection
                ) {

                    duplicates.push({

                        segmentA:
                            first.id,

                        segmentB:
                            second.id

                    });

                }

            }

        }


        return duplicates;

    }


    /*
     * ============================================================
     * ENTRY POINT DETECTION
     * ============================================================
     *
     * An endpoint connected to only one generated road
     * is treated as a potential entry/terminal point.
     *
     * We don't force it to be an existing-road entry yet;
     * that decision remains with the V2.5 network data.
     */

    findEntryPoints(
        nodes
    ) {

        return nodes
            .filter(
                node =>
                    node.segmentCount === 1
            )
            .map(
                node => ({

                    ...node,

                    type:
                        "ROAD_ENTRY_OR_TERMINAL"

                })
            );

    }


    /*
     * ============================================================
     * BUILD
     * ============================================================
     */

    build(
        centerlineAnalysis
    ) {

        const centerlines =
            centerlineAnalysis
                ?.centerlines || [];


        if (
            centerlines.length === 0
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_CENTERLINES",

                nodes: [],

                junctions: [],

                entryPoints: [],

                segments: [],

                duplicateSegments: [],

                featureCollection:
                    featureCollection([])

            };

        }


        /*
         * Clone the references so we can attach temporary
         * node IDs without changing the original analysis
         * objects permanently.
         */

        const workingCenterlines =
            centerlines.map(
                centerline => ({

                    ...centerline,

                    geometry:
                        centerline.geometry
                            ? {
                                ...centerline.geometry
                            }
                            : centerline.geometry,

                    properties:
                        {
                            ...(
                                centerline
                                    .properties ||
                                {}
                            )
                        }

                })
            );


        const nodes =
            this.buildNodes(
                workingCenterlines
            );


        this.classifyNodes(
            nodes,
            workingCenterlines
        );


        const segments =
            this.buildSegments(
                workingCenterlines
            );


        const duplicateSegments =
            this.findDuplicateSegments(
                segments
            );


        const junctions =
            nodes.filter(
                node =>
                    node.type ===
                    "ROAD_JUNCTION"
            );


        const entryPoints =
            this.findEntryPoints(
                nodes
            );


        const features =
            segments.map(
                segment =>
                    segment.geometry
            );


        const totalLengthMeters =
            segments.reduce(
                (
                    total,
                    segment
                ) =>
                    total +
                    Number(
                        segment.lengthMeters ||
                        0
                    ),
                0
            );


        return {

            valid:
                segments.length > 0 &&
                duplicateSegments.length === 0,

            status:
                duplicateSegments.length === 0
                    ? "ROAD_NETWORK_GEOMETRY_GENERATED"
                    : "ROAD_NETWORK_GEOMETRY_HAS_DUPLICATES",

            nodeCount:
                nodes.length,

            junctionCount:
                junctions.length,

            entryPointCount:
                entryPoints.length,

            segmentCount:
                segments.length,

            totalLengthMeters,

            nodes,

            junctions,

            entryPoints,

            segments,

            duplicateSegments,

            featureCollection:
                featureCollection(
                    features
                )

        };

    }


    generate(
        centerlineAnalysis
    ) {

        return this.build(
            centerlineAnalysis
        );

    }

}


export default
    new RoadNetworkGeometryEngine();