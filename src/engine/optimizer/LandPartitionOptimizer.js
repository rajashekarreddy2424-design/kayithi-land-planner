import TargetShareEngine
    from "./TargetShareEngine";

import ShareScore
    from "./scoring/ShareScore";


class LandPartitionOptimizer {

    /**
     * Prepare the optimizer input.
     */
    prepare(analysis) {

        const familyArea =
            Number(
                analysis?.totals?.familyArea || 0
            );

        const target =
            TargetShareEngine.calculate({

                familyArea,

                shareCount: 6

            });

        const existingShares =
            analysis?.shares || [];

        const undividedLand =
            analysis?.undivided || [];

        const roads =
            analysis?.roads || [];

        const wells =
            analysis?.wells || [];

        const houses =
            analysis?.houses || [];

        const trees =
            analysis?.trees || [];


        return {

            version: "2.0",

            target,

            existingShares,

            undividedLand,

            roads,

            wells,

            houses,

            trees,

            constraints:
                analysis?.constraints || {},

            topology:
                analysis?.topology || {}

        };

    }


    /**
     * Create six target share slots.
     *
     * These are planning targets only.
     * We are NOT creating geometry yet.
     */
    createShareSlots(target) {

        const slots = [];

        for (
            let i = 0;
            i < target.shareCount;
            i++
        ) {

            slots.push({

                id:
                    `PLAN_SHARE_${String(
                        i + 1
                    ).padStart(2, "0")}`,

                shareNumber:
                    i + 1,

                targetArea:
                    target.targetArea,

                actualArea:
                    0,

                areaDifference:
                    0,

                roadAccess:
                    false,

                waterResources:
                    [],

                houses:
                    [],

                trees:
                    [],

                sourceParcels:
                    [],

                score:
                    null

            });

        }

        return slots;

    }


    /**
     * Evaluate a candidate share.
     */
    evaluateCandidate({

        area = 0,

        targetArea = 0,

        roadAccess = false,

        waterResources = 0,

        houses = 0,

        trees = 0,

        fragmentation = 0

    }) {

        return ShareScore.calculate({

            area,

            targetArea,

            roadAccess,

            waterResources,

            houses,

            trees,

            fragmentation

        });

    }


    /**
     * Prepare the first optimization model.
     *
     * This does not cut land yet.
     */
    optimize(analysis) {

        const model =
            this.prepare(
                analysis
            );

        const slots =
            this.createShareSlots(
                model.target
            );


        return {

            version:
                "2.0",

            status:
                "READY_FOR_PARTITION",

            target:
                model.target,

            slots,

            sourceData: {

                existingShareCount:
                    model.existingShares.length,

                undividedParcelCount:
                    model.undividedLand.length,

                roadCount:
                    model.roads.length,

                waterResourceCount:
                    model.wells.length,

                houseCount:
                    model.houses.length,

                treeCount:
                    model.trees.length

            },

            constraints:
                model.constraints,

            topology:
                model.topology

        };

    }

}


/*
 * IMPORTANT:
 * LandAnalysisEngine imports this module as a default import.
 */

export default new LandPartitionOptimizer();