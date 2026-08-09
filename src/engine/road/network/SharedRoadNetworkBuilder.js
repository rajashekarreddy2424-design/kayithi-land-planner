import {
    lineString,
    point,
    distance
} from "@turf/turf";


class SharedRoadNetworkBuilder {

    constructor() {

        /*
         * Maximum number of corridor candidates
         * considered for each share.
         */

        this.MAX_CORRIDORS_PER_SHARE = 5;


        /*
         * Maximum distance between entry points
         * for constructing a shared entry cluster.
         */

        this.SHARED_ENTRY_DISTANCE_METERS = 75;


        /*
         * Network scoring weights.
         */

        this.COVERAGE_WEIGHT = 0.35;

        this.LENGTH_WEIGHT = 0.25;

        this.SHARING_WEIGHT = 0.20;

        this.FUTURE_SHARE_WEIGHT = 0.20;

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
     * GET ENTRY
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


        const coordinates =
            corridor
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


    /*
     * ============================================================
     * GET DESTINATION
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


    /*
     * ============================================================
     * CORRIDOR LENGTH
     * ============================================================
     */

    getLengthMeters(
        corridor
    ) {

        const value =
            Number(
                corridor?.lengthMeters
            );


        if (
            Number.isFinite(
                value
            ) &&
            value >= 0
        ) {

            return value;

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

            return Infinity;

        }


        try {

            return distance(
                point(start),
                point(end),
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
     * GET REGION ID
     * ============================================================
     */

  getRegionId(
    corridor,
    fallback
) {

    return (
        corridor?.regionId ??
        corridor?.share ??
        corridor?.shareNumber ??
        corridor?.region ??
        fallback
    );

}


    /*
     * ============================================================
     * GROUP CORRIDORS BY SHARE
     * ============================================================
     */

    groupByShare(
        corridors
    ) {

        const groups =
            new Map();


        if (
            !Array.isArray(
                corridors
            )
        ) {

            return groups;

        }


        corridors.forEach(
            (
                corridor,
                index
            ) => {

                const regionId =
                    this.getRegionId(
                        corridor,
                        index + 1
                    );


                if (
                    !groups.has(
                        regionId
                    )
                ) {

                    groups.set(
                        regionId,
                        []
                    );

                }


                groups
                    .get(
                        regionId
                    )
                    .push(
                        corridor
                    );

            }
        );


        /*
         * Keep only the strongest candidates
         * for each share.
         */

        groups.forEach(
            (
                candidates,
                regionId
            ) => {

                candidates.sort(
                    (
                        a,
                        b
                    ) =>
                        Number(
                            b.score || 0
                        ) -
                        Number(
                            a.score || 0
                        )
                );


                groups.set(
                    regionId,
                    candidates.slice(
                        0,
                        this.MAX_CORRIDORS_PER_SHARE
                    )
                );

            }
        );


        return groups;

    }


    /*
     * ============================================================
     * ENTRY DISTANCE
     * ============================================================
     */

    entryDistance(
        corridorA,
        corridorB
    ) {

        const a =
            this.getEntryCoordinate(
                corridorA
            );


        const b =
            this.getEntryCoordinate(
                corridorB
            );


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
     * FIND SHARED ENTRY GROUPS
     * ============================================================
     */

    buildEntryGroups(
        selectedCorridors
    ) {

        const groups = [];


        selectedCorridors.forEach(
            corridor => {

                const entry =
                    this.getEntryCoordinate(
                        corridor
                    );


                if (!entry) {

                    return;

                }


                let targetGroup =
                    null;


                let bestDistance =
                    Infinity;


                groups.forEach(
                    group => {

                        const d =
                            this.entryDistance(
                                corridor,
                                group
                                    .representativeCorridor
                            );


                        if (
                            d <=
                            this.SHARED_ENTRY_DISTANCE_METERS &&
                            d < bestDistance
                        ) {

                            bestDistance =
                                d;

                            targetGroup =
                                group;

                        }

                    }
                );


                if (
                    !targetGroup
                ) {

                    targetGroup = {

                        id:
                            `ENTRY-${groups.length + 1}`,

                        corridors:
                            [],

                        representativeCorridor:
                            corridor,

                        shares:
                            [],

                        entryCoordinates:
                            []

                    };


                    groups.push(
                        targetGroup
                    );

                }


                targetGroup
                    .corridors
                    .push(
                        corridor
                    );


                const regionId =
                    this.getRegionId(
                        corridor
                    );


                if (
                    !targetGroup
                        .shares
                        .includes(
                            regionId
                        )
                ) {

                    targetGroup
                        .shares
                        .push(
                            regionId
                        );

                }


                targetGroup
                    .entryCoordinates
                    .push(
                        entry
                    );

            }
        );


        return groups;

    }


    /*
     * ============================================================
     * FIND BEST CORRIDOR PER SHARE
     * ============================================================
     */

    chooseInitialCorridors(
        groupedCorridors
    ) {

        const selected = [];


        groupedCorridors.forEach(
            (
                candidates,
                regionId
            ) => {

                if (
                    !Array.isArray(
                        candidates
                    ) ||
                    candidates.length === 0
                ) {

                    return;

                }


                /*
                 * Prefer shorter corridors when
                 * candidate quality is similar.
                 *
                 * This is intentionally conservative.
                 */

                const ranked =
                    [
                        ...candidates
                    ].sort(
                        (
                            a,
                            b
                        ) => {

                            const scoreA =
                                Number(
                                    a.score || 0
                                );

                            const scoreB =
                                Number(
                                    b.score || 0
                                );


                            const lengthA =
                                this.getLengthMeters(
                                    a
                                );

                            const lengthB =
                                this.getLengthMeters(
                                    b
                                );


                            const valueA =
                                scoreA -
                                (
                                    lengthA /
                                    1000
                                );

                            const valueB =
                                scoreB -
                                (
                                    lengthB /
                                    1000
                                );


                            return (
                                valueB -
                                valueA
                            );

                        }
                    );


                const best =
                    ranked[0];


                selected.push({

                    ...best,

                    regionId

                });

            }
        );


        return selected;

    }


    /*
     * ============================================================
     * CALCULATE SHARED ENTRY POINT
     * ============================================================
     */

    calculateGroupEntry(
        group
    ) {

        const coordinates =
            group
                ?.entryCoordinates || [];


        if (
            coordinates.length === 0
        ) {

            return null;

        }


        let longitude = 0;

        let latitude = 0;


        coordinates.forEach(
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
            coordinates.length;


        latitude /=
            coordinates.length;


        return [
            longitude,
            latitude
        ];

    }


    /*
     * ============================================================
     * BUILD NETWORK SEGMENTS
     * ============================================================
     *
     * A shared entry group produces:
     *
     *       Existing road
     *            |
     *            |
     *          ENTRY
     *          / | \
     *         /  |  \
     *       S1  S2  S3
     *
     * At this stage the common entry is the
     * network junction.
     */

    buildNetworkSegments(
        entryGroups
    ) {

        const segments = [];


        entryGroups.forEach(
            group => {

                const junction =
                    this.calculateGroupEntry(
                        group
                    );


                if (!junction) {

                    return;

                }


                group
                    .corridors
                    .forEach(
                        corridor => {

                            const destination =
                                this.getDestinationCoordinate(
                                    corridor
                                );


                            if (
                                !destination
                            ) {

                                return;

                            }


                            try {

                                const geometry =
                                    lineString(
                                        [
                                            junction,
                                            destination
                                        ],
                                        {

                                            networkGroup:
                                                group.id,

                                            regionId:
                                                this.getRegionId(
                                                    corridor
                                                ),

                                            sourceCorridorId:
                                                corridor.id,

                                            generated:
                                                true,

                                            type:
                                                "SHARED_ROAD_SEGMENT"

                                        }
                                    );


                                segments.push({

                                    id:
                                        `SEG-${segments.length + 1}`,

                                    groupId:
                                        group.id,

                                    regionId:
                                        this.getRegionId(
                                            corridor
                                        ),

                                    sourceCorridorId:
                                        corridor.id,

                                    geometry,

                                    junction,

                                    destination,

                                    lengthMeters:
                                        this.getSegmentLength(
                                            junction,
                                            destination
                                        )

                                });

                            } catch {

                                /*
                                 * Ignore invalid segment.
                                 */

                            }

                        }
                    );

            }
        );


        return segments;

    }


    /*
     * ============================================================
     * SEGMENT LENGTH
     * ============================================================
     */

    getSegmentLength(
        start,
        end
    ) {

        try {

            return distance(
                point(start),
                point(end),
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
     * CALCULATE COVERAGE
     * ============================================================
     */

    calculateCoverageScore(
        shares,
        totalShares
    ) {

        if (
            totalShares <= 0
        ) {

            return 0;

        }


        return Math.max(
            0,
            Math.min(
                100,
                (
                    shares.size /
                    totalShares
                ) * 100
            )
        );

    }


    /*
     * ============================================================
     * CALCULATE SHARING SCORE
     * ============================================================
     */

    calculateSharingScore(
        entryGroups,
        totalShares
    ) {

        if (
            totalShares <= 0
        ) {

            return 0;

        }


        const sharedGroups =
            entryGroups.filter(
                group =>
                    group
                        .shares
                        .length > 1
            );


        if (
            sharedGroups.length === 0
        ) {

            return 0;

        }


        const sharesInSharedGroups =
            new Set();


        sharedGroups.forEach(
            group => {

                group
                    .shares
                    .forEach(
                        share =>
                            sharesInSharedGroups
                                .add(
                                    share
                                )
                    );

            }
        );


        return Math.min(
            100,
            (
                sharesInSharedGroups
                    .size /
                totalShares
            ) * 100
        );

    }


    /*
     * ============================================================
     * CALCULATE ROAD LENGTH
     * ============================================================
     */

    calculateTotalLength(
        segments
    ) {

        return (
            segments || []
        ).reduce(
            (
                total,
                segment
            ) => {

                const value =
                    Number(
                        segment.lengthMeters
                    );


                return (
                    total +
                    (
                        Number.isFinite(
                            value
                        )
                            ? value
                            : 0
                    )
                );

            },
            0
        );

    }


    /*
     * ============================================================
     * LENGTH SCORE
     * ============================================================
     */

    calculateLengthScore(
        totalLength,
        baselineLength
    ) {

        if (
            baselineLength <= 0
        ) {

            return 0;

        }


        /*
         * If network length equals baseline:
         * 100
         *
         * Longer networks receive lower score.
         */

        const ratio =
            totalLength /
            baselineLength;


        return Math.max(
            0,
            Math.min(
                100,
                (
                    100 /
                    Math.max(
                        1,
                        ratio
                    )
                )
            )
        );

    }


    /*
     * ============================================================
     * FUTURE SHARE 6 SCORE
     * ============================================================
     *
     * A network that gives Share 6 a dedicated
     * connection is preferred.
     *
     * Detailed future subdivision geometry is
     * already handled by V2.5 Future Reserve.
     */

    calculateFutureShareScore(
        entryGroups
    ) {

        const share6Groups =
            entryGroups.filter(
                group =>
                    group
                        .shares
                        .includes(
                            6
                        )
            );


        if (
            share6Groups.length === 0
        ) {

            return 0;

        }


        const sharedWithOtherShares =
            share6Groups.some(
                group =>
                    group
                        .shares
                        .some(
                            share =>
                                Number(
                                    share
                                ) !== 6
                        )
            );


        if (
            sharedWithOtherShares
        ) {

            return 100;

        }


        return 75;

    }


    /*
     * ============================================================
     * BUILD BASELINE
     * ============================================================
     *
     * Baseline = one independently selected
     * corridor for every share.
     *
     * This gives us something against which
     * the shared network can be compared.
     */

    buildBaseline(
        groupedCorridors
    ) {

        const selected =
            this.chooseInitialCorridors(
                groupedCorridors
            );


        const length =
            selected.reduce(
                (
                    total,
                    corridor
                ) =>
                    total +
                    this.getLengthMeters(
                        corridor
                    ),
                0
            );


        return {

            corridors:
                selected,

            totalLengthMeters:
                length,

            shareCount:
                selected.length

        };

    }


    /*
     * ============================================================
     * SCORE NETWORK
     * ============================================================
     */

    scoreNetwork({
        entryGroups,
        segments,
        totalShares,
        baselineLength
    }) {

        const coveredShares =
            new Set();


        entryGroups.forEach(
            group => {

                group
                    .shares
                    .forEach(
                        share =>
                            coveredShares
                                .add(
                                    share
                                )
                    );

            }
        );


        const coverageScore =
            this.calculateCoverageScore(
                coveredShares,
                totalShares
            );


        const totalLength =
            this.calculateTotalLength(
                segments
            );


        const lengthScore =
            this.calculateLengthScore(
                totalLength,
                baselineLength
            );


        const sharingScore =
            this.calculateSharingScore(
                entryGroups,
                totalShares
            );


        const futureShareScore =
            this.calculateFutureShareScore(
                entryGroups
            );


        const finalScore =
            (
                coverageScore *
                this.COVERAGE_WEIGHT
            ) +
            (
                lengthScore *
                this.LENGTH_WEIGHT
            ) +
            (
                sharingScore *
                this.SHARING_WEIGHT
            ) +
            (
                futureShareScore *
                this.FUTURE_SHARE_WEIGHT
            );


        return {

            finalScore,

            coverageScore,

            lengthScore,

            sharingScore,

            futureShareScore,

            totalLengthMeters:
                totalLength,

            coveredShareCount:
                coveredShares.size,

            totalShares

        };

    }


    /*
     * ============================================================
     * BUILD NETWORK
     * ============================================================
     */

   build(
    corridorAnalysis
) {

    if (
        !corridorAnalysis
    ) {

        return {

            valid:
                false,

            status:
                "NO_CORRIDOR_ANALYSIS",

            totalShares:
                0,

            candidateCount:
                0,

            candidates:
                []

        };

    }


    /*
     * ============================================================
     * NORMALIZE V2.4 CORRIDOR DATA
     * ============================================================
     *
     * V2.4 may expose corridors in different structures.
     *
     * Supported:
     *
     * 1. analysis.corridors[]
     * 2. analysis.regions[].corridors[]
     * 3. direct array[]
     */

    let corridors = [];


    /*
     * Case 1:
     *
     * {
     *     corridors: [...]
     * }
     */

    if (
        Array.isArray(
            corridorAnalysis.corridors
        )
    ) {

        corridors =
            corridorAnalysis
                .corridors
                .filter(
                    Boolean
                );

    }


    /*
     * Case 2:
     *
     * {
     *     regions: [
     *         {
     *             corridors: [...]
     *         }
     *     ]
     * }
     */

    else if (
        Array.isArray(
            corridorAnalysis.regions
        )
    ) {

        corridorAnalysis
            .regions
            .forEach(
                (
                    region,
                    regionIndex
                ) => {

                    const regionCorridors =
                        Array.isArray(
                            region?.corridors
                        )
                            ? region.corridors
                            : [];


                    regionCorridors.forEach(
                        (
                            corridor,
                            corridorIndex
                        ) => {

                            corridors.push({

                                ...corridor,

                                regionId:
                                    corridor?.regionId ??
                                    corridor?.share ??
                                    region?.regionId ??
                                    region?.share ??
                                    regionIndex + 1,

                                share:
                                    corridor?.share ??
                                    corridor?.regionId ??
                                    region?.share ??
                                    region?.regionId ??
                                    regionIndex + 1

                            });

                        }
                    );

                }
            );

    }


    /*
     * Case 3:
     *
     * The V2.4 result itself is an array.
     */

    else if (
        Array.isArray(
            corridorAnalysis
        )
    ) {

        corridors =
            corridorAnalysis
                .filter(
                    Boolean
                );

    }


    /*
     * ============================================================
     * REMOVE INVALID CORRIDORS
     * ============================================================
     */

    corridors =
        corridors.filter(
            corridor => {

                if (
                    !corridor
                ) {

                    return false;

                }


                const regionId =
                    this.getRegionId(
                        corridor
                    );


                return (
                    regionId !==
                    undefined &&
                    regionId !==
                    null
                );

            }
        );


    /*
     * ============================================================
     * DEBUG
     * ============================================================
     */

    console.log(
        "======================================"
    );

    console.log(
        "V2.5 BUILDER NORMALIZED CORRIDORS"
    );

    console.log(
        "======================================"
    );


    console.log(
        "V2.4 Result Type:",
        Array.isArray(
            corridorAnalysis
        )
            ? "ARRAY"
            : typeof corridorAnalysis
    );


    console.log(
        "Normalized Corridors:",
        corridors.length
    );


    console.log(
        "V2.4 Regions:",
        Array.isArray(
            corridorAnalysis.regions
        )
            ? corridorAnalysis
                .regions
                .length
            : 0
    );


    /*
     * Show a small sample.
     */

    console.table(

        corridors
            .slice(
                0,
                10
            )
            .map(
                corridor => ({

                    id:
                        corridor.id,

                    regionId:
                        corridor.regionId,

                    share:
                        corridor.share,

                    score:
                        corridor.score,

                    lengthMeters:
                        corridor.lengthMeters

                })
            )

    );


    /*
     * ============================================================
     * NO DATA
     * ============================================================
     */

    if (
        corridors.length === 0
    ) {

        return {

            valid:
                false,

            status:
                "NO_V2_4_CORRIDORS_FOUND",

            totalShares:
                0,

            candidateCount:
                0,

            candidates:
                []

        };

    }


    /*
     * ============================================================
     * GROUP CORRIDORS BY SHARE
     * ============================================================
     */

    const groupedCorridors =
        this.groupByShare(
            corridors
        );


    /*
     * ============================================================
     * BASELINE
     * ============================================================
     */

    const baseline =
        this.buildBaseline(
            groupedCorridors
        );


    /*
     * ============================================================
     * INITIAL SHARED ENTRY GROUPS
     * ============================================================
     */

    const selectedCorridors =
        baseline.corridors;


    const entryGroups =
        this.buildEntryGroups(
            selectedCorridors
        );


    /*
     * ============================================================
     * NETWORK SEGMENTS
     * ============================================================
     */

    const segments =
        this.buildNetworkSegments(
            entryGroups
        );


    /*
     * ============================================================
     * TOTAL SHARES
     * ============================================================
     */

    const totalShares =
        groupedCorridors.size;


    /*
     * ============================================================
     * SCORE
     * ============================================================
     */

    const score =
        this.scoreNetwork({

            entryGroups,

            segments,

            totalShares,

            baselineLength:
                baseline.totalLengthMeters

        });


    const candidate = {

        id:
            "NETWORK-1",

        type:
            "SHARED_ROAD_NETWORK",

        corridors:
            selectedCorridors,

        entryGroups,

        segments,

        baseline,

        ...score

    };

    /*
 * ============================================================
 * V2.5 STEP 3
 * GENERATE AND SCORE NETWORK ALTERNATIVES
 * ============================================================
 */

const optimization =
    this.optimizeNetwork(
        groupedCorridors,
        30
    );

    /*
     * ============================================================
     * FINAL RESULT
     * ============================================================
     */

return {

    valid:
        true,

    status:
        optimization.valid
            ? "SHARED_ROAD_NETWORK_OPTIMIZED"
            : "SHARED_ROAD_NETWORK_GENERATED",

    totalShares,

    /*
     * Preserve the original Step 2 network.
     */

    baselineNetwork:
        candidate,


    /*
     * V2.5 Step 3 alternatives.
     */

    candidateCount:
        optimization
            .candidateCount,

    candidates:
        optimization
            .candidates,

    best:
        optimization
            .best ||
        candidate

};

}


    /*
     * ============================================================
     * PUBLIC ENTRY POINT
     * ============================================================
     */

    analyze(
        corridorAnalysis
    ) {

        return this.build(
            corridorAnalysis
        );

    }


    analyzePlan(
        corridorAnalysis
    ) {

        return this.build(
            corridorAnalysis
        );

    }

        /*
     * ============================================================
     * V2.5 STEP 3
     * GENERATE NETWORK ALTERNATIVES
     * ============================================================
     *
     * Each share currently has up to 5 V2.4 corridor
     * candidates.
     *
     * We generate different combinations and score
     * each resulting network.
     */

    generateNetworkAlternatives(
        groupedCorridors,
        maxCandidates = 30
    ) {

        const shares =
            [
                ...groupedCorridors.keys()
            ];


        if (
            shares.length === 0
        ) {

            return [];

        }


        /*
         * Keep the search bounded.
         *
         * We don't want a full cartesian product:
         *
         * 5^6 = 15,625 combinations.
         *
         * Instead we generate deterministic
         * variations around the strongest
         * candidates.
         */

        const alternatives = [];


        const seen =
            new Set();


        /*
         * Candidate selection patterns.
         *
         * 0 = best corridor
         * 1 = second best
         * 2 = third best
         * etc.
         */

        const patterns = [

            [0, 0, 0, 0, 0, 0],

            [1, 0, 0, 0, 0, 0],

            [0, 1, 0, 0, 0, 0],

            [0, 0, 1, 0, 0, 0],

            [0, 0, 0, 1, 0, 0],

            [0, 0, 0, 0, 1, 0],

            [0, 0, 0, 0, 0, 1],

            [1, 1, 0, 0, 0, 0],

            [1, 0, 1, 0, 0, 0],

            [1, 0, 0, 1, 0, 0],

            [1, 0, 0, 0, 1, 0],

            [1, 0, 0, 0, 0, 1],

            [0, 1, 1, 0, 0, 0],

            [0, 1, 0, 1, 0, 0],

            [0, 1, 0, 0, 1, 0],

            [0, 1, 0, 0, 0, 1],

            [0, 0, 1, 1, 0, 0],

            [0, 0, 1, 0, 1, 0],

            [0, 0, 1, 0, 0, 1],

            [0, 0, 0, 1, 1, 0],

            [0, 0, 0, 1, 0, 1],

            [0, 0, 0, 0, 1, 1],

            [1, 1, 1, 0, 0, 0],

            [0, 1, 1, 1, 0, 0],

            [0, 0, 1, 1, 1, 0],

            [0, 0, 0, 1, 1, 1],

            [1, 0, 1, 0, 1, 0],

            [0, 1, 0, 1, 0, 1],

            [1, 1, 0, 0, 1, 1],

            [0, 1, 1, 1, 0, 1]

        ];


        /*
         * Generate each network.
         */

        patterns.forEach(
            (
                pattern,
                patternIndex
            ) => {

                if (
                    alternatives.length >=
                    maxCandidates
                ) {

                    return;

                }


                const selected =
                    [];


                shares.forEach(
                    (
                        share,
                        shareIndex
                    ) => {

                        const candidates =
                            groupedCorridors
                                .get(
                                    share
                                ) || [];


                        if (
                            candidates.length === 0
                        ) {

                            return;

                        }


                        /*
                         * If there are fewer candidates
                         * than the requested pattern index,
                         * wrap back to the available range.
                         */

                        const requestedIndex =
                            pattern[
                                shareIndex %
                                pattern.length
                            ];


                        const candidateIndex =
                            Math.min(
                                requestedIndex,
                                candidates.length - 1
                            );


                        selected.push({

                            ...candidates[
                                candidateIndex
                            ],

                            regionId:
                                share

                        });

                    }
                );


                /*
                 * Every share must have a corridor.
                 */

                if (
                    selected.length !==
                    shares.length
                ) {

                    return;

                }


                /*
                 * Avoid duplicate networks.
                 */

                const signature =
                    selected
                        .map(
                            corridor =>
                                `${corridor.regionId}:${corridor.id}`
                        )
                        .join(
                            "|"
                        );


                if (
                    seen.has(
                        signature
                    )
                ) {

                    return;

                }


                seen.add(
                    signature
                );


                /*
                 * Build entry groups for this
                 * particular corridor selection.
                 */

                const entryGroups =
                    this.buildEntryGroups(
                        selected
                    );


                const segments =
                    this.buildNetworkSegments(
                        entryGroups
                    );


                /*
                 * Baseline length is based on
                 * independently selected corridors.
                 *
                 * This keeps the scoring consistent
                 * between alternatives.
                 */

                const baseline =
                    this.buildBaseline(
                        groupedCorridors
                    );


                const score =
                    this.scoreNetwork({

                        entryGroups,

                        segments,

                        totalShares:
                            shares.length,

                        baselineLength:
                            baseline
                                .totalLengthMeters

                    });


                alternatives.push({

                    id:
                        `NETWORK-${alternatives.length + 1}`,

                    type:
                        "SHARED_ROAD_NETWORK",

                    patternIndex,

                    corridors:
                        selected,

                    entryGroups,

                    segments,

                    baseline,

                    ...score

                });

            }
        );


        /*
         * Rank highest score first.
         */

        alternatives.sort(
            (
                a,
                b
            ) =>
                Number(
                    b.finalScore || 0
                ) -
                Number(
                    a.finalScore || 0
                )
        );


        return alternatives;

    }


    /*
     * ============================================================
     * V2.5 STEP 3
     * OPTIMIZE NETWORK
     * ============================================================
     */

    optimizeNetwork(
        groupedCorridors,
        maxCandidates = 30
    ) {

        const candidates =
            this.generateNetworkAlternatives(
                groupedCorridors,
                maxCandidates
            );


        if (
            candidates.length === 0
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_NETWORK_ALTERNATIVES",

                candidateCount:
                    0,

                candidates:
                    [],

                best:
                    null

            };

        }


        return {

            valid:
                true,

            status:
                "SHARED_ROAD_NETWORK_OPTIMIZED",

            candidateCount:
                candidates.length,

            candidates,

            best:
                candidates[0]

        };

    }

}


export default
    new SharedRoadNetworkBuilder();