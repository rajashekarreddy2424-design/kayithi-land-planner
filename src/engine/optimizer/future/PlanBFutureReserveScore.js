import FutureSubdivisionReserveEngine
    from "./FutureSubdivisionReserveEngine";

import FutureSubdivisionSimulator
    from "./FutureSubdivisionSimulator";


class PlanBFutureReserveScore {

    constructor() {

        /*
         * Plan B weighting.
         *
         * We deliberately keep this as a separate
         * score from the existing Plan A / recursive
         * score.
         */

        this.FUTURE_RESERVE_WEIGHT = 0.20;

        this.CURRENT_PLAN_WEIGHT = 0.80;

        this.NO_VALID_RESERVE_SCORE = 0;

    }


    /*
     * ============================================================
     * GET SHARE 6
     * ============================================================
     */

    getShare6(
        plan
    ) {

        if (
            !plan ||
            !Array.isArray(
                plan.regions
            )
        ) {

            return null;

        }


        /*
         * Prefer explicit share number.
         */

        const numbered =
            plan.regions.find(
                region =>
                    Number(
                        region.shareNumber ??
                        region.share ??
                        0
                    ) === 6
            );


        if (
            numbered
        ) {

            return numbered;

        }


        /*
         * Recursive plans currently use
         * array position to represent final
         * shares.
         */

        return plan.regions[5] || null;

    }


    /*
     * ============================================================
     * NORMALIZE REGION
     * ============================================================
     */

    normalizeRegion(
        region
    ) {

        if (!region) {
            return null;
        }


        if (
            region.geometry
        ) {

            return region.geometry;

        }


        if (
            region.feature
        ) {

            return region.feature;

        }


        return region;

    }


    /*
     * ============================================================
     * RESERVE ANALYSIS
     * ============================================================
     */

    analyzeReserve(
        plan
    ) {

        const share6 =
            this.getShare6(
                plan
            );


        if (!share6) {

            return {

                valid:
                    false,

                status:
                    "SHARE_6_NOT_FOUND",

                reserveScore:
                    0,

                simulation:
                    null

            };

        }


        const region =
            this.normalizeRegion(
                share6
            );


        /*
         * First evaluate whether Share 6
         * is suitable as a future reserve.
         */

        const reserveAnalysis =
            FutureSubdivisionReserveEngine
                .analyze({

                    regions: [

                        {
                            ...share6,

                            share:
                                6,

                            geometry:
                                region

                        }

                    ]

                });


        const reserveCandidate =
            reserveAnalysis
                ?.reserve
                ?.best;


        if (
            !reserveCandidate
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_VALID_RESERVE",

                reserveScore:
                    this.NO_VALID_RESERVE_SCORE,

                reserveAnalysis,

                simulation:
                    null

            };

        }


        /*
         * ========================================================
         * FUTURE FIVE-WAY SIMULATION
         * ========================================================
         */

        const reservePiece =
            reserveCandidate
                ?.pieces?.[0];


        const simulation =
            reservePiece
                ? FutureSubdivisionSimulator
                    .simulate(
                        reservePiece
                    )
                : null;


        /*
         * If the reserve is invalid for a
         * future five-way subdivision, penalize it.
         */

        if (
            !simulation?.valid ||
            !simulation?.best
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_VALID_5_WAY_LAYOUT",

                reserveScore:
                    Math.max(
                        0,
                        Number(
                            reserveCandidate
                                .futureSubdivisionScore ||
                            0
                        ) * 0.50
                    ),

                reserveAnalysis,

                simulation

            };

        }


        /*
         * ========================================================
         * COMPONENT SCORES
         * ========================================================
         */

        const reserveScore =
            Number(
                reserveCandidate
                    .futureSubdivisionScore ||
                0
            );


        const simulationScore =
            Number(
                simulation
                    .best
                    .score ||
                0
            );


        const areaScore =
            Number(
                simulation
                    .best
                    .areaScore ||
                0
            );


        const shapeScore =
            Number(
                simulation
                    .best
                    .shapeScore ||
                0
            );


        const completenessScore =
            Number(
                simulation
                    .best
                    .completenessScore ||
                0
            );


        /*
         * ========================================================
         * PIECE COUNT
         * ========================================================
         */

        const pieceCount =
            Number(
                reserveCandidate
                    .pieceCount ||
                1
            );


        /*
         * One piece is preferred.
         *
         * Two pieces are allowed but receive
         * a small penalty.
         */

        let fragmentationScore;


        if (
            pieceCount === 1
        ) {

            fragmentationScore =
                100;

        } else if (
            pieceCount === 2
        ) {

            fragmentationScore =
                75;

        } else {

            fragmentationScore =
                0;

        }


        /*
         * ========================================================
         * FINAL FUTURE RESERVE SCORE
         * ========================================================
         *
         * Future subdivision simulation is the
         * strongest signal.
         *
         * Reserve quality provides supporting
         * information.
         */

        const futureScore =
            (
                simulationScore *
                0.55
            ) +
            (
                reserveScore *
                0.20
            ) +
            (
                areaScore *
                0.10
            ) +
            (
                shapeScore *
                0.05
            ) +
            (
                completenessScore *
                0.05
            ) +
            (
                fragmentationScore *
                0.05
            );


        return {

            valid:
                true,

            status:
                "FUTURE_RESERVE_VALID",

            reserveScore,

            simulationScore,

            futureScore,

            areaScore,

            shapeScore,

            completenessScore,

            fragmentationScore,

            pieceCount,

            reserveType:
                reserveCandidate.type,

            reserveAcres:
                reserveCandidate.totalAcres,

            futureTargetAreaAcres:
                reserveCandidate
                    .futureTargetAreaAcres,

            bestOrientation:
                simulation
                    .best
                    .orientation,

            reserveAnalysis,

            simulation

        };

    }


    /*
     * ============================================================
     * APPLY PLAN B SCORE
     * ============================================================
     */

    scorePlan(
        plan
    ) {

        if (!plan) {

            return {

                valid:
                    false,

                currentScore:
                    0,

                futureScore:
                    0,

                planBFinalScore:
                    0

            };

        }


        const currentScore =
            Number(
                plan.finalScore ||
                0
            );


        const future =
            this.analyzeReserve(
                plan
            );


        const futureScore =
            Number(
                future.futureScore ||
                0
            );


        /*
         * Plan B:
         *
         * 80% current six-share quality
         * 20% future Share-6 quality
         */

        const planBFinalScore =
            (
                currentScore *
                this.CURRENT_PLAN_WEIGHT
            ) +
            (
                futureScore *
                this.FUTURE_RESERVE_WEIGHT
            );


        return {

            ...plan,

            planType:
                "PLAN_B",

            currentScore,

            futureReserveScore:
                futureScore,

            planBFinalScore,

            futureReserveAnalysis:
                future

        };

    }


    /*
     * ============================================================
     * SCORE ALL PLAN B CANDIDATES
     * ============================================================
     */

    scorePlans(
        plans = []
    ) {

        if (
            !Array.isArray(
                plans
            )
        ) {

            return {

                plans:
                    [],

                bestPlan:
                    null

            };

        }


        const scoredPlans =
            plans
                .map(
                    plan =>
                        this.scorePlan(
                            plan
                        )
                )
                .sort(
                    (
                        a,
                        b
                    ) =>
                        (
                            b.planBFinalScore ||
                            0
                        ) -
                        (
                            a.planBFinalScore ||
                            0
                        )
                );


        return {

            plans:
                scoredPlans,

            bestPlan:
                scoredPlans[0] || null

        };

    }

}


export default
    new PlanBFutureReserveScore();