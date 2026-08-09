import {
    point,
    distance
} from "@turf/turf";


class SharedRoadNetworkTopologyValidator {

    constructor() {

        this.NODE_MERGE_DISTANCE_METERS = 5;

        this.MAX_ALLOWED_COMPONENTS = 1;

        this.FUTURE_SHARE_INDEX = 5;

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


    getSegmentStart(
        segment
    ) {

        if (
            segment?.junction
        ) {

            return this.normalizeCoordinate(
                segment.junction
            );

        }


        const coordinates =
            segment
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            Array.isArray(
                coordinates
            ) &&
            coordinates.length > 0
        ) {

            return this.normalizeCoordinate(
                coordinates[0]
            );

        }


        return null;

    }


    getSegmentEnd(
        segment
    ) {

        if (
            segment?.destination
        ) {

            return this.normalizeCoordinate(
                segment.destination
            );

        }


        const coordinates =
            segment
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            Array.isArray(
                coordinates
            ) &&
            coordinates.length > 1
        ) {

            return this.normalizeCoordinate(
                coordinates[
                    coordinates.length - 1
                ]
            );

        }


        return null;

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
     * NODE ID
     * ============================================================
     */

    getNodeId(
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
                    this.NODE_MERGE_DISTANCE_METERS
            );


        if (
            existing
        ) {

            return existing.id;

        }


        const id =
            `NODE-${nodes.length + 1}`;


        nodes.push({

            id,

            coordinate

        });


        return id;

    }


    /*
     * ============================================================
     * BUILD GRAPH
     * ============================================================
     */

   buildGraph(
    network
) {

    const segments =
        network
            ?.segments || [];


    const nodes = [];

    const edges = [];


    /*
     * ============================================================
     * EXISTING ROAD ROOT
     * ============================================================
     *
     * Every generated road junction is considered an entry
     * point from the existing road.
     *
     * Therefore all junctions connect to one virtual root.
     */

    nodes.push({

        id:
            "EXISTING-ROAD",

        coordinate:
            null,

        type:
            "EXISTING_ROAD"

    });


    segments.forEach(
        (
            segment,
            index
        ) => {

            const start =
                this.getSegmentStart(
                    segment
                );


            const end =
                this.getSegmentEnd(
                    segment
                );


            if (
                !start ||
                !end
            ) {

                return;

            }


            /*
             * Create a node for the actual destination.
             */

            const endNode =
                this.getNodeId(
                    end,
                    nodes
                );


            /*
             * Every segment starts at a road-entry/junction.
             *
             * Connect that junction to the existing-road root.
             */

            edges.push({

                id:
                    segment.id ??
                    `SEGMENT-${index + 1}`,

                segment,

                startNode:
                    "EXISTING-ROAD",

                endNode,

                regionId:
                    segment.regionId,

                lengthMeters:
                    Number(
                        segment.lengthMeters || 0
                    ),

                type:
                    "ROAD_ACCESS_SEGMENT"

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

                if (
                    !adjacency.has(
                        edge.startNode
                    )
                ) {

                    adjacency.set(
                        edge.startNode,
                        new Set()
                    );

                }


                if (
                    !adjacency.has(
                        edge.endNode
                    )
                ) {

                    adjacency.set(
                        edge.endNode,
                        new Set()
                    );

                }


                adjacency
                    .get(
                        edge.startNode
                    )
                    .add(
                        edge.endNode
                    );


                adjacency
                    .get(
                        edge.endNode
                    )
                    .add(
                        edge.startNode
                    );

            }
        );


        const visited =
            new Set();


        const components = [];


        for (
            const nodeId
            of adjacency.keys()
        ) {

            if (
                visited.has(
                    nodeId
                )
            ) {

                continue;

            }


            const queue =
                [
                    nodeId
                ];


            const component =
                [];


            visited.add(
                nodeId
            );


            while (
                queue.length > 0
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


        return components;

    }


    /*
     * ============================================================
     * COVERED SHARES
     * ============================================================
     */

    getCoveredShares(
        network
    ) {

        const shares =
            new Set();


        (
            network
                ?.segments || []
        ).forEach(
            segment => {

               const regionId =
    segment?.regionId;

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


        /*
         * Also inspect corridors because a share
         * may be present even if a generated segment
         * is temporarily invalid.
         */

        (
            network
                ?.corridors || []
        ).forEach(
            corridor => {

                const regionId =
                    corridor?.regionId ??
                    corridor?.share;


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


        return shares;

    }


    /*
     * ============================================================
     * DUPLICATE SEGMENT DETECTION
     * ============================================================
     */

    findDuplicateSegments(
        graph
    ) {

        const duplicates = [];


        for (
            let i = 0;
            i < graph.edges.length;
            i++
        ) {

            for (
                let j = i + 1;
                j < graph.edges.length;
                j++
            ) {

                const a =
                    graph.edges[i];


                const b =
                    graph.edges[j];


                const sameDirection =
                    a.startNode ===
                        b.startNode &&
                    a.endNode ===
                        b.endNode;


                const reverseDirection =
                    a.startNode ===
                        b.endNode &&
                    a.endNode ===
                        b.startNode;


                if (
                    sameDirection ||
                    reverseDirection
                ) {

                    duplicates.push({

                        segmentA:
                            a.id,

                        segmentB:
                            b.id

                    });

                }

            }

        }


        return duplicates;

    }


    /*
     * ============================================================
     * ISOLATED SEGMENTS
     * ============================================================
     */

    findIsolatedSegments(
        graph
    ) {

        if (
            graph.edges.length === 0
        ) {

            return [];

        }


        const components =
            this.findConnectedComponents(
                graph
            );


        if (
            components.length <= 1
        ) {

            return [];

        }


        const componentMap =
            new Map();


        components.forEach(
            (
                component,
                index
            ) => {

                component.forEach(
                    nodeId => {

                        componentMap.set(
                            nodeId,
                            index
                        );

                    }
                );

            }
        );


        const largestComponent =
            components
                .reduce(
                    (
                        largest,
                        component
                    ) =>
                        component.length >
                        largest.length
                            ? component
                            : largest,
                    []
                );


        const largestSet =
            new Set(
                largestComponent
            );


        return graph.edges
            .filter(
                edge =>
                    !largestSet.has(
                        edge.startNode
                    ) ||
                    !largestSet.has(
                        edge.endNode
                    )
            )
            .map(
                edge =>
                    edge.id
            );

    }


    /*
     * ============================================================
     * SHARE 6 FUTURE ACCESS
     * ============================================================
     */

  validateFutureShareAccess(
    network
) {

    /*
     * Determine actual share ordering from the
     * network corridors.
     */

    const shareIds = [];

    (
        network
            ?.corridors || []
    ).forEach(
        corridor => {

            const shareId =
                corridor?.regionId ??
                corridor?.share;


            if (
                shareId === undefined ||
                shareId === null
            ) {

                return;

            }


            const normalized =
                String(
                    shareId
                );


            if (
                !shareIds.includes(
                    normalized
                )
            ) {

                shareIds.push(
                    normalized
                );

            }

        }
    );


    /*
     * The sixth/current-final share is the
     * future subdivision reserve.
     */

    const futureShareId =
        shareIds[
            this.FUTURE_SHARE_INDEX
        ];


    if (
        futureShareId === undefined
    ) {

        return {

            share:
                null,

            accessible:
                false,

            segmentCount:
                0,

            corridorCount:
                0,

            status:
                "FUTURE_SHARE_NOT_IDENTIFIED"

        };

    }


    const share6Segments =
        (
            network
                ?.segments || []
        ).filter(
            segment =>
                String(
                    segment?.regionId
                ) ===
                futureShareId
        );


    const share6Corridors =
        (
            network
                ?.corridors || []
        ).filter(
            corridor =>
                String(
                    corridor?.regionId ??
                    corridor?.share
                ) ===
                futureShareId
        );


    const accessible =
        share6Segments.length > 0 ||
        share6Corridors.length > 0;


    return {

        share:
            futureShareId,

        shareIndex:
            this.FUTURE_SHARE_INDEX + 1,

        accessible,

        segmentCount:
            share6Segments.length,

        corridorCount:
            share6Corridors.length,

        status:
            accessible
                ? "FUTURE_SHARE_ACCESSIBLE"
                : "FUTURE_SHARE_NO_ACCESS"

    };

}


    /*
     * ============================================================
     * VALIDATE
     * ============================================================
     */

    validate(
        network
    ) {

        if (
            !network
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_NETWORK",

                errors:
                    [
                        "No network supplied"
                    ],

                warnings:
                    [],

                checks:
                    {}

            };

        }


        const graph =
            this.buildGraph(
                network
            );


        const components =
            this.findConnectedComponents(
                graph
            );


        const coveredShares =
            this.getCoveredShares(
                network
            );


       const expectedShares =
    Array.isArray(
        network?.corridors
    )
        ? new Set(
            network.corridors
                .map(
                    corridor =>
                        String(
                            corridor?.regionId ??
                            corridor?.share
                        )
                )
                .filter(
                    value =>
                        value !==
                        "undefined"
                )
        ).size
        : Number(
            network?.totalShares || 0
        );


        const duplicateSegments =
            this.findDuplicateSegments(
                graph
            );


        const isolatedSegments =
            this.findIsolatedSegments(
                graph
            );


        const futureShare =
            this.validateFutureShareAccess(
                network
            );


        const errors = [];

        const warnings = [];


        /*
         * --------------------------------------------------------
         * CHECK 1 — SHARE COVERAGE
         * --------------------------------------------------------
         */

        const allSharesCovered =
            coveredShares.size >=
            expectedShares;


        if (
            !allSharesCovered
        ) {

            errors.push(
                `Only ${coveredShares.size} of ${expectedShares} shares have road coverage`
            );

        }


        /*
         * --------------------------------------------------------
         * CHECK 2 — GRAPH
         * --------------------------------------------------------
         */

        const graphExists =
            graph.nodes.length > 0 &&
            graph.edges.length > 0;


        if (
            !graphExists
        ) {

            errors.push(
                "Road network contains no valid graph edges"
            );

        }


        /*
         * --------------------------------------------------------
         * CHECK 3 — CONNECTIVITY
         * --------------------------------------------------------
         */

        const connected =
            components.length <=
            this.MAX_ALLOWED_COMPONENTS;


        if (
            !connected
        ) {

            errors.push(
                `Road network contains ${components.length} disconnected components`
            );

        }


        /*
         * --------------------------------------------------------
         * CHECK 4 — DUPLICATES
         * --------------------------------------------------------
         */

        if (
            duplicateSegments.length > 0
        ) {

            warnings.push(
                `${duplicateSegments.length} duplicate/reverse road segments detected`
            );

        }


        /*
         * --------------------------------------------------------
         * CHECK 5 — ISOLATED SEGMENTS
         * --------------------------------------------------------
         */

        if (
            isolatedSegments.length > 0
        ) {

            errors.push(
                `${isolatedSegments.length} isolated road segments detected`
            );

        }


        /*
         * --------------------------------------------------------
         * CHECK 6 — FUTURE SHARE 6
         * --------------------------------------------------------
         */

        if (
            !futureShare.accessible
        ) {

            errors.push(
                "Future Share 6 does not have road access"
            );

        }


        /*
         * --------------------------------------------------------
         * FINAL STATUS
         * --------------------------------------------------------
         */

        const valid =
            errors.length === 0;


        return {

            valid,

            status:
                valid
                    ? "TOPOLOGY_VALID"
                    : "TOPOLOGY_INVALID",

            errors,

            warnings,

            checks: {

                graphExists,

                allSharesCovered,

                connected,

                noIsolatedSegments:
                    isolatedSegments.length === 0,

                noDuplicateSegments:
                    duplicateSegments.length === 0,

                futureShareAccessible:
                    futureShare.accessible

            },

            graph,

            components,

            coveredShares:
                [
                    ...coveredShares
                ].sort(
                    (
                        a,
                        b
                    ) =>
                        a - b
                ),

            expectedShares,

            duplicateSegments,

            isolatedSegments,

            futureShare

        };

    }


    analyze(
        network
    ) {

        return this.validate(
            network
        );

    }


    validateNetwork(
        network
    ) {

        return this.validate(
            network
        );

    }

}


export default
    new SharedRoadNetworkTopologyValidator();