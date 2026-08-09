import GeometryPartitionEngine
    from "./GeometryPartitionEngine";

import PartitionRegionEngine
    from "./PartitionRegionEngine";
import GeneratedShareRoadAnalysis
    from "../../road/GeneratedShareRoadAnalysis";
import InternalRoadEngine
    from "../../road/InternalRoadEngine";    

import PlanBFutureReserveScore
    from "../future/PlanBFutureReserveScore";

class RecursivePartitionEngine {

    constructor() {

        /*
         * Maximum number of states kept at every
         * recursive level.
         *
         * This prevents the search from exploding.
         */

        this.beamWidth = 20;


        /*
         * Number of candidate cuts tested inside
         * each region.
         */

        this.sampleCount = 12;


        /*
         * Six final shares are required.
         */

        this.totalShares = 6;

    }


    /*
     * ============================================================
     * NORMALIZE FEATURE
     * ============================================================
     */

    normalizeFeature(item) {

        if (!item) {
            return null;
        }


        if (
            item.type === "Feature" &&
            item.geometry
        ) {
            return item;
        }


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


        return null;

    }


    /*
     * ============================================================
     * AREA
     * ============================================================
     */

    areaAcres(feature) {

        return PartitionRegionEngine
            .areaAcres(feature);

    }


    /*
     * ============================================================
     * INITIAL REGION
     * ============================================================
     */

    createInitialRegion(
        boundary,
        targetArea
    ) {

        const feature =
            this.normalizeFeature(
                boundary
            );


        if (!feature) {
            return null;
        }


        return {

            id:
                "region-root",

            geometry:
                feature,

            usableArea:
                this.areaAcres(
                    feature
                ),

            targetArea:
                targetArea *
                this.totalShares,

            sharesRequired:
                this.totalShares,

            depth: 0

        };

    }


    /*
     * ============================================================
     * SPLIT OPTIONS
     * ============================================================
     *
     * If a region represents:
     *
     * 6 shares
     *
     * it can become:
     *
     * 1 + 5
     * 2 + 4
     * 3 + 3
     * 4 + 2
     * 5 + 1
     *
     */

    getShareSplits(
        shareCount
    ) {

        const splits = [];


        for (
            let left = 1;
            left < shareCount;
            left++
        ) {

            const right =
                shareCount -
                left;


            splits.push({

                left,

                right

            });

        }


        return splits;

    }


    /*
     * ============================================================
     * REGION CANDIDATES
     * ============================================================
     */

    generateRegionCandidates({
        region,
        houses = [],
        otherOwners = [],
        wells = []
    }) {

        if (!region?.geometry) {
            return [];
        }


        if (
            region.sharesRequired <= 1
        ) {
            return [];
        }


        const candidates =
            GeometryPartitionEngine
                .generateCandidates({

                    boundary:
                        region.geometry,

                    houses,

                    sampleCount:
                        this.sampleCount

                });


        const validCandidates =
            candidates.filter(
                candidate =>
                    candidate.valid
            );


        return validCandidates.map(
            candidate => {

                const result =
                    PartitionRegionEngine
                        .analyzeCut({

                            boundary:
                                region.geometry,

                            cut:
                                candidate.geometry,

                            otherOwners,

                            resources:
                                wells

                        });


                if (!result.valid) {

                    return null;

                }


                return {

                    candidate,

                    result

                };

            }
        ).filter(Boolean);

    }


    /*
     * ============================================================
     * SCORE ONE SPLIT
     * ============================================================
     */

    scoreSplit({
        region,
        result,
        leftShares,
        rightShares,
        targetArea
    }) {

        const areaA =
            result
                .regionA
                .usableArea;

        const areaB =
            result
                .regionB
                .usableArea;


        const targetA =
            targetArea *
            leftShares;

        const targetB =
            targetArea *
            rightShares;


        const errorA =
            Math.abs(
                areaA -
                targetA
            );


        const errorB =
            Math.abs(
                areaB -
                targetB
            );


        const percentageErrorA =
            targetA > 0
                ? (
                    errorA /
                    targetA
                ) * 100
                : 100;


        const percentageErrorB =
            targetB > 0
                ? (
                    errorB /
                    targetB
                ) * 100
                : 100;


        const totalError =
            percentageErrorA +
            percentageErrorB;


        /*
         * Balance score.
         *
         * 100 = theoretically perfect.
         */

        const areaScore =
            Math.max(
                0,
                100 -
                totalError
            );


        /*
         * Wells should ideally be distributed.
         *
         * At this stage this is only a soft
         * penalty. Road optimization comes later.
         */

        const wellsA =
            result.resourceCountA || 0;

        const wellsB =
            result.resourceCountB || 0;


        const totalWells =
            wellsA +
            wellsB;


        let waterScore = 100;


        if (
            totalWells > 0
        ) {

            const expectedA =
                totalWells *
                (
                    leftShares /
                    (
                        leftShares +
                        rightShares
                    )
                );


            const expectedB =
                totalWells -
                expectedA;


            const waterError =
                Math.abs(
                    wellsA -
                    expectedA
                ) +
                Math.abs(
                    wellsB -
                    expectedB
                );


            waterScore =
                Math.max(
                    0,
                    100 -
                    waterError * 20
                );

        }


        /*
         * Current weighting.
         *
         * Area is dominant.
         *
         * Later we'll add:
         *
         * roads
         * access
         * topology
         * shape
         */

        const score =
            (
                areaScore * 0.90
            ) +
            (
                waterScore * 0.10
            );


        return {

            score,

            areaScore,

            waterScore,

            areaA,

            areaB,

            targetA,

            targetB,

            errorA,

            errorB,

            percentageErrorA,

            percentageErrorB,

            totalError,

            wellsA,

            wellsB

        };

    }


    /*
     * ============================================================
     * CREATE CHILD REGIONS
     * ============================================================
     */

    createChildRegions({
        parent,
        result,
        leftShares,
        rightShares,
        targetArea,
        splitScore
    }) {

        const leftRegion = {

            id:
                `${parent.id}-A`,

            geometry:
                result.regionA.geometry,

            usableArea:
                result.regionA.usableArea,

            targetArea:
                targetArea *
                leftShares,

            sharesRequired:
                leftShares,

            depth:
                parent.depth + 1

        };


        const rightRegion = {

            id:
                `${parent.id}-B`,

            geometry:
                result.regionB.geometry,

            usableArea:
                result.regionB.usableArea,

            targetArea:
                targetArea *
                rightShares,

            sharesRequired:
                rightShares,

            depth:
                parent.depth + 1

        };


        return {

            leftRegion,

            rightRegion,

            splitScore

        };

    }


    /*
     * ============================================================
     * EXPAND ONE SEARCH STATE
     * ============================================================
     */

    expandState({
        state,
        targetArea,
        houses,
        otherOwners,
        wells
    }) {

        /*
         * Find the region requiring the most shares.
         *
         * Splitting the largest unresolved group first
         * keeps the search tree manageable.
         */

        const unresolved =
            state.regions
                .filter(
                    region =>
                        region.sharesRequired > 1
                );


        if (
            unresolved.length === 0
        ) {

            return [];

        }


        const region =
            unresolved.sort(
                (
                    a,
                    b
                ) =>
                    b.sharesRequired -
                    a.sharesRequired
            )[0];


        const remainingRegions =
            state.regions.filter(
                item =>
                    item.id !==
                    region.id
            );


        const splits =
            this.getShareSplits(
                region.sharesRequired
            );


        const children = [];


        for (
            const shareSplit of splits
        ) {

            const candidates =
                this.generateRegionCandidates({

                    region,

                    houses,

                    otherOwners,

                    wells

                });


            for (
                const option
                of candidates
            ) {

                const splitScore =
                    this.scoreSplit({

                        region,

                        result:
                            option.result,

                        leftShares:
                            shareSplit.left,

                        rightShares:
                            shareSplit.right,

                        targetArea

                    });


                const childRegions =
                    this.createChildRegions({

                        parent:
                            region,

                        result:
                            option.result,

                        leftShares:
                            shareSplit.left,

                        rightShares:
                            shareSplit.right,

                        targetArea,

                        splitScore

                    });


                const newState = {

                    regions: [

                        ...remainingRegions,

                        childRegions
                            .leftRegion,

                        childRegions
                            .rightRegion

                    ],


                    score:
                        state.score +
                        splitScore.score,


                    depth:
                        state.depth + 1,


                    history: [

                        ...state.history,

                        {

                            parentRegion:
                                region.id,

                            orientation:
                                option
                                    .candidate
                                    .orientation,

                            position:
                                option
                                    .candidate
                                    .position,

                            leftShares:
                                shareSplit.left,

                            rightShares:
                                shareSplit.right,

                            score:
                                splitScore

                        }

                    ]

                };


                children.push(
                    newState
                );

            }

        }


        return children;

    }


    /*
     * ============================================================
     * STATE COMPARISON
     * ============================================================
     */

    calculateStateScore(
        state
    ) {

        if (
            !state.regions ||
            state.regions.length === 0
        ) {

            return 0;

        }


        let areaPenalty = 0;


        for (
            const region
            of state.regions
        ) {

            const target =
                region.targetArea;


            if (
                target <= 0
            ) {
                continue;
            }


            const difference =
                Math.abs(
                    region.usableArea -
                    target
                );


            areaPenalty +=
                (
                    difference /
                    target
                ) *
                100;

        }


        /*
         * Lower penalty is better.
         */

        return (
            state.score -
            areaPenalty
        );

    }


    /*
     * ============================================================
     * KEEP BEST STATES
     * ============================================================
     */

    pruneStates(
        states
    ) {

        return states
            .sort(
                (
                    a,
                    b
                ) =>
                    this.calculateStateScore(
                        b
                    ) -
                    this.calculateStateScore(
                        a
                    )
            )
            .slice(
                0,
                this.beamWidth
            );

    }


    /*
     * ============================================================
     * FINAL VALIDATION
     * ============================================================
     */

    isComplete(
        state
    ) {

        if (
            !state ||
            !state.regions
        ) {

            return false;

        }


        if (
            state.regions.length !==
            this.totalShares
        ) {

            return false;

        }


        return state.regions.every(
            region =>
                region.sharesRequired === 1
        );

    }


    /*
     * ============================================================
     * FINAL SCORE
     * ============================================================
     */

    calculateFinalScore(
        state,
        targetArea
    ) {

        if (
            !state ||
            !state.regions
        ) {

            return 0;

        }


        let totalError = 0;


        for (
            const region
            of state.regions
        ) {

            const difference =
                Math.abs(
                    region.usableArea -
                    targetArea
                );


            const percentage =
                targetArea > 0
                    ? (
                        difference /
                        targetArea
                    ) * 100
                    : 100;


            totalError +=
                percentage;

        }


        const averageError =
            totalError /
            state.regions.length;


        return Math.max(
            0,
            100 -
            averageError
        );

    }


    /*
     * ============================================================
     * MAIN SEARCH
     * ============================================================
     */

    generatePlans({
    boundary,
    targetArea,
    houses = [],
    otherOwners = [],
    wells = [],
    roads = []
}) {

        if (
            !boundary ||
            !targetArea ||
            targetArea <= 0
        ) {

            return {

                status:
                    "INVALID_INPUT",

                plans: []

            };

        }


        const initialRegion =
            this.createInitialRegion(
                boundary,
                targetArea
            );


        if (!initialRegion) {

            return {

                status:
                    "INVALID_BOUNDARY",

                plans: []

            };

        }


        let states = [

            {

                regions: [
                    initialRegion
                ],

                score: 0,

                depth: 0,

                history: []

            }

        ];


        /*
         * Maximum depth for six regions.
         *
         * Starting with 1 region and each split
         * increases the region count by one.
         *
         * Therefore five splits are required.
         */

        const maxDepth =
            this.totalShares - 1;


        for (
            let depth = 0;
            depth < maxDepth;
            depth++
        ) {

            const expanded = [];


            for (
                const state
                of states
            ) {

                const children =
                    this.expandState({

                        state,

                        targetArea,

                        houses,

                        otherOwners,

                        wells

                    });


                expanded.push(
                    ...children
                );

            }


            if (
                expanded.length === 0
            ) {

                break;

            }


            states =
                this.pruneStates(
                    expanded
                );

        }


       const completed =
    states
        .filter(
            state =>
                this.isComplete(
                    state
                )
        )
        .map(
            state => {

                const areaScore =
                    this.calculateFinalScore(
                        state,
                        targetArea
                    );


                const roadAnalysis =
                    GeneratedShareRoadAnalysis
                        .analyzePlan(
                            state,
                            roads
                        );


                const roadScore =
                    GeneratedShareRoadAnalysis
                        .scorePlan(
                            roadAnalysis
                        );


                /*
                 * V2.3 weighting:
                 *
                 * Area remains dominant.
                 * Road access is now introduced.
                 */

                const finalScore =
                    (
                        areaScore * 0.75
                    ) +
                    (
                        roadScore * 0.25
                    );


                return {

                    ...state,

                    areaScore,

                    roadScore,

                    roadAnalysis,

                    finalScore

                };

            }
        )
        .sort(
            (
                a,
                b
            ) =>
                b.finalScore -
                a.finalScore
        );
        /*
 * ============================================================
 * V2.5 PLAN B FUTURE SUBDIVISION SCORING
 * ============================================================
 *
 * IMPORTANT:
 *
 * The existing finalScore is NOT modified.
 *
 * This creates a separate Plan B ranking where
 * Share 6 is treated as a future reserve that
 * must eventually support five people.
 */

const planBScored =
    PlanBFutureReserveScore
        .scorePlans(
            completed
        );


/*
 * Replace completed with the Plan B ranking
 * only for the Plan B result.
 *
 * The original six-share ranking remains
 * available as planAPlans.
 */

const planAPlans =
    completed;


const planBPlans =
    planBScored.plans;


const bestPlanB =
    planBScored.bestPlan;
        /*
 * ============================================================
 * V2.3 INTERNAL ROAD ANALYSIS
 * ============================================================
 */

/*
 * ============================================================
 * V2.3 INTERNAL ROAD ANALYSIS
 * ============================================================
 */

completed.forEach(
    plan => {

        const disconnectedRegions =
            plan.regions.filter(
                (
                    region,
                    index
                ) => {

                    const share =
                        plan.roadAnalysis
                            ?.shares?.[index];

                    return !(
                        share?.roadConnected
                    );

                }
            );


        const roadPlan = {

            ...plan,

            regions:
                disconnectedRegions

        };


        plan.internalRoadAnalysis =
            InternalRoadEngine
                .generateForPlan({

                    plan:
                        roadPlan,

                    roads,

                    houses,

                    otherOwners

                });

    }
);

return {

    status:
        completed.length > 0
            ? "PLANS_GENERATED"
            : "NO_COMPLETE_PLAN",


    /*
     * Existing ranking.
     *
     * This is the current six-share approach.
     * Plan A remains unchanged.
     */

    plans:
        completed,


    /*
     * Explicit Plan A result.
     */

    planAPlans:
        planAPlans,

    bestPlanA:
        planAPlans[0] || null,


    /*
     * ========================================================
     * PLAN B
     * ========================================================
     *
     * Plan B is ranked using:
     *
     * 80% existing six-share quality
     * 20% future Share-6 subdivision quality
     */

    planBPlans,

    bestPlanB,


    planBStatus:
        bestPlanB
            ? "PLAN_B_GENERATED"
            : "NO_PLAN_B",


    statesEvaluated:
        states.length,


    totalPlans:
        completed.length

};

    }


    /*
     * ============================================================
     * BEST PLAN
     * ============================================================
     */

    getBestPlan(
        result
    ) {

        if (
            !result ||
            !result.plans ||
            result.plans.length === 0
        ) {

            return null;

        }


        return result.plans[0];

    }

}


export default new RecursivePartitionEngine();