import {
    lineString,
    distance,
    point
} from "@turf/turf";


class SharedRoadNetworkOptimizer {

    constructor() {

        /*
         * Maximum distance between two corridor
         * entry points for considering them
         * potentially shareable.
         *
         * We start conservatively.
         * This is NOT the final road width.
         */

        this.SHARED_ENTRY_DISTANCE_METERS = 75;


        /*
         * Maximum distance between two corridor
         * line segments for potential sharing.
         */

        this.SHARED_CORRIDOR_DISTANCE_METERS = 100;


        /*
         * A corridor should normally serve only
         * its own share.
         *
         * Shared segments are discovered separately.
         */

        this.MIN_SHARED_SCORE = 0;

    }


    /*
     * ============================================================
     * NORMALIZE COORDINATE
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


    /*
     * ============================================================
     * GET ENTRY COORDINATE
     * ============================================================
     */

    getEntryCoordinate(
        corridor
    ) {

        if (
            corridor?.entryCoordinate
        ) {

            return this.normalizeCoordinate(
                corridor.entryCoordinate
            );

        }


        /*
         * Fallback:
         *
         * Some corridor structures may expose
         * the line geometry only.
         */

        const coordinates =
            corridor
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            Array.isArray(
                coordinates
            ) &&
            coordinates.length >= 1
        ) {

            return this.normalizeCoordinate(
                coordinates[0]
            );

        }


        return null;

    }


    /*
     * ============================================================
     * GET DESTINATION COORDINATE
     * ============================================================
     */

    getDestinationCoordinate(
        corridor
    ) {

        if (
            corridor?.destinationCoordinate
        ) {

            return this.normalizeCoordinate(
                corridor.destinationCoordinate
            );

        }


        const coordinates =
            corridor
                ?.geometry
                ?.geometry
                ?.coordinates;


        if (
            Array.isArray(
                coordinates
            ) &&
            coordinates.length >= 2
        ) {

            return this.normalizeCoordinate(
                coordinates[
                    coordinates.length - 1
                ]
            );

        }


        return null;

    }


    /*
     * ============================================================
     * GET CORRIDOR LINE
     * ============================================================
     */

    getCorridorLine(
        corridor
    ) {

        if (
            corridor?.geometry
        ) {

            return corridor.geometry;

        }


        const start =
            this.getEntryCoordinate(
                corridor
            );


        const end =
            this.getDestinationCoordinate(
                corridor
            );


        if (
            !start ||
            !end
        ) {

            return null;

        }


        try {

            return lineString(
                [
                    start,
                    end
                ]
            );

        } catch {

            return null;

        }

    }


    /*
     * ============================================================
     * DISTANCE BETWEEN ENTRY POINTS
     * ============================================================
     */

    calculateEntryDistance(
        corridorA,
        corridorB
    ) {

        const coordinateA =
            this.getEntryCoordinate(
                corridorA
            );


        const coordinateB =
            this.getEntryCoordinate(
                corridorB
            );


        if (
            !coordinateA ||
            !coordinateB
        ) {

            return Infinity;

        }


        try {

            return distance(
                point(
                    coordinateA
                ),
                point(
                    coordinateB
                ),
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
     * DISTANCE BETWEEN DESTINATIONS
     * ============================================================
     */

    calculateDestinationDistance(
        corridorA,
        corridorB
    ) {

        const coordinateA =
            this.getDestinationCoordinate(
                corridorA
            );


        const coordinateB =
            this.getDestinationCoordinate(
                corridorB
            );


        if (
            !coordinateA ||
            !coordinateB
        ) {

            return Infinity;

        }


        try {

            return distance(
                point(
                    coordinateA
                ),
                point(
                    coordinateB
                ),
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
     * SHARED CORRIDOR TEST
     * ============================================================
     *
     * Two corridors are potentially shareable when:
     *
     * 1. Their entry points are reasonably close.
     *
     * OR
     *
     * 2. Their destinations are reasonably close.
     *
     * OR
     *
     * 3. Their corridor directions are sufficiently similar.
     *
     * This is intentionally a candidate detector.
     * It does NOT claim that the roads can physically
     * overlap yet.
     */

    analyzePair(
        corridorA,
        corridorB
    ) {

        if (
            !corridorA ||
            !corridorB
        ) {

            return {

                shareable:
                    false,

                reason:
                    "INVALID_CORRIDOR"

            };

        }


        if (
            corridorA.regionId ===
            corridorB.regionId
        ) {

            return {

                shareable:
                    false,

                reason:
                    "SAME_REGION"

            };

        }


        const entryDistance =
            this.calculateEntryDistance(
                corridorA,
                corridorB
            );


        const destinationDistance =
            this.calculateDestinationDistance(
                corridorA,
                corridorB
            );


        const entryClose =
            entryDistance <=
            this.SHARED_ENTRY_DISTANCE_METERS;


        const destinationClose =
            destinationDistance <=
            this.SHARED_CORRIDOR_DISTANCE_METERS;


        const shareable =
            entryClose ||
            destinationClose;


        let reason;


        if (
            entryClose &&
            destinationClose
        ) {

            reason =
                "ENTRY_AND_DESTINATION_CLOSE";

        } else if (
            entryClose
        ) {

            reason =
                "ENTRY_CLOSE";

        } else if (
            destinationClose
        ) {

            reason =
                "DESTINATION_CLOSE";

        } else {

            reason =
                "TOO_FAR_APART";

        }


        /*
         * Shared potential score.
         *
         * Higher is better.
         */

        const entryScore =
            Number.isFinite(
                entryDistance
            )
                ? Math.max(
                    0,
                    100 -
                    (
                        entryDistance /
                        this.SHARED_ENTRY_DISTANCE_METERS
                    ) * 100
                )
                : 0;


        const destinationScore =
            Number.isFinite(
                destinationDistance
            )
                ? Math.max(
                    0,
                    100 -
                    (
                        destinationDistance /
                        this.SHARED_CORRIDOR_DISTANCE_METERS
                    ) * 100
                )
                : 0;


        const sharedScore =
            (
                entryScore *
                0.70
            ) +
            (
                destinationScore *
                0.30
            );


        return {

            shareable,

            reason,

            shareA:
                corridorA.regionId,

            shareB:
                corridorB.regionId,

            corridorA:
                corridorA.id,

            corridorB:
                corridorB.id,

            entryDistanceMeters:
                entryDistance,

            destinationDistanceMeters:
                destinationDistance,

            entryScore,

            destinationScore,

            sharedScore

        };

    }


    /*
     * ============================================================
     * BUILD PAIR GRAPH
     * ============================================================
     */

    buildPairGraph(
        corridors
    ) {

        if (
            !Array.isArray(
                corridors
            )
        ) {

            return {

                nodes:
                    [],

                edges:
                    []

            };

        }


        const nodes =
            corridors.map(
                corridor => ({

                    id:
                        corridor.id,

                    regionId:
                        corridor.regionId,

                    share:
                        corridor.regionId,

                    score:
                        corridor.score,

                    lengthMeters:
                        corridor.lengthMeters,

                    entryCoordinate:
                        this.getEntryCoordinate(
                            corridor
                        ),

                    destinationCoordinate:
                        this.getDestinationCoordinate(
                            corridor
                        )

                })
            );


        const edges = [];


        for (
            let i = 0;
            i < corridors.length;
            i++
        ) {

            for (
                let j = i + 1;
                j < corridors.length;
                j++
            ) {

                const result =
                    this.analyzePair(
                        corridors[i],
                        corridors[j]
                    );


                if (
                    result.shareable &&
                    result.sharedScore >=
                        this.MIN_SHARED_SCORE
                ) {

                    edges.push(
                        result
                    );

                }

            }

        }


        return {

            nodes,

            edges

        };

    }


    /*
     * ============================================================
     * BUILD REGION GRAPH
     * ============================================================
     *
     * Multiple corridors can belong to the
     * same share.
     *
     * For network optimization we need to know
     * whether two shares have at least one
     * compatible pair of corridors.
     */

    buildRegionGraph(
        corridors
    ) {

        const pairGraph =
            this.buildPairGraph(
                corridors
            );


        const regionMap =
            new Map();


        pairGraph.nodes.forEach(
            node => {

                if (
                    !regionMap.has(
                        node.regionId
                    )
                ) {

                    regionMap.set(
                        node.regionId,
                        {

                            regionId:
                                node.regionId,

                            corridors:
                                []

                        }
                    );

                }


                regionMap
                    .get(
                        node.regionId
                    )
                    .corridors
                    .push(
                        node
                    );

            }
        );


        const regionEdges = [];


        /*
         * For every corridor pair, convert
         * corridor-level compatibility into
         * share-level compatibility.
         */

        pairGraph.edges.forEach(
            edge => {

                const existing =
                    regionEdges.find(
                        item =>
                            (
                                item.regionA ===
                                edge.shareA &&
                                item.regionB ===
                                edge.shareB
                            ) ||
                            (
                                item.regionA ===
                                edge.shareB &&
                                item.regionB ===
                                edge.shareA
                            )
                    );


                if (
                    !existing
                ) {

                    regionEdges.push({

                        regionA:
                            edge.shareA,

                        regionB:
                            edge.shareB,

                        bestSharedScore:
                            edge.sharedScore,

                        candidatePairs:
                            [
                                {

                                    corridorA:
                                        edge.corridorA,

                                    corridorB:
                                        edge.corridorB,

                                    score:
                                        edge.sharedScore

                                }

                            ]

                    });

                } else {

                    existing
                        .candidatePairs
                        .push({

                            corridorA:
                                edge.corridorA,

                            corridorB:
                                edge.corridorB,

                            score:
                                edge.sharedScore

                        });


                    if (
                        edge.sharedScore >
                        existing.bestSharedScore
                    ) {

                        existing.bestSharedScore =
                            edge.sharedScore;

                    }

                }

            }
        );


        return {

            regions:
                [
                    ...regionMap.values()
                ],

            edges:
                regionEdges

        };

    }


    /*
     * ============================================================
     * FIND CONNECTED GROUPS
     * ============================================================
     *
     * This gives us preliminary clusters such as:
     *
     * Group 1 → Shares 1,2,3
     * Group 2 → Shares 4,5,6
     *
     * These are NOT final road networks yet.
     */

    findConnectedGroups(
        regionGraph
    ) {

        const regions =
            regionGraph
                ?.regions || [];


        const edges =
            regionGraph
                ?.edges || [];


        const adjacency =
            new Map();


        regions.forEach(
            region => {

                adjacency.set(
                    region.regionId,
                    new Set()
                );

            }
        );


        edges.forEach(
            edge => {

                if (
                    !adjacency.has(
                        edge.regionA
                    )
                ) {

                    adjacency.set(
                        edge.regionA,
                        new Set()
                    );

                }


                if (
                    !adjacency.has(
                        edge.regionB
                    )
                ) {

                    adjacency.set(
                        edge.regionB,
                        new Set()
                    );

                }


                adjacency
                    .get(
                        edge.regionA
                    )
                    .add(
                        edge.regionB
                    );


                adjacency
                    .get(
                        edge.regionB
                    )
                    .add(
                        edge.regionA
                    );

            }
        );


        const visited =
            new Set();


        const groups = [];


        for (
            const regionId
            of adjacency.keys()
        ) {

            if (
                visited.has(
                    regionId
                )
            ) {

                continue;

            }


            const queue =
                [
                    regionId
                ];


            const group =
                [];


            visited.add(
                regionId
            );


            while (
                queue.length > 0
            ) {

                const current =
                    queue.shift();


                group.push(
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


            groups.push(
                group
            );

        }


        return groups;

    }


    /*
     * ============================================================
     * ANALYZE CORRIDORS
     * ============================================================
     */

    analyze(
        corridorAnalysis
    ) {

        if (
            !corridorAnalysis?.valid
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_CORRIDOR_ANALYSIS",

                corridorCount:
                    0,

                pairCount:
                    0,

                sharedPairCount:
                    0,

                regionCount:
                    0,

                regionEdgeCount:
                    0,

                connectedGroups:
                    []

            };

        }


        /*
         * Flatten the 5 best corridors from
         * each region.
         */

        const corridors = [];


        (
            corridorAnalysis
                .regions || []
        ).forEach(
            region => {

                (
                    region.corridors || []
                ).forEach(
                    corridor => {

                        corridors.push({

                            ...corridor,

                            regionId:
                                corridor.regionId ??
                                region.regionId,

                            share:
                                corridor.regionId ??
                                region.share

                        });

                    }
                );

            }
        );


        const pairGraph =
            this.buildPairGraph(
                corridors
            );


        const regionGraph =
            this.buildRegionGraph(
                corridors
            );


        const connectedGroups =
            this.findConnectedGroups(
                regionGraph
            );


        return {

            valid:
                true,

            status:
                "SHARED_NETWORK_CANDIDATES_GENERATED",

            corridorCount:
                corridors.length,

            pairCount:
                (
                    corridors.length *
                    (
                        corridors.length - 1
                    )
                ) / 2,

            sharedPairCount:
                pairGraph.edges.length,

            regionCount:
                regionGraph.regions.length,

            regionEdgeCount:
                regionGraph.edges.length,

            corridors,

            corridorGraph:
                pairGraph,

            regionGraph,

            connectedGroups

        };

    }


    /*
     * ============================================================
     * BEST CONNECTIONS PER SHARE
     * ============================================================
     *
     * Useful diagnostic before we build the
     * actual network optimizer.
     */

    getBestConnections(
        analysis,
        limit = 10
    ) {

        if (
            !analysis?.corridorGraph
                ?.edges
        ) {

            return [];

        }


        return [
            ...analysis
                .corridorGraph
                .edges
        ]
            .sort(
                (
                    a,
                    b
                ) =>
                    b.sharedScore -
                    a.sharedScore
            )
            .slice(
                0,
                limit
            );

    }


    /*
     * ============================================================
     * DEFAULT ENTRY POINT
     * ============================================================
     */

    analyzePlan(
        planAnalysis
    ) {

        return this.analyze(
            planAnalysis
        );

    }

}


export default
    new SharedRoadNetworkOptimizer();